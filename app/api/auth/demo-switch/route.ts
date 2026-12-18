import { NextResponse } from "next/server";
import {
  createSessionToken,
  getSessionCookieOptions,
  isPlatformAdminEmail,
  isStrictProductionRuntime,
  readSessionPayloadFromCookies,
  SESSION_COOKIE_NAME,
} from "@/lib/server/auth";
import { jsonError } from "@/lib/server/http";
import { checkApiRateLimit } from "@/lib/server/rateLimit";
import { getAuthContextByUserId, switchToDemoAccount } from "@/lib/server/store";

export async function POST(req: Request) {
  if (process.env.ALLOW_DEMO_SWITCH !== "true") {
    return jsonError(
      "Demo hesap geçişi varsayılan olarak kapalıdır ve bu ortamda devre dışıdır.",
      403
    );
  }

  // Üretim çalışma zamanında ALLOW_DEMO_SWITCH yanlışlıkla açık olsa dahi
  // yalnızca platform yöneticisi olarak doğrulanmış oturumlara izin verilir;
  // aksi durumda kesinlikle HTTP 403 döndürülür.
  if (isStrictProductionRuntime()) {
    const payload = await readSessionPayloadFromCookies();
    const ctx = payload
      ? await getAuthContextByUserId(payload.userId, payload.organizationId)
      : null;
    if (!ctx || !isPlatformAdminEmail(ctx.user.email)) {
      return jsonError(
        "Üretim ortamında yetkisiz demo hesap geçişine izin verilmez.",
        403
      );
    }
  }

  const rl = await checkApiRateLimit(req, "auth_demo_switch", {
    limit: 20,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return jsonError(
      "Çok fazla demo geçiş denemesi yapıldı. Lütfen bekleyin.",
      429,
      { retryAfterSeconds: rl.retryAfterSeconds }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Geçersiz JSON gövdesi.", 400);
  }

  const userId =
    body &&
    typeof body === "object" &&
    typeof (body as Record<string, unknown>).userId === "string"
      ? (body as Record<string, unknown>).userId
      : "";

  if (!userId) {
    return jsonError("Demo hesap kimliği belirtilmedi.", 400);
  }

  const auth = await switchToDemoAccount(String(userId));
  if (!auth) {
    return jsonError("Geçerli demo hesap bulunamadı.", 404);
  }

  const token = createSessionToken({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    role: auth.user.role,
  });

  const res = NextResponse.json({
    user: auth.user,
    organization: auth.organization,
  });
  res.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());
  return res;
}
