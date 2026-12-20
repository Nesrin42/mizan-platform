import fs from "node:fs";
import path from "node:path";

const strictProd = process.argv.includes("--strict-prod");

// Yerel çalıştırmada .env.local öncelikli olacak şekilde .env dosyalarını yükle (process.loadEnvFile mevcut anahtarları ezmez)
if (typeof process.loadEnvFile === "function") {
  for (const envName of [".env.local", ".env"]) {
    const filePath = path.join(process.cwd(), envName);
    if (fs.existsSync(filePath)) {
      try {
        process.loadEnvFile(filePath);
      } catch {
        // Hatalı satır varsa yoksay
      }
    }
  }
}

function isSet(name) {
  const val = process.env[name];
  return typeof val === "string" && val.trim().length > 0;
}

function lenInfo(name) {
  const val = process.env[name];
  return typeof val === "string" ? val.trim().length : 0;
}

const WEAK_PLACEHOLDER_SECRETS = new Set([
  "mizan-dev-local-hmac-secret-change-in-prod-2026",
  "replace-with-a-strong-32-char-random-secret",
  "changeme",
  "secret",
]);

function isStrongAuthSecret() {
  const val = process.env.MIZAN_AUTH_SECRET?.trim() ?? "";
  return val.length >= 32 && !WEAK_PLACEHOLDER_SECRETS.has(val);
}

function isPlaceholderAuthSecret() {
  const val = process.env.MIZAN_AUTH_SECRET?.trim() ?? "";
  return val.length > 0 && WEAK_PLACEHOLDER_SECRETS.has(val);
}

const requiredProd = [
  {
    name: "DATABASE_URL",
    ok: isSet("DATABASE_URL"),
    note: "PostgreSQL / Neon veritabanı bağlantısı (Vercel üretimde zorunlu)",
  },
  {
    name: "MIZAN_AUTH_SECRET",
    ok: isStrongAuthSecret(),
    note: isPlaceholderAuthSecret()
      ? "Örnek/varsayılan yer tutucu değer algılandı — üretimde benzersiz ve en az 32 karakterli değer gerekir"
      : `Oturum HMAC imza anahtarı (en az 32 karakter önerilir; mevcut uzunluk: ${lenInfo("MIZAN_AUTH_SECRET")})`,
  },
];

const forceLocalStoreActive =
  (process.env.MIZAN_FORCE_LOCAL_STORE ?? "").trim() === "1";
const isProductionRuntime =
  (process.env.NODE_ENV ?? "").trim() === "production" ||
  (process.env.VERCEL_ENV ?? "").trim() === "production";

const securityControls = [
  {
    name: "CRON_SECRET",
    ok: isSet("CRON_SECRET"),
    note: "/api/cron/kvkk-cleanup yetkilendirme anahtarı",
  },
  {
    name: "PLATFORM_ADMIN_EMAILS",
    ok: isSet("PLATFORM_ADMIN_EMAILS"),
    note: "GET /api/demo platform yöneticisi e-posta listesi",
  },
  {
    name: "ALLOW_DEMO_SWITCH",
    ok: (process.env.ALLOW_DEMO_SWITCH ?? "false").trim().toLowerCase() !== "true",
    note: `Canlıda 'false' veya tanımsız olmalı (mevcut durum: ${isSet("ALLOW_DEMO_SWITCH") ? "tanımlı" : "tanımsız"})`,
  },
  {
    name: "ALLOW_DEMO_SEED",
    ok: (process.env.ALLOW_DEMO_SEED ?? "false").trim().toLowerCase() !== "true",
    note: `Canlıda 'false' veya tanımsız olmalı (mevcut durum: ${isSet("ALLOW_DEMO_SEED") ? "tanımlı" : "tanımsız"})`,
  },
  {
    name: "MIZAN_FORCE_LOCAL_STORE",
    ok: !forceLocalStoreActive,
    note: `Canlıda '1' olmamalı; aksi halde DATABASE_URL yerine yerel JSON depo kullanılır (mevcut durum: ${
      isSet("MIZAN_FORCE_LOCAL_STORE")
        ? forceLocalStoreActive
          ? "HATA: '1' aktif"
          : "tanımlı ('1' değil)"
        : "tanımsız"
    })`,
  },
];

