import { NextResponse } from "next/server";
import {
  createSessionToken,
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
} from "@/lib/server/auth";
import { jsonError, rateLimitErrorResponse } from "@/lib/server/http";
import {
  checkApiRateLimit,
  extractClientIp,
  hashRateLimitIdentifier,
  peekApiRateLimit,
  resetApiRateLimit,
} from "@/lib/server/rateLimit";
import { authenticateWithPassword } from "@/lib/server/store";
import { validateLoginInput } from "@/lib/server/validators";

export async function POST(req: Request) {
  const ipLimit = await checkApiRateLimit(req, "auth_login_ip", {
    limit: 15,
    windowMs: 60_000,
  });
  if (!ipLimit.allowed) {
    return rateLimitErrorResponse(
      "Çok fazla giriş denemesi yapıldı. Lütfen biraz bekleyin.",
      ipLimit
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Geçersiz JSON gövdesi.", 400);
  }

  const parsed = validateLoginInput(body);
  if (!parsed.ok) {
    return jsonError(parsed.error, 400, { fieldErrors: parsed.fieldErrors });
  }

  const clientIp = extractClientIp(req);
  const emailHash = hashRateLimitIdentifier(parsed.data.email);
  const ipEmailKey = `${clientIp}:${emailHash}`;

  const ipAccountLimit = await checkApiRateLimit(
    req,
    "auth_login_ip_acct",
    {
      limit: 6,
      windowMs: 900_000,
    },
    undefined,
    ipEmailKey
  );
  if (!ipAccountLimit.allowed) {
    return rateLimitErrorResponse(
      "Bu hesap için çok fazla giriş denemesi yapıldı. Lütfen biraz bekleyin.",
      ipAccountLimit
    );
  }

  // Küresel hesap kilidini parola öncesi yalnızca oku (başarılı girişler kotayı tüketmesin,
  // ancak dağıtık hatalı deneme birikimi başarılı bir girişle de sıfırlanmasın).
  const globalAccountLimit = await peekApiRateLimit(
    req,
    "auth_login_acct_global",
    {
      limit: 25,
      windowMs: 900_000,
    },
    undefined,
    emailHash
  );
  if (!globalAccountLimit.allowed) {
    return rateLimitErrorResponse(
      "Bu hesap için çok fazla giriş denemesi yapıldı. Lütfen biraz bekleyin.",
      globalAccountLimit
    );
  }

  const auth = await authenticateWithPassword(
    parsed.data.email,
    parsed.data.password
  );
  if (!auth) {
    await checkApiRateLimit(
      req,
      "auth_login_acct_global",
      {
        limit: 25,
        windowMs: 900_000,
      },
      undefined,
      emailHash
    );
    return jsonError("E-posta veya şifre hatalı.", 401);
  }

  await resetApiRateLimit(req, "auth_login_ip_acct", undefined, ipEmailKey);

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
