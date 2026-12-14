import { db } from '../db.js';
import { getEnvConfig, maskSecret } from '../config/env.js';

export type AIProviderId = 'gemini' | 'openai' | 'anthropic' | 'groq';

export interface ProviderTelemetry {
  id: AIProviderId;
  name: string;
  envVar: string;
  configured: boolean;
  maskedKey: string;
  connectionStatus: 'CONNECTED' | 'READY' | 'DEGRADED' | 'CIRCUIT_OPEN' | 'UNCONFIGURED';
  circuitState: 'CLOSED' | 'OPEN' | 'HALF_OPEN';
  verifiedModels: string[];
  selectedModel: string | null;
  requestCount: number;
  errorCount: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
  avgLatencyMs: number;
  lastSuccessAt: string | null;
  lastError: string | null;
}

interface InternalProviderState {
  verifiedModels: string[];
  modelsFetchedAt: number;
  selectedModel: string | null;
  requestCount: number;
  errorCount: number;
  consecutiveFailures: number;
  circuitOpenedAt: number | null;
  promptTokens: number;
  completionTokens: number;
  estimatedCostUsd: number;
  totalLatencyMs: number;
  lastSuccessAt: string | null;
  lastError: string | null;
  lastVerifiedConnected: boolean;
}

const PROVIDER_META: Record<AIProviderId, { name: string; envVar: string; costPer1MTokensUsd: number }> = {
  gemini: { name: 'Google Gemini API', envVar: 'GEMINI_API_KEY', costPer1MTokensUsd: 0.35 },
  openai: { name: 'OpenAI API', envVar: 'OPENAI_API_KEY', costPer1MTokensUsd: 1.25 },
  anthropic: { name: 'Anthropic Claude API', envVar: 'ANTHROPIC_API_KEY', costPer1MTokensUsd: 1.5 },
  groq: { name: 'Groq Inference API', envVar: 'GROQ_API_KEY', costPer1MTokensUsd: 0.25 },
};

const CIRCUIT_COOLDOWN_MS = 60_000;
const MODEL_CACHE_TTL_MS = 15 * 60_000;

const providerStates: Record<AIProviderId, InternalProviderState> = {
  gemini: createEmptyState(),
  openai: createEmptyState(),
  anthropic: createEmptyState(),
  groq: createEmptyState(),
};

function createEmptyState(): InternalProviderState {
  return {
    verifiedModels: [],
    modelsFetchedAt: 0,
    selectedModel: null,
    requestCount: 0,
    errorCount: 0,
    consecutiveFailures: 0,
    circuitOpenedAt: null,
    promptTokens: 0,
    completionTokens: 0,
    estimatedCostUsd: 0,
    totalLatencyMs: 0,
    lastSuccessAt: null,
    lastError: null,
    lastVerifiedConnected: false,
  };
}

interface RuntimeGatewaySettings {
  primaryProvider: AIProviderId;
  fallbackProviders: AIProviderId[];
  allowPhiFallbackTransfer: boolean;
  dailyTokenBudget: number;
  monthlyTokenBudget: number;
  modelOverrides: Partial<Record<AIProviderId, string>>;
}

let runtimeSettings: RuntimeGatewaySettings | null = null;

function getRuntimeSettings(): RuntimeGatewaySettings {
  const env = getEnvConfig();
  if (!runtimeSettings) {
    const parsedFallbacks = env.AI_FALLBACK_PROVIDERS.split(',')
      .map((s) => s.trim().toLowerCase() as AIProviderId)
      .filter((p): p is AIProviderId => p in PROVIDER_META && p !== env.AI_PRIMARY_PROVIDER);
    runtimeSettings = {
      primaryProvider: env.AI_PRIMARY_PROVIDER,
      fallbackProviders: parsedFallbacks.length > 0 ? parsedFallbacks : ['openai', 'anthropic', 'groq'],
      allowPhiFallbackTransfer: false,
      dailyTokenBudget: env.AI_DAILY_TOKEN_BUDGET,
      monthlyTokenBudget: env.AI_MONTHLY_TOKEN_BUDGET,
      modelOverrides: {
        ...(env.AI_GEMINI_MODEL ? { gemini: env.AI_GEMINI_MODEL } : {}),
        ...(env.AI_OPENAI_MODEL ? { openai: env.AI_OPENAI_MODEL } : {}),
        ...(env.AI_ANTHROPIC_MODEL ? { anthropic: env.AI_ANTHROPIC_MODEL } : {}),
        ...(env.AI_GROQ_MODEL ? { groq: env.AI_GROQ_MODEL } : {}),
      },
    };
  }
  return runtimeSettings;
}

