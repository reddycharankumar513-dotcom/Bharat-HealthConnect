import { z } from 'zod';
import crypto from 'crypto';

/**
 * Zod-validated backend environment configuration.
 * All private credentials remain strictly on the backend and are NEVER serialized in full.
 */
const EnvSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  VERCEL: z.string().optional(),
  APP_BASE_URL: z.string().optional(),
  CLIENT_URL: z.string().optional(),
  ALLOWED_ORIGINS: z.string().optional(),

  JWT_SECRET: z.string().min(16).optional(),
  JWT_EXPIRES_IN: z.string().default('7d'),

  DATABASE_PROVIDER: z.string().default('FIREBASE_FIRESTORE'),
  FIREBASE_PROJECT_ID: z.string().optional(),
  FIREBASE_CLIENT_EMAIL: z.string().optional(),
  FIREBASE_PRIVATE_KEY: z.string().optional(),
  FIREBASE_SERVICE_ACCOUNT_JSON: z.string().optional(),
  FIREBASE_DATABASE_ID: z.string().default('(default)'),
  FIREBASE_STORAGE_BUCKET: z.string().optional(),
  FIREBASE_AUTH_DOMAIN: z.string().optional(),
  FIRESTORE_EMULATOR_HOST: z.string().optional(),
  FIREBASE_AUTH_EMULATOR_HOST: z.string().optional(),

  // AI Providers (Private backend keys only)
  GEMINI_API_KEY: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
  GROQ_API_KEY: z.string().optional(),

  AI_PRIMARY_PROVIDER: z.enum(['gemini', 'openai', 'anthropic', 'groq']).default('gemini'),
  AI_FALLBACK_PROVIDERS: z.string().default('openai,anthropic,groq'),
  AI_GEMINI_MODEL: z.string().default('gemini-2.5-flash'),
  AI_OPENAI_MODEL: z.string().default(''),
  AI_ANTHROPIC_MODEL: z.string().default(''),
  AI_GROQ_MODEL: z.string().default(''),
  AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(10000),
  AI_MAX_RETRIES: z.coerce.number().int().min(0).max(4).default(1),
  AI_DAILY_TOKEN_BUDGET: z.coerce.number().int().positive().default(250000),
  AI_MONTHLY_TOKEN_BUDGET: z.coerce.number().int().positive().default(5000000),

  // Search Provider (Private backend key only)
  SEARCH_API_KEY: z.string().optional(),
  SEARCH_PROVIDER: z.enum(['auto', 'searchapi', 'serper', 'serpapi', 'tavily']).default('searchapi'),

  // Google Maps Server Key (Private backend Routes/Geocoding key)
  GOOGLE_MAPS_SERVER_API_KEY: z.string().optional(),
  GOOGLE_MAPS_API_KEY: z.string().optional(),

  // Optional Integrations
  MEDICAL_VISION_API_URL: z.string().optional(),
  MEDICAL_VISION_API_KEY: z.string().optional(),
  CLINICAL_VISION_MODEL_URL: z.string().optional(),
  PUSH_VAPID_PUBLIC_KEY: z.string().optional(),
  MSG91_AUTH_KEY: z.string().optional(),
  SMTP_HOST: z.string().optional(),
  ABDM_INTEROP_ENABLED: z.string().optional(),
  ABDM_CLIENT_ID: z.string().optional(),
  NHCX_API_KEY: z.string().optional(),
  OFFLINE_BILLING_ONLY: z.string().default('true'),
});

export type ValidatedEnv = z.infer<typeof EnvSchema>;

let cachedEnv: ValidatedEnv | null = null;
let validationIssues: string[] = [];

export function getEnvConfig(): ValidatedEnv {
  if (cachedEnv) return cachedEnv;
  const parsed = EnvSchema.safeParse(process.env);
  if (parsed.success) {
    cachedEnv = parsed.data;
    validationIssues = [];
    return cachedEnv;
  }
  validationIssues = parsed.error.issues.map((iss) => `${iss.path.join('.')}: ${iss.message}`);
  console.warn('[EnvValidation] Non-fatal schema fallback:', validationIssues);
  cachedEnv = EnvSchema.parse({});
  return cachedEnv;
}

export function refreshEnvConfig(): ValidatedEnv {
  cachedEnv = null;
  return getEnvConfig();
}

export function getEnvValidationStatus() {
  getEnvConfig();
  return {
    valid: validationIssues.length === 0,
    issues: validationIssues,
  };
}

export function maskSecret(secret?: string | null): string {
  if (!secret || !secret.trim()) return 'NOT_CONFIGURED';
  const trimmed = secret.trim();
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

export function getServerMapsApiKey(): string | undefined {
  return process.env.GOOGLE_MAPS_SERVER_API_KEY?.trim() || process.env.GOOGLE_MAPS_API_KEY?.trim() || undefined;
}

let ephemeralDevJwtSecret: string | null = null;

/**
 * Resolves JWT signing/verification secret without any hardcoded production fallback.
 * Production deployments fail fast when JWT_SECRET is missing; dev/test generates a per-process ephemeral key.
 */
export function getJwtSecret(): string {
  const configured = process.env.JWT_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  const isProd = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
  if (isProd) {
    throw new Error('JWT_SECRET environment variable (>= 16 chars) is required in production.');
  }
  if (!ephemeralDevJwtSecret) {
    ephemeralDevJwtSecret = crypto.randomBytes(32).toString('hex');
  }
  return ephemeralDevJwtSecret;
}
