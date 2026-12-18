import { NextResponse } from "next/server";
import {
  jsonError,
  rateLimitErrorResponse,
  requireApiAuth,
} from "@/lib/server/http";
import { checkApiRateLimit } from "@/lib/server/rateLimit";
import {
  deleteSessionForOrg,
  updateSessionReviewForOrg,
} from "@/lib/server/store";
import { validateUpdateSessionReviewInput } from "@/lib/server/validators";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireApiAuth(["ORG_ADMIN", "COACH"]);
  if (!guard.ok) return guard.response;

  const rl = await checkApiRateLimit(
    req,
    "sessions_patch_user",
    { limit: 60, windowMs: 60_000 },
    undefined,
    `${guard.ctx.organization.id}:${guard.ctx.user.id}`
  );
  if (!rl.allowed) {
    return rateLimitErrorResponse(
      "Çok fazla seans güncelleme isteği gönderildi. Lütfen kısa süre bekleyin.",
      rl
    );
  }

  const { id } = await context.params;
  if (!id) return jsonError("Oturum kimliği belirtilmedi.", 400);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Geçersiz JSON gövdesi.", 400);
  }

  const parsed = validateUpdateSessionReviewInput(body);
  if (!parsed.ok) {
    return jsonError(parsed.error, 400);
  }

  const result = await updateSessionReviewForOrg(
    guard.ctx.organization.id,
    id,
    guard.ctx.user,
    parsed.data
  );
  if (!result.ok) {
    return jsonError(result.error, result.status);
  }

  return NextResponse.json({ session: result.session });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireApiAuth(["ORG_ADMIN", "COACH"]);
  if (!guard.ok) return guard.response;

  const rl = await checkApiRateLimit(
    req,
    "sessions_delete_user",
    { limit: 30, windowMs: 60_000 },
    undefined,
    `${guard.ctx.organization.id}:${guard.ctx.user.id}`
  );
  if (!rl.allowed) {
    return rateLimitErrorResponse(
      "Çok fazla seans silme isteği gönderildi. Lütfen kısa süre bekleyin.",
      rl
    );
  }

  const { id } = await context.params;
  if (!id) return jsonError("Oturum kimliği belirtilmedi.", 400);

  const result = await deleteSessionForOrg(
    guard.ctx.organization.id,
    id,
    guard.ctx.user
  );
  if (!result.ok) {
    return jsonError(result.error, result.status);
  }

  return NextResponse.json({ ok: true });
}
