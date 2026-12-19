import { NextResponse } from "next/server";
import { jsonError, rateLimitErrorResponse } from "@/lib/server/http";
import {
  checkApiRateLimit,
  hashRateLimitIdentifier,
} from "@/lib/server/rateLimit";
import { resetPasswordWithToken } from "@/lib/server/store";
import { validateResetPasswordInput } from "@/lib/server/validators";

export async function POST(req: Request) {
  const ipLimit = await checkApiRateLimit(req, "auth_reset_pw_ip", {
    limit: 10,
    windowMs: 300_000,
  });
  if (!ipLimit.allowed) {
    return rateLimitErrorResponse(
      "Çok fazla şifre güncelleme denemesi yapıldı. Lütfen biraz bekleyin.",
      ipLimit
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Geçersiz JSON gövdesi.", 400);
  }

  const parsed = validateResetPasswordInput(body);
  if (!parsed.ok) {
    return jsonError(parsed.error, 400);
  }

  const tokenLimit = await checkApiRateLimit(
    req,
    "auth_reset_pw_token",
    { limit: 5, windowMs: 300_000 },
    undefined,
    hashRateLimitIdentifier(parsed.data.token)
  );
  if (!tokenLimit.allowed) {
    return rateLimitErrorResponse(
      "Bu şifre sıfırlama bağlantısı için çok fazla deneme yapıldı. Lütfen biraz bekleyin.",
      tokenLimit
    );
  }

  const result = await resetPasswordWithToken(
    parsed.data.token,
    parsed.data.password
  );
  if (!result.ok) {
    return jsonError(result.error, result.status);
  }

  return NextResponse.json({
    ok: true,
    message: "Şifreniz başarıyla güncellendi. Yeni şifrenizle giriş yapabilirsiniz.",
  });
}
