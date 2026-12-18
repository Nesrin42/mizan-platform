import { randomBytes } from "crypto";
import { existsSync, readFileSync } from "fs";
import path from "path";
import {
  getRateLimitBackendMode,
  resolveRateLimitEnvScope,
  UpstashRedisRateLimitAdapter,
} from "../lib/server/rateLimit";

function loadEnvFileIfMissing(fileName: string) {
  const envPath = path.join(process.cwd(), fileName);
  if (!existsSync(envPath)) return;
  const lines = readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function loadDotEnvIfNeeded() {
  if (
    process.env.UPSTASH_REDIS_REST_URL?.trim() &&
    process.env.UPSTASH_REDIS_REST_TOKEN?.trim()
  ) {
    return;
  }
  loadEnvFileIfMissing(".env.local");
  loadEnvFileIfMissing(".env");
}

function assertOk(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(message);
  }
}

async function main() {
  loadDotEnvIfNeeded();

  const mode = getRateLimitBackendMode();
  const envScope = resolveRateLimitEnvScope();
  const restUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const restToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (mode !== "upstash-redis" || !restUrl || !restToken) {
    console.log(
      `[RateLimit Doğrulama] envScope=${envScope} | UPSTASH_REDIS_REST_URL veya UPSTASH_REDIS_REST_TOKEN tanımlı değil.\n` +
        "Durum: IN-MEMORY FALLBACK (tekil sunucu/örnek belleği). Serverless dağıtımda dağıtık hız sınırlama için Vercel'e Upstash Redis ortam değişkenlerini ekleyin."
    );
    return;
  }

  const probeKey = `diag:verify:${Date.now()}:${randomBytes(4).toString("hex")}`;
  const adapter = new UpstashRedisRateLimitAdapter({
    restUrl,
    restToken,
    timeoutMs: 3000,
  });
  const policy = { limit: 2, windowMs: 15_000 };

  try {
    const c1 = await adapter.consume(probeKey, policy);
    assertOk(!adapter.didFallbackOnLastCall(), "1. consume isteğinde Redis fallback'e düştü.");
    assertOk(c1.allowed && c1.remaining === 1, "1. consume beklenen kota düşümünü vermedi.");

    const c2 = await adapter.consume(probeKey, policy);
    assertOk(!adapter.didFallbackOnLastCall(), "2. consume isteğinde Redis fallback'e düştü.");
    assertOk(c2.allowed && c2.remaining === 0, "2. consume sonrası remaining=0 olmadı.");

    const pBlocked = await adapter.peek(probeKey, policy);
    assertOk(!adapter.didFallbackOnLastCall(), "peek isteğinde Redis fallback'e düştü.");
    assertOk(!pBlocked.allowed && pBlocked.remaining === 0, "Limit doluyken peek engelleme dönmedi.");

    const c3 = await adapter.consume(probeKey, policy);
    assertOk(!adapter.didFallbackOnLastCall(), "3. consume isteğinde Redis fallback'e düştü.");
    assertOk(
      !c3.allowed && c3.remaining === 0 && c3.retryAfterSeconds >= 1,
      "Limit aşımında sliding-window reddi veya retryAfterSeconds üretilmedi."
    );

    await adapter.reset(probeKey);
    const pAfterReset = await adapter.peek(probeKey, policy);
    assertOk(!adapter.didFallbackOnLastCall(), "reset sonrası peek isteğinde Redis fallback'e düştü.");
    assertOk(
      pAfterReset.allowed && pAfterReset.remaining === 2,
      "reset (DEL) sonrası kova sıfırlanmadı."
    );

    console.log(
      `[RateLimit Doğrulama] BAŞARILI (envScope=${envScope}): Atomik Lua sliding-window (limit=2 -> allowed/block/peek/reset) doğrulandı ve geçici tanı anahtarı temizlendi.`
    );
  } finally {
    await adapter.reset(probeKey).catch(() => {});
  }
}

main().catch((err) => {
  const rawMsg =
    err instanceof Error ? err.message : "Beklenmeyen bağlantı veya doğrulama hatası.";
  const safeMsg = rawMsg.replace(/https?:\/\/\S+/gi, "[redacted-url]");
  console.error(`[RateLimit Doğrulama] BAŞARISIZ: ${safeMsg}`);
  process.exit(1);
});
