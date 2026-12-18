import { NextResponse } from "next/server";
import {
  jsonError,
  rateLimitErrorResponse,
  requireApiAuth,
} from "@/lib/server/http";
import { checkApiRateLimit } from "@/lib/server/rateLimit";
import {
  deleteCalibrationProfileForAthlete,
  listCalibrationProfilesForAthlete,
  toggleCalibrationProfileForAthlete,
  upsertCalibrationProfileForAthlete,
} from "@/lib/server/store";
import {
  isValidExerciseKey,
  validateCalibrationToggleInput,
  validateCalibrationUpsertInput,
} from "@/lib/server/validators";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireApiAuth();
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  if (!id) return jsonError("Sporcu kimliği belirtilmedi.", 400);

  const url = new URL(req.url);
  const exerciseKeyParam = url.searchParams.get("exerciseKey")?.trim();
  if (exerciseKeyParam && !isValidExerciseKey(exerciseKeyParam)) {
    return jsonError("Geçersiz branş veya egzersiz anahtarı.", 400);
  }

  const res = await listCalibrationProfilesForAthlete(
    guard.ctx.organization.id,
    id,
    guard.ctx.user,
    exerciseKeyParam && isValidExerciseKey(exerciseKeyParam)
      ? exerciseKeyParam
      : undefined
  );
  if (!res.ok) {
    return jsonError(res.error, res.status);
  }

  return NextResponse.json({
    athleteId: id,
    profiles: res.profiles,
  });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireApiAuth();
  if (!guard.ok) return guard.response;

  const rl = await checkApiRateLimit(
    req,
    "calibration_write_user",
    { limit: 30, windowMs: 60_000 },
    undefined,
    `${guard.ctx.organization.id}:${guard.ctx.user.id}`
  );
  if (!rl.allowed) {
    return rateLimitErrorResponse(
      "Çok fazla kalibrasyon isteği gönderildi. Lütfen kısa süre bekleyin.",
      rl
    );
  }

  const { id } = await context.params;
  if (!id) return jsonError("Sporcu kimliği belirtilmedi.", 400);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Geçersiz JSON gövdesi.", 400);
  }

  const parsed = validateCalibrationUpsertInput(body);
  if (!parsed.ok) {
    return jsonError(parsed.error, 400);
  }

  const result = await upsertCalibrationProfileForAthlete(
    guard.ctx.organization.id,
    id,
    guard.ctx.user,
    parsed.data
  );
  if (!result.ok) {
    return jsonError(result.error, result.status);
  }

  return NextResponse.json({ profile: result.profile });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireApiAuth();
  if (!guard.ok) return guard.response;

  const rl = await checkApiRateLimit(
    req,
    "calibration_write_user",
    { limit: 30, windowMs: 60_000 },
    undefined,
    `${guard.ctx.organization.id}:${guard.ctx.user.id}`
  );
  if (!rl.allowed) {
    return rateLimitErrorResponse(
      "Çok fazla kalibrasyon güncelleme isteği gönderildi. Lütfen kısa süre bekleyin.",
      rl
    );
  }

  const { id } = await context.params;
  if (!id) return jsonError("Sporcu kimliği belirtilmedi.", 400);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Geçersiz JSON gövdesi.", 400);
  }

  const parsed = validateCalibrationToggleInput(body);
  if (!parsed.ok) {
    return jsonError(parsed.error, 400);
  }

  const result = await toggleCalibrationProfileForAthlete(
    guard.ctx.organization.id,
    id,
    guard.ctx.user,
    parsed.data.exerciseKey,
    parsed.data.isActive
  );
  if (!result.ok) {
    return jsonError(result.error, result.status);
  }

  return NextResponse.json({ profile: result.profile });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireApiAuth();
  if (!guard.ok) return guard.response;

  const rl = await checkApiRateLimit(
    req,
    "calibration_write_user",
    { limit: 30, windowMs: 60_000 },
    undefined,
    `${guard.ctx.organization.id}:${guard.ctx.user.id}`
  );
  if (!rl.allowed) {
    return rateLimitErrorResponse(
      "Çok fazla kalibrasyon silme isteği gönderildi. Lütfen kısa süre bekleyin.",
      rl
    );
  }

  const { id } = await context.params;
  if (!id) return jsonError("Sporcu kimliği belirtilmedi.", 400);

  const url = new URL(req.url);
  const exerciseKey = url.searchParams.get("exerciseKey")?.trim() ?? "";
  if (!isValidExerciseKey(exerciseKey)) {
    return jsonError("Silinecek geçerli bir exerciseKey parametresi belirtin.", 400);
  }

  const result = await deleteCalibrationProfileForAthlete(
    guard.ctx.organization.id,
    id,
    guard.ctx.user,
    exerciseKey
  );
  if (!result.ok) {
    return jsonError(result.error, result.status);
  }

  return NextResponse.json({ ok: true });
}
