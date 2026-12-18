import { NextResponse } from "next/server";
import type { AuthSessionContext, UserRole } from "@/lib/types";
import { readSessionPayloadFromCookies } from "./auth";
import type { RateLimitDecision } from "./rateLimit";
import { getAuthContextByUserId } from "./store";

export type GuardResult =
  | { ok: true; ctx: AuthSessionContext }
  | { ok: false; response: NextResponse };

export function jsonError(
  message: string,
  status: number = 400,
  extra?: Record<string, unknown>
): NextResponse {
  return NextResponse.json(
    { error: message, ...(extra ?? {}) },
    { status }
  );
}

export function rateLimitErrorResponse(
  message: string,
  decision: RateLimitDecision,
  extra?: Record<string, unknown>
): NextResponse {
  const retryAfter = Math.max(1, decision.retryAfterSeconds);
  const res = NextResponse.json(
    {
      error: message,
      retryAfterSeconds: retryAfter,
      ...(extra ?? {}),
    },
    { status: 429 }
  );
  res.headers.set("Retry-After", String(retryAfter));
  res.headers.set("X-RateLimit-Remaining", String(Math.max(0, decision.remaining)));
  return res;
}

export async function requireApiAuth(
  allowedRoles?: UserRole[]
): Promise<GuardResult> {
  const payload = await readSessionPayloadFromCookies();
  if (!payload) {
    return {
      ok: false,
      response: jsonError("Oturum bulunamadı. Lütfen giriş yapın.", 401),
    };
  }

  const ctx = await getAuthContextByUserId(
    payload.userId,
    payload.organizationId
  );
  if (!ctx) {
    return {
      ok: false,
      response: jsonError("Oturum geçersiz veya kullanıcı devre dışı.", 401),
    };
  }

  if (allowedRoles && !allowedRoles.includes(ctx.user.role)) {
    return {
      ok: false,
      response: jsonError("Bu işlem için yetkiniz bulunmuyor.", 403),
    };
  }

  return { ok: true, ctx };
}
