import { NextResponse } from "next/server";
import type { AuthSessionContext, UserRole } from "@/lib/types";
import { readSessionPayloadFromCookies } from "./auth";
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
