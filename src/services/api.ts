// Bharat HealthConnect Frontend API Client

const BASE_URL = import.meta.env.VITE_API_URL || '/api';

export interface ApiResponse<T = any> {
  success: boolean;
  status?: number;
  code?: string;
  retryable?: boolean;
  retryAfterSeconds?: number;
  message?: string;
  data?: T;
  [key: string]: any;
}

const getHeaders = (isFormData = false): HeadersInit => {
  const token = localStorage.getItem('bhc_auth_token');
  const headers: Record<string, string> = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (!isFormData) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
};

async function parseResponse<T>(res: Response): Promise<ApiResponse<T>> {
  const text = await res.text();
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === 'object') {
      return {
        ...parsed,
        status: res.status,
        retryable: parsed.retryable ?? res.status === 503,
      };
    }
    return parsed;
  } catch {
    const trimmed = text.trim();
    return {
      success: false,
      status: res.status,
      retryable: res.status === 503,
      message: trimmed
        ? `Server error (HTTP ${res.status}): ${trimmed.slice(0, 140)}`
        : `Server error (HTTP ${res.status})`,
    };
  }
}

const inFlightGets = new Map<string, Promise<ApiResponse<any>>>();

export const api = {
  get: async <T = any>(endpoint: string, extraHeaders?: Record<string, string>): Promise<ApiResponse<T>> => {
    const token = localStorage.getItem('bhc_auth_token') || '';
    const extraKey = extraHeaders ? JSON.stringify(extraHeaders) : '';
    const cacheKey = `${token.slice(-12)}:${endpoint}:${extraKey}`;
    const existing = inFlightGets.get(cacheKey);
    if (existing) {
      return existing as Promise<ApiResponse<T>>;
    }
    const reqPromise = (async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 25_000);
      try {
        const res = await fetch(`${BASE_URL}${endpoint}`, {
          method: 'GET',
          headers: { ...(getHeaders() as Record<string, string>), ...(extraHeaders || {}) },
          signal: controller.signal,
        });
        return await parseResponse<T>(res);
      } catch (error: any) {
        const isAbort = error?.name === 'AbortError';
        return {
          success: false,
          status: isAbort ? 504 : undefined,
          retryable: true,
          message: isAbort
            ? 'Request timed out while waiting for the healthcare API. Please retry.'
            : error?.message || 'Network request failed.',
        };
      } finally {
        clearTimeout(timer);
        inFlightGets.delete(cacheKey);
      }
    })();
    inFlightGets.set(cacheKey, reqPromise);
    return reqPromise;
  },

  post: async <T = any>(endpoint: string, body: any, extraHeaders?: Record<string, string>): Promise<ApiResponse<T>> => {
    try {
      const isFormData = body instanceof FormData;
      const res = await fetch(`${BASE_URL}${endpoint}`, {
        method: 'POST',
        headers: { ...(getHeaders(isFormData) as Record<string, string>), ...(extraHeaders || {}) },
        body: isFormData ? body : JSON.stringify(body),
      });
      return await parseResponse<T>(res);
    } catch (error: any) {
      return { success: false, message: error.message || 'Network request failed.' };
    }
  },

  put: async <T = any>(endpoint: string, body?: any): Promise<ApiResponse<T>> => {
    try {
      const isFormData = body instanceof FormData;
      const res = await fetch(`${BASE_URL}${endpoint}`, {
        method: 'PUT',
        headers: getHeaders(isFormData),
        body: isFormData ? body : body ? JSON.stringify(body) : undefined,
      });
      return await parseResponse<T>(res);
    } catch (error: any) {
      return { success: false, message: error.message || 'Network request failed.' };
    }
  },

  patch: async <T = any>(endpoint: string, body?: any): Promise<ApiResponse<T>> => {
    try {
      const isFormData = body instanceof FormData;
      const res = await fetch(`${BASE_URL}${endpoint}`, {
        method: 'PATCH',
        headers: getHeaders(isFormData),
        body: isFormData ? body : body ? JSON.stringify(body) : undefined,
      });
      return await parseResponse<T>(res);
    } catch (error: any) {
      return { success: false, message: error.message || 'Network request failed.' };
    }
  },

  delete: async <T = any>(endpoint: string): Promise<ApiResponse<T>> => {
    try {
      const res = await fetch(`${BASE_URL}${endpoint}`, {
        method: 'DELETE',
        headers: getHeaders(),
      });
      return await parseResponse<T>(res);
    } catch (error: any) {
      return { success: false, message: error.message || 'Network request failed.' };
    }
  },

  fetchBlob: async (
    endpoint: string
  ): Promise<{ success: boolean; blob?: Blob; contentType?: string; fileName?: string; status?: number; message?: string }> => {
    try {
      const res = await fetch(`${BASE_URL}${endpoint}`, {
        method: 'GET',
        headers: getHeaders(true),
      });
      if (!res.ok) {
        const parsed = await parseResponse(res);
        return { success: false, status: res.status, message: parsed.message || `HTTP ${res.status}` };
      }
      const blob = await res.blob();
      const disp = res.headers.get('content-disposition') || '';
      const fnMatch = disp.match(/filename="?([^"]+)"?/i);
      return {
        success: true,
        blob,
        contentType: res.headers.get('content-type') || blob.type || 'application/pdf',
        fileName: fnMatch?.[1] || undefined,
        status: res.status,
      };
    } catch (error: any) {
      return { success: false, message: error?.message || 'Failed to download binary record.' };
    }
  },
};
