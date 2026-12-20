import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  createSessionToken,
  getAuthSecret,
  isPlatformAdminEmail,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "./auth";

describe("auth güvenlik kontrolleri", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("üretim ortamında eksik veya zayıf MIZAN_AUTH_SECRET için hata fırlatır", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("NEXT_PHASE", "");
    vi.stubEnv("MIZAN_AUTH_SECRET", "");
    expect(() => getAuthSecret()).toThrow();

    vi.stubEnv("MIZAN_AUTH_SECRET", "kisa-gizli-anahtar");
    expect(() => getAuthSecret()).toThrow();

    vi.stubEnv(
      "MIZAN_AUTH_SECRET",
      "replace-with-a-strong-32-char-random-secret"
    );
    expect(() => getAuthSecret()).toThrow();

    vi.stubEnv(
      "MIZAN_AUTH_SECRET",
      "a7f4e9c218d04b77935f12a08c4e6b1d2f9a3e5c7b0d1e2f"
    );
    expect(getAuthSecret()).toHaveLength(48);
  });

  it("oturum belirteci oluşturur, doğrular ve imzası bozulmuş belirteci reddeder", () => {
    vi.stubEnv(
      "MIZAN_AUTH_SECRET",
      "a7f4e9c218d04b77935f12a08c4e6b1d2f9a3e5c7b0d1e2f"
    );
    const token = createSessionToken({
      userId: "user-1",
      organizationId: "org-1",
      role: "COACH",
    });

    const payload = verifySessionToken(token);
    expect(payload?.userId).toBe("user-1");
    expect(payload?.organizationId).toBe("org-1");
    expect(payload?.role).toBe("COACH");

    expect(verifySessionToken(`${token}tampered`)).toBeNull();
  });

  it("platform yöneticisi izin listesini yalnızca tanımlı e-postalar için onaylar", () => {
    vi.stubEnv("PLATFORM_ADMIN_EMAILS", "");
    vi.stubEnv("DEMO_ADMIN_EMAILS", "");
    expect(isPlatformAdminEmail("admin@mizan.example.com")).toBe(false);

    vi.stubEnv("PLATFORM_ADMIN_EMAILS", "Admin@Mizan.tr, sec@mizan.tr");
    expect(isPlatformAdminEmail("admin@mizan.tr")).toBe(true);
    expect(isPlatformAdminEmail("other@mizan.tr")).toBe(false);
  });

  it("/api/auth/session isPlatformAdmin bayrağını döner ve /api/demo yalnızca platform yöneticisine 200 verir", async () => {
    const tempDir = mkdtempSync(path.join(os.tmpdir(), "mizan-demo-rbac-"));
    vi.stubEnv("MIZAN_DATA_DIR", tempDir);
    vi.stubEnv("MIZAN_FORCE_LOCAL_STORE", "1");
    vi.stubEnv(
      "MIZAN_AUTH_SECRET",
      "a7f4e9c218d04b77935f12a08c4e6b1d2f9a3e5c7b0d1e2f"
    );
    vi.stubEnv("ALLOW_DEMO_SEED", "true");
    vi.stubEnv("PLATFORM_ADMIN_EMAILS", "platform-admin@mizan.test");

    let activeCookie = "";
    vi.doMock("next/headers", () => ({
      cookies: async () => ({
        get: (name: string) =>
          name === SESSION_COOKIE_NAME && activeCookie
            ? { value: activeCookie }
            : undefined,
      }),
    }));
    vi.resetModules();

    try {
      const store = await import("./store");
      const auth = await import("./auth");
      const { GET: getSession } = await import(
        "../../app/api/auth/session/route"
      );
      const { GET: getDemo } = await import("../../app/api/demo/route");

      const regOrgAdmin = await store.registerOrganizationAndAdmin({
        organizationName: "Normal Kulüp",
        sector: "clubs",
        planTier: "club",
        adminName: "Kurum Yöneticisi",
        email: "kurum-admin@mizan.test",
        password: "StrongPassword123!",
      });
      expect(regOrgAdmin.ok).toBe(true);
      if (!regOrgAdmin.ok) return;

      const regPlatformAdmin = await store.registerOrganizationAndAdmin({
        organizationName: "Platform Kulübü",
        sector: "clubs",
        planTier: "enterprise",
        adminName: "Platform Yöneticisi",
        email: "platform-admin@mizan.test",
        password: "StrongPassword123!",
      });
      expect(regPlatformAdmin.ok).toBe(true);
      if (!regPlatformAdmin.ok) return;

      // 1. Oturumsuz /api/demo -> 401
      activeCookie = "";
      const unauthDemo = await getDemo();
      expect(unauthDemo.status).toBe(401);

      // 2. Kurum Yöneticisi -> isPlatformAdmin: false, /api/demo -> 403
      activeCookie = auth.createSessionToken({
        userId: regOrgAdmin.user.id,
        organizationId: regOrgAdmin.organization.id,
        role: "ORG_ADMIN",
      });
      const orgAdminSessionRes = await getSession();
      const orgAdminSessionJson = (await orgAdminSessionRes.json()) as {
        authenticated: boolean;
        isPlatformAdmin: boolean;
      };
      expect(orgAdminSessionJson.authenticated).toBe(true);
      expect(orgAdminSessionJson.isPlatformAdmin).toBe(false);

      const orgAdminDemoRes = await getDemo();
      expect(orgAdminDemoRes.status).toBe(403);

      // 3. Platform Yöneticisi -> isPlatformAdmin: true, /api/demo -> 200
      activeCookie = auth.createSessionToken({
        userId: regPlatformAdmin.user.id,
        organizationId: regPlatformAdmin.organization.id,
        role: "ORG_ADMIN",
      });
      const platSessionRes = await getSession();
      const platSessionJson = (await platSessionRes.json()) as {
        authenticated: boolean;
        isPlatformAdmin: boolean;
      };
      expect(platSessionJson.authenticated).toBe(true);
      expect(platSessionJson.isPlatformAdmin).toBe(true);

      const platDemoRes = await getDemo();
      expect(platDemoRes.status).toBe(200);
    } finally {
      vi.doUnmock("next/headers");
      vi.resetModules();
      rmSync(tempDir, { recursive: true, force: true });
    }
  }, 20000);
});
