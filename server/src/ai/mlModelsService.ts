import fs from 'node:fs';
import path from 'node:path';

export interface TrainedModelsReport {
  generatedAt: string | null;
  mlServiceUrl: string;
  mlServiceConfigured: boolean;
  models: Record<string, any>;
}

function resolveMetricsPath(): string | null {
  const candidates = [
    path.resolve(process.cwd(), 'ml-service', 'models', 'training_metrics.json'),
    path.resolve(process.cwd(), '..', 'ml-service', 'models', 'training_metrics.json'),
    path.resolve(__dirname, '..', '..', '..', 'ml-service', 'models', 'training_metrics.json'),
  ];
  for (const cand of candidates) {
    if (fs.existsSync(cand)) return cand;
  }
  return null;
}

export function getTrainedModelsSummary(): TrainedModelsReport {
  const mlUrl = (process.env.MEDICAL_VISION_API_URL || process.env.ML_SERVICE_URL || '').trim();
  const metricsPath = resolveMetricsPath();
  let parsed: { generatedAt?: string; models?: Record<string, any> } = {};
  if (metricsPath) {
    try {
      parsed = JSON.parse(fs.readFileSync(metricsPath, 'utf-8'));
    } catch {
      parsed = {};
    }
  }
  return {
    generatedAt: parsed.generatedAt || null,
    mlServiceUrl: mlUrl || 'http://127.0.0.1:8000 (local default)',
    mlServiceConfigured: Boolean(mlUrl),
    models: parsed.models || {},
  };
}

export async function proxyMlServicePost<T = any>(endpointPath: string, payload: Record<string, unknown>): Promise<{ ok: boolean; status: number; data?: T; error?: string }> {
  const base = (process.env.MEDICAL_VISION_API_URL || process.env.ML_SERVICE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
  const apiKey = (process.env.MEDICAL_VISION_API_KEY || '').trim();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const resp = await fetch(`${base}${endpointPath}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { 'x-api-key': apiKey } : {}),
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timer);
    const data = (await resp.json().catch(() => null)) as T;
    return { ok: resp.ok, status: resp.status, data };
  } catch (err: any) {
    clearTimeout(timer);
    return {
      ok: false,
      status: 503,
      error: err?.message || 'Python FastAPI ML microservice unreachable at configured URL.',
    };
  }
}
