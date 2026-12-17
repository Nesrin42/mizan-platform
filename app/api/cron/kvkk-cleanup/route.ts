import { NextResponse } from "next/server";
import { jsonError } from "@/lib/server/http";
import { cleanupExpiredRetentionRecords } from "@/lib/server/store";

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

  if (!bearer || bearer !== configured) {
    return jsonError("Geçersiz veya eksik cron yetkilendirmesi.", 401);
  }
  return null;
}

export async function GET(req: Request) {
  const denied = verifyCronSecret(req);
  if (denied) return denied;

  const summary = await cleanupExpiredRetentionRecords();
  return NextResponse.json({ ok: true, ...summary });
}

export async function POST(req: Request) {
  const denied = verifyCronSecret(req);
  if (denied) return denied;

  const summary = await cleanupExpiredRetentionRecords();
  return NextResponse.json({ ok: true, ...summary });
}
