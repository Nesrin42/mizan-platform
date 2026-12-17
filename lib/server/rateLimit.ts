export interface RateLimitPolicy {
  limit: number;
  windowMs: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export interface RateLimitStoreAdapter {
  consume: (key: string, policy: RateLimitPolicy) => Promise<RateLimitDecision> | RateLimitDecision;
}

/**
 * Kayar pencereli (sliding window) bellek içi hız sınırlayıcı.
 * İleride Redis / Upstash gibi dağıtık bir adaptör ile birebir değiştirilebilecek arayüzü uygular.
 */
class InMemorySlidingWindowLimiter implements RateLimitStoreAdapter {
  private readonly buckets = new Map<string, number[]>();

  public consume(key: string, policy: RateLimitPolicy): RateLimitDecision {
    const now = Date.now();
    const windowStart = now - policy.windowMs;
    const existing = this.buckets.get(key) ?? [];
    const active = existing.filter((ts) => ts > windowStart);

    if (active.length >= policy.limit) {
      const oldest = active[0] ?? now;
      const retryAfterMs = Math.max(1000, oldest + policy.windowMs - now);
      this.buckets.set(key, active);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
      };
    }

    active.push(now);
    this.buckets.set(key, active);

    // Bellek sızıntısını önlemek için periyodik temizlik
    if (this.buckets.size > 5000) {
      for (const [k, stamps] of this.buckets.entries()) {
        if (stamps.every((s) => s <= windowStart)) {
          this.buckets.delete(k);
        }
      }
    }

    return {
      allowed: true,
      remaining: Math.max(0, policy.limit - active.length),
      retryAfterSeconds: 0,
    };
  }
}

const defaultLimiter: RateLimitStoreAdapter = new InMemorySlidingWindowLimiter();

export function extractClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown-ip";
}

export async function checkApiRateLimit(
  req: Request,
  bucketPrefix: string,
  policy: RateLimitPolicy,
  limiter: RateLimitStoreAdapter = defaultLimiter
): Promise<RateLimitDecision> {
  const ip = extractClientIp(req);
  return limiter.consume(`${bucketPrefix}:${ip}`, policy);
}
