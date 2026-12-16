import { connection, NextResponse } from "next/server";
import { getActiveDatabaseMode } from "@/lib/server/store";

export async function GET() {
  await connection();
  return NextResponse.json({
    status: "ok",
    storageMode: getActiveDatabaseMode(),
  });
}
