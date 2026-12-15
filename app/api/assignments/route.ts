import { NextResponse } from "next/server";
import { jsonError, requireApiAuth } from "@/lib/server/http";
import {
  createAssignmentForOrg,
  listAssignmentsForOrg,
} from "@/lib/server/store";
import { validateCreateAssignmentInput } from "@/lib/server/validators";

export async function GET(req: Request) {
  const guard = await requireApiAuth();
  if (!guard.ok) return guard.response;

  const url = new URL(req.url);
  const athleteId = url.searchParams.get("athleteId") || undefined;

  const assignments = await listAssignmentsForOrg(
    guard.ctx.organization.id,
    guard.ctx.user,
    athleteId
  );
  return NextResponse.json({ assignments });
}

export async function POST(req: Request) {
  const guard = await requireApiAuth(["ORG_ADMIN", "COACH"]);
  if (!guard.ok) return guard.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Geçersiz JSON gövdesi.", 400);
  }

  const parsed = validateCreateAssignmentInput(body);
  if (!parsed.ok) {
    return jsonError(parsed.error, 400);
  }

  const result = await createAssignmentForOrg(
    guard.ctx.organization.id,
    guard.ctx.user,
    parsed.data
  );
  if (!result.ok) {
    return jsonError(result.error, 400);
  }

  return NextResponse.json({ assignment: result.assignment }, { status: 201 });
}
