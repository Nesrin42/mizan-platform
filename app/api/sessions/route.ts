import { NextResponse } from "next/server";
import { jsonError, requireApiAuth } from "@/lib/server/http";
import { createSessionForOrg, listSessionsForOrg } from "@/lib/server/store";
import { validateCreateSessionInput } from "@/lib/server/validators";

export async function GET(req: Request) {
  const guard = await requireApiAuth();
  if (!guard.ok) return guard.response;

  const url = new URL(req.url);
  const athleteId = url.searchParams.get("athleteId") || undefined;

  const sessions = await listSessionsForOrg(
    guard.ctx.organization.id,
    guard.ctx.user,
    athleteId
  );
  return NextResponse.json({ sessions });
}

export async function POST(req: Request) {
  const guard = await requireApiAuth();
  if (!guard.ok) return guard.response;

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

  const result = await createSessionForOrg(
    guard.ctx.organization.id,
    guard.ctx.user,
    parsed.data
  );
  if (!result.ok) {
    return jsonError(result.error, result.status ?? 400);
  }

  return NextResponse.json({ session: result.session }, { status: 201 });
}
