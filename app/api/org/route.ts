import { NextResponse } from "next/server";
import {
  jsonError,
  rateLimitErrorResponse,
  requireApiAuth,
} from "@/lib/server/http";
import { checkApiRateLimit } from "@/lib/server/rateLimit";
import {
  getOrgOverview,
  updateOrganizationSettings,
} from "@/lib/server/store";
import { validateOrgUpdateInput } from "@/lib/server/validators";

export async function GET() {
  const guard = await requireApiAuth();
  if (!guard.ok) return guard.response;

  const { user, organization } = guard.ctx;
  const overview = await getOrgOverview(organization.id);

  // Sporcular diğer ekip üyelerinin özel listesini ve denetim günlüklerini görmez
  const isStaff = user.role === "ORG_ADMIN" || user.role === "COACH";

  return NextResponse.json({
    organization: overview.organization,
    teams: overview.teams,
    athletesCount: overview.athletesCount,
    sessionsCount: overview.sessionsCount,
    members: isStaff ? overview.members : [],
    auditLogs: user.role === "ORG_ADMIN" ? overview.auditLogs : [],
  });
}

export async function PATCH(req: Request) {
  const guard = await requireApiAuth(["ORG_ADMIN"]);
  if (!guard.ok) return guard.response;

  const rl = await checkApiRateLimit(
    req,
    "org_settings_patch_user",
    { limit: 20, windowMs: 60_000 },
    undefined,
    `${guard.ctx.organization.id}:${guard.ctx.user.id}`
  );
  if (!rl.allowed) {
    return rateLimitErrorResponse(
      "Çok fazla kurum ayarı güncelleme isteği gönderildi. Lütfen kısa süre bekleyin.",
      rl
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Geçersiz JSON gövdesi.", 400);
  }

  const parsed = validateOrgUpdateInput(body);
  if (!parsed.ok) {
    return jsonError(parsed.error, 400);
  }

  const updated = await updateOrganizationSettings(
    guard.ctx.organization.id,
    guard.ctx.user,
    parsed.data
  );

  if (!updated) {
    return jsonError("Kurum bulunamadı.", 404);
  }

  return NextResponse.json({ organization: updated });
}
