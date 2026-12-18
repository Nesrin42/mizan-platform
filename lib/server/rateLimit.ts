import { createHash } from "crypto";
import { isStrictProductionRuntime } from "./auth";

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
  consume: (
    key: string,
    policy: RateLimitPolicy
  ) => Promise<RateLimitDecision> | RateLimitDecision;
  peek?: (
    key: string,
    policy: RateLimitPolicy
  ) => Promise<RateLimitDecision> | RateLimitDecision;
  reset?: (key: string) => Promise<void> | void;
}

export function resolveRateLimitEnvScope(): string {
  const raw =
    process.env.VERCEL_ENV?.trim() ||
    process.env.NODE_ENV?.trim() ||
    "local";
  const cleaned = raw.toLowerCase().replace(/[^a-z0-9_-]/g, "");
  return cleaned || "local";
}

const SLIDING_WINDOW_LUA = `
local key = KEYS[1]
local window_start = tonumber(ARGV[1])
local now_ms = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local window_ms = tonumber(ARGV[4])
local member = ARGV[5]

redis.call('ZREMRANGEBYSCORE', key, '-inf', window_start)
local count = redis.call('ZCARD', key)
if count >= limit then
  local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
  local oldest_ts = now_ms
  if oldest[2] then
    oldest_ts = tonumber(oldest[2])
  end
  local retry_ms = math.max(1000, (oldest_ts + window_ms) - now_ms)
  return {0, 0, retry_ms}
end

redis.call('ZADD', key, now_ms, member)
redis.call('PEXPIRE', key, window_ms)
return {1, math.max(0, limit - (count + 1)), 0}
`.trim();

const SLIDING_WINDOW_PEEK_LUA = `
local key = KEYS[1]
local window_start = tonumber(ARGV[1])
local now_ms = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local window_ms = tonumber(ARGV[4])

redis.call('ZREMRANGEBYSCORE', key, '-inf', window_start)
local count = redis.call('ZCARD', key)
if count >= limit then
  local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
  local oldest_ts = now_ms
  if oldest[2] then
    oldest_ts = tonumber(oldest[2])
  end
  local retry_ms = math.max(1000, (oldest_ts + window_ms) - now_ms)
  return {0, 0, retry_ms}
end

return {1, math.max(0, limit - count), 0}
`.trim();

/**
 * Tekil süreç içi kayar pencereli (sliding window) hız sınırlayıcı.
 * Yerel geliştirme ve Upstash Redis ortam değişkenleri tanımlı olmadığında
 * güvenli yedek (fallback) katmanı olarak çalışır.
 */
export class InMemorySlidingWindowLimiter implements RateLimitStoreAdapter {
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

  public peek(key: string, policy: RateLimitPolicy): RateLimitDecision {
    const now = Date.now();
    const windowStart = now - policy.windowMs;
    const existing = this.buckets.get(key) ?? [];
    const active = existing.filter((ts) => ts > windowStart);

    if (active.length >= policy.limit) {
      const oldest = active[0] ?? now;
      const retryAfterMs = Math.max(1000, oldest + policy.windowMs - now);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
      };
    }

    return {
      allowed: true,
      remaining: Math.max(0, policy.limit - active.length),
      retryAfterSeconds: 0,
    };
  }

  public reset(key: string): void {
    this.buckets.delete(key);
  }
}

let warnedMissingRedis = false;
let warnedRedisFallback = false;

/**
 * Serverless ortamlarda çoklu örnekler arasında tutarlı rate limit sağlayan
 * Upstash Redis REST API (atomik Lua sliding window) adaptörü.
 * Bağlantı/zaman aşımı hatasında bellek içi fallback adaptörüne düşer.
 */
export class UpstashRedisRateLimitAdapter implements RateLimitStoreAdapter {
  private readonly restUrl: string;
  private readonly restToken: string;
  private readonly fallback: RateLimitStoreAdapter;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;
  private lastCallUsedFallback = false;

