import { NextResponse } from "next/server";
import {
  jsonError,
  rateLimitErrorResponse,
  requireApiAuth,
} from "@/lib/server/http";
import { checkApiRateLimit } from "@/lib/server/rateLimit";
import { createTeamForOrg, listTeamsForOrg } from "@/lib/server/store";
import { validateCreateTeamInput } from "@/lib/server/validators";

export async function GET() {
  const guard = await requireApiAuth();
  if (!guard.ok) return guard.response;

  const teams = await listTeamsForOrg(guard.ctx.organization.id);
  return NextResponse.json({ teams });
}

export async function POST(req: Request) {
  const guard = await requireApiAuth(["ORG_ADMIN", "COACH"]);
  if (!guard.ok) return guard.response;

  const rl = await checkApiRateLimit(
    req,
    "teams_write_org",
    { limit: 20, windowMs: 60_000 },
    undefined,
    `${guard.ctx.organization.id}:${guard.ctx.user.id}`
  );
  if (!rl.allowed) {
    return rateLimitErrorResponse(
      "Çok fazla takım oluşturma isteği gönderildi. Lütfen kısa süre bekleyin.",
      rl
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Geçersiz JSON gövdesi.", 400);
  }

  const parsed = validateCreateTeamInput(body);
  if (!parsed.ok) {
    return jsonError(parsed.error, 400);
  }

  const team = await createTeamForOrg(
    guard.ctx.organization.id,
    guard.ctx.user,
    parsed.data
  );
  return NextResponse.json({ team }, { status: 201 });
}
