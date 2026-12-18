# MİZAN Güvenlik ve Operasyon Kılavuzu

## 1. Canlı Veritabanındaki Eski Demo Hesaplarının Denetimi ve Bakımı

### Önce Yedek Alın (Zorunlu)
Herhangi bir yazma/güncelleme öncesinde veritabanının tam yedeğini alın:
```bash
pg_dump "$DATABASE_URL" --format=custom --file="mizan-pre-demo-cleanup.dump"
```
Ayrıca bakım betiği (`--mode=deactivate`, `--mode=rotate`, `--mode=remove`), değişiklik yapmadan önce otomatik olarak `.mizan-backups/demo-users-*.json` içine (Git tarafından yoksayılan) yerel bir geri dönüş anlık görüntüsü kaydeder.

### Adım 1: Salt-Okunur Denetim
```bash
npm run security:demo-audit
```
Bu komut veritabanını değiştirmeden `isDemoAccount = true` veya `@mizan-demo.tr` uzantılı hesapları ve bağlı sporcu profillerini raporlar.

### Adım 2: Kontrollü Müdahale Seçenekleri
1. **Önerilen (Veri Bütünlüğünü Koruyarak Kilitleme):**
   ```bash
   npx tsx scripts/demo-accounts-audit.ts --mode=deactivate --confirm-maintenance
   ```
   Hesapları silmeden `status = "suspended"` yapar ve parolalarını kriptografik olarak rastgele 32 baytlık değerlerle değiştirir (geçmiş seans ve denetim günlüğü referansları korunur).
2. **Yalnızca Parola Yenileme:**
   ```bash
   npx tsx scripts/demo-accounts-audit.ts --mode=rotate --random --confirm-maintenance
   ```
3. **Kullanıcı Kayıtlarını Kaldırma (Çift Onay Gerektirir):**
   ```bash
   npx tsx scripts/demo-accounts-audit.ts --mode=remove --confirm-maintenance --confirm-delete-demo-users
   ```

### Adım 3: Geri Dönüş (Rollback)
Bir işlem sonrasında önceki durum geri alınmak istenirse oluşturulan `.mizan-backups` dosyasıyla geri yükleme yapılabilir:
```bash
npx tsx scripts/demo-accounts-audit.ts --mode=restore --backup=".mizan-backups/<dosya-adi>.json" --confirm-maintenance
```

---

## 2. Upstash Redis Rate Limit Davranışı

- **Ortam değişkenleri tanımlıysa** (`UPSTASH_REDIS_REST_URL` ve `UPSTASH_REDIS_REST_TOKEN`): Tüm serverless örnekler arasında paylaşılan atomik Lua `ZREMRANGEBYSCORE` + `ZADD` kayar pencere hız sınırlayıcı çalışır.
- **Ortam değişkenleri eksikse**: Uygulama kilitlenmez; güvenli biçimde süreç içi `InMemorySlidingWindowLimiter` yedek moduna düşer (yalnızca tek sunucu örneği içinde koruma sağlar) ve üretimde bir kez uyarı verir.
- **Redis erişilemezse / zaman aşımına uğrarsa**: 1500 ms zaman aşımından sonra bellek içi yedek moda geçer ve gizli URL/token yazdırmadan tek seferlik uyarı üretir.
- **Doğrulama Komutu:**
  ```bash
  npm run security:verify-redis
  ```

---

## 3. Kurumsal Davet E-posta Sistemi

- **Desteklenen Sağlayıcılar:**
  1. **Resend API:** `RESEND_API_KEY` + `MAIL_FROM`
  2. **Standart SMTP (`nodemailer`):** `SMTP_HOST` + `SMTP_PORT` (`SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`) + `MAIL_FROM`
- **Güvenlik Davranışı:**
  - Davet bağlantısı ve HMAC belirteci sunucu loglarına yazdırılmaz.
  - E-posta servisi yapılandırılmadığında veya SMTP/API gönderimi başarısız olduğunda HTTP `503` / `502` döndürülür ve bekleyen davet kullanıcısı geri alınarak sistemin "başarılıymış gibi" davranması engellenir.
