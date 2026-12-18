import { NextResponse } from "next/server";
import {
  jsonError,
  rateLimitErrorResponse,
  requireApiAuth,
} from "@/lib/server/http";
import { checkApiRateLimit } from "@/lib/server/rateLimit";
import { updateOrgMember } from "@/lib/server/store";
import { validateUpdateMemberInput } from "@/lib/server/validators";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireApiAuth(["ORG_ADMIN"]);
  if (!guard.ok) return guard.response;

  const rl = await checkApiRateLimit(
    req,
    "org_members_patch_user",
    { limit: 20, windowMs: 60_000 },
    undefined,
    `${guard.ctx.organization.id}:${guard.ctx.user.id}`
  );
  if (!rl.allowed) {
    return rateLimitErrorResponse(
      "Çok fazla üye güncelleme isteği gönderildi. Lütfen kısa süre bekleyin.",
      rl
    );
  }

  const { id } = await context.params;
  if (!id) return jsonError("Üye kimliği belirtilmedi.", 400);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Geçersiz JSON gövdesi.", 400);
  }

  const parsed = validateUpdateMemberInput(body);
  if (!parsed.ok) {
    return jsonError(parsed.error, 400);
  }

  const result = await updateOrgMember(
    guard.ctx.organization.id,
    id,
    guard.ctx.user,
    parsed.data
  );
  if (!result.ok) {
    return jsonError(result.error, 404);
  }

  return NextResponse.json({ member: result.member });
}
