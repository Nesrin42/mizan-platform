import { NextResponse } from "next/server";
import { jsonError, requireApiAuth } from "@/lib/server/http";
import { createDemoRequestRecord, listDemoRequests } from "@/lib/server/store";
import { validateDemoRequestInput } from "@/lib/server/validators";

export async function GET() {
  const guard = await requireApiAuth(["ORG_ADMIN"]);
  if (!guard.ok) {
    // Genel ziyaretçiye kişisel talep verisi dönülmez, yalnızca sayaç gösterilebilir
    const all = await listDemoRequests();
    return NextResponse.json({ count: all.length, requests: [] });
  }

  const requests = await listDemoRequests();
  return NextResponse.json({ count: requests.length, requests });
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Geçersiz JSON gövdesi.", 400);
  }

  const parsed = validateDemoRequestInput(body);
  if (!parsed.ok) {
    return jsonError(parsed.error, 400);
  }

  const record = await createDemoRequestRecord(parsed.data);
  return NextResponse.json({ request: record }, { status: 201 });
}
