import { NextResponse } from "next/server";
import {
  jsonError,
  rateLimitErrorResponse,
  requireApiAuth,
} from "@/lib/server/http";
import { checkApiRateLimit } from "@/lib/server/rateLimit";
import {
  getLatestMlModelArtifactForOrg,
  saveMlModelArtifactForOrg,
} from "@/lib/server/store";
import { validateMlModelArtifactCreateInput } from "@/lib/server/validators";

export async function GET(req: Request) {
  const guard = await requireApiAuth();
  if (!guard.ok) return guard.response;

  const url = new URL(req.url);
  const modelKey = url.searchParams.get("modelKey")?.trim() || undefined;

  try {
    const artifact = await getLatestMlModelArtifactForOrg(
      guard.ctx.organization.id,
      modelKey
    );
    return NextResponse.json({ artifact });
  } catch (err) {
    console.error("[API ML Artifacts GET] Okuma hatası:", err);
    return jsonError(
      "Sunucu hatası oluştu. Lütfen daha sonra tekrar deneyin.",
      500
    );
  }
}

export async function POST(req: Request) {
  const guard = await requireApiAuth(["ORG_ADMIN", "COACH"]);
  if (!guard.ok) return guard.response;

  const rl = await checkApiRateLimit(
    req,
    "ml_artifact_write",
    { limit: 30, windowMs: 60_000 },
    undefined,
    `${guard.ctx.organization.id}:${guard.ctx.user.id}`
  );
  if (!rl.allowed) {
    return rateLimitErrorResponse(
      "Çok fazla model kayıt isteği gönderildi. Lütfen kısa süre bekleyin.",
      rl
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Geçersiz JSON gövdesi.", 400);
  }

  const parsed = validateMlModelArtifactCreateInput(body);
  if (!parsed.ok) {
    return jsonError(parsed.error, 400);
  }

  try {
    const artifact = await saveMlModelArtifactForOrg(
      guard.ctx.organization.id,
      guard.ctx.user,
      parsed.data
    );
    return NextResponse.json({ artifact }, { status: 201 });
  } catch (err) {
    console.error("[API ML Artifacts POST] Kayıt hatası:", err);
    return jsonError(
      "Sunucu hatası oluştu. Lütfen daha sonra tekrar deneyin.",
      500
    );
  }
}
