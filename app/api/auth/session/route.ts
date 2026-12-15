import { NextResponse } from "next/server";
import { readSessionPayloadFromCookies } from "@/lib/server/auth";
import {
  getAuthContextByUserId,
  listDemoSwitchAccounts,
} from "@/lib/server/store";

export async function GET() {
  const demoAccounts = await listDemoSwitchAccounts();
  const payload = await readSessionPayloadFromCookies();

  if (!payload) {
    return NextResponse.json({
      authenticated: false,
      user: null,
      organization: null,
      demoAccounts,
    });
  }

  const ctx = await getAuthContextByUserId(
    payload.userId,
    payload.organizationId
  );
  if (!ctx) {
    return NextResponse.json({
      authenticated: false,
      user: null,
      organization: null,
      demoAccounts,
    });
  }

  return NextResponse.json({
    authenticated: true,
    user: ctx.user,
    organization: ctx.organization,
    demoAccounts,
  });
}
