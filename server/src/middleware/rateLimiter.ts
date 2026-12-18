import { Request, Response, NextFunction } from 'express';

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, RateLimitBucket>();

export interface SlidingWindowOptions {
  windowMs: number;
  maxRequests: number;
  prefix?: string;
  skipInTest?: boolean;
  message?: string;
}

// Cleanup stale entries periodically
setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of buckets.entries()) {
    if (now > bucket.resetAt) {
      buckets.delete(key);
    }
  }
}, 5 * 60 * 1000).unref();

export function resetRateLimitBuckets(prefix?: string) {
  if (!prefix) {
    buckets.clear();
    return;
  }
  for (const key of buckets.keys()) {
    if (key.startsWith(`${prefix}:`)) {
      buckets.delete(key);
    }
  }
}

function getClientKey(req: Request, prefix: string): string {
  const forwarded = req.headers['x-forwarded-for'];
  const ip = typeof forwarded === 'string'
    ? forwarded.split(',')[0].trim()
    : req.ip || req.socket.remoteAddress || 'unknown';
  return `${prefix}:${ip}`;
}

export function createSlidingWindowLimiter(opts: SlidingWindowOptions) {
  const { windowMs, maxRequests, prefix = 'api', skipInTest = true, message } = opts;
  return (req: Request, res: Response, next: NextFunction): void => {
    if (skipInTest && process.env.NODE_ENV === 'test') {
      next();
      return;
    }

    const now = Date.now();
    const key = getClientKey(req, prefix);
    let bucket = buckets.get(key);

    if (!bucket || now > bucket.resetAt) {
      bucket = { count: 1, resetAt: now + windowMs };
      buckets.set(key, bucket);
    } else {
      bucket.count++;
    }

    const remaining = Math.max(0, maxRequests - bucket.count);
    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(bucket.resetAt / 1000)));

    if (bucket.count > maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        success: false,
        code: 'RATE_LIMIT_EXCEEDED',
        message: message || 'Too many requests. Please slow down and try again shortly.',
        retryAfterSeconds: retryAfterSec
      });
      return;
    }

    next();
  };
}

export function createRateLimiter(opts: SlidingWindowOptions) {
  return createSlidingWindowLimiter(opts);
}

export const authRateLimiter = createSlidingWindowLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 60,
  prefix: 'auth',
  skipInTest: true
});

export const apiRateLimiter = createSlidingWindowLimiter({
  windowMs: 60 * 1000,
  maxRequests: 240,
  prefix: 'api',
  skipInTest: true
});
