import { randomBytes } from "crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import path from "path";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../lib/server/auth";

type MaintenanceMode =
  | "audit"
  | "deactivate"
  | "rotate"
  | "remove"
  | "restore";

const TARGET_DEMO_ACCOUNTS = [
  { id: "user-admin-1", email: "yonetici@mizan-demo.tr" },
  { id: "user-coach-1", email: "antrenor@mizan-demo.tr" },
  { id: "user-athlete-1", email: "sporcu@mizan-demo.tr" },
  { id: "user-admin-2", email: "klinik@mizan-demo.tr" },
] as const;

const EXPECTED_DEMO_COUNT = TARGET_DEMO_ACCOUNTS.length; // 4

interface BackupUserRecord {
  id: string;
  organizationId: string;
  email: string;
  name: string;
  role: string;
  status: string;
  title: string | null;
  isDemoAccount: boolean;
  passwordHash: string;
  createdAtIso: string;
  linkedAthleteIds: string[];
}

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  if (local.length <= 2) return `${local[0] ?? "*"}*@${domain}`;
  return `${local.slice(0, 2)}***${local.slice(-1)}@${domain}`;
}

function loadDotEnvIfNeeded() {
  if (process.env.DATABASE_URL?.trim()) return;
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

function getArgValue(name: string): string | undefined {
  const prefix = `--${name}=`;
  const hit = process.argv.find((arg) => arg.startsWith(prefix));
  return hit ? hit.slice(prefix.length).trim() : undefined;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

function validateTargetDemoSet(
  rows: Array<{ id: string; email: string; isDemoAccount: boolean }>
): { ok: true } | { ok: false; error: string } {
  if (rows.length !== EXPECTED_DEMO_COUNT) {
    return {
      ok: false,
      error: `Güvenlik kilidi: Tam olarak ${EXPECTED_DEMO_COUNT} hedef demo hesabı bekleniyordu, ancak ${rows.length} kayıt bulundu. İşlem durduruldu.`,
    };
  }

  const targetById = new Map<string, string>(
    TARGET_DEMO_ACCOUNTS.map((t) => [t.id, t.email.toLowerCase()])
  );

  for (const row of rows) {
    const expectedEmail = targetById.get(row.id);
    if (!expectedEmail || row.email.toLowerCase() !== expectedEmail) {
      return {
        ok: false,
        error: `Güvenlik kilidi: Beklenmeyen hesap eşleşmesi tespit edildi (id=${row.id}). İşlem durduruldu.`,
      };
    }
    if (!row.isDemoAccount) {
      return {
        ok: false,
        error: `Güvenlik kilidi: ${row.id} kaydında isDemoAccount=true bayrağı bulunmuyor. İşlem durduruldu.`,
      };
    }
  }

  return { ok: true };
}

function writeRollbackSnapshot(rows: BackupUserRecord[], mode: string): string {
  const backupDir = path.join(process.cwd(), ".mizan-backups");
  mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const filePath = path.join(backupDir, `demo-users-${mode}-${stamp}.json`);
  writeFileSync(
    filePath,
    JSON.stringify(
      {
        version: 2,
        createdAtIso: new Date().toISOString(),
        mode,
        expectedCount: EXPECTED_DEMO_COUNT,
        users: rows,
      },
      null,
      2
    ),
    { encoding: "utf8", mode: 0o600 }
  );
  return filePath;
}

async function main() {
  loadDotEnvIfNeeded();

  const rawMode = (getArgValue("mode") || "audit") as MaintenanceMode;
  const validModes: MaintenanceMode[] = [
    "audit",
    "deactivate",
    "rotate",
    "remove",
    "restore",
  ];
  if (!validModes.includes(rawMode)) {
    console.error(
      `Geçersiz --mode değeri. Geçerli değerler: ${validModes.join(", ")}`
    );
    process.exit(1);
  }

  const isDryRun = hasFlag("dry-run");
  if (isDryRun && hasFlag("confirm-maintenance")) {
    console.error(
      "Güvenlik kilidi: --dry-run ve --confirm-maintenance bayrakları aynı anda kullanılamaz."
    );
    process.exit(1);
  }

  if (!process.env.DATABASE_URL?.trim()) {
    console.error(
      "DATABASE_URL tanımlı değil. İşlem öncesi bağlantı dizesini ortam değişkeni veya .env üzerinden tanımlayın."
    );
    process.exit(1);
  }

  const prisma = new PrismaClient();

  try {
    if (rawMode === "restore") {
      const backupArg = getArgValue("backup");
      if (!backupArg) {
        console.error("--backup=<dosya_yolu> parametresi belirtilmelidir.");
        process.exit(1);
      }
      const resolvedBackup = path.resolve(backupArg);
      if (!existsSync(resolvedBackup)) {
        console.error("Belirtilen yedek dosyası bulunamadı.");
        process.exit(1);
      }

      const parsed = JSON.parse(readFileSync(resolvedBackup, "utf8")) as {
        users?: BackupUserRecord[];
      };
      const snapshotUsers = parsed.users ?? [];
      const setCheck = validateTargetDemoSet(snapshotUsers);
      if (!setCheck.ok) {
        console.error(setCheck.error);
        process.exit(1);
      }

      if (isDryRun) {
        console.log(
          `[DRY-RUN | restore] ${snapshotUsers.length} demo kullanıcısı ve bağlı sporcu referansları geri yüklenmeye hazır. Veritabanında değişiklik yapılmadı.`
        );
        return;
      }

      if (!hasFlag("confirm-maintenance")) {
        console.error(
          "Geri yükleme için --confirm-maintenance bayrağı zorunludur."
        );
        process.exit(1);
      }

      await prisma.$transaction(
        async (tx) => {
          for (const u of snapshotUsers) {
            await tx.user.upsert({
              where: { id: u.id },
              update: {
                status: u.status,
                title: u.title,
                isDemoAccount: u.isDemoAccount,
                passwordHash: u.passwordHash,
              },
              create: {
                id: u.id,
                organizationId: u.organizationId,
                email: u.email,
                name: u.name,
                role: u.role,
                status: u.status,
                title: u.title,
                isDemoAccount: u.isDemoAccount,
                passwordHash: u.passwordHash,
                createdAt: u.createdAtIso ? new Date(u.createdAtIso) : new Date(),
              },
            });

            if (Array.isArray(u.linkedAthleteIds) && u.linkedAthleteIds.length > 0) {
              await tx.athleteProfile.updateMany({
                where: {
                  id: { in: u.linkedAthleteIds },
                  organizationId: u.organizationId,
                },
                data: { userId: u.id },
              });
            }
          }
        },
        { maxWait: 10000, timeout: 25000 }
      );

      console.log(
        `Geri yükleme atomik işlem (transaction) içinde tamamlandı: ${snapshotUsers.length} kullanıcı kaydı geri yüklendi.`
      );
      return;
    }

    // Salt-okunur hedef tespiti (SET TRANSACTION READ ONLY)
    const demoUsers: BackupUserRecord[] = await prisma.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY");
        const found = await tx.user.findMany({
          where: {
            OR: TARGET_DEMO_ACCOUNTS.map((t) => ({
              id: t.id,
              email: t.email,
            })),
          },
          select: {
            id: true,
            organizationId: true,
            email: true,
            name: true,
            role: true,
            status: true,
            title: true,
            isDemoAccount: true,
            passwordHash: true,
            createdAt: true,
            athletes: {
              select: { id: true },
            },
          },
          orderBy: { createdAt: "asc" },
        });

        return found.map((u) => ({
          id: u.id,
          organizationId: u.organizationId,
          email: u.email,
          name: u.name,
          role: u.role,
          status: u.status,
          title: u.title,
          isDemoAccount: u.isDemoAccount,
          passwordHash: u.passwordHash,
          createdAtIso: u.createdAt.toISOString(),
          linkedAthleteIds: u.athletes.map((a) => a.id),
        }));
      },
      { maxWait: 10000, timeout: 25000 }
    );

    const setCheck = validateTargetDemoSet(demoUsers);

    if (rawMode === "audit" || isDryRun) {
      console.log(
        `[${isDryRun ? `DRY-RUN | ${rawMode}` : "DENETİM"}] Salt-okunur veritabanı incelemesi:`
      );
      console.log(
        `- Hedeflenen 4 demo hesabından eşleşen kayıt sayısı: ${demoUsers.length}/${EXPECTED_DEMO_COUNT}`
      );
      console.log(
        `- Tam set ve isDemoAccount doğrulaması: ${setCheck.ok ? "GEÇTİ" : `BAŞARISIZ (${setCheck.error})`}`
      );

      for (const u of demoUsers) {
        const plannedAction =
          rawMode === "deactivate"
            ? "status -> 'suspended' + 48 bayt rastgele CSPRNG parola hash yenileme"
            : rawMode === "rotate"
            ? "parola hash yenileme"
            : rawMode === "remove"
            ? "bağlı sporcu userId ayırma + kullanıcı kaydı silme"
            : "yalnızca inceleme";
        console.log(
          `  • id=${u.id} | email=${maskEmail(u.email)} | org=${u.organizationId} | role=${u.role} | status=${u.status} | linkedAthletes=${u.linkedAthleteIds.length} | plan=${plannedAction}`
        );
      }

      if (isDryRun) {
        if (!setCheck.ok) {
          console.error(setCheck.error);
          process.exit(1);
        }
        console.log(
          "DRY-RUN tamamlandı: Veritabanına hiçbir yazma işlemi yapılmadı."
        );
      }
      return;
    }

    if (!hasFlag("confirm-maintenance")) {
      console.error(
        `Güvenlik kilidi: '--mode=${rawMode}' veritabanında değişiklik yapar. Önce '--dry-run' ile kontrol edin, onay için '--confirm-maintenance' ekleyin.`
      );
      process.exit(1);
    }

    if (!setCheck.ok) {
      console.error(setCheck.error);
      process.exit(1);
    }

    const backupPath = writeRollbackSnapshot(demoUsers, rawMode);
    if (!existsSync(backupPath)) {
      console.error("Geri dönüş yedeği yazılamadığı için işlem durduruldu.");
      process.exit(1);
    }
    console.log(`Geri dönüş yedeği doğrulandı: ${backupPath}`);

    if (rawMode === "deactivate") {
      const deactivatedCount = await prisma.$transaction(
        async (tx) => {
          let count = 0;
          for (const u of demoUsers) {
            const randomSecret = randomBytes(48).toString("hex");
            const nextHash = hashPassword(randomSecret);
            const updated = await tx.user.updateMany({
              where: {
                id: u.id,
                email: u.email,
                isDemoAccount: true,
              },
              data: {
                status: "suspended",
                passwordHash: nextHash,
              },
            });
            if (updated.count !== 1) {
              throw new Error(
                `Beklenen tekil güncelleme doğrulanamadı (${u.id}); işlem geri alınıyor.`
              );
            }
            count += updated.count;
          }

          if (count !== EXPECTED_DEMO_COUNT) {
            throw new Error(
              `Etkilenen kayıt sayısı ${EXPECTED_DEMO_COUNT} olmadığı için işlem geri alınıyor.`
            );
          }
          return count;
        },
        { maxWait: 10000, timeout: 25000 }
      );

      console.log(
        `Tamamlandı (atomik transaction): ${deactivatedCount}/${EXPECTED_DEMO_COUNT} demo hesabı askıya alındı (status='suspended') ve rastgele parolalarla erişime kapatıldı.`
      );
      return;
    }

    if (rawMode === "rotate") {
      const useRandom = hasFlag("random");
      const explicitPassword = process.env.MIZAN_DEMO_PASSWORD?.trim();
      if (!useRandom && (!explicitPassword || explicitPassword.length < 14)) {
        console.error(
          "Parola yenilemek için '--random' bayrağını ekleyin veya en az 14 karakterli MIZAN_DEMO_PASSWORD ortam değişkenini tanımlayın."
        );
        process.exit(1);
      }

      const rotatedCount = await prisma.$transaction(
        async (tx) => {
          let count = 0;
          for (const u of demoUsers) {
            const nextSecret = useRandom
              ? randomBytes(48).toString("hex")
              : explicitPassword!;
            const nextHash = hashPassword(nextSecret);
            const updated = await tx.user.updateMany({
              where: {
                id: u.id,
                email: u.email,
                isDemoAccount: true,
              },
              data: { passwordHash: nextHash },
            });
            if (updated.count !== 1) {
              throw new Error(
                `Beklenen tekil güncelleme doğrulanamadı (${u.id}); işlem geri alınıyor.`
              );
            }
            count += updated.count;
          }
          if (count !== EXPECTED_DEMO_COUNT) {
            throw new Error("Etkilenen kayıt sayısı 4 değil; geri alınıyor.");
          }
          return count;
        },
        { maxWait: 10000, timeout: 25000 }
      );

      console.log(
        `Tamamlandı (atomik transaction): ${rotatedCount}/${EXPECTED_DEMO_COUNT} demo kullanıcısının parolası yenilendi.`
      );
      return;
    }

    if (rawMode === "remove") {
      if (!hasFlag("confirm-delete-demo-users")) {
        console.error(
          "Kullanıcı silme işlemi için '--confirm-delete-demo-users' bayrağı da eklenmelidir."
        );
        process.exit(1);
      }

      const ids = demoUsers.map((u) => u.id);
      const deletedCount = await prisma.$transaction(
        async (tx) => {
          await tx.athleteProfile.updateMany({
            where: { userId: { in: ids } },
            data: { userId: null },
          });
          const res = await tx.user.deleteMany({
            where: {
              id: { in: ids },
              email: { endsWith: "@mizan-demo.tr" },
              isDemoAccount: true,
            },
          });
          if (res.count !== EXPECTED_DEMO_COUNT) {
            throw new Error(
              `Silinecek kayıt sayısı ${EXPECTED_DEMO_COUNT} değil (${res.count}); işlem geri alınıyor.`
            );
          }
          return res.count;
        },
        { maxWait: 10000, timeout: 25000 }
      );

      console.log(
        `Tamamlandı (atomik transaction): ${deletedCount}/${EXPECTED_DEMO_COUNT} demo kullanıcısı kaldırıldı.`
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  const safeMsg =
    err instanceof Error ? err.message.replace(/postgresql:\/\/\S+/gi, "[redacted]") : "Bilinmeyen hata";
  console.error("Demo bakım betiği sırasında hata oluştu:", safeMsg);
  process.exit(1);
});
