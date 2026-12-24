// Lightweight in-memory per-IP production rate guard.
// Automatically bypassed in development so local QA and screen recording are unobstructed.

interface RateBucket {
  count: number;
  resetAt: number;
}

const WINDOW_MS = 60 * 60 * 1000; // 1 hour
const MAX_BATCHES_PER_HOUR = 80; // Supports up to 10 full 80-row runs (8x10) per hour per IP in production
const buckets = new Map<string, RateBucket>();

export function checkProductionRateLimit(ip: string): {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
} {
  if (process.env.NODE_ENV !== "production") {
    return { allowed: true, remaining: MAX_BATCHES_PER_HOUR, retryAfterSec: 0 };
  }

  const now = Date.now();
  const key = ip || "unknown";
  const existing = buckets.get(key);

  if (!existing || now >= existing.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return { allowed: true, remaining: MAX_BATCHES_PER_HOUR - 1, retryAfterSec: 0 };
  }

  if (existing.count >= MAX_BATCHES_PER_HOUR) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, MAX_BATCHES_PER_HOUR - existing.count),
    retryAfterSec: 0,
  };
}
