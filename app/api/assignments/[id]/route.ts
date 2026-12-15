import { NextResponse } from "next/server";
import { jsonError, requireApiAuth } from "@/lib/server/http";
import { updateAssignmentStatusForOrg } from "@/lib/server/store";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireApiAuth();
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  if (!id) return jsonError("Görev kimliği belirtilmedi.", 400);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Geçersiz JSON gövdesi.", 400);
  }

  const statusRaw =
    body && typeof body === "object"
      ? (body as Record<string, unknown>).status
      : undefined;

  if (statusRaw !== "assigned" && statusRaw !== "completed") {
    return jsonError("Geçersiz görev durumu.", 400);
  }

  const result = await updateAssignmentStatusForOrg(
    guard.ctx.organization.id,
    id,
    guard.ctx.user,
    statusRaw
  );
  if (!result.ok) {
    return jsonError(result.error, result.status);
  }

  return NextResponse.json({ assignment: result.assignment });
}
