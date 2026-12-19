interface RateEntry {
  count: number;
  resetAt: number;
}

const WINDOW_MS = 60 * 60 * 1000; // 1 hour
const MAX_REQUESTS_PER_WINDOW = 20;

const globalStore = globalThis as unknown as {
  __ep04RateStore?: Map<string, RateEntry>;
};

const rateStore = globalStore.__ep04RateStore ?? new Map<string, RateEntry>();
if (!globalStore.__ep04RateStore) {
  globalStore.__ep04RateStore = rateStore;
}

function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export function checkRateLimit(request: Request): {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
  limit: number;
} {
  // Automatically bypass in local development so QA and OBS recording are unobstructed
  if (process.env.NODE_ENV !== "production") {
    return {
      allowed: true,
      remaining: MAX_REQUESTS_PER_WINDOW,
      retryAfterSeconds: 0,
      limit: MAX_REQUESTS_PER_WINDOW,
    };
  }

  const ip = getClientIp(request);
  const now = Date.now();
  const existing = rateStore.get(ip);

  if (!existing || existing.resetAt <= now) {
    rateStore.set(ip, { count: 1, resetAt: now + WINDOW_MS });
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
  return {
    allowed: true,
    remaining: Math.max(0, MAX_REQUESTS_PER_WINDOW - existing.count),
    retryAfterSeconds: 0,
    limit: MAX_REQUESTS_PER_WINDOW,
  };
}
