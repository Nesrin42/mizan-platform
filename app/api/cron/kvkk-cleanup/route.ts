import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { jsonError } from "@/lib/server/http";
import { cleanupExpiredRetentionRecords } from "@/lib/server/store";

function safeTokenMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

function verifyCronSecret(req: Request): NextResponse | null {
  const configured = process.env.CRON_SECRET?.trim();
  if (!configured) {
    return jsonError(
      "CRON_SECRET ortam değişkeni tanımlı olmadığı için temizleme ucu devre dışı.",
      503
    );
  }

  const authHeader = req.headers.get("authorization") || "";
  const bearer = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";

  if (!bearer || !safeTokenMatch(bearer, configured)) {
    return jsonError("Geçersiz veya eksik cron yetkilendirmesi.", 401);
  }
  return null;
}

async function handleKvkkCleanup(req: Request) {
  const denied = verifyCronSecret(req);
  if (denied) return denied;

  try {
    const summary = await cleanupExpiredRetentionRecords();
    return NextResponse.json({ ok: true, ...summary });
  } catch (err) {
    console.error("[CRON] KVKK temizleme hatası:", err);
    return jsonError(
      "Sunucu hatası oluştu. Lütfen daha sonra tekrar deneyin.",
      500
    );
  }
}

export async function GET(req: Request) {
  return handleKvkkCleanup(req);
}

export async function POST(req: Request) {
  return handleKvkkCleanup(req);
}
