# MİZAN — Kurumsal Yapay Zeka Biyomekanik ve Performans Platformu

MİZAN; spor kulüpleri, akademiler, fizyoterapi klinikleri, performans stüdyoları ve spor bilimleri merkezleri için geliştirilmiş, standart kamera üzerinden çalışan sensörsüz 2B/3B hareket analizi ve çok kiracılı (multi-tenant) B2B SaaS platformudur.

## Temel Yetkinlikler

- **Gerçek Zamanlı Poz ve Eklem Açısı Analizi:** `@mediapipe/tasks-vision` ile cihaz içi (edge) 33 eklem noktası tespiti; kamera akışı tarayıcı dışına aktarılmaz.
- **Kuvvet & Core Motoru:** Şınav, Mekik ve Statik Duruş (Plank) için başlangıç/iniş/kalkış faz takibi, tam ve yarım tekrar ayrımı ve doğru formda kalma süresi ölçümü.
- **Branş Biyomekaniği:** Basketbol Serbest Atış, Tenis Servisi ve Dart Atışı için kalibre edilmiş eklem açısı hedefleri ve form skorlama.
- **Eşzamanlı 2B + 3B İskelet Görselleştirme:** `Three.js` tabanlı 3B iskelet görüntüleyici; kişi kadrajdan çıktığında son geçerli pozu korur ve kişi döndüğünde canlı takibi sürdürür.
- **Türkçe Sesli Koçluk:** Web Speech API üzerinden anlık Türkçe teknik yönlendirme.
- **Çok Kiracılı B2B Mimari & RBAC:** Kurum bazlı veri izolasyonu (`organizationId`), imzalı `httpOnly` oturum çerezi (`mizan_b2b_session`) ve `ORG_ADMIN`, `COACH`, `ATHLETE` rol yetkilendirmesi.
- **Sporcu Kadrosu & Program Atama:** Takım/sporcu yönetimi, sporcuya özel canlı analiz başlatma, antrenör inceleme notları ve görev uyum takibi.
- **Kurumsal Analitik & White-Label Dışa Aktarım:** Oturum karşılaştırma (`A vs B`), hata dağılımı, tekil/çoklu ilerleme Türkçe PDF (`pdfmake`), UTF-8 CSV ve JSON indirme.

## Teknoloji Yığını

- **Framework:** Next.js 16.5.1 (App Router, Turbopack, Cache Components)
- **Arayüz:** React 19.3.1, TypeScript 5, Tailwind CSS v4, `lucide-react`
- **Görüntü İşleme & 3B:** `@mediapipe/tasks-vision`, `three`
- **Raporlama:** `pdfmake` (yerleşik Roboto UTF-8 Türkçe desteği)

## Sayfa ve API Mimarisi

### Halka Açık B2B Sayfalar (SEO & Metadata)
- `/` — Kurumsal B2B vitrin, sektörel çözüm sekmeleri, paketler, SSS ve çalışma alanı özeti
- `/branslar` — 6 hareket ve branş için ideal açı rehberleri ve kurumsal kullanım senaryoları
- `/demo` — Kurumsal demo ve pilot kurulum talep formu (`POST /api/demo`)
- `/gizlilik` — Cihaz içi işleme ve KVKK veri güvenliği ilkeleri
- `/robots.ts` ve `/sitemap.ts` — Arama motoru indeksleme kuralları ve site haritası

### Uygulama Çalışma Alanı & API Uç Noktaları
- `/analiz` — Canlı 2B/3B kamera/video analiz stüdyosu ve antrenman geçmişi paneli
- `/dogrulama` — Bilimsel Doğrulama Laboratuvarı (MAE, RMSE, Pearson *r* ve Bland-Altman analizi)
- `/sporcular` ve `/sporcular/[id]` — Sporcu kadrosu, takım oluşturma, detay dosyası ve antrenör notları
- `/gelisim` — Kurumsal gelişim analitiği, `A vs B` oturum kıyaslama, CSV/JSON/PDF dışa aktarım
- `/program` — Kurumsal program görev atamaları ve haftalık kişisel plan
- `/kurum` — Kurum ayarları, white-label PDF başlığı, KVKK politikası, ekip rol yönetimi ve denetim günlüğü
- `/giris` — Kurumsal giriş, yeni kurum kaydı ve tek tıkla demo rol/kurum değiştirici
- `/profil` — Sporcu/kullanıcı ayarları ve hedefler
- `/api/auth/*`, `/api/org/*`, `/api/athletes/*`, `/api/teams`, `/api/assignments/*`, `/api/sessions/*`, `/api/demo`, `/api/cron/kvkk-cleanup`

## Yerel Kurulum ve Çalıştırma

1. Bağımlılıkları yükleyin:
   ```bash
   npm install
   ```
2. Ortam değişkenlerini ayarlayın (`.env.example` dosyasını `.env.local` olarak kopyalayın):
   ```bash
   cp .env.example .env.local
   ```
