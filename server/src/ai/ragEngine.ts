import fs from 'fs';
import path from 'path';

export interface CuratedGuidelineChunk {
  chunkId: string;
  sourceId: string;
  title: string;
  organization: string;
  version: string;
  section: string;
  url: string;
  retrievedDate: string;
  text: string;
  tags: string[];
  tfVector: Record<string, number>;
  norm: number;
}

export interface RagRetrievalMatch {
  chunkId: string;
  sourceId: string;
  title: string;
  organization: string;
  version: string;
  section: string;
  url: string;
  retrievedDate: string;
  excerpt: string;
  score: number;
}

export interface RagQueryOutcome {
  grounded: boolean;
  insufficientEvidence: boolean;
  citations: RagRetrievalMatch[];
  formattedGuidance: string;
  indexSize: number;
  thresholdUsed: number;
}

const STOPWORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'in', 'on', 'at', 'to', 'for', 'of', 'with',
  'and', 'or', 'my', 'i', 'me', 'you', 'your', 'this', 'that', 'what', 'should', 'do', 'have',
  'has', 'can', 'how', 'from', 'by', 'be', 'as', 'it', 'if', 'about', 'patient', 'please',
  'treatment', 'guideline', 'guidelines', 'syndrome', 'disease', 'management', 'clinical', 'doctor'
]);

const CLINICAL_SYNONYMS: Record<string, string[]> = {
  sugar: ['glucose', 'diabetes', 'hba1c'],
  diabetes: ['glucose', 'hba1c', 'sugar'],
  hb: ['hemoglobin', 'haemoglobin', 'anaemia', 'anemia', 'cbc'],
  hemoglobin: ['hb', 'haemoglobin', 'anaemia', 'anemia'],
  bp: ['hypertension', 'blood', 'pressure', 'systolic', 'diastolic'],
  pressure: ['hypertension', 'bp'],
  breath: ['breathing', 'dyspnea', 'respiratory', 'asthma', 'spo2'],
  chest: ['cardiac', 'heart', 'angina'],
  loose: ['diarrhea', 'ors', 'dehydration'],
  vomit: ['vomiting', 'dengue', 'dehydration'],
  shot: ['vaccine', 'vaccination', 'immunization'],
};

function tokenize(input: string, expandSynonyms = false): string[] {
  const rawTokens = input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));

  if (!expandSynonyms) return rawTokens;

  const expanded = [...rawTokens];
  for (const tok of rawTokens) {
    const syns = CLINICAL_SYNONYMS[tok];
    if (syns) expanded.push(...syns);
  }
  return expanded;
}

function splitIntoChunks(text: string, maxChars = 340, overlapChars = 60): string[] {
  const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean);
  const chunks: string[] = [];
  let current = '';

  for (const s of sentences) {
    if ((current + ' ' + s).trim().length <= maxChars) {
      current = (current + ' ' + s).trim();
    } else {
      if (current) chunks.push(current);
      const overlap = current.slice(-overlapChars).trim();
      current = overlap ? `${overlap} ${s}`.slice(0, maxChars + 80) : s;
    }
  }
  if (current) chunks.push(current);
  return chunks.length > 0 ? chunks : [text];
}

let cachedIndex: { chunks: CuratedGuidelineChunk[]; idf: Record<string, number> } | null = null;

