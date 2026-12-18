import { NextResponse } from "next/server";
import {
  jsonError,
  rateLimitErrorResponse,
  requireApiAuth,
} from "@/lib/server/http";
import { checkApiRateLimit } from "@/lib/server/rateLimit";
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

  const rl = await checkApiRateLimit(
    req,
    "assignments_write_org",
    { limit: 40, windowMs: 60_000 },
    undefined,
    `${guard.ctx.organization.id}:${guard.ctx.user.id}`
  );
  if (!rl.allowed) {
    return rateLimitErrorResponse(
      "Çok fazla program atama isteği gönderildi. Lütfen kısa süre bekleyin.",
      rl
    );
  }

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