  constructor(options: {
    restUrl: string;
    restToken: string;
    fallback?: RateLimitStoreAdapter;
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
  }) {
    this.restUrl = options.restUrl.replace(/\/+$/, "");
    this.restToken = options.restToken;
    this.fallback = options.fallback ?? new InMemorySlidingWindowLimiter();
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.timeoutMs = options.timeoutMs ?? 1500;
  }

  public didFallbackOnLastCall(): boolean {
    return this.lastCallUsedFallback;
  }

  private buildNamespacedKey(key: string): string {
    return `mizan:rl:${resolveRateLimitEnvScope()}:${key}`;
  }

  private async runLuaDecision(
    script: string,
    key: string,
    policy: RateLimitPolicy,
    args: string[],
    fallbackFn: () => Promise<RateLimitDecision> | RateLimitDecision
  ): Promise<RateLimitDecision> {
    this.lastCallUsedFallback = false;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const res = await this.fetchImpl(`${this.restUrl}/pipeline`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.restToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([
          ["EVAL", script, "1", this.buildNamespacedKey(key), ...args],
        ]),
        signal: controller.signal,
        cache: "no-store",
      });

      if (!res.ok) {
        throw new Error(`Upstash HTTP ${res.status}`);
      }

      const payload = (await res.json()) as Array<{
        result?: unknown;
        error?: string;
      }>;
      const first = Array.isArray(payload) ? payload[0] : undefined;
      if (!first || first.error || !Array.isArray(first.result)) {
        throw new Error(first?.error || "Geçersiz Upstash yanıtı");
      }

      const [allowedFlag, remainingRaw, retryMsRaw] = first.result;
      const allowed = Number(allowedFlag) === 1;
      const remaining = Math.max(0, Number(remainingRaw) || 0);
      const retryAfterSeconds = allowed
        ? 0
        : Math.max(1, Math.ceil((Number(retryMsRaw) || policy.windowMs) / 1000));

      return { allowed, remaining, retryAfterSeconds };
    } catch {
      this.lastCallUsedFallback = true;
      if (!warnedRedisFallback) {
        warnedRedisFallback = true;
        console.warn(
          "[MİZAN RateLimit] Dağıtık Redis erişilemedi; güvenli bellek içi yedek moda düşüldü."
        );
      }
      return fallbackFn();
    } finally {
      clearTimeout(timer);
    }
  }

  public async consume(
    key: string,
    policy: RateLimitPolicy
  ): Promise<RateLimitDecision> {
    const now = Date.now();
    const windowStart = now - policy.windowMs;
    const member = `${now}-${Math.random().toString(36).slice(2, 10)}`;

    return this.runLuaDecision(
      SLIDING_WINDOW_LUA,
      key,
      policy,
      [String(windowStart), String(now), String(policy.limit), String(policy.windowMs), member],
      () => this.fallback.consume(key, policy)
    );
  }

  public async peek(
    key: string,
    policy: RateLimitPolicy
  ): Promise<RateLimitDecision> {
    const now = Date.now();
    const windowStart = now - policy.windowMs;

    return this.runLuaDecision(
      SLIDING_WINDOW_PEEK_LUA,
      key,
      policy,
      [String(windowStart), String(now), String(policy.limit), String(policy.windowMs)],
      () =>
        this.fallback.peek
          ? this.fallback.peek(key, policy)
          : { allowed: true, remaining: policy.limit, retryAfterSeconds: 0 }
    );
  }

  public async reset(key: string): Promise<void> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      await this.fetchImpl(`${this.restUrl}/pipeline`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.restToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([["DEL", this.buildNamespacedKey(key)]]),
        signal: controller.signal,
        cache: "no-store",
      });
    } catch {
      // Silme hatasında fallback kovası yine temizlenir
    } finally {
      clearTimeout(timer);
      await this.fallback.reset?.(key);
    }
  }
}

