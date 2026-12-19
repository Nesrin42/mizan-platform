import {
  createHash,
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "crypto";
import { cookies } from "next/headers";
import type { UserRole } from "@/lib/types";

export const SESSION_COOKIE_NAME = "mizan_b2b_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 gün

const FALLBACK_DEV_SECRET = "mizan-dev-local-hmac-secret-change-in-prod-2026";
const MIN_PRODUCTION_SECRET_LENGTH = 32;
const WEAK_PLACEHOLDER_SECRETS = new Set([
  FALLBACK_DEV_SECRET,
  "replace-with-a-strong-32-char-random-secret",
  "changeme",
  "secret",
]);

export function isStrictProductionRuntime(): boolean {
  if (process.env.NEXT_PHASE === "phase-production-build") {
    return false;
  }
  return (
    process.env.VERCEL_ENV === "production" ||
    process.env.NODE_ENV === "production"
  );
}

export function getPlatformAdminAllowlist(): Set<string> {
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

export function isPlatformAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const allowlist = getPlatformAdminAllowlist();
  return allowlist.size > 0 && allowlist.has(email.trim().toLowerCase());
}

export function getAuthSecret(): string {
  const configured = process.env.MIZAN_AUTH_SECRET?.trim();
  if (isStrictProductionRuntime()) {
    if (
      !configured ||
      configured.length < MIN_PRODUCTION_SECRET_LENGTH ||
      WEAK_PLACEHOLDER_SECRETS.has(configured)
    ) {
      throw new Error(
        `MIZAN_AUTH_SECRET üretim çalışma zamanında en az ${MIN_PRODUCTION_SECRET_LENGTH} karakterli güçlü ve benzersiz bir değer olarak tanımlanmalıdır.`
      );
    }
    return configured;
  }
  return configured || FALLBACK_DEV_SECRET;
}

export interface SessionTokenPayload {
  userId: string;
  organizationId: string;
  role: UserRole;
  exp: number;
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;

  try {
    const keyBuf = Buffer.from(keyHex, "hex");
    const derivedBuf = scryptSync(password, salt, 64);
    if (keyBuf.length !== derivedBuf.length) return false;
    return timingSafeEqual(keyBuf, derivedBuf);
  } catch {
    return false;
  }
}

function signData(encodedPayload: string): string {
  return createHmac("sha256", getAuthSecret())
    .update(encodedPayload)
    .digest("base64url");
}

export function createSessionToken(
  payload: Omit<SessionTokenPayload, "exp">,
  ttlSeconds: number = SESSION_TTL_SECONDS
): string {
  const fullPayload: SessionTokenPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), "utf8").toString(
    "base64url"
  );
  const signature = signData(encoded);
  return `${encoded}.${signature}`;
}

export function verifySessionToken(token: string): SessionTokenPayload | null {
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return null;

  const encoded = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (!encoded || !providedSig) return null;

  const expectedSig = signData(encoded);
  try {
    const a = Buffer.from(providedSig, "utf8");
    const b = Buffer.from(expectedSig, "utf8");
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return null;
    }

    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionTokenPayload;

    if (
      !parsed ||
      typeof parsed.userId !== "string" ||
      typeof parsed.organizationId !== "string" ||
      typeof parsed.role !== "string" ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }

    if (parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

export async function readSessionPayloadFromCookies(): Promise<SessionTokenPayload | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;
  return verifySessionToken(rawToken);
}

export function getSessionCookieOptions(maxAge: number = SESSION_TTL_SECONDS) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge,
  };
}

export interface InviteTokenPayload {
  kind: "invite";
  userId: string;
  organizationId: string;
  email: string;
  pwVer: string;
  exp: number;
}

const INVITE_TTL_SECONDS = 60 * 60 * 72; // 72 saat

export function createInviteToken(
  userId: string,
  organizationId: string,
  email: string,
  passwordHash: string
): string {
  const payload: InviteTokenPayload = {
    kind: "invite",
    userId,
    organizationId,
    email: email.toLowerCase(),
    pwVer: passwordHash.slice(0, 16),
    exp: Math.floor(Date.now() / 1000) + INVITE_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const signature = signData(encoded);
  return `${encoded}.${signature}`;
}

export function verifyInviteToken(token: string): InviteTokenPayload | null {
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return null;

  const encoded = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (!encoded || !providedSig) return null;

  const expectedSig = signData(encoded);
  try {
    const a = Buffer.from(providedSig, "utf8");
    const b = Buffer.from(expectedSig, "utf8");
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return null;
    }
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as InviteTokenPayload;
    if (
      !parsed ||
      parsed.kind !== "invite" ||
      typeof parsed.userId !== "string" ||
      typeof parsed.organizationId !== "string" ||
      typeof parsed.email !== "string" ||
      typeof parsed.pwVer !== "string" ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }
    if (parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000; // 30 dakika

export function hashPasswordResetToken(rawToken: string): string {
  return createHash("sha256").update(rawToken.trim()).digest("hex");
}

export function createOpaquePasswordResetToken(
  ttlMs: number = PASSWORD_RESET_TTL_MS
): {
  rawToken: string;
  tokenHash: string;
  expiresAt: Date;
} {
  const rawToken = randomBytes(32).toString("base64url");
  return {
    rawToken,
    tokenHash: hashPasswordResetToken(rawToken),
    expiresAt: new Date(Date.now() + ttlMs),
  };
}
