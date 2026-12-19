import { mkdtempSync, rmSync } from "fs";
import os from "os";
import path from "path";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  createOpaquePasswordResetToken,
  hashPasswordResetToken,
} from "./auth";

describe("şifre sıfırlama belirteci, tek kullanımlık akış ve rate-limit", () => {
  let testTmpDir = "";
  let forgotPasswordPost: typeof import("@/app/api/auth/forgot-password/route").POST;
  let resetPasswordPost: typeof import("@/app/api/auth/reset-password/route").POST;
  let authenticateWithPassword: typeof import("./localRepository").authenticateWithPassword;
  let createPasswordResetRequest: typeof import("./localRepository").createPasswordResetRequest;
  let registerOrganizationAndAdmin: typeof import("./localRepository").registerOrganizationAndAdmin;

  beforeAll(async () => {
    testTmpDir = mkdtempSync(path.join(os.tmpdir(), "mizan-pwreset-"));
    process.env.MIZAN_DATA_DIR = testTmpDir;
    process.env.MIZAN_FORCE_LOCAL_STORE = "1";
    process.env.DATABASE_URL = "";

    const forgotMod = await import("@/app/api/auth/forgot-password/route");
    const resetMod = await import("@/app/api/auth/reset-password/route");
    const localRepo = await import("./localRepository");

    forgotPasswordPost = forgotMod.POST;
    resetPasswordPost = resetMod.POST;
    authenticateWithPassword = localRepo.authenticateWithPassword;
    createPasswordResetRequest = localRepo.createPasswordResetRequest;
    registerOrganizationAndAdmin = localRepo.registerOrganizationAndAdmin;
  }, 30_000);

  afterEach(() => {
    vi.unstubAllEnvs();
    process.env.MIZAN_DATA_DIR = testTmpDir;
    process.env.MIZAN_FORCE_LOCAL_STORE = "1";
    process.env.DATABASE_URL = "";
  });

  afterAll(() => {
    if (testTmpDir) {
      rmSync(testTmpDir, { recursive: true, force: true });
    }
  });

  it("opak şifre sıfırlama belirteci ve deterministik SHA-256 özeti üretir", () => {
    const first = createOpaquePasswordResetToken();
    const second = createOpaquePasswordResetToken();

    expect(first.rawToken.length).toBeGreaterThanOrEqual(32);
    expect(first.rawToken).not.toBe(second.rawToken);
    expect(first.tokenHash).toBe(hashPasswordResetToken(first.rawToken));
    expect(first.tokenHash).not.toBe(first.rawToken);
    expect(first.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it("forgot-password kayıtlı olmayan e-postada kullanıcı sızdırmaz ve rate-limit 429 uygular", async () => {
    vi.stubEnv("MIZAN_FORCE_LOCAL_STORE", "1");
    vi.stubEnv("DATABASE_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
    vi.stubEnv("VERCEL_ENV", "");

    const ip = "203.0.113.55";
    const reqInit = (mail: string) =>
      new Request("https://mizan.test/api/auth/forgot-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-real-ip": ip,
        },
        body: JSON.stringify({ email: mail }),
      });

    // Kayıtlı olmayan e-posta için genel 200 OK yanıtı
    const res1 = await forgotPasswordPost(reqInit("bilinmeyen@ornek.com"));
    expect(res1.status).toBe(200);
    const json1 = (await res1.json()) as { ok: boolean; message: string };
    expect(json1.ok).toBe(true);

    // Aynı e-posta için hesap kotası (5/15dk) aşılınca 429 döndürmeli
    for (let i = 0; i < 4; i++) {
      const r = await forgotPasswordPost(reqInit("kota-test@ornek.com"));
      expect(r.status).toBe(200);
    }
    const r5 = await forgotPasswordPost(reqInit("kota-test@ornek.com"));
    expect(r5.status).toBe(200);
    const r6Blocked = await forgotPasswordPost(reqInit("kota-test@ornek.com"));
    expect(r6Blocked.status).toBe(429);
    expect(r6Blocked.headers.get("Retry-After")).toBeTruthy();
  });

  it("reset-password belirteci doğrular, şifreyi günceller ve ikinci kullanımı reddeder", async () => {
    vi.stubEnv("MIZAN_FORCE_LOCAL_STORE", "1");
    vi.stubEnv("DATABASE_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
    vi.stubEnv("VERCEL_ENV", "");

    const email = `mert-${Date.now()}@reset-akademi.test`;
    const reg = await registerOrganizationAndAdmin({
      organizationName: "Test Reset Akademi",
      sector: "clubs",
      planTier: "club",
      adminName: "Mert Kılıç",
      email,
      password: "OldPassword123!",
    });
    expect(reg.ok).toBe(true);

    const reqOut = await createPasswordResetRequest(email);
    expect(reqOut.issued).toBe(true);
    if (!reqOut.issued) return;

    // Geçersiz token reddedilir
    const invalidRes = await resetPasswordPost(
      new Request("https://mizan.test/api/auth/reset-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-real-ip": "203.0.113.77",
        },
        body: JSON.stringify({
          token: "gecersiz-sahte-token-1234567890",
          password: "NewPassword123!",
        }),
      })
    );
    expect(invalidRes.status).toBe(400);

    // Geçerli token şifreyi günceller
    const okRes = await resetPasswordPost(
      new Request("https://mizan.test/api/auth/reset-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-real-ip": "203.0.113.77",
        },
        body: JSON.stringify({
          token: reqOut.rawToken,
          password: "NewPassword456!",
        }),
      })
    );
    expect(okRes.status).toBe(200);

    // Yeni şifre ile giriş başarılı, eski şifre geçersiz
    const newAuth = await authenticateWithPassword(email, "NewPassword456!");
    const oldAuth = await authenticateWithPassword(email, "OldPassword123!");
    expect(newAuth?.user.email).toBe(email);
    expect(oldAuth).toBeNull();

    // Aynı token ikinci kez tek kullanımlık kuralı gereği reddedilir
    const replayRes = await resetPasswordPost(
      new Request("https://mizan.test/api/auth/reset-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-real-ip": "203.0.113.78",
        },
        body: JSON.stringify({
          token: reqOut.rawToken,
          password: "ThirdPassword789!",
        }),
      })
    );
    expect(replayRes.status).toBe(400);
  });
});
