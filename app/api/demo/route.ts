import { NextResponse } from "next/server";
import { isPlatformAdminEmail } from "@/lib/server/auth";
import {
  jsonError,
  rateLimitErrorResponse,
  requireApiAuth,
} from "@/lib/server/http";
import { checkApiRateLimit } from "@/lib/server/rateLimit";
import { createDemoRequestRecord, listDemoRequests } from "@/lib/server/store";
import { validateDemoRequestInput } from "@/lib/server/validators";

export async function GET() {
  const guard = await requireApiAuth(["ORG_ADMIN"]);
  if (!guard.ok) {
    return guard.response;
  }

  if (!isPlatformAdminEmail(guard.ctx.user.email)) {
    return jsonError(
      "Demo başvurularını görüntüleme yetkiniz bulunmuyor.",
      403
    );
  }

  try {
    const requests = await listDemoRequests();
    return NextResponse.json({ count: requests.length, requests });
  } catch (err) {
    console.error("[API Demo GET] Veritabanı hatası:", err);
    return jsonError(
      "Sunucu hatası oluştu. Lütfen daha sonra tekrar deneyin.",
      500
    );
  }
}

export async function POST(req: Request) {
  const rl = await checkApiRateLimit(req, "demo_submit", {
    limit: 8,
    windowMs: 300_000,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(
      "Çok fazla talep gönderildi. Lütfen birkaç dakika sonra tekrar deneyin.",
      rl
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Geçersiz JSON gövdesi.", 400);
  }

  // Basit honeypot bot koruması: görünmez alan doluysa veritabanına yazmadan sessizce kabul et
  if (
    body &&
    typeof body === "object" &&
    (Boolean((body as Record<string, unknown>).website) ||
      Boolean((body as Record<string, unknown>).honeypot))
  ) {
    return NextResponse.json(
      { request: { id: `demo_filtered_${Date.now()}` } },
      { status: 201 }
    );
  }

  const parsed = validateDemoRequestInput(body);
  if (!parsed.ok) {
    return jsonError(parsed.error, 400);
  }

  try {
    const record = await createDemoRequestRecord(parsed.data);
    return NextResponse.json({ request: record }, { status: 201 });
  } catch (err) {
    console.error("[API Demo POST] Kayıt hatası:", err);
    return jsonError(
      "Sunucu hatası oluştu. Lütfen daha sonra tekrar deneyin.",
      500
    );
  }
}
