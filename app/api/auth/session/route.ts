import { NextResponse } from "next/server";
import {
  isPlatformAdminEmail,
  isStrictProductionRuntime,
  readSessionPayloadFromCookies,
} from "@/lib/server/auth";
import { jsonError } from "@/lib/server/http";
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

  try {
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
  } catch (err) {
    console.error("[Auth Session] Veritabanı oturum doğrulama hatası:", err);
    return jsonError(
      "Sunucu hatası oluştu. Lütfen daha sonra tekrar deneyin.",
      500
    );
  }
}