const upstashReady =
  isSet("UPSTASH_REDIS_REST_URL") && isSet("UPSTASH_REDIS_REST_TOKEN");
const mailFromSet = isSet("MAIL_FROM");
const smtpFromSet = isSet("SMTP_FROM");
const hasMailSender = mailFromSet || smtpFromSet;
const smtpPortSet = isSet("SMTP_PORT");
const smtpSecureSet = isSet("SMTP_SECURE");
const resendReady = hasMailSender && isSet("RESEND_API_KEY");
const smtpReady =
  hasMailSender &&
  isSet("SMTP_HOST") &&
  isSet("SMTP_USER") &&
  isSet("SMTP_PASS");

const optionalServices = [
  {
    name: "Upstash Redis (Rate Limit)",
    ok: upstashReady,
    note: upstashReady
      ? "UPSTASH_REDIS_REST_URL ve UPSTASH_REDIS_REST_TOKEN tanımlı"
      : "Eksik — sunucusuz ortamda bellek içi yedek moda düşer",
  },
  {
    name: "E-posta Servisi (Resend veya SMTP)",
    ok: resendReady || smtpReady,
    note: resendReady
      ? `Resend yapılandırması (${mailFromSet ? "MAIL_FROM" : "SMTP_FROM"} + RESEND_API_KEY) hazır`
      : smtpReady
      ? `SMTP yapılandırması (${mailFromSet ? "MAIL_FROM" : "SMTP_FROM"} + SMTP_*) hazır`
      : "Eksik — davet/şifre sıfırlama e-postaları yalnızca geliştirme yedeğinde kalır",
  },
  {
    name: "SMTP Ek Parametreleri (SMTP_FROM, SMTP_PORT, SMTP_SECURE)",
    ok: !isSet("SMTP_HOST") || hasMailSender,
    note: `SMTP_FROM: ${smtpFromSet ? "tanımlı" : mailFromSet ? "tanımsız (MAIL_FROM kullanılıyor)" : "tanımsız"} | SMTP_PORT: ${smtpPortSet ? "tanımlı" : "varsayılan 587"} | SMTP_SECURE: ${smtpSecureSet ? "tanımlı" : "otomatik (465 => true)"}`,
  },
  {
    name: "NEXT_PUBLIC_SITE_URL",
    ok: isSet("NEXT_PUBLIC_SITE_URL"),
    note: "SEO kanonik URL, sitemap ve e-posta bağlantı kökü",
  },
];

function printSection(title, items) {
  console.log(`\n=== ${title} ===`);
  for (const item of items) {
    const tag = item.ok ? "[HAZIR]" : "[EKSIK/UYARI]";
    console.log(`${tag.padEnd(14)} ${item.name} -> ${item.note}`);
  }
}

console.log("MİZAN Ortam Değişkeni Durum Özeti (gizli değerler yazdırılmaz)");
printSection("Zorunlu Üretim Değişkenleri", requiredProd);
printSection("Güvenlik ve Erişim Kontrolleri", securityControls);
printSection("Opsiyonel Harici Servisler", optionalServices);

if ((strictProd || isProductionRuntime) && forceLocalStoreActive) {
  console.error(
    "\nHATA: Canlı/production ortamında MIZAN_FORCE_LOCAL_STORE='1' olamaz; PostgreSQL veritabanı bağlantısı devre dışı kalır."
  );
  process.exit(1);
}

const missingCritical = requiredProd.filter((item) => !item.ok);
if (strictProd && missingCritical.length > 0) {
  console.error(
    `\nHATA (--strict-prod): ${missingCritical.map((i) => i.name).join(", ")} eksik veya yetersiz.`
  );
  process.exit(1);
}

console.log("\nKontrol tamamlandı.");
