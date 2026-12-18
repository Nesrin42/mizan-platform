import { existsSync, readFileSync } from "fs";
import path from "path";
import {
  getRateLimitBackendMode,
  UpstashRedisRateLimitAdapter,
} from "../lib/server/rateLimit";

function loadDotEnvIfNeeded() {
  if (
    process.env.UPSTASH_REDIS_REST_URL?.trim() &&
    process.env.UPSTASH_REDIS_REST_TOKEN?.trim()
  ) {
    return;
  }
  const envPath = path.join(process.cwd(), ".env");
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

async function main() {
  loadDotEnvIfNeeded();

  const mode = getRateLimitBackendMode();
  const restUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const restToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (mode !== "upstash-redis" || !restUrl || !restToken) {
    console.log(
      "[RateLimit Doğrulama] UPSTASH_REDIS_REST_URL veya UPSTASH_REDIS_REST_TOKEN tanımlı değil.\n" +
        "Durum: IN-MEMORY FALLBACK (tekil sunucu/örnek belleği). Serverless dağıtımda dağıtık hız sınırlama için Vercel'e Upstash Redis ortam değişkenlerini ekleyin."
    );
    return;
  }

  const probeKey = `diag:health:${Date.now()}`;
  const adapter = new UpstashRedisRateLimitAdapter({
    restUrl,
    restToken,
    timeoutMs: 3000,
  });

  const decision = await adapter.consume(probeKey, {
    limit: 5,
    windowMs: 10_000,
  });

  if (adapter.didFallbackOnLastCall()) {
    console.error(
      "[RateLimit Doğrulama] BAŞARISIZ: Upstash Redis bağlantısı kurulamadı; bellek içi fallback moduna düşüldü."
    );
    process.exit(1);
  }

  // Tanı anahtarını temizle
  await fetch(`${restUrl.replace(/\/+$/, "")}/del/${encodeURIComponent(`mizan:rl:${probeKey}`)}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${restToken}` },
  }).catch(() => {});

  console.log(
    `[RateLimit Doğrulama] BAŞARILI: Upstash Redis atomik sliding-window çalışıyor (allowed=${decision.allowed}, remaining=${decision.remaining}).`
  );
}

main().catch(() => {
  console.error("[RateLimit Doğrulama] Beklenmeyen bağlantı hatası.");
  process.exit(1);
});
