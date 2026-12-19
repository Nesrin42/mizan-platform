import fs from "node:fs";
import path from "node:path";

const strictProd = process.argv.includes("--strict-prod");

// Yerel çalıştırmada .env ve .env.local varsa yükle (yoksa sessizce atla)
if (typeof process.loadEnvFile === "function") {
  for (const envName of [".env", ".env.local"]) {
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

const requiredProd = [
  {
    name: "DATABASE_URL",
    ok: isSet("DATABASE_URL"),
    note: "PostgreSQL / Neon veritabanı bağlantısı (Vercel üretimde zorunlu)",
  },
  {
    name: "MIZAN_AUTH_SECRET",
    ok: lenInfo("MIZAN_AUTH_SECRET") >= 32,
    note: `Oturum HMAC imza anahtarı (en az 32 karakter önerilir; mevcut uzunluk: ${lenInfo("MIZAN_AUTH_SECRET")})`,
  },
];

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
];

const upstashReady =
  isSet("UPSTASH_REDIS_REST_URL") && isSet("UPSTASH_REDIS_REST_TOKEN");
const resendReady = isSet("MAIL_FROM") && isSet("RESEND_API_KEY");
const smtpReady =
  isSet("MAIL_FROM") &&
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
      ? "Resend yapılandırması (MAIL_FROM + RESEND_API_KEY) hazır"
      : smtpReady
      ? "SMTP yapılandırması (MAIL_FROM + SMTP_*) hazır"
      : "Eksik — davet/şifre sıfırlama e-postaları yalnızca geliştirme yedeğinde kalır",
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

const missingCritical = requiredProd.filter((item) => !item.ok);
if (strictProd && missingCritical.length > 0) {
  console.error(
    `\nHATA (--strict-prod): ${missingCritical.map((i) => i.name).join(", ")} eksik veya yetersiz.`
  );
  process.exit(1);
}

console.log("\nKontrol tamamlandı.");
