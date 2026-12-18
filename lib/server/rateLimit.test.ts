import { afterEach, describe, expect, it, vi } from "vitest";
import { rateLimitErrorResponse } from "./http";
import {
  checkApiRateLimit,
  extractClientIp,
  getRateLimitBackendMode,
  hashRateLimitIdentifier,
  InMemorySlidingWindowLimiter,
  peekApiRateLimit,
  resetApiRateLimit,
  resolveRateLimitEnvScope,
  UpstashRedisRateLimitAdapter,
} from "./rateLimit";

describe("rateLimit güvenlik testleri", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("x-vercel-forwarded-for başlığına öncelik verir ve geçersiz IP girdisini reddeder", () => {
    const reqVercel = new Request("https://example.com/api/auth/login", {
      headers: {
        "x-forwarded-for": "1.2.3.4",
        "x-real-ip": "5.6.7.8",
        "x-vercel-forwarded-for": "198.51.100.42",
      },
    });
    expect(extractClientIp(reqVercel)).toBe("198.51.100.42");

    const reqSpoof = new Request("https://example.com/api/auth/login", {
      headers: {
        "x-forwarded-for": "invalid<script>, 203.0.113.7",
      },
    });
    expect(extractClientIp(reqSpoof)).toBe("203.0.113.7");

    const reqMalformed = new Request("https://example.com/api/auth/login", {
      headers: { "x-forwarded-for": "not-an-ip-value!!" },
    });
    expect(extractClientIp(reqMalformed)).toBe("unknown-ip");
  });

  it("IP+emailHash kovasını ayrı tutar ve başarılı girişte kovayı sıfırlar", async () => {
    const limiter = new InMemorySlidingWindowLimiter();
    const reqIp1 = new Request("https://example.com/api/auth/login", {
      headers: { "x-vercel-forwarded-for": "203.0.113.10" },
    });
    const reqIp2 = new Request("https://example.com/api/auth/login", {
      headers: { "x-vercel-forwarded-for": "203.0.113.99" },
    });

    const emailHash = hashRateLimitIdentifier("User@Example.com");
    expect(emailHash).not.toContain("user@example.com");
    expect(emailHash).toHaveLength(16);

    const keyIp1 = `${extractClientIp(reqIp1)}:${emailHash}`;
    const keyIp2 = `${extractClientIp(reqIp2)}:${emailHash}`;

    await checkApiRateLimit(
      reqIp1,
      "auth_login_ip_acct",
      { limit: 2, windowMs: 60_000 },
      limiter,
      keyIp1
    );
    await checkApiRateLimit(
      reqIp1,
      "auth_login_ip_acct",
      { limit: 2, windowMs: 60_000 },
      limiter,
      keyIp1
    );
    const blockedIp1 = await checkApiRateLimit(
      reqIp1,
      "auth_login_ip_acct",
      { limit: 2, windowMs: 60_000 },
      limiter,
      keyIp1
    );
    expect(blockedIp1.allowed).toBe(false);
    expect(blockedIp1.retryAfterSeconds).toBeGreaterThanOrEqual(1);

    // Farklı IP'deki meşru kullanıcı aynı hesap kovasında kilitlenmez
    const allowedIp2 = await checkApiRateLimit(
      reqIp2,
      "auth_login_ip_acct",
      { limit: 2, windowMs: 60_000 },
      limiter,
      keyIp2
    );
    expect(allowedIp2.allowed).toBe(true);

    // Başarılı giriş sonrasında IP1 kovası sıfırlanır
    await resetApiRateLimit(reqIp1, "auth_login_ip_acct", limiter, keyIp1);
    const afterReset = await checkApiRateLimit(
      reqIp1,
      "auth_login_ip_acct",
      { limit: 2, windowMs: 60_000 },
      limiter,
      keyIp1
    );
    expect(afterReset.allowed).toBe(true);
  });

  it("Upstash Redis yanıtını ve reset komutunu işler, hata durumunda fallback moduna düşer", async () => {
    const fallback = new InMemorySlidingWindowLimiter();
    const calls: string[] = [];
    const mockOkFetch: typeof fetch = vi.fn(async (_url, init) => {
      calls.push(String(init?.body || ""));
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
    await adapterOk.reset("auth_login:ip");
    expect(calls[1]).toContain("DEL");
    expect(calls[1]).toContain(
      `mizan:rl:${resolveRateLimitEnvScope()}:auth_login:ip`
    );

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
    expect(adapterFail.didFallbackOnLastCall()).toBe(true);
  });

  it("429 yanıtında standart Retry-After ve X-RateLimit-Remaining başlıklarını ekler", async () => {
    const res = rateLimitErrorResponse("Çok fazla istek", {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: 42,
    });

    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("42");
    expect(res.headers.get("X-RateLimit-Remaining")).toBe("0");

    const body = (await res.json()) as {
      error: string;
      retryAfterSeconds: number;
    };
    expect(body).toEqual({
      error: "Çok fazla istek",
      retryAfterSeconds: 42,
    });
  });

  it("Upstash ortam değişkenleri yoksa fallback modunu açıkça raporlar", () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
    expect(getRateLimitBackendMode()).toBe("in-memory-fallback");

    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.upstash.example");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "secret");
    expect(getRateLimitBackendMode()).toBe("upstash-redis");
  });

  it("Production ve Preview ortamlarını Redis anahtar ön ekiyle izole eder", async () => {
    const fallback = new InMemorySlidingWindowLimiter();
    const sentBodies: string[] = [];
    const mockFetch: typeof fetch = vi.fn(async (_url, init) => {
      sentBodies.push(String(init?.body || ""));
      return new Response(JSON.stringify([{ result: [1, 4, 0] }]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const adapter = new UpstashRedisRateLimitAdapter({
      restUrl: "https://redis.upstash.example",
      restToken: "token",
      fallback,
      fetchImpl: mockFetch,
    });

    vi.stubEnv("VERCEL_ENV", "production");
    expect(resolveRateLimitEnvScope()).toBe("production");
    await adapter.consume("auth_login:ip", { limit: 5, windowMs: 60_000 });

    vi.stubEnv("VERCEL_ENV", "preview");
    expect(resolveRateLimitEnvScope()).toBe("preview");
    await adapter.consume("auth_login:ip", { limit: 5, windowMs: 60_000 });

    expect(sentBodies[0]).toContain("mizan:rl:production:auth_login:ip");
    expect(sentBodies[1]).toContain("mizan:rl:preview:auth_login:ip");
  });

  it("peekApiRateLimit sayacı artırmadan mevcut küresel sınırı denetler", async () => {
    const limiter = new InMemorySlidingWindowLimiter();
    const req = new Request("https://example.com/api/auth/login");

    // 2 kez peek çağrısı yapıldığında kota tüketilmemeli
    const p1 = await peekApiRateLimit(
      req,
      "auth_login_acct_global",
      { limit: 2, windowMs: 60_000 },
      limiter,
      "hash1"
    );
    const p2 = await peekApiRateLimit(
      req,
      "auth_login_acct_global",
      { limit: 2, windowMs: 60_000 },
      limiter,
      "hash1"
    );
    expect(p1).toEqual({ allowed: true, remaining: 2, retryAfterSeconds: 0 });
    expect(p2).toEqual({ allowed: true, remaining: 2, retryAfterSeconds: 0 });

    // 2 başarısız deneme sonrası peek limit aşımını yakalamalı
    await checkApiRateLimit(
      req,
      "auth_login_acct_global",
      { limit: 2, windowMs: 60_000 },
      limiter,
      "hash1"
    );
    await checkApiRateLimit(
      req,
      "auth_login_acct_global",
      { limit: 2, windowMs: 60_000 },
      limiter,
      "hash1"
    );
    const pBlocked = await peekApiRateLimit(
      req,
      "auth_login_acct_global",
      { limit: 2, windowMs: 60_000 },
      limiter,
      "hash1"
    );
    expect(pBlocked.allowed).toBe(false);
    expect(pBlocked.retryAfterSeconds).toBeGreaterThanOrEqual(1);
  });
});
