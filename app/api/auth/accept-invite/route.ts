import { NextResponse } from "next/server";
import {
  createSessionToken,
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
} from "@/lib/server/auth";
import { jsonError } from "@/lib/server/http";
import { checkApiRateLimit } from "@/lib/server/rateLimit";
import { acceptOrgMemberInvite } from "@/lib/server/store";

export async function POST(req: Request) {
  const rl = await checkApiRateLimit(req, "auth_accept_invite", {
    limit: 10,
    windowMs: 300_000,
  });
  if (!rl.allowed) {
    return jsonError(
      "Çok fazla deneme yapıldı. Lütfen biraz bekleyin.",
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

  const obj =
    body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const token = typeof obj.token === "string" ? obj.token.trim() : "";
  const password = typeof obj.password === "string" ? obj.password : "";

  if (!token) {
    return jsonError("Davet belirteci eksik.", 400);
  }
  if (password.length < 8) {
    return jsonError("Şifre en az 8 karakter olmalıdır.", 400);
  }

  const result = await acceptOrgMemberInvite(token, password);
  if (!result.ok) {
    return jsonError(result.error, result.status);
  }

  const sessionToken = createSessionToken({
    userId: result.user.id,
    organizationId: result.organization.id,
    role: result.user.role,
  });

  const res = NextResponse.json({
    user: result.user,
    organization: result.organization,
  });
  res.cookies.set(SESSION_COOKIE_NAME, sessionToken, getSessionCookieOptions());
  return res;
}