3. PostgreSQL & Prisma (İsteğe Bağlı Üretim Veritabanı):
   `DATABASE_URL` tanımlandığında API uç noktaları doğrudan PostgreSQL (`prisma/schema.prisma`) üzerinden çalışır; `DATABASE_URL` yoksa platform otomatik olarak yerel JSON / Demo Sandbox moduna düşer.
   ```bash
   npx prisma generate
   npx prisma db push
   npx tsx prisma/seed.ts
   ```
4. Geliştirme sunucusunu başlatın:
   ```bash
   npm run dev
   ```
5. Doğrulama, testler ve üretim derlemesi komutları:
   ```bash
   npm test
   npx eslint .
   npx tsc --noEmit
   npm run build
   ```
   > **Prisma Migration Altyapısı Notu:** Geliştirme sırasında hızlı şema prototiplemesi için `npx prisma db push` kullanılabilir; kalıcı üretim dağıtımlarında şema değişikliklerinin sürüm takibi için `npx prisma migrate dev --name <degisiklik>` (üretimde `npx prisma migrate deploy`) kullanılması önerilir.

## Ortam Değişkenleri

Tüm değişkenler [`.env.example`](.env.example) dosyasında belgelenmiştir:
- `DATABASE_URL`: PostgreSQL bağlantı dizesi (tanımlandığında Prisma ORM aktif olur; tanımlı değilse yerel JSON fallback çalışır).
- `NEXT_PUBLIC_SITE_URL`: Yayınlanan uygulamanın kanonik URL adresi (`sitemap.xml`, `robots.txt`, OpenGraph `metadataBase`).
- `MIZAN_AUTH_SECRET`: Oturum çerezlerini imzalamak için kullanılan gizli HMAC-SHA256 anahtarı (üretimde en az 32 karakterli güçlü rastgele bir değer zorunludur).
- `MIZAN_DEMO_PASSWORD` *(seed için gerekli)*: `npx tsx prisma/seed.ts` çalıştırılırken demo hesaplara atanacak en az 12 karakterli parola (üretimde `ALLOW_DEMO_SEED=true` olmadıkça demo seed devre dışıdır).
- `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` *(opsiyonel, önerilen)*: Serverless ortamlarda dağıtık API hız sınırlama (rate limit) için Upstash Redis REST bilgileri; tanımlı değilse süreç içi bellek fallback modu devreye girer.
- `MAIL_FROM` ve (`RESEND_API_KEY` veya `SMTP_HOST`/`SMTP_PORT`/`SMTP_USER`/`SMTP_PASS`) *(kurumsal üye daveti için gerekli)*: Tek kullanımlık kurumsal davet e-postalarının gönderimi için kullanılır; yapılandırılmazsa davet API'si HTTP `503` döner.
- `CRON_SECRET` *(opsiyonel)*: `/api/cron/kvkk-cleanup` uç noktasının KVKK saklama süresi dolmuş seans ve denetim kayıtlarını temizlemesi için gereken Bearer gizli anahtarı.
- `MIZAN_DATA_DIR` *(opsiyonel)*: Sunucu veri deposu dizini. Belirtilmezse yerel ortamda `./.mizan-data`, Vercel/Netlify serverless ortamında `/tmp/mizan-data` kullanılır.

> **Güvenlik ve Bakım Kılavuzu:** Eski demo hesaplarının denetimi/devre dışı bırakılması, rollback adımları, Redis doğrulama (`npm run security:verify-redis`) ve HTTP güvenlik başlıkları için [docs/SECURITY_OPERATIONS.md](docs/SECURITY_OPERATIONS.md) dosyasına bakın.

## Hazır Demo Hesapları (`/giris`)

Demo hesapları yalnızca yerel/geliştirme değerlendirmesi için `MIZAN_DEMO_PASSWORD` ortam değişkeni ile seed edilir ve varsayılan olarak üretim ortamında demo hesap geçişi (`ALLOW_DEMO_SWITCH`) kapalıdır:
- **Kurum Yöneticisi (`ORG_ADMIN`):** `yonetici@mizan-demo.tr` (Anadolu Performans Akademisi)
- **Antrenör (`COACH`):** `antrenor@mizan-demo.tr` (Anadolu Performans Akademisi)
- **Sporcu (`ATHLETE`):** `sporcu@mizan-demo.tr` (Anadolu Performans Akademisi)
- **İkinci Kurum Yöneticisi (`ORG_ADMIN`):** `klinik@mizan-demo.tr` (Boğaziçi Fizyoterapi Kliniği)

## Vercel / Netlify Canlıya Alma Notları

1. Depoyu Vercel veya Netlify projenize bağlayın (`Build Command: npm run build`, `Install Command: npm install`).
2. `NEXT_PUBLIC_SITE_URL` ve güçlü bir `MIZAN_AUTH_SECRET` değerini Environment Variables alanına ekleyin.
3. Mevcut sunucu depo katmanı `lib/server/store.ts` serverless ortamlarda yazılabilir `/tmp/mizan-data` dizinini kullanır; kalıcı çok sunuculu üretim verisi için bu depo arayüzü PostgreSQL/Prisma gibi harici bir veritabanına bağlanabilir.
