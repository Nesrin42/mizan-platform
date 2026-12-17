import { NextResponse } from "next/server";
import { jsonError, requireApiAuth } from "@/lib/server/http";
import { checkApiRateLimit } from "@/lib/server/rateLimit";
import { createDemoRequestRecord, listDemoRequests } from "@/lib/server/store";
import { validateDemoRequestInput } from "@/lib/server/validators";

function getPlatformAdminAllowlist(): Set<string> {
  const raw =
    process.env.PLATFORM_ADMIN_EMAILS ||
    process.env.DEMO_ADMIN_EMAILS ||
    "";
  return new Set(
    raw
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

export async function GET() {
  const guard = await requireApiAuth(["ORG_ADMIN"]);
  if (!guard.ok) {
    return guard.response;
  }

  const allowlist = getPlatformAdminAllowlist();
  if (
    allowlist.size === 0 ||
    !allowlist.has(guard.ctx.user.email.toLowerCase())
  ) {
    return jsonError(
      "Demo başvurularını görüntüleme yetkiniz bulunmuyor.",
      403
    );
  }

  const requests = await listDemoRequests();
  return NextResponse.json({ count: requests.length, requests });
}

export async function POST(req: Request) {
  const rl = await checkApiRateLimit(req, "demo_submit", {
    limit: 8,
    windowMs: 300_000,
  });
  if (!rl.allowed) {
    return jsonError(
      "Çok fazla talep gönderildi. Lütfen birkaç dakika sonra tekrar deneyin.",
      429,
      { retryAfterSeconds: rl.retryAfterSeconds }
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

  const record = await createDemoRequestRecord(parsed.data);
  return NextResponse.json({ request: record }, { status: 201 });
}
