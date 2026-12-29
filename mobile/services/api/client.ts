import * as SecureStore from 'expo-secure-store';
import * as FileSystem from 'expo-file-system';
import Constants from 'expo-constants';

const TOKEN_KEY = 'bhc_mobile_jwt_token';
const USER_KEY = 'bhc_mobile_session_user';
const BIOMETRIC_KEY = 'bhc_mobile_biometric_enabled';
const SOS_TOKEN_KEY_PREFIX = 'bhc_mobile_sos_tok_';
const memorySosTokens = new Map<string, string>();

const extra = (Constants.expoConfig?.extra || {}) as Record<string, string>;

export const API_ORIGIN = (
  process.env.EXPO_PUBLIC_API_BASE_URL ||
  extra.apiBaseUrl ||
  'https://bharat-healthconnect.vercel.app'
).replace(/\/+$/, '');

export const API_BASE_URL = `${API_ORIGIN}/api`;

// In-memory cache & deduplication for GET requests and Jest fallback
let memoryToken: string | null = null;
let onUnauthorizedCallback: (() => void) | null = null;
let isOfflineOverride = false;
const inFlightGetRequests = new Map<string, Promise<any>>();

export function setApiOfflineState(offline: boolean): void {
  isOfflineOverride = offline;
}

export function getApiOfflineState(): boolean {
  return isOfflineOverride;
}

export function setUnauthorizedHandler(cb: (() => void) | null): void {
  onUnauthorizedCallback = cb;
}

export async function saveSecureToken(token: string): Promise<void> {
  memoryToken = token;
  try {
    await SecureStore.setItemAsync(TOKEN_KEY, token);
  } catch {
    // Jest / Web fallback handled via memoryToken
  }
}

export async function getSecureToken(): Promise<string | null> {
  if (memoryToken) return memoryToken;
  try {
    const val = await SecureStore.getItemAsync(TOKEN_KEY);
    memoryToken = val;
    return val;
  } catch {
    return memoryToken;
  }
}

export async function clearSecureSession(): Promise<void> {
  memoryToken = null;
  try {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    await SecureStore.deleteItemAsync(USER_KEY);
  } catch {
    // Safe fallback
  }
}

export async function saveSecureUserJson(userJson: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(USER_KEY, userJson);
  } catch {}
}

export async function getSecureUserJson(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(USER_KEY);
  } catch {
    return null;
  }
}

export async function setBiometricLockPreference(enabled: boolean): Promise<void> {
  try {
    await SecureStore.setItemAsync(BIOMETRIC_KEY, enabled ? '1' : '0');
  } catch {}
}

export async function getBiometricLockPreference(): Promise<boolean> {
  try {
    return (await SecureStore.getItemAsync(BIOMETRIC_KEY)) === '1';
  } catch {
    return false;
  }
}

export async function saveSecureSosToken(sosRef: string, token: string): Promise<void> {
  memorySosTokens.set(sosRef, token);
  try {
    await SecureStore.setItemAsync(`${SOS_TOKEN_KEY_PREFIX}${sosRef}`, token);
  } catch {}
}

export async function getSecureSosToken(sosRef: string): Promise<string | null> {
  const mem = memorySosTokens.get(sosRef);
  if (mem) return mem;
  try {
    const val = await SecureStore.getItemAsync(`${SOS_TOKEN_KEY_PREFIX}${sosRef}`);
    if (val) memorySosTokens.set(sosRef, val);
    return val;
  } catch {
    return null;
  }
}

export async function clearSecureSosToken(sosRef: string): Promise<void> {
  memorySosTokens.delete(sosRef);
  try {
    await SecureStore.deleteItemAsync(`${SOS_TOKEN_KEY_PREFIX}${sosRef}`);
  } catch {}
}

