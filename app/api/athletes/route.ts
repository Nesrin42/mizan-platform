import { NextResponse } from "next/server";
import { jsonError, requireApiAuth } from "@/lib/server/http";
import { createAthleteForOrg, listAthletesForOrg } from "@/lib/server/store";
import { validateCreateAthleteInput } from "@/lib/server/validators";

export async function GET() {
  const guard = await requireApiAuth();
  if (!guard.ok) return guard.response;

  const athletes = await listAthletesForOrg(
    guard.ctx.organization.id,
    guard.ctx.user
  );
  return NextResponse.json({ athletes });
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

  const parsed = validateCreateAthleteInput(body);
  if (!parsed.ok) {
    return jsonError(parsed.error, 400);
  }

  const result = await createAthleteForOrg(
    guard.ctx.organization.id,
    guard.ctx.user,
    parsed.data
  );
  if (!result.ok) {
    return jsonError(result.error, result.status);
  }

  return NextResponse.json({ athlete: result.athlete }, { status: 201 });
}
