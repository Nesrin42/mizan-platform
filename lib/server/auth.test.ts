import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createSessionToken,
  getAuthSecret,
  isPlatformAdminEmail,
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
});
