import { NextResponse } from "next/server";
import {
  isPlatformAdminEmail,
  isStrictProductionRuntime,
  readSessionPayloadFromCookies,
} from "@/lib/server/auth";
import {
  getAuthContextByUserId,
  listDemoSwitchAccounts,
} from "@/lib/server/store";

export async function GET() {
  const payload = await readSessionPayloadFromCookies();

  if (!payload) {
    return NextResponse.json({
      authenticated: false,
      user: null,
      organization: null,
      demoAccounts: [],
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
      demoAccounts: [],
    });
  }

  const canSwitchDemo =
    process.env.ALLOW_DEMO_SWITCH === "true" &&
    (!isStrictProductionRuntime() || isPlatformAdminEmail(ctx.user.email));

  const demoAccounts = canSwitchDemo ? await listDemoSwitchAccounts() : [];

  return NextResponse.json({
    authenticated: true,
    user: ctx.user,
    organization: ctx.organization,
    demoAccounts,
  });
}
