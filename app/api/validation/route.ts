import { NextResponse } from "next/server";
import {
  jsonError,
  rateLimitErrorResponse,
  requireApiAuth,
} from "@/lib/server/http";
import { checkApiRateLimit } from "@/lib/server/rateLimit";
import {
  createValidationRecordsForOrg,
  deleteValidationRecordForOrg,
  listValidationRecordsForOrg,
} from "@/lib/server/store";
import { validateValidationCreateInput } from "@/lib/server/validators";

export async function GET() {
  const guard = await requireApiAuth();
  if (!guard.ok) return guard.response;

  const records = await listValidationRecordsForOrg(guard.ctx.organization.id);
  return NextResponse.json({ records });
}

export async function POST(req: Request) {
  const guard = await requireApiAuth();
  if (!guard.ok) return guard.response;

  const rl = await checkApiRateLimit(
    req,
    "validation_write_user",
    { limit: 60, windowMs: 60_000 },
    undefined,
    `${guard.ctx.organization.id}:${guard.ctx.user.id}`
  );
  if (!rl.allowed) {
    return rateLimitErrorResponse(
      "Çok fazla doğrulama kayıt isteği gönderildi. Lütfen kısa süre bekleyin.",
      rl
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Geçersiz JSON gövdesi.", 400);
  }

  const parsed = validateValidationCreateInput(body);
  if (!parsed.ok) {
    return jsonError(parsed.error, 400);
  }

  const records = await createValidationRecordsForOrg(
    guard.ctx.organization.id,
    guard.ctx.user,
    parsed.data.items,
    parsed.data.replace
  );

  return NextResponse.json({ records }, { status: 201 });
}

export async function DELETE(req: Request) {
  const guard = await requireApiAuth();
  if (!guard.ok) return guard.response;

  const rl = await checkApiRateLimit(
    req,
    "validation_write_user",
    { limit: 60, windowMs: 60_000 },
    undefined,
    `${guard.ctx.organization.id}:${guard.ctx.user.id}`
  );
  if (!rl.allowed) {
    return rateLimitErrorResponse(
      "Çok fazla doğrulama silme isteği gönderildi.",
      rl
    );
  }

  const url = new URL(req.url);
  const id = url.searchParams.get("id")?.trim() || undefined;
  const clearAll = url.searchParams.get("all") === "true";

  const result = await deleteValidationRecordForOrg(
    guard.ctx.organization.id,
    guard.ctx.user,
    { id, clearAll }
  );
  if (!result.ok) {
    return jsonError(result.error, result.status);
  }

  return NextResponse.json({ ok: true, deletedCount: result.deletedCount });
}