function getKnowledgePath(): string {
  const candidates = [
    path.resolve(process.cwd(), 'src/ai/guidelineKnowledge.json'),
    path.resolve(process.cwd(), 'server/src/ai/guidelineKnowledge.json'),
    path.resolve(__dirname, 'guidelineKnowledge.json'),
    path.resolve(__dirname, '../../src/ai/guidelineKnowledge.json'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return candidates[0];
}

function getCacheFilePath(): string {
  return process.env.VERCEL === '1'
    ? path.join('/tmp', 'bhc-rag-index.json')
    : path.resolve(path.dirname(getKnowledgePath()), '.rag-index-cache.json');
}

export function buildOrLoadRagIndex(forceRebuild = false): { chunks: CuratedGuidelineChunk[]; idf: Record<string, number> } {
  if (cachedIndex && !forceRebuild) return cachedIndex;

  const rawDocs: Array<{
    id: string;
    title: string;
    organization: string;
    version: string;
    section: string;
    url: string;
    retrievedDate: string;
    tags: string[];
    content: string;
  }> = JSON.parse(fs.readFileSync(getKnowledgePath(), 'utf-8'));

  const chunksDraft: Array<Omit<CuratedGuidelineChunk, 'tfVector' | 'norm'> & { tokens: string[] }> = [];
  const docFreq: Record<string, number> = {};

  for (const doc of rawDocs) {
    const parts = splitIntoChunks(doc.content);
    parts.forEach((part, idx) => {
      const textWithMeta = `${doc.title} ${doc.section} ${doc.tags.join(' ')} ${part}`;
      const tokens = tokenize(textWithMeta, false);
      const unique = new Set(tokens);
      for (const tok of unique) {
        docFreq[tok] = (docFreq[tok] || 0) + 1;
      }
      chunksDraft.push({
        chunkId: `${doc.id}#c${idx + 1}`,
        sourceId: doc.id,
        title: doc.title,
        organization: doc.organization,
        version: doc.version,
        section: doc.section,
        url: doc.url,
        retrievedDate: doc.retrievedDate,
        text: part,
        tags: doc.tags,
        tokens,
      });
    });
  }

  const N = Math.max(1, chunksDraft.length);
  const idf: Record<string, number> = {};
  for (const [term, df] of Object.entries(docFreq)) {
    idf[term] = Math.log((N + 1) / (df + 1)) + 1;
  }

  const chunks: CuratedGuidelineChunk[] = chunksDraft.map((d) => {
    const tf: Record<string, number> = {};
    for (const tok of d.tokens) {
      tf[tok] = (tf[tok] || 0) + 1;
    }
    const tfVector: Record<string, number> = {};
    let sumSq = 0;
    for (const [tok, count] of Object.entries(tf)) {
      const weight = (1 + Math.log(count)) * (idf[tok] || 1);
      tfVector[tok] = weight;
      sumSq += weight * weight;
    }
    return {
      chunkId: d.chunkId,
      sourceId: d.sourceId,
      title: d.title,
      organization: d.organization,
      version: d.version,
      section: d.section,
      url: d.url,
      retrievedDate: d.retrievedDate,
      text: d.text,
      tags: d.tags,
      tfVector,
      norm: Math.sqrt(sumSq) || 1,
    };
  });

  cachedIndex = { chunks, idf };

  // Persist local vector index snapshot cleanly (best-effort on serverless)
  try {
    fs.writeFileSync(
      getCacheFilePath(),
      JSON.stringify({ builtAt: new Date().toISOString(), chunkCount: chunks.length, idfCount: Object.keys(idf).length, chunks: chunks.map((c) => ({ chunkId: c.chunkId, sourceId: c.sourceId, norm: c.norm })) }, null, 2)
    );
  } catch {
    // Non-fatal in read-only runtimes
  }

  return cachedIndex;
}

export function retrieveCuratedGuidelines(query: string, topK = 3, minScoreThreshold = 0.16): RagQueryOutcome {
  const index = buildOrLoadRagIndex();
  const qTokens = tokenize(query, true);

  if (qTokens.length === 0) {
    return {
      grounded: false,
      insufficientEvidence: true,
      citations: [],
      formattedGuidance:
        'Insufficient query specificity to retrieve verified clinical guidelines. Please describe your symptoms or clinical topic clearly, or consult a licensed doctor.',
      indexSize: index.chunks.length,
      thresholdUsed: minScoreThreshold,
    };
  }

  const qTf: Record<string, number> = {};
  for (const tok of qTokens) {
    qTf[tok] = (qTf[tok] || 0) + 1;
  }

  const qVec: Record<string, number> = {};
  let qNormSq = 0;
  for (const [tok, count] of Object.entries(qTf)) {
    const w = (1 + Math.log(count)) * (index.idf[tok] || 1);
    qVec[tok] = w;
    qNormSq += w * w;
  }
  const qNorm = Math.sqrt(qNormSq) || 1;

  const scored: RagRetrievalMatch[] = index.chunks.map((chunk) => {
    let dot = 0;
    for (const [tok, qw] of Object.entries(qVec)) {
      if (chunk.tfVector[tok]) {
        dot += qw * chunk.tfVector[tok];
      }
    }
    const cosine = dot / (chunk.norm * qNorm);
    const tagHit = chunk.tags.some((t) => qTokens.includes(t.toLowerCase())) ? 0.12 : 0;
    const score = Math.round((cosine + tagHit) * 1000) / 1000;
    return {
      chunkId: chunk.chunkId,
      sourceId: chunk.sourceId,
      title: chunk.title,
      organization: chunk.organization,
      version: chunk.version,
      section: chunk.section,
      url: chunk.url,
      retrievedDate: chunk.retrievedDate,
      excerpt: chunk.text,
      score,
    };
  });

  scored.sort((a, b) => b.score - a.score);

  // Deduplicate by sourceId keeping highest scoring chunk per authoritative document
  const uniqueSources: RagRetrievalMatch[] = [];
  const seen = new Set<string>();
  for (const item of scored) {
    if (seen.has(item.sourceId)) continue;
    if (item.score >= minScoreThreshold) {
      seen.add(item.sourceId);
      uniqueSources.push(item);
    }
    if (uniqueSources.length >= topK) break;
  }

  if (uniqueSources.length === 0) {
    return {
      grounded: false,
      insufficientEvidence: true,
      citations: [],
      formattedGuidance:
        'Insufficient clinical evidence in the curated WHO/ICMR/MoHFW guideline repository to answer this topic safely without speculation. No external or fabricated citations were invented; please consult a qualified clinician.',
      indexSize: index.chunks.length,
      thresholdUsed: minScoreThreshold,
    };
  }

  const inlineSummary = uniqueSources
    .map((c, i) => `[${i + 1}] **${c.organization} (${c.version}) — ${c.title} [${c.section}]**: ${c.excerpt} (Source: ${c.url}, retrieved ${c.retrievedDate})`)
    .join('\n\n');

  return {
    grounded: true,
    insufficientEvidence: false,
    citations: uniqueSources,
    formattedGuidance: inlineSummary,
    indexSize: index.chunks.length,
    thresholdUsed: minScoreThreshold,
  };
}
