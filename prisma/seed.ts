import { existsSync, readFileSync } from "fs";
import path from "path";
import { Prisma, PrismaClient } from "@prisma/client";
import { EXERCISES, WEEKLY_PROGRAM_BY_LEVEL } from "../lib/exercises";
import { hashPassword } from "../lib/server/auth";
import { INITIAL_SESSIONS } from "../lib/storage";

function loadDotEnvIfNeeded() {
  if (process.env.DATABASE_URL?.trim() && process.env.MIZAN_DEMO_PASSWORD?.trim()) {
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

  const isProduction =
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL_ENV === "production";
  if (isProduction && process.env.ALLOW_DEMO_SEED !== "true") {
    console.error(
      "Güvenlik koruması: Üretim ortamında ALLOW_DEMO_SEED=true olmadan demo seed çalıştırılamaz."
    );
    process.exit(1);
  }

  if (!process.env.DATABASE_URL?.trim()) {
    console.error(
      "DATABASE_URL tanımlı değil. PostgreSQL seed işlemi için .env içine geçerli bir DATABASE_URL ekleyin."
    );
    process.exit(1);
  }

  const demoPassword = process.env.MIZAN_DEMO_PASSWORD?.trim();
  if (!demoPassword || demoPassword.length < 12) {
    console.error(
      "MIZAN_DEMO_PASSWORD ortam değişkeni tanımlı değil veya en az 12 karakter değil. Sabit parola kaldırıldığı için seed işlemi güvenlik gerekçesiyle durduruldu."
    );
    process.exit(1);
  }

  const prisma = new PrismaClient();
  const demoHash = hashPassword(demoPassword);

  try {
    // 1. Kurumlar (Idempotent Upsert)
    await prisma.organization.upsert({
      where: { id: "org-anadolu" },
      update: {
        name: "Anadolu Performans Akademisi",
        sector: "clubs",
        planTier: "club",
        whiteLabelTitle: "Anadolu Performans Akademisi • Biyomekanik Birimi",
      },
      create: {
        id: "org-anadolu",
        name: "Anadolu Performans Akademisi",
        slug: "anadolu-performans",
        sector: "clubs",
        planTier: "club",
        whiteLabelTitle: "Anadolu Performans Akademisi • Biyomekanik Birimi",
        kvkkVideoPolicyNote:
          "Kamera akışı tarayıcı belleğinde işlenir; video kaydı alınmaz ve harici sunucuya gönderilmez.",
        dataRetentionDays: 365,
      },
    });

    await prisma.organization.upsert({
      where: { id: "org-bosphorus" },
      update: {
        name: "Boğaziçi Fizyoterapi Kliniği",
        sector: "clinics",
        planTier: "enterprise",
        whiteLabelTitle:
          "Boğaziçi Fizyoterapi • Klinik Hareket Değerlendirme",
      },
      create: {
        id: "org-bosphorus",
        name: "Boğaziçi Fizyoterapi Kliniği",
        slug: "bogazici-fizyo",
        sector: "clinics",
        planTier: "enterprise",
        whiteLabelTitle:
          "Boğaziçi Fizyoterapi • Klinik Hareket Değerlendirme",
        kvkkVideoPolicyNote:
          "Hasta gizliliği kapsamında görüntü işleme cihaz içinde yapılır; yalnızca metrik özeti saklanır.",
        dataRetentionDays: 730,
      },
    });

    // 2. Takımlar
    const teams = [
      {
        id: "team-u19-basket",
        organizationId: "org-anadolu",
        name: "U19 Basketbol Kadrosu",
        branch: "basketball_ft",
        season: "2026-2027",
      },
      {
        id: "team-core-lab",
        organizationId: "org-anadolu",
        name: "Atletik Kuvvet & Core",
        branch: "mixed",
        season: "2026-2027",
      },
      {
        id: "team-clinic-rehab",
        organizationId: "org-bosphorus",
        name: "Ortopedik Rehabilitasyon Grubu",
        branch: "plank",
        season: "2026-2027",
      },
    ];

    for (const t of teams) {
      await prisma.team.upsert({
        where: { id: t.id },
        update: { name: t.name, branch: t.branch, season: t.season },
        create: t,
      });
    }

    // 3. Kullanıcılar (Demo Rolleri)
    const users = [
      {
        id: "user-admin-1",
        organizationId: "org-anadolu",
        email: "yonetici@mizan-demo.tr",
        name: "Selin Demir",
        role: "ORG_ADMIN",
        status: "active",
        title: "Akademi Direktörü",
        isDemoAccount: true,
        passwordHash: demoHash,
      },
      {
        id: "user-coach-1",
        organizationId: "org-anadolu",
        email: "antrenor@mizan-demo.tr",
        name: "Murat Yılmaz",
        role: "COACH",
        status: "active",
        title: "Baş Atletik Performans Antrenörü",
        isDemoAccount: true,
        passwordHash: demoHash,
      },
      {
        id: "user-athlete-1",
        organizationId: "org-anadolu",
        email: "sporcu@mizan-demo.tr",
        name: "Kerem Demir",
        role: "ATHLETE",
        status: "active",
        title: "U19 Guard • Sporcu",
        isDemoAccount: true,
        passwordHash: demoHash,
      },
      {
        id: "user-admin-2",
        organizationId: "org-bosphorus",
        email: "klinik@mizan-demo.tr",
        name: "Dr. Deniz Kaya",
        role: "ORG_ADMIN",
        status: "active",
        title: "Klinik Başuzmanı",
        isDemoAccount: true,
        passwordHash: demoHash,
      },
    ];

    for (const u of users) {
      await prisma.user.upsert({
        where: { id: u.id },
        update: {
          name: u.name,
          role: u.role,
          status: u.status,
          title: u.title,
          isDemoAccount: u.isDemoAccount,
        },
        create: u,
      });
    }

    // 4. Sporcu Profilleri
    const athletes = [
      {
        id: "ath-kerem",
        organizationId: "org-anadolu",
        teamId: "team-u19-basket",
        userId: "user-athlete-1",
        fullName: "Kerem Demir",
        birthYear: 2002,
        heightCm: 181,
        weightKg: 76,
        primaryBranch: "basketball_ft",
        level: "Orta Seviye",
        injuryNotes: "Geçmiş sağ omuz gerginliği takibi — normal aralıkta.",
        status: "active",
      },
      {
        id: "ath-elif",
        organizationId: "org-anadolu",
        teamId: "team-core-lab",
        userId: null,
        fullName: "Elif Aydın",
        birthYear: 2004,
        heightCm: 172,
        weightKg: 62,
        primaryBranch: "tennis_serve",
        level: "İleri Seviye",
        injuryNotes: null,
        status: "active",
      },
      {
        id: "ath-can",
        organizationId: "org-anadolu",
        teamId: "team-core-lab",
        userId: null,
        fullName: "Can Öztürk",
        birthYear: 2005,
        heightCm: 178,
        weightKg: 71,
        primaryBranch: "pushup",
        level: "Başlangıç",
        injuryNotes: null,
        status: "active",
      },
      {
        id: "ath-emre-clinic",
        organizationId: "org-bosphorus",
        teamId: "team-clinic-rehab",
        userId: null,
        fullName: "Emre Şahin",
        birthYear: 1996,
        heightCm: 179,
        weightKg: 77,
        primaryBranch: "plank",
        level: "Başlangıç",
        injuryNotes: "Bel stabilizasyon rehabilitasyon programı.",
        status: "active",
      },
    ];

    for (const a of athletes) {
      await prisma.athleteProfile.upsert({
        where: { id: a.id },
        update: {
          fullName: a.fullName,
          teamId: a.teamId,
          primaryBranch: a.primaryBranch,
          level: a.level,
          injuryNotes: a.injuryNotes,
        },
        create: a,
      });
    }

    // 5. Antrenman Programları (TrainingProgram)
    await prisma.trainingProgram.upsert({
      where: { id: "prog-anadolu-mid" },
      update: {
        name: "Orta Seviye Kulüp Performans Planı",
        weeklyScheduleJson: WEEKLY_PROGRAM_BY_LEVEL[
          "Orta Seviye"
        ] as unknown as Prisma.InputJsonValue,
      },
      create: {
        id: "prog-anadolu-mid",
        organizationId: "org-anadolu",
        name: "Orta Seviye Kulüp Performans Planı",
        branch: "mixed",
        level: "Orta Seviye",
        description: "Basketbol serbest atış ve kuvvet odaklı haftalık akış.",
        weeklyScheduleJson: WEEKLY_PROGRAM_BY_LEVEL[
          "Orta Seviye"
        ] as unknown as Prisma.InputJsonValue,
        createdById: "user-coach-1",
      },
    });

    await prisma.trainingProgram.upsert({
      where: { id: "prog-bosphorus-core" },
      update: {
        name: "Rehabilitasyon ve Omurga Stabilizasyon Planı",
        weeklyScheduleJson: WEEKLY_PROGRAM_BY_LEVEL[
          "Başlangıç"
        ] as unknown as Prisma.InputJsonValue,
      },
      create: {
        id: "prog-bosphorus-core",
        organizationId: "org-bosphorus",
        name: "Rehabilitasyon ve Omurga Stabilizasyon Planı",
        branch: "plank",
        level: "Başlangıç",
        description: "Klinik kontrol eşliğinde temel postür ve core planı.",
        weeklyScheduleJson: WEEKLY_PROGRAM_BY_LEVEL[
          "Başlangıç"
        ] as unknown as Prisma.InputJsonValue,
        createdById: "user-admin-2",
      },
    });

    // 6. Program Atamaları (ProgramAssignment)
    const assignments = [
      {
        id: "asg-kerem-1",
        organizationId: "org-anadolu",
        programId: "prog-anadolu-mid",
        athleteId: "ath-kerem",
        athleteName: "Kerem Demir",
        assignedById: "user-coach-1",
        assignedByName: "Murat Yılmaz",
        exerciseId: "basketball_ft",
        exerciseLabel: EXERCISES.basketball_ft.label,
        title: "Haftalık Serbest Atış Mekanik Kontrolü",
        sets: 3,
        repsOrDuration: "10 atış",
        targetNotes:
          "Bırakış anında dirsek 85°-100° ve diz açısı dengeli kalmalı.",
        status: "assigned",
      },
      {
        id: "asg-elif-1",
        organizationId: "org-anadolu",
        programId: "prog-anadolu-mid",
        athleteId: "ath-elif",
        athleteName: "Elif Aydın",
        assignedById: "user-coach-1",
        assignedByName: "Murat Yılmaz",
        exerciseId: "tennis_serve",
        exerciseLabel: EXERCISES.tennis_serve.label,
        title: "Servis Temas Açısı Tekrarı",
        sets: 3,
        repsOrDuration: "8 servis",
        targetNotes: "Temas anında dirsek uzanımı 160° üzerinde tamamlanmalı.",
        status: "assigned",
      },
      {
        id: "asg-emre-1",
        organizationId: "org-bosphorus",
        programId: "prog-bosphorus-core",
        athleteId: "ath-emre-clinic",
        athleteName: "Emre Şahin",
        assignedById: "user-admin-2",
        assignedByName: "Dr. Deniz Kaya",
        exerciseId: "plank",
        exerciseLabel: EXERCISES.plank.label,
        title: "Bel Stabilizasyon Statik Duruş Seansı",
        sets: 3,
        repsOrDuration: "40 sn doğru form",
        targetNotes: "Omuz-kalça-ayak bileği hizasını 160°-180° arasında koru.",
        status: "assigned",
      },
    ];

    for (const asg of assignments) {
      await prisma.programAssignment.upsert({
        where: { id: asg.id },
        update: { title: asg.title, targetNotes: asg.targetNotes },
        create: asg,
      });
    }

    // 7. Örnek Oturumlar (WorkoutSession)
    for (const s of INITIAL_SESSIONS) {
      await prisma.workoutSession.upsert({
        where: { id: s.id },
        update: {},
        create: {
          id: s.id,
          organizationId: "org-anadolu",
          athleteId: "ath-kerem",
          athleteName: "Kerem Demir",
          coachId: "user-coach-1",
          dateIso: s.dateIso,
          exerciseId: s.exerciseId,
          exerciseLabel: s.exerciseLabel,
          reps: s.reps,
          formScore: s.formScore,
          durationSeconds: s.durationSeconds,
          avgPrimaryAngle: s.avgPrimaryAngle,
          notes: s.notes,
          reviewStatus: "REVIEWED",
        },
      });
    }

    await prisma.workoutSession.upsert({
      where: { id: "sess-bosphorus-1" },
      update: {},
      create: {
        id: "sess-bosphorus-1",
        organizationId: "org-bosphorus",
        athleteId: "ath-emre-clinic",
        athleteName: "Emre Şahin",
        coachId: "user-admin-2",
        dateIso: "2026-12-11T14:30:00",
        exerciseId: "plank",
        exerciseLabel: "Statik Duruş (Plank)",
        reps: 2,
        formScore: 81,
        durationSeconds: 120,
        avgPrimaryAngle: 172,
        validHoldSeconds: 48,
        notes: "Klinik kontrol: kalça hizası ilk 48 saniyede stabil kaldı.",
        reviewStatus: "REVIEWED",
      },
    });

    // 8. Başlangıç Denetim Kayıtları (AuditLog)
    await prisma.auditLog.upsert({
      where: { id: "audit-seed-1" },
      update: {},
      create: {
        id: "audit-seed-1",
        organizationId: "org-anadolu",
        actorId: "user-admin-1",
        actorName: "Selin Demir",
        actorRole: "ORG_ADMIN",
        action: "ORG_INITIALIZED",
        targetType: "organization",
        targetId: "org-anadolu",
        summary: "Anadolu Performans Akademisi kurumsal çalışma alanı oluşturuldu.",
      },
    });

    await prisma.auditLog.upsert({
      where: { id: "audit-seed-2" },
      update: {},
      create: {
        id: "audit-seed-2",
        organizationId: "org-bosphorus",
        actorId: "user-admin-2",
        actorName: "Dr. Deniz Kaya",
        actorRole: "ORG_ADMIN",
        action: "ORG_INITIALIZED",
        targetType: "organization",
        targetId: "org-bosphorus",
        summary: "Boğaziçi Fizyoterapi Kliniği kurumsal çalışma alanı oluşturuldu.",
      },
    });

    console.log("MİZAN PostgreSQL seed işlemi başarıyla tamamlandı.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Seed sırasında hata oluştu:", err);
  process.exit(1);
});
