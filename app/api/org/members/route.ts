import { NextResponse } from "next/server";
import { jsonError, requireApiAuth } from "@/lib/server/http";
import { inviteOrgMember } from "@/lib/server/store";
import { validateInviteMemberInput } from "@/lib/server/validators";

export async function POST(req: Request) {
  const guard = await requireApiAuth(["ORG_ADMIN"]);
  if (!guard.ok) return guard.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Geçersiz JSON gövdesi.", 400);
  }

  const parsed = validateInviteMemberInput(body);
  if (!parsed.ok) {
    return jsonError(parsed.error, 400);
  }

  const result = await inviteOrgMember(
    guard.ctx.organization.id,
    guard.ctx.user,
    parsed.data
  );
  if (!result.ok) {
    return jsonError(result.error, 409);
  }

  return NextResponse.json({ member: result.member }, { status: 201 });
}
