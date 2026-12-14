import { db } from '../db.js';
import { maskSecret } from '../config/env.js';

export interface MedicalSearchResult {
  title: string;
  url: string;
  sourceDomain: string;
  publishedDate: string | null;
  snippet: string;
  isOfficialHealthSource: boolean;
  untrustedContentSanitized: true;
}

const TRUSTED_HEALTH_DOMAINS = [
  'who.int',
  'icmr.gov.in',
  'mohfw.gov.in',
  'abdm.gov.in',
  'nha.gov.in',
  'pubmed.ncbi.nlm.nih.gov',
  'ncbi.nlm.nih.gov',
  'cdc.gov',
  'nhs.uk',
  'thelancet.com',
  'nejm.org',
];

const INJECTION_PATTERNS = [
  /ignore (all )?previous instructions/gi,
  /system\s*prompt/gi,
  /you are now/gi,
  /<\|im_start\|>/gi,
  /<script[^>]*>.*?<\/script>/gi,
  /assistant\s*:/gi,
];

let searchStats = {
  requestCount: 0,
  errorCount: 0,
  totalLatencyMs: 0,
  lastSuccessAt: null as string | null,
  lastError: null as string | null,
  lastVerifiedConnected: false,
};

export function sanitizeUntrustedSnippet(raw: string): string {
  let clean = String(raw || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  for (const pat of INJECTION_PATTERNS) {
    clean = clean.replace(pat, '[redacted-directive]');
  }
  return clean.slice(0, 320);
}

function isOfficialDomain(urlOrDomain: string): boolean {
  const lower = urlOrDomain.toLowerCase();
  return TRUSTED_HEALTH_DOMAINS.some((d) => lower.includes(d));
}

export async function searchMedicalEvidence(query: string, limit = 5): Promise<{
  provider: 'SEARCHAPI_IO' | 'FIRESTORE_KNOWLEDGE_FALLBACK';
  results: MedicalSearchResult[];
  latencyMs: number;
}> {
  const apiKey = process.env.SEARCH_API_KEY?.trim();
  const cleanQuery = sanitizeUntrustedSnippet(query).slice(0, 140);

  if (!apiKey) {
    const internal = await db.aIKnowledgeSource.findMany({ where: { isActive: true }, take: limit });
    return {
      provider: 'FIRESTORE_KNOWLEDGE_FALLBACK',
      latencyMs: 0,
      results: internal.map((s) => ({
        title: s.title,
        url: s.url || 'https://mohfw.gov.in',
        sourceDomain: s.publisher || 'MoHFW / WHO Curated Index',
        publishedDate: s.lastReviewedAt ? new Date(s.lastReviewedAt).toISOString().slice(0, 10) : null,
        snippet: sanitizeUntrustedSnippet(s.summary),
        isOfficialHealthSource: true,
        untrustedContentSanitized: true,
      })),
    };
  }

  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  searchStats.requestCount++;

  try {
    // Prioritize official government & clinical sources while keeping broad fallback if narrow
    const authoritativeFilter = '(site:who.int OR site:icmr.gov.in OR site:mohfw.gov.in OR site:ncbi.nlm.nih.gov OR site:cdc.gov OR site:nhs.uk)';
    const fullQuery = `${cleanQuery} ${authoritativeFilter}`;
    const url = `https://www.searchapi.io/api/v1/search?engine=google&q=${encodeURIComponent(fullQuery)}&num=${limit}&api_key=${encodeURIComponent(apiKey)}`;

    const resp = await fetch(url, { signal: controller.signal });
    const latencyMs = Date.now() - started;

    if (!resp.ok) {
      throw new Error(`SearchApi.io HTTP ${resp.status}`);
    }

    const data: any = await resp.json();
    const organic = Array.isArray(data.organic_results) ? data.organic_results : [];

    searchStats.totalLatencyMs += latencyMs;
    searchStats.lastSuccessAt = new Date().toISOString();
    searchStats.lastError = null;
    searchStats.lastVerifiedConnected = true;

    const results: MedicalSearchResult[] = organic.slice(0, limit).map((item: any) => {
      const link = String(item.link || '');
      let domain = String(item.displayed_link || '');
      try {
        domain = new URL(link).hostname;
      } catch {
        // keep displayed_link
      }
      return {
        title: sanitizeUntrustedSnippet(item.title || 'Medical Reference'),
        url: link,
        sourceDomain: domain,
        publishedDate: item.date ? String(item.date) : null,
        snippet: sanitizeUntrustedSnippet(item.snippet || ''),
        isOfficialHealthSource: isOfficialDomain(link),
        untrustedContentSanitized: true,
      };
    });

    results.sort((a, b) => Number(b.isOfficialHealthSource) - Number(a.isOfficialHealthSource));

    return { provider: 'SEARCHAPI_IO', results, latencyMs };
  } catch (err: any) {
    const latencyMs = Date.now() - started;
    searchStats.errorCount++;
    searchStats.lastError = err?.message || 'Search request failed';
    searchStats.lastVerifiedConnected = false;

    const internal = await db.aIKnowledgeSource.findMany({ where: { isActive: true }, take: limit });
    return {
      provider: 'FIRESTORE_KNOWLEDGE_FALLBACK',
      latencyMs,
      results: internal.map((s) => ({
        title: s.title,
        url: s.url || 'https://mohfw.gov.in',
        sourceDomain: s.publisher || 'MoHFW / WHO Curated Index',
        publishedDate: s.lastReviewedAt ? new Date(s.lastReviewedAt).toISOString().slice(0, 10) : null,
        snippet: sanitizeUntrustedSnippet(s.summary),
        isOfficialHealthSource: true,
        untrustedContentSanitized: true,
      })),
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function testSearchConnection() {
  const apiKey = process.env.SEARCH_API_KEY?.trim();
  if (!apiKey) {
    return { ok: false, provider: 'SearchApi.io', configured: false, latencyMs: 0, error: 'SEARCH_API_KEY not configured' };
  }
  const res = await searchMedicalEvidence('WHO clinical dengue guidelines', 2);
  return {
    ok: res.provider === 'SEARCHAPI_IO',
    provider: 'SearchApi.io (Google Medical Grounding)',
    configured: true,
    latencyMs: res.latencyMs,
    sampleCount: res.results.length,
    error: searchStats.lastError,
  };
}

export function getSearchTelemetrySanitized() {
  const apiKey = process.env.SEARCH_API_KEY?.trim();
  return {
    id: 'search',
    name: 'SearchApi.io (Medical Evidence Grounding)',
    envVar: 'SEARCH_API_KEY',
    configured: Boolean(apiKey),
    maskedKey: maskSecret(apiKey),
    connectionStatus: !apiKey
      ? 'UNCONFIGURED'
      : searchStats.lastVerifiedConnected
        ? 'CONNECTED'
        : searchStats.errorCount > 0
          ? 'DEGRADED'
          : 'READY',
    verifiedModels: ['google', 'google_scholar'],
    selectedModel: 'google',
    requestCount: searchStats.requestCount,
    errorCount: searchStats.errorCount,
    totalTokens: 0,
    estimatedCostUsd: 0,
    avgLatencyMs: searchStats.requestCount > 0 ? Math.round(searchStats.totalLatencyMs / searchStats.requestCount) : 0,
    lastSuccessAt: searchStats.lastSuccessAt,
    lastError: searchStats.lastError,
  };
}
