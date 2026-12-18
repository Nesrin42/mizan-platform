import { afterEach, describe, expect, it, vi } from "vitest";
import {
  checkApiRateLimit,
  getRateLimitBackendMode,
  hashRateLimitIdentifier,
  InMemorySlidingWindowLimiter,
  UpstashRedisRateLimitAdapter,
} from "./rateLimit";

describe("rateLimit güvenlik testleri", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("IP ve hesap anahtarlarını ayrı kovalarda sınırlar", async () => {
    const limiter = new InMemorySlidingWindowLimiter();
    const req = new Request("https://example.com/api/auth/login", {
      headers: { "x-forwarded-for": "203.0.113.10" },
    });

    const emailHash = hashRateLimitIdentifier("User@Example.com");
    expect(emailHash).not.toContain("user@example.com");
    expect(emailHash).toHaveLength(16);

    const r1 = await checkApiRateLimit(
      req,
      "login_acct",
      { limit: 2, windowMs: 60_000 },
      limiter,
      emailHash
    );
    const r2 = await checkApiRateLimit(
      req,
      "login_acct",
      { limit: 2, windowMs: 60_000 },
      limiter,
      emailHash
    );
    const r3 = await checkApiRateLimit(
      req,
      "login_acct",
      { limit: 2, windowMs: 60_000 },
      limiter,
      emailHash
    );

    expect(r1.allowed).toBe(true);
    expect(r2.allowed).toBe(true);
    expect(r3.allowed).toBe(false);
    expect(r3.retryAfterSeconds).toBeGreaterThanOrEqual(1);
  });

  it("Upstash Redis yanıtını işler ve bağlantı hatasında bellek içi fallback moduna düşer", async () => {
    const fallback = new InMemorySlidingWindowLimiter();
    const mockOkFetch: typeof fetch = vi.fn(async () => {
      return new Response(JSON.stringify([{ result: [1, 4, 0] }]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const adapterOk = new UpstashRedisRateLimitAdapter({
      restUrl: "https://redis.upstash.example",
      restToken: "token",
      fallback,
      fetchImpl: mockOkFetch,
    });
    const okRes = await adapterOk.consume("auth_login:ip", {
      limit: 5,
      windowMs: 60_000,
    });
    expect(okRes).toEqual({ allowed: true, remaining: 4, retryAfterSeconds: 0 });

    const mockFailFetch: typeof fetch = vi.fn(async () => {
      throw new Error("network down");
    });
    const adapterFail = new UpstashRedisRateLimitAdapter({
      restUrl: "https://redis.upstash.example",
      restToken: "token",
      fallback,
      fetchImpl: mockFailFetch,
    });
    const fb1 = await adapterFail.consume("auth_login:ip", {
      limit: 1,
      windowMs: 60_000,
    });
    const fb2 = await adapterFail.consume("auth_login:ip", {
      limit: 1,
      windowMs: 60_000,
    });
    expect(fb1.allowed).toBe(true);
    expect(fb2.allowed).toBe(false);
  });

  it("Upstash ortam değişkenleri yoksa fallback modunu açıkça raporlar", () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
    expect(getRateLimitBackendMode()).toBe("in-memory-fallback");

    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.upstash.example");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "secret");
    expect(getRateLimitBackendMode()).toBe("upstash-redis");
  });
});
