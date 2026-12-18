import { NextResponse } from "next/server";
import { jsonError, requireApiAuth } from "@/lib/server/http";
import { sendOrganizationInviteEmail } from "@/lib/server/mailer";
import {
  inviteOrgMember,
  removeInvitedMemberRollback,
} from "@/lib/server/store";
import { validateInviteMemberInput } from "@/lib/server/validators";
import type { UserRole } from "@/lib/types";

const ROLE_LABELS: Record<UserRole, string> = {
  ORG_ADMIN: "Kurum Yöneticisi",
  COACH: "Antrenör / Uzman",
  ATHLETE: "Sporcu / Danışan",
};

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
    return jsonError(result.error, result.status ?? 409);
  }

  const emailResult = await sendOrganizationInviteEmail({
    toEmail: result.member.email,
    recipientName: result.member.name,
    organizationName: guard.ctx.organization.name,
    roleLabel: ROLE_LABELS[result.member.role],
    invitedByName: guard.ctx.user.name,
    inviteToken: result.inviteToken,
  });

  if (emailResult.status !== "sent") {
    await removeInvitedMemberRollback(
      guard.ctx.organization.id,
      result.member.id
    );
    const statusCode = emailResult.status === "not_configured" ? 503 : 502;
    return jsonError(emailResult.error, statusCode, {
      emailStatus: emailResult.status,
    });
  }

  return NextResponse.json(
    {
      member: result.member,
      emailStatus: "sent",
      provider: emailResult.provider,
      message: `${result.member.email} adresine tek kullanımlık davet e-postası gönderildi.`,
    },
    { status: 201 }
  );
}
