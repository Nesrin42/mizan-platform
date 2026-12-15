import { NextResponse } from "next/server";
import { jsonError, requireApiAuth } from "@/lib/server/http";
import { deleteSessionForOrg } from "@/lib/server/store";

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireApiAuth(["ORG_ADMIN", "COACH"]);
  if (!guard.ok) return guard.response;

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
