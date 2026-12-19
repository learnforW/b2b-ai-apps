const WINDOW_MS = 60 * 60 * 1000; // 1 hour
const MAX_REQUESTS_PER_WINDOW = 15;

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const ipStore = new Map<string, RateLimitEntry>();

function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

function pruneExpired(now: number) {
  if (ipStore.size < 250) return;
  for (const [key, entry] of ipStore.entries()) {
    if (entry.resetAt <= now) {
      ipStore.delete(key);
    }
  }
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
  limit: number;
}

export function checkRateLimit(request: Request): RateLimitResult {
  // Automatically bypassed in local development for smooth QA & recording
  if (process.env.NODE_ENV !== "production") {
    return {
      allowed: true,
      remaining: MAX_REQUESTS_PER_WINDOW,
      retryAfterSeconds: 0,
      limit: MAX_REQUESTS_PER_WINDOW,
    };
  }

  const now = Date.now();
  pruneExpired(now);

  const ip = getClientIp(request);
  const existing = ipStore.get(ip);

  if (!existing || existing.resetAt <= now) {
    ipStore.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return {
      allowed: true,
      remaining: MAX_REQUESTS_PER_WINDOW - 1,
      retryAfterSeconds: 0,
      limit: MAX_REQUESTS_PER_WINDOW,
    };
  }

  if (existing.count >= MAX_REQUESTS_PER_WINDOW) {
    const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
      limit: MAX_REQUESTS_PER_WINDOW,
    };
  }

  existing.count += 1;
  ipStore.set(ip, existing);
  return {
    allowed: true,
    remaining: Math.max(0, MAX_REQUESTS_PER_WINDOW - existing.count),
    retryAfterSeconds: 0,
    limit: MAX_REQUESTS_PER_WINDOW,
  };
}
