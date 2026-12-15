import { NextResponse } from "next/server";
import { jsonError, requireApiAuth } from "@/lib/server/http";
import {
  getAthleteDetailForOrg,
  updateAthleteForOrg,
} from "@/lib/server/store";
import { validateUpdateAthleteInput } from "@/lib/server/validators";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireApiAuth();
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  if (!id) return jsonError("Sporcu kimliği belirtilmedi.", 400);

  const detail = await getAthleteDetailForOrg(
    guard.ctx.organization.id,
    id,
    guard.ctx.user
  );
  if (!detail.ok) {
    return jsonError(detail.error, detail.status);
  }

  return NextResponse.json({
    athlete: detail.athlete,
    team: detail.team,
    sessions: detail.sessions,
    assignments: detail.assignments,
  });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireApiAuth(["ORG_ADMIN", "COACH"]);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  if (!id) return jsonError("Sporcu kimliği belirtilmedi.", 400);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Geçersiz JSON gövdesi.", 400);
  }

  const parsed = validateUpdateAthleteInput(body);
  if (!parsed.ok) {
    return jsonError(parsed.error, 400);
  }

  const result = await updateAthleteForOrg(
    guard.ctx.organization.id,
    id,
    guard.ctx.user,
    parsed.data
  );
  if (!result.ok) {
    return jsonError(result.error, 404);
  }

  return NextResponse.json({ athlete: result.athlete });
}