export class ApiClientError extends Error {
  status: number;
  code?: string;
  retryAfterSeconds?: number;
  constructor(message: string, status: number, code?: string, retryAfterSeconds?: number) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export function redactSensitiveError(msg: string): string {
  return String(msg || '')
    .replace(/Bearer\s+[A-Za-z0-9\-_.]+/gi, 'Bearer [REDACTED]')
    .replace(/(password|token|apiKey|secret)=([^\s&]+)/gi, '$1=[REDACTED]');
}

async function executeFetchOnce<T = any>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  body?: Record<string, unknown> | FormData,
  opts: { timeoutMs?: number; skipAuth?: boolean; headers?: Record<string, string> } = {}
): Promise<T> {
  if (isOfflineOverride) {
    throw new ApiClientError('Device is in manual or detected Offline Mode.', 0, 'OFFLINE_MODE');
  }

  const url = path.startsWith('http') ? path : `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(opts.headers || {}),
  };

  if (!opts.skipAuth) {
    const token = await getSecureToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let reqBody: BodyInit | undefined;
  if (body instanceof FormData) {
    reqBody = body;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    reqBody = JSON.stringify(body);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs || 25_000);

  try {
    const resp = await fetch(url, {
      method,
      headers,
      body: reqBody,
      signal: controller.signal,
    });
    clearTimeout(timer);

    const text = await resp.text();
    let parsed: any = null;
    try {
      parsed = text ? JSON.parse(text) : {};
    } catch {
      parsed = { success: resp.ok, message: text.slice(0, 180) };
    }

    if (!resp.ok) {
      if (resp.status === 401 && onUnauthorizedCallback && !path.includes('/auth/login')) {
        onUnauthorizedCallback();
      }
      if (resp.status === 503) {
        const retry = parseInt(resp.headers.get('retry-after') || String(parsed?.retryAfterSeconds || 30), 10);
        throw new ApiClientError(
          parsed?.message || 'Service temporarily unavailable due to database quota or upstream load. Please retry safely.',
          503,
          parsed?.code || 'DATABASE_QUOTA_EXCEEDED',
          retry
        );
      }
      if (resp.status === 429) {
        const retry = parseInt(resp.headers.get('retry-after') || String(parsed?.retryAfterSeconds || 60), 10);
        throw new ApiClientError(
          parsed?.message || `Rate limit reached (HTTP 429). Retry after ${retry}s.`,
          429,
          'RATE_LIMIT_EXCEEDED',
          retry
        );
      }
      if (resp.status === 403) {
        throw new ApiClientError(
          parsed?.message || 'Access Forbidden (HTTP 403): Missing role permission or patient ABHA consent.',
          403,
          'FORBIDDEN'
        );
      }
      throw new ApiClientError(
        redactSensitiveError(parsed?.message || `HTTP ${resp.status} error`),
        resp.status,
        parsed?.code
      );
    }

    return parsed as T;
  } catch (err: any) {
    clearTimeout(timer);
    if (err instanceof ApiClientError) throw err;
    if (err?.name === 'AbortError') {
      throw new ApiClientError('Request timed out while contacting Bharat HealthConnect server.', 408, 'TIMEOUT');
    }
    throw new ApiClientError(redactSensitiveError(err?.message || 'Network unavailable'), 0, 'NETWORK_ERROR');
  }
}

async function request<T = any>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  body?: Record<string, unknown> | FormData,
  opts: { timeoutMs?: number; skipAuth?: boolean; maxRetries?: number; headers?: Record<string, string> } = {}
): Promise<T> {
  if (method === 'GET') {
    const hdrSuffix = opts.headers ? JSON.stringify(opts.headers) : '';
    const dedupKey = `${opts.skipAuth ? 'pub' : 'auth'}:${path}:${hdrSuffix}`;
    const existing = inFlightGetRequests.get(dedupKey);
    if (existing) return existing;

    const maxRetries = opts.maxRetries ?? 1;
    const run = (async () => {
      let attempt = 0;
      while (true) {
        try {
          return await executeFetchOnce<T>(method, path, undefined, opts);
        } catch (err: any) {
          const transient = err instanceof ApiClientError && (err.status === 408 || err.status === 0);
          if (!transient || attempt >= maxRetries) throw err;
          attempt++;
          await new Promise((r) => setTimeout(r, 350 * attempt));
        }
      }
    })().finally(() => {
      inFlightGetRequests.delete(dedupKey);
    });

    inFlightGetRequests.set(dedupKey, run);
    return run;
  }

  // Never auto-retry non-GET clinical/dispensing/booking writes (prevents duplicate mutations)
  return executeFetchOnce<T>(method, path, body, opts);
}

export const mobileApi = {
  get: <T = any>(path: string, opts?: { timeoutMs?: number; skipAuth?: boolean; headers?: Record<string, string> }) =>
    request<T>('GET', path, undefined, opts),
  post: <T = any>(path: string, body?: any, opts?: { timeoutMs?: number; skipAuth?: boolean; headers?: Record<string, string> }) =>
    request<T>('POST', path, body, opts),
  put: <T = any>(path: string, body?: any, opts?: { timeoutMs?: number; skipAuth?: boolean; headers?: Record<string, string> }) =>
    request<T>('PUT', path, body, opts),
  patch: <T = any>(path: string, body?: any, opts?: { timeoutMs?: number; skipAuth?: boolean; headers?: Record<string, string> }) =>
    request<T>('PATCH', path, body, opts),
  del: <T = any>(path: string, opts?: { timeoutMs?: number; skipAuth?: boolean; headers?: Record<string, string> }) =>
    request<T>('DELETE', path, undefined, opts),
};

export async function downloadAuthenticatedPdf(apiPath: string, filename: string): Promise<string> {
  if (isOfflineOverride) {
    throw new ApiClientError('Cannot download PDF while offline.', 0, 'OFFLINE_MODE');
  }
  const token = await getSecureToken();
  if (!token) {
    throw new ApiClientError('Authentication required to download protected medical PDFs.', 401, 'UNAUTHORIZED');
  }
  const url = apiPath.startsWith('http') ? apiPath : `${API_BASE_URL}${apiPath.startsWith('/') ? apiPath : `/${apiPath}`}`;
  const dir = FileSystem.cacheDirectory || FileSystem.documentDirectory;
  if (!dir) {
    throw new ApiClientError('Local file cache unavailable.', 500, 'STORAGE_UNAVAILABLE');
  }
  const safeName = filename.replace(/[^A-Za-z0-9_.-]/g, '_');
  const targetUri = `${dir}${safeName}`;
  const res = await FileSystem.downloadAsync(url, targetUri, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/pdf' },
  });
  if (res.status !== 200) {
    await FileSystem.deleteAsync(targetUri, { idempotent: true }).catch(() => {});
    if (res.status === 403) {
      throw new ApiClientError('Access Forbidden (HTTP 403): You are not authorized to download this document.', 403, 'FORBIDDEN');
    }
    throw new ApiClientError(`PDF download failed (HTTP ${res.status}).`, res.status, 'PDF_DOWNLOAD_ERROR');
  }
  return res.uri;
}