export function getProviderApiKey(id: AIProviderId): string | undefined {
  switch (id) {
    case 'gemini':
      return process.env.GEMINI_API_KEY?.trim() || undefined;
    case 'openai':
      return process.env.OPENAI_API_KEY?.trim() || undefined;
    case 'anthropic':
      return process.env.ANTHROPIC_API_KEY?.trim() || undefined;
    case 'groq':
      return process.env.GROQ_API_KEY?.trim() || undefined;
  }
}

function getCircuitState(st: InternalProviderState): 'CLOSED' | 'OPEN' | 'HALF_OPEN' {
  if (!st.circuitOpenedAt) return 'CLOSED';
  if (Date.now() - st.circuitOpenedAt >= CIRCUIT_COOLDOWN_MS) return 'HALF_OPEN';
  return 'OPEN';
}

function pickPreferredChatModel(id: AIProviderId, models: string[], configured?: string): string | null {
  if (models.length === 0) return null;
  if (configured && models.includes(configured)) return configured;

  const patterns: Record<AIProviderId, RegExp[]> = {
    gemini: [/gemini-2\.5-flash(?!-preview-tts|-image)/i, /gemini-flash-latest/i, /gemini-2\.5-pro/i, /gemini/i],
    openai: [/gpt-4o-mini(?!-transcribe|-audio|-realtime)/i, /gpt-4o(?!-audio|-realtime)/i, /gpt-5.*(?!pro)/i, /chat-latest/i, /gpt/i],
    anthropic: [/claude-haiku/i, /claude-sonnet/i, /claude/i],
    groq: [/openai\/gpt-oss-20b/i, /openai\/gpt-oss-120b/i, /qwen/i, /llama(?!-prompt-guard)/i],
  };

  const nonChat = /tts|transcribe|audio|realtime|whisper|prompt-guard|orpheus|image|embedding/i;
  const chatCandidates = models.filter((m) => !nonChat.test(m));
  const pool = chatCandidates.length > 0 ? chatCandidates : models;

  for (const re of patterns[id]) {
    const hit = pool.find((m) => re.test(m));
    if (hit) return hit;
  }
  return pool[0];
}

