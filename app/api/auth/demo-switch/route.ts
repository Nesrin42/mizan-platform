import { NextResponse } from "next/server";
import {
  createSessionToken,
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
} from "@/lib/server/auth";
import { jsonError } from "@/lib/server/http";
import { switchToDemoAccount } from "@/lib/server/store";

export async function POST(req: Request) {
  if (process.env.ALLOW_DEMO_SWITCH !== "true") {
    return jsonError("Demo hesap geçişi bu ortamda devre dışı bırakılmıştır.", 403);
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
