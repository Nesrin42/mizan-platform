import nodemailer from "nodemailer";
import { getSiteUrl } from "@/lib/siteConfig";

export type InviteMailProvider = "smtp" | "resend";

export type InviteMailResult =
  | { status: "sent"; provider: InviteMailProvider }
  | { status: "not_configured"; provider: null; error: string }
  | { status: "failed"; provider: InviteMailProvider; error: string };

export interface MailerConfigStatus {
  configured: boolean;
  provider: InviteMailProvider | null;
  reason?: string;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function getMailerConfigStatus(): MailerConfigStatus {
  const from = process.env.MAIL_FROM?.trim() || process.env.SMTP_FROM?.trim();
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const smtpHost = process.env.SMTP_HOST?.trim();

  if (resendKey && from) {
    return { configured: true, provider: "resend" };
  }
  if (smtpHost && from) {
    return { configured: true, provider: "smtp" };
  }
  if ((resendKey || smtpHost) && !from) {
    return {
      configured: false,
      provider: null,
      reason:
        "E-posta gönderici adresi (MAIL_FROM) tanımlanmadığı için davet e-postası gönderilemiyor.",
    };
  }
  return {
    configured: false,
    provider: null,
    reason:
      "E-posta servisi (SMTP_HOST veya RESEND_API_KEY ile MAIL_FROM) yapılandırılmadığı için kurumsal davet e-postası gönderilemiyor.",
  };
}

export async function sendOrganizationInviteEmail(input: {
  toEmail: string;
  recipientName: string;
  organizationName: string;
  roleLabel: string;
  invitedByName: string;
  inviteToken: string;
}): Promise<InviteMailResult> {
  const cfg = getMailerConfigStatus();
  if (!cfg.configured || !cfg.provider) {
    return {
      status: "not_configured",
      provider: null,
      error:
        cfg.reason ||
        "E-posta servisi yapılandırılmadığı için davet e-postası gönderilemedi.",
    };
  }

  const from = (
    process.env.MAIL_FROM?.trim() ||
    process.env.SMTP_FROM?.trim() ||
    ""
  ).trim();
  const inviteUrl = new URL(
    `/giris?invite=${encodeURIComponent(input.inviteToken)}`,
    getSiteUrl()
  ).toString();

  const subject = `${input.organizationName} • MİZAN Kurumsal Daveti`;
  const textBody = [
    `Merhaba ${input.recipientName},`,
    "",
    `${input.invitedByName}, sizi ${input.organizationName} çalışma alanına "${input.roleLabel}" rolüyle davet etti.`,
    "",
    "Şifrenizi belirleyip hesabınızı etkinleştirmek için aşağıdaki tek kullanımlık bağlantıyı kullanabilirsiniz (72 saat geçerlidir):",
    inviteUrl,
    "",
    "Bu daveti beklemiyorsanız bu e-postayı dikkate almayın.",
  ].join("\n");

  const htmlBody = `
    <div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0f172a;line-height:1.55;">
      <h2 style="margin:0 0 12px;font-size:18px;color:#1d4ed8;">MİZAN Kurumsal Çalışma Alanı Daveti</h2>
      <p style="margin:0 0 12px;">Merhaba <strong>${escapeHtml(input.recipientName)}</strong>,</p>
      <p style="margin:0 0 16px;">
        <strong>${escapeHtml(input.invitedByName)}</strong>, sizi <strong>${escapeHtml(input.organizationName)}</strong>
        çalışma alanına <strong>${escapeHtml(input.roleLabel)}</strong> rolüyle davet etti.
      </p>
      <p style="margin:0 0 20px;">
        <a href="${escapeHtml(inviteUrl)}" style="display:inline-block;background:#1d4ed8;color:#ffffff;text-decoration:none;font-weight:600;padding:11px 18px;border-radius:6px;">
          Şifremi Belirle ve Katıl
        </a>
      </p>
      <p style="margin:0 0 8px;font-size:12px;color:#475569;">
        Bu bağlantı tek kullanımlıktır ve 72 saat boyunca geçerlidir.
      </p>
      <p style="margin:0;font-size:12px;color:#64748b;">
        Bu daveti siz talep etmediyseniz bu e-postayı güvenle yok sayabilirsiniz.
      </p>
    </div>
  `.trim();

  if (cfg.provider === "resend") {
    const apiKey = process.env.RESEND_API_KEY?.trim() || "";
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: [input.toEmail],
          subject,
          html: htmlBody,
          text: textBody,
        }),
        signal: controller.signal,
        cache: "no-store",
      });
      if (!res.ok) {
        return {
          status: "failed",
          provider: "resend",
          error:
            "Davet e-postası gönderimi e-posta sağlayıcısı tarafından reddedildi. Sağlayıcı ayarlarını ve gönderici alan adını kontrol edin.",
        };
      }
      return { status: "sent", provider: "resend" };
    } catch {
      return {
        status: "failed",
        provider: "resend",
        error:
          "E-posta sağlayıcısına bağlanılamadı. Lütfen ağ bağlantısını ve RESEND_API_KEY yapılandırmasını kontrol edin.",
      };
    } finally {
      clearTimeout(timer);
    }
  }

  // SMTP (nodemailer)
  try {
    const host = process.env.SMTP_HOST?.trim() || "";
    const port = Number(process.env.SMTP_PORT || "587");
    const secure =
      process.env.SMTP_SECURE === "true" ||
      (!process.env.SMTP_SECURE && port === 465);
    const user = process.env.SMTP_USER?.trim();
    const pass = process.env.SMTP_PASS;

    const transporter = nodemailer.createTransport({
      host,
      port: Number.isFinite(port) && port > 0 ? port : 587,
      secure,
      auth: user && pass ? { user, pass } : undefined,
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
    });

    await transporter.sendMail({
      from,
      to: input.toEmail,
      subject,
      text: textBody,
      html: htmlBody,
    });

    return { status: "sent", provider: "smtp" };
  } catch {
    return {
      status: "failed",
      provider: "smtp",
      error:
        "SMTP sunucusu üzerinden davet e-postası gönderilemedi. SMTP bağlantı ve kimlik doğrulama ayarlarını kontrol edin.",
    };
  }
}
