import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getMailerConfigStatus,
  sendOrganizationInviteEmail,
} from "./mailer";

describe("kurumsal davet e-posta servisi", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("e-posta servisi yapılandırılmadığında not_configured döner ve başarılı davranmaz", async () => {
    vi.stubEnv("MAIL_FROM", "");
    vi.stubEnv("SMTP_FROM", "");
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("SMTP_HOST", "");

    expect(getMailerConfigStatus().configured).toBe(false);

    const res = await sendOrganizationInviteEmail({
      toEmail: "kisi@kurum.com",
      recipientName: "Ayşe Yılmaz",
      organizationName: "Anadolu Kulübü",
      roleLabel: "Antrenör",
      invitedByName: "Selin Demir",
      inviteToken: "secret-invite-token-value",
    });

    expect(res.status).toBe("not_configured");
  });

  it("Resend API üzerinden daveti gönderir ve başarısız yanıtta hata döner", async () => {
    vi.stubEnv("MAIL_FROM", "MİZAN <noreply@mizan.example.com>");
    vi.stubEnv("RESEND_API_KEY", "re_test_key");

    const okFetch = vi.fn(async () => {
      return new Response(JSON.stringify({ id: "email_123" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", okFetch);

    const okRes = await sendOrganizationInviteEmail({
      toEmail: "kisi@kurum.com",
      recipientName: "Ayşe Yılmaz",
      organizationName: "Anadolu Kulübü",
      roleLabel: "Antrenör",
      invitedByName: "Selin Demir",
      inviteToken: "secret-invite-token-value",
    });
    expect(okRes).toEqual({ status: "sent", provider: "resend" });
    expect(okFetch).toHaveBeenCalledTimes(1);

    const failFetch = vi.fn(async () => {
      return new Response(JSON.stringify({ message: "bad domain" }), {
        status: 422,
      });
    });
    vi.stubGlobal("fetch", failFetch);

    const failRes = await sendOrganizationInviteEmail({
      toEmail: "kisi@kurum.com",
      recipientName: "Ayşe Yılmaz",
      organizationName: "Anadolu Kulübü",
      roleLabel: "Antrenör",
      invitedByName: "Selin Demir",
      inviteToken: "secret-invite-token-value",
    });
    expect(failRes.status).toBe("failed");
    if (failRes.status === "failed") {
      expect(failRes.error).not.toContain("secret-invite-token-value");
      expect(failRes.error).not.toContain("re_test_key");
    }
  });
});
