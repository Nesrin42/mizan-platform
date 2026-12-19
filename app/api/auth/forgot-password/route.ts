import { NextResponse } from "next/server";
import { jsonError, rateLimitErrorResponse } from "@/lib/server/http";
import { sendPasswordResetEmail } from "@/lib/server/mailer";
import {
  checkApiRateLimit,
  hashRateLimitIdentifier,
} from "@/lib/server/rateLimit";
import { createPasswordResetRequest } from "@/lib/server/store";
import { validateForgotPasswordInput } from "@/lib/server/validators";

const GENERIC_SUCCESS_MESSAGE =
  "Eğer bu e-posta adresine kayıtlı aktif bir hesap varsa, şifre sıfırlama bağlantısı gönderildi.";

export async function POST(req: Request) {
  const ipLimit = await checkApiRateLimit(req, "auth_forgot_pw_ip", {
    limit: 10,
    windowMs: 300_000,
  });
  if (!ipLimit.allowed) {
    return rateLimitErrorResponse(
      "Çok fazla şifre sıfırlama talebi gönderildi. Lütfen birkaç dakika sonra tekrar deneyin.",
      ipLimit
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Geçersiz JSON gövdesi.", 400);
  }

  const parsed = validateForgotPasswordInput(body);
  if (!parsed.ok) {
    return jsonError(parsed.error, 400);
  }

  const acctLimit = await checkApiRateLimit(
    req,
    "auth_forgot_pw_acct",
    { limit: 5, windowMs: 900_000 },
    undefined,
    hashRateLimitIdentifier(parsed.data.email)
  );
  if (!acctLimit.allowed) {
    return rateLimitErrorResponse(
      "Bu e-posta adresi için çok fazla sıfırlama talebi oluşturuldu. Lütfen bekleyin.",
      acctLimit
    );
  }

  const issued = await createPasswordResetRequest(parsed.data.email);
  if (issued.issued) {
    await sendPasswordResetEmail({
      toEmail: issued.user.email,
      recipientName: issued.user.name,
      resetToken: issued.rawToken,
    });
  }

  // Kullanıcı varlığını sızdırmamak için her durumda aynı genel 200 OK yanıtı döndürülür
  return NextResponse.json({
    ok: true,
    message: GENERIC_SUCCESS_MESSAGE,
  });
}