const memoryFallbackLimiter = new InMemorySlidingWindowLimiter();
let cachedUpstashKey: string | null = null;
let cachedUpstashAdapter: UpstashRedisRateLimitAdapter | null = null;

export function getRateLimitBackendMode(): "upstash-redis" | "in-memory-fallback" {
  return process.env.UPSTASH_REDIS_REST_URL?.trim() &&
    process.env.UPSTASH_REDIS_REST_TOKEN?.trim()
    ? "upstash-redis"
    : "in-memory-fallback";
}

function resolveDefaultLimiter(): RateLimitStoreAdapter {
  const restUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const restToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (restUrl && restToken) {
    const cacheKey = `${restUrl}:${restToken.length}`;
    if (!cachedUpstashAdapter || cachedUpstashKey !== cacheKey) {
      cachedUpstashKey = cacheKey;
      cachedUpstashAdapter = new UpstashRedisRateLimitAdapter({
        restUrl,
        restToken,
        fallback: memoryFallbackLimiter,
      });
    }
    return cachedUpstashAdapter;
  }

  if (isStrictProductionRuntime() && !warnedMissingRedis) {
    warnedMissingRedis = true;
    console.warn(
      "[MİZAN RateLimit] UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN tanımlı değil; tekil örnek içi bellek fallback kullanılıyor (serverless ortamlarda örnekler arasında paylaşılmaz)."
    );
  }
  return memoryFallbackLimiter;
}

function sanitizeIpCandidate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const candidate = raw.trim();
  if (!candidate || candidate.length > 64) return null;
  return /^[0-9a-fA-F:.]+$/.test(candidate) ? candidate : null;
}

export function extractClientIp(req: Request): string {
  // Vercel Edge tarafından doğrulanan istemci IP başlığına öncelik ver
  const vercelIp = sanitizeIpCandidate(
    req.headers.get("x-vercel-forwarded-for")?.split(",")[0]
  );
  if (vercelIp) return vercelIp;

  const cfIp = sanitizeIpCandidate(req.headers.get("cf-connecting-ip"));
  if (cfIp) return cfIp;

  const realIp = sanitizeIpCandidate(req.headers.get("x-real-ip"));
  if (realIp) return realIp;

  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded.split(",");
    for (const part of parts) {
      const cleaned = sanitizeIpCandidate(part);
      if (cleaned) return cleaned;
    }
  }
  return "unknown-ip";
}

export function hashRateLimitIdentifier(raw: string): string {
  return createHash("sha256")
    .update(raw.trim().toLowerCase())
    .digest("hex")
    .slice(0, 16);
}

export async function checkApiRateLimit(
  req: Request,
  bucketPrefix: string,
  policy: RateLimitPolicy,
  limiter: RateLimitStoreAdapter = resolveDefaultLimiter(),
  customIdentifier?: string
): Promise<RateLimitDecision> {
  const id = customIdentifier ?? extractClientIp(req);
  return limiter.consume(`${bucketPrefix}:${id}`, policy);
}

export async function peekApiRateLimit(
  req: Request,
  bucketPrefix: string,
  policy: RateLimitPolicy,
  limiter: RateLimitStoreAdapter = resolveDefaultLimiter(),
  customIdentifier?: string
): Promise<RateLimitDecision> {
  const id = customIdentifier ?? extractClientIp(req);
  if (!limiter.peek) {
    return { allowed: true, remaining: policy.limit, retryAfterSeconds: 0 };
  }
  return limiter.peek(`${bucketPrefix}:${id}`, policy);
}

export async function resetApiRateLimit(
  req: Request,
  bucketPrefix: string,
  limiter: RateLimitStoreAdapter = resolveDefaultLimiter(),
  customIdentifier?: string
): Promise<void> {
  const id = customIdentifier ?? extractClientIp(req);
  await limiter.reset?.(`${bucketPrefix}:${id}`);
}
