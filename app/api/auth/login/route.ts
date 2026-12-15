import { NextResponse } from "next/server";
import {
  createSessionToken,
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
} from "@/lib/server/auth";
import { jsonError } from "@/lib/server/http";
import { authenticateWithPassword } from "@/lib/server/store";
import { validateLoginInput } from "@/lib/server/validators";

export async function POST(req: Request) {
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

  const auth = await authenticateWithPassword(
    parsed.data.email,
    parsed.data.password
  );
  if (!auth) {
    return jsonError("E-posta veya şifre hatalı.", 401);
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
