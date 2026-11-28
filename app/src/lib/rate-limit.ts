/**
 * Lightweight in-memory sliding-window rate limiter for Devnet API endpoints.
 */

interface RateLimitEntry {
  lastHitMs: number;
}

const buckets = new Map<string, RateLimitEntry>();
const MAX_BUCKETS = 5_000;

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

export function checkRateLimit(
  namespace: string,
  keys: string[],
  windowMs: number
): { allowed: true } | { allowed: false; retryAfterSec: number } {
  const now = Date.now();

  if (buckets.size > MAX_BUCKETS) {
    for (const [k, entry] of buckets) {
      if (now - entry.lastHitMs > windowMs * 4) {
        buckets.delete(k);
      }
    }
  }

  let maxRemainingMs = 0;
  for (const rawKey of keys) {
    const key = `${namespace}:${rawKey}`;
    const existing = buckets.get(key);
    if (existing) {
      const elapsed = now - existing.lastHitMs;
      if (elapsed < windowMs) {
        maxRemainingMs = Math.max(maxRemainingMs, windowMs - elapsed);
      }
    }
  }

  if (maxRemainingMs > 0) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil(maxRemainingMs / 1000)),
    };
  }

  for (const rawKey of keys) {
    buckets.set(`${namespace}:${rawKey}`, { lastHitMs: now });
  }

  return { allowed: true };
}