export async function fetchVerifiedProviderModels(id: AIProviderId, forceRefresh = false): Promise<{
  ok: boolean;
  models: string[];
  selectedModel: string | null;
  latencyMs: number;
  error?: string;
}> {
  const key = getProviderApiKey(id);
  const st = providerStates[id];
  if (!key) {
    return { ok: false, models: [], selectedModel: null, latencyMs: 0, error: `${PROVIDER_META[id].envVar} not configured` };
  }

  if (!forceRefresh && st.verifiedModels.length > 0 && Date.now() - st.modelsFetchedAt < MODEL_CACHE_TTL_MS) {
    return { ok: true, models: st.verifiedModels, selectedModel: st.selectedModel, latencyMs: 0 };
  }

  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    let url = '';
    const headers: Record<string, string> = { 'User-Agent': 'BharatHealthConnect/3.0' };
    if (id === 'gemini') {
      url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`;
    } else if (id === 'openai') {
      url = 'https://api.openai.com/v1/models';
      headers.Authorization = `Bearer ${key}`;
    } else if (id === 'anthropic') {
      url = 'https://api.anthropic.com/v1/models';
      headers['x-api-key'] = key;
      headers['anthropic-version'] = '2023-06-01';
    } else {
      url = 'https://api.groq.com/openai/v1/models';
      headers.Authorization = `Bearer ${key}`;
    }

    const resp = await fetch(url, { headers, signal: controller.signal });
    const latencyMs = Date.now() - started;

    if (!resp.ok) {
      const errBody = await resp.text().catch(() => '');
      st.lastError = `HTTP ${resp.status}: ${errBody.slice(0, 140)}`;
      st.lastVerifiedConnected = false;
      return { ok: false, models: st.verifiedModels, selectedModel: st.selectedModel, latencyMs, error: st.lastError };
    }

    const json: any = await resp.json();
    let models: string[] = [];
    if (id === 'gemini') {
      models = (json.models || [])
        .filter((m: any) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
        .map((m: any) => String(m.name || '').replace(/^models\//, ''))
        .filter(Boolean);
    } else {
      models = (json.data || []).map((m: any) => String(m.id || '')).filter(Boolean);
    }

    const cfg = getRuntimeSettings();
    st.verifiedModels = models;
    st.modelsFetchedAt = Date.now();
    st.selectedModel = pickPreferredChatModel(id, models, cfg.modelOverrides[id]);
    st.lastVerifiedConnected = true;
    st.lastSuccessAt = new Date().toISOString();
    st.lastError = null;
    st.consecutiveFailures = 0;
    st.circuitOpenedAt = null;

    return { ok: true, models, selectedModel: st.selectedModel, latencyMs };
  } catch (err: any) {
    const latencyMs = Date.now() - started;
    st.lastError = err?.name === 'AbortError' ? 'Connection timeout' : err?.message || 'Network failure';
    st.lastVerifiedConnected = false;
    return { ok: false, models: st.verifiedModels, selectedModel: st.selectedModel, latencyMs, error: st.lastError || 'Failed' };
  } finally {
    clearTimeout(timer);
  }
}

async function callProviderRaw(params: {
  provider: AIProviderId;
  model: string;
  prompt: string;
  systemPrompt: string;
  maxTokens: number;
  timeoutMs: number;
}): Promise<{ text: string; promptTokens: number; completionTokens: number }> {
  const key = getProviderApiKey(params.provider);
  if (!key) throw new Error(`${params.provider} API key missing`);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs);

  try {
    if (params.provider === 'gemini') {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(params.model)}:generateContent?key=${encodeURIComponent(key)}`,
        {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: params.systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: params.prompt }] }],
            generationConfig: { maxOutputTokens: params.maxTokens, temperature: 0.2 },
          }),
        }
      );
      if (!resp.ok) throw new Error(`Gemini HTTP ${resp.status}`);
      const data: any = await resp.json();
      const text = data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || '').join('') || '';
      const usage = data?.usageMetadata || {};
      return {
        text,
        promptTokens: Number(usage.promptTokenCount || Math.ceil(params.prompt.length / 4)),
        completionTokens: Number(usage.candidatesTokenCount || Math.ceil(text.length / 4)),
      };
    }

    if (params.provider === 'anthropic') {
      const resp = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': key,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: params.model,
          max_tokens: params.maxTokens,
          system: params.systemPrompt,
          messages: [{ role: 'user', content: params.prompt }],
        }),
      });
      if (!resp.ok) throw new Error(`Anthropic HTTP ${resp.status}`);
      const data: any = await resp.json();
      const text = Array.isArray(data.content) ? data.content.map((b: any) => b.text || '').join('') : '';
      return {
        text,
        promptTokens: Number(data?.usage?.input_tokens || Math.ceil(params.prompt.length / 4)),
        completionTokens: Number(data?.usage?.output_tokens || Math.ceil(text.length / 4)),
      };
    }

    // OpenAI & Groq (OpenAI-compatible Chat Completions)
    const endpoint = params.provider === 'groq' ? 'https://api.groq.com/openai/v1/chat/completions' : 'https://api.openai.com/v1/chat/completions';
    const resp = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
        'User-Agent': 'BharatHealthConnect/3.0',
      },
      body: JSON.stringify({
        model: params.model,
        max_tokens: params.maxTokens,
        temperature: 0.2,
        messages: [
          { role: 'system', content: params.systemPrompt },
          { role: 'user', content: params.prompt },
        ],
      }),
    });
    if (!resp.ok) throw new Error(`${params.provider} HTTP ${resp.status}`);
    const data: any = await resp.json();
    const text = data?.choices?.[0]?.message?.content || '';
    return {
      text,
      promptTokens: Number(data?.usage?.prompt_tokens || Math.ceil(params.prompt.length / 4)),
      completionTokens: Number(data?.usage?.completion_tokens || Math.ceil(text.length / 4)),
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function getBudgetUsageSummary() {
  const cfg = getRuntimeSettings();
  const now = new Date();
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  const records = await db.aIUsageRecord.findMany({ where: { createdAt: { gte: monthStart } } });
  let dailyTokens = 0;
  let monthlyTokens = 0;
  let totalEstimatedCostUsd = 0;

  for (const r of records) {
    const tok = Number(r.promptTokens || 0) + Number(r.completionTokens || 0);
    monthlyTokens += tok;
    totalEstimatedCostUsd += Number(r.estimatedCostUsd || 0);
    if (r.createdAt && new Date(r.createdAt) >= dayStart) {
      dailyTokens += tok;
    }
  }

  return {
    dailyTokensUsed: dailyTokens,
    dailyTokenBudget: cfg.dailyTokenBudget,
    monthlyTokensUsed: monthlyTokens,
    monthlyTokenBudget: cfg.monthlyTokenBudget,
    budgetExceeded: dailyTokens >= cfg.dailyTokenBudget || monthlyTokens >= cfg.monthlyTokenBudget,
    totalEstimatedCostUsd: Number(totalEstimatedCostUsd.toFixed(6)),
  };
}

export async function generateUnifiedCompletion(params: {
  prompt: string;
  systemPrompt: string;
  containsPhi?: boolean;
  maxTokens?: number;
  onTokenChunk?: (chunk: string) => void;
}): Promise<{
  ok: boolean;
  text: string;
  providerUsed: AIProviderId | 'DETERMINISTIC_LOCAL';
  modelUsed: string;
  promptTokens: number;
  completionTokens: number;
  estimatedCostUsd: number;
  latencyMs: number;
  fallbackUsed: boolean;
}> {
  const env = getEnvConfig();
  const cfg = getRuntimeSettings();
  const budget = await getBudgetUsageSummary();

  if (budget.budgetExceeded) {
    return {
      ok: false,
      text: '',
      providerUsed: 'DETERMINISTIC_LOCAL',
      modelUsed: 'bhc-budget-guard',
      promptTokens: 0,
      completionTokens: 0,
      estimatedCostUsd: 0,
      latencyMs: 0,
      fallbackUsed: false,
    };
  }

  // Enforce strict data boundary: never transfer sensitive PHI to fallback external providers unless explicitly authorized
  const candidateOrder: AIProviderId[] =
    params.containsPhi && !cfg.allowPhiFallbackTransfer
      ? [cfg.primaryProvider]
      : [cfg.primaryProvider, ...cfg.fallbackProviders.filter((p) => p !== cfg.primaryProvider)];

  for (let idx = 0; idx < candidateOrder.length; idx++) {
    const providerId = candidateOrder[idx];
    if (!getProviderApiKey(providerId)) continue;

    const st = providerStates[providerId];
    if (getCircuitState(st) === 'OPEN') continue;

    // Ensure model is verified against live provider model list
    if (st.verifiedModels.length === 0 || !st.selectedModel) {
      const discovery = await fetchVerifiedProviderModels(providerId);
      if (!discovery.ok || !discovery.selectedModel) continue;
    }

    const model = st.selectedModel!;
    let attempts = 0;
    const maxAttempts = 1 + Math.min(2, env.AI_MAX_RETRIES);

    while (attempts < maxAttempts) {
      attempts++;
      const started = Date.now();
      st.requestCount++;
      try {
        const res = await callProviderRaw({
          provider: providerId,
          model,
          prompt: params.prompt,
          systemPrompt: params.systemPrompt,
          maxTokens: params.maxTokens || 700,
          timeoutMs: env.AI_REQUEST_TIMEOUT_MS,
        });
        const latencyMs = Date.now() - started;
        const cost = ((res.promptTokens + res.completionTokens) / 1_000_000) * PROVIDER_META[providerId].costPer1MTokensUsd;

        st.consecutiveFailures = 0;
        st.circuitOpenedAt = null;
        st.lastVerifiedConnected = true;
        st.lastSuccessAt = new Date().toISOString();
        st.lastError = null;
        st.promptTokens += res.promptTokens;
        st.completionTokens += res.completionTokens;
        st.estimatedCostUsd += cost;
        st.totalLatencyMs += latencyMs;

        if (params.onTokenChunk && res.text) {
          for (const word of res.text.split(/(\s+)/)) {
            if (word) params.onTokenChunk(word);
          }
        }

        return {
          ok: true,
          text: res.text,
          providerUsed: providerId,
          modelUsed: model,
          promptTokens: res.promptTokens,
          completionTokens: res.completionTokens,
          estimatedCostUsd: Number(cost.toFixed(6)),
          latencyMs,
          fallbackUsed: idx > 0,
        };
      } catch (err: any) {
        st.errorCount++;
        st.consecutiveFailures++;
        st.lastError = err?.message || 'Request failed';
        if (st.consecutiveFailures >= 3) {
          st.circuitOpenedAt = Date.now();
        }
      }
    }
  }

  return {
    ok: false,
    text: '',
    providerUsed: 'DETERMINISTIC_LOCAL',
    modelUsed: 'bhc-clinical-router-v2',
    promptTokens: 0,
    completionTokens: 0,
    estimatedCostUsd: 0,
    latencyMs: 0,
    fallbackUsed: false,
  };
}

export function getProviderTelemetrySanitized(): {
  settings: RuntimeGatewaySettings;
  providers: ProviderTelemetry[];
} {
  const cfg = getRuntimeSettings();
  const providers: ProviderTelemetry[] = (Object.keys(PROVIDER_META) as AIProviderId[]).map((id) => {
    const key = getProviderApiKey(id);
    const st = providerStates[id];
    const circuit = getCircuitState(st);
    const connectionStatus: ProviderTelemetry['connectionStatus'] = !key
      ? 'UNCONFIGURED'
      : circuit === 'OPEN'
        ? 'CIRCUIT_OPEN'
        : st.errorCount > 0 && st.consecutiveFailures > 0
          ? 'DEGRADED'
          : st.lastVerifiedConnected
            ? 'CONNECTED'
            : 'READY';

    return {
      id,
      name: PROVIDER_META[id].name,
      envVar: PROVIDER_META[id].envVar,
      configured: Boolean(key),
      maskedKey: maskSecret(key),
      connectionStatus,
      circuitState: circuit,
      verifiedModels: st.verifiedModels.slice(0, 25),
      selectedModel: st.selectedModel || cfg.modelOverrides[id] || null,
      requestCount: st.requestCount,
      errorCount: st.errorCount,
      promptTokens: st.promptTokens,
      completionTokens: st.completionTokens,
      totalTokens: st.promptTokens + st.completionTokens,
      estimatedCostUsd: Number(st.estimatedCostUsd.toFixed(6)),
      avgLatencyMs: st.requestCount > 0 ? Math.round(st.totalLatencyMs / st.requestCount) : 0,
      lastSuccessAt: st.lastSuccessAt,
      lastError: st.lastError,
    };
  });

  return { settings: cfg, providers };
}

export function updateGatewaySettings(patch: Partial<RuntimeGatewaySettings>): RuntimeGatewaySettings {
  const current = getRuntimeSettings();
  if (patch.primaryProvider && patch.primaryProvider in PROVIDER_META) {
    current.primaryProvider = patch.primaryProvider;
  }
  if (Array.isArray(patch.fallbackProviders)) {
    current.fallbackProviders = patch.fallbackProviders.filter((p) => p in PROVIDER_META && p !== current.primaryProvider);
  }
  if (typeof patch.allowPhiFallbackTransfer === 'boolean') {
    current.allowPhiFallbackTransfer = patch.allowPhiFallbackTransfer;
  }
  if (typeof patch.dailyTokenBudget === 'number' && patch.dailyTokenBudget >= 1000) {
    current.dailyTokenBudget = patch.dailyTokenBudget;
  }
  if (typeof patch.monthlyTokenBudget === 'number' && patch.monthlyTokenBudget >= 10000) {
    current.monthlyTokenBudget = patch.monthlyTokenBudget;
  }
  if (patch.modelOverrides) {
    for (const [k, v] of Object.entries(patch.modelOverrides)) {
      if (k in PROVIDER_META && typeof v === 'string' && v.trim()) {
        const pid = k as AIProviderId;
        const st = providerStates[pid];
        if (st.verifiedModels.length === 0 || st.verifiedModels.includes(v.trim())) {
          current.modelOverrides[pid] = v.trim();
          st.selectedModel = v.trim();
        }
      }
    }
  }
  return current;
}
