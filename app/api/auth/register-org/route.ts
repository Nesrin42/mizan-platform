import { NextResponse } from "next/server";
import {
  createSessionToken,
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
} from "@/lib/server/auth";
import { jsonError } from "@/lib/server/http";
import { checkApiRateLimit } from "@/lib/server/rateLimit";
import { registerOrganizationAndAdmin } from "@/lib/server/store";
import { validateRegisterOrgInput } from "@/lib/server/validators";

export async function POST(req: Request) {
  const rl = await checkApiRateLimit(req, "auth_register_org", {
    limit: 6,
    windowMs: 300_000,
  });
  if (!rl.allowed) {
    return jsonError(
      "Çok fazla kurum kayıt isteği gönderildi. Lütfen birkaç dakika sonra tekrar deneyin.",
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

  const parsed = validateRegisterOrgInput(body);
  if (!parsed.ok) {
    return jsonError(parsed.error, 400, { fieldErrors: parsed.fieldErrors });
  }

  const result = await registerOrganizationAndAdmin(parsed.data);
  if (!result.ok) {
    return jsonError(result.error, 409);
  }

  const token = createSessionToken({
    userId: result.user.id,
    organizationId: result.organization.id,
    role: result.user.role,
  });

  const res = NextResponse.json(
    {
      user: result.user,
      organization: result.organization,
    },
    { status: 201 }
  );
  res.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());
  return res;
}
