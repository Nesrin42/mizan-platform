import { NextResponse } from "next/server";
import {
  jsonError,
  rateLimitErrorResponse,
  requireApiAuth,
} from "@/lib/server/http";
import { checkApiRateLimit } from "@/lib/server/rateLimit";
import { createSessionForOrg, listSessionsForOrg } from "@/lib/server/store";
import { validateCreateSessionInput } from "@/lib/server/validators";

export async function GET(req: Request) {
  const guard = await requireApiAuth();
  if (!guard.ok) return guard.response;

  const url = new URL(req.url);
  const athleteId = url.searchParams.get("athleteId") || undefined;

  try {
    const sessions = await listSessionsForOrg(
      guard.ctx.organization.id,
      guard.ctx.user,
      athleteId
    );
    return NextResponse.json({ sessions });
  } catch (err) {
    console.error("[API Sessions GET] Listeleme hatası:", err);
    return jsonError(
      "Sunucu hatası oluştu. Lütfen daha sonra tekrar deneyin.",
      500
    );
  }
}

export async function POST(req: Request) {
  const guard = await requireApiAuth();
  if (!guard.ok) return guard.response;

  const rl = await checkApiRateLimit(
    req,
    "sessions_write_user",
    { limit: 60, windowMs: 60_000 },
    undefined,
    `${guard.ctx.organization.id}:${guard.ctx.user.id}`
  );
  if (!rl.allowed) {
    return rateLimitErrorResponse(
      "Çok fazla seans kayıt isteği gönderildi. Lütfen kısa süre bekleyin.",
      rl
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Geçersiz JSON gövdesi.", 400);
  }

  const parsed = validateCreateSessionInput(body);
  if (!parsed.ok) {
    return jsonError(parsed.error, 400);
  }

  try {
    const result = await createSessionForOrg(
      guard.ctx.organization.id,
      guard.ctx.user,
      parsed.data
    );
    if (!result.ok) {
      return jsonError(result.error, result.status ?? 400);
    }

    return NextResponse.json(
      {
        session: result.session,
        ...(result.completedAssignment
          ? { completedAssignment: result.completedAssignment }
          : {}),
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[API Sessions POST] Kayıt hatası:", err);
    return jsonError(
      "Sunucu hatası oluştu. Lütfen daha sonra tekrar deneyin.",
      500
    );
  }
}
