import { randomBytes } from "crypto";
import { mkdir, readFile, rename, writeFile } from "fs/promises";
import os from "os";
import path from "path";
import type {
  AthleteLevel,
  AuditLogEntry,
  CalibrationProfileRecord,
  DemoRequestRecord,
  ExerciseId,
  MemberStatus,
  MemberUser,
  MlModelArtifactRecord,
  Organization,
  PlanTier,
  ProgramAssignment,
  RosterAthlete,
  Team,
  UserRole,
  ValidationRecordItem,
  WorkoutSession,
} from "@/lib/types";
import { buildCalibrationFromSessions } from "@/lib/calibration";
import { EXERCISES } from "@/lib/exercises";
import { INITIAL_SESSIONS } from "@/lib/storage";
import {
  isSessionMeaningfulForAssignment,
  selectAutoMatchingAssignment,
  type CompletedAssignmentInfo,
} from "./assignmentMatcher";
import {
  createInviteToken,
  createOpaquePasswordResetToken,
  hashPassword,
  hashPasswordResetToken,
  verifyInviteToken,
  verifyPassword,
} from "./auth";
import { PLAN_QUOTAS } from "./quotas";
import type {
  ValidatedCalibrationUpsert,
  ValidatedMlModelArtifactInput,
  ValidatedValidationPairInput,
} from "./validators";

interface StoredUser extends MemberUser {
  passwordHash: string;
}

interface StoredPasswordResetToken {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAtIso: string;
  usedAtIso?: string;
  createdAtIso: string;
}

interface MizanServerStoreData {
  version: number;
  organizations: Organization[];
  teams: Team[];
  users: StoredUser[];
  athletes: RosterAthlete[];
  sessions: WorkoutSession[];
  assignments?: ProgramAssignment[];
  calibrationProfiles?: CalibrationProfileRecord[];
  validationRecords?: ValidationRecordItem[];
  mlModelArtifacts?: MlModelArtifactRecord[];
  passwordResetTokens?: StoredPasswordResetToken[];
  demoRequests: DemoRequestRecord[];
  auditLogs: AuditLogEntry[];
}

const STORE_DIR = process.env.MIZAN_DATA_DIR?.trim()
  ? path.resolve(process.env.MIZAN_DATA_DIR.trim())
  : process.env.VERCEL ||
    process.env.NETLIFY ||
    process.env.AWS_LAMBDA_FUNCTION_NAME
  ? path.join(os.tmpdir(), "mizan-data")
  : path.join(process.cwd(), ".mizan-data");
const STORE_PATH = path.join(STORE_DIR, "store.json");

let writeQueue: Promise<unknown> = Promise.resolve();

function toPublicUser(u: StoredUser): MemberUser {
  return {
    id: u.id,
    organizationId: u.organizationId,
    email: u.email,
    name: u.name,
    role: u.role,
    status: u.status,
    title: u.title,
    isDemoAccount: u.isDemoAccount,
    createdAtIso: u.createdAtIso,
  };
}

function createSeedStore(): MizanServerStoreData {
  const isProd =
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL_ENV === "production";
  if (isProd && process.env.ALLOW_DEMO_SEED !== "true") {
    return {
      version: 1,
      organizations: [],
      teams: [],
      users: [],
      athletes: [],
      sessions: [],
      assignments: [],
      demoRequests: [],
      auditLogs: [],
    };
  }

  const configuredDemoPass = process.env.MIZAN_DEMO_PASSWORD?.trim();
  const demoHash = hashPassword(
    configuredDemoPass && configuredDemoPass.length >= 12
      ? configuredDemoPass
      : randomBytes(32).toString("hex")
  );
  const nowIso = "2026-12-10T09:00:00.000Z";

  const orgAnadolu: Organization = {
    id: "org-anadolu",
    name: "Anadolu Performans Akademisi",
    slug: "anadolu-performans",
    sector: "clubs",
    planTier: "club",
    whiteLabelTitle: "Anadolu Performans Akademisi • Biyomekanik Birimi",
    kvkkVideoPolicyNote:
      "Kamera akışı tarayıcı belleğinde işlenir; video kaydı alınmaz ve harici sunucuya gönderilmez.",
    dataRetentionDays: 365,
    createdAtIso: nowIso,
  };

  const orgBosphorus: Organization = {
    id: "org-bosphorus",
    name: "Boğaziçi Fizyoterapi Kliniği",
    slug: "bogazici-fizyo",
    sector: "clinics",
    planTier: "enterprise",
    whiteLabelTitle: "Boğaziçi Fizyoterapi • Klinik Hareket Değerlendirme",
    kvkkVideoPolicyNote:
      "Hasta gizliliği kapsamında görüntü işleme cihaz içinde yapılır; yalnızca metrik özeti saklanır.",
    dataRetentionDays: 730,
    createdAtIso: nowIso,
  };

  const teams: Team[] = [
    {
      id: "team-u19-basket",
      organizationId: orgAnadolu.id,
      name: "U19 Basketbol Kadrosu",
      branch: "basketball_ft",
      season: "2026-2027",
    },
    {
      id: "team-core-lab",
      organizationId: orgAnadolu.id,
      name: "Atletik Kuvvet & Core",
      branch: "mixed",
      season: "2026-2027",
    },
    {
      id: "team-clinic-rehab",
      organizationId: orgBosphorus.id,
      name: "Ortopedik Rehabilitasyon Grubu",
      branch: "plank",
      season: "2026-2027",
    },
  ];

  const users: StoredUser[] = [
    {
      id: "user-admin-1",
      organizationId: orgAnadolu.id,
      email: "yonetici@mizan-demo.tr",
      name: "Selin Demir",
      role: "ORG_ADMIN",
      status: "active",
      title: "Akademi Direktörü",
      isDemoAccount: true,
      passwordHash: demoHash,
      createdAtIso: nowIso,
    },
    {
      id: "user-coach-1",
      organizationId: orgAnadolu.id,
      email: "antrenor@mizan-demo.tr",
      name: "Murat Yılmaz",
      role: "COACH",
      status: "active",
      title: "Baş Atletik Performans Antrenörü",
      isDemoAccount: true,
      passwordHash: demoHash,
      createdAtIso: nowIso,
    },
    {
      id: "user-athlete-1",
      organizationId: orgAnadolu.id,
      email: "sporcu@mizan-demo.tr",
      name: "Kerem Demir",
      role: "ATHLETE",
      status: "active",
      title: "U19 Guard • Sporcu",
      isDemoAccount: true,
      passwordHash: demoHash,
      createdAtIso: nowIso,
    },
    {
      id: "user-admin-2",
      organizationId: orgBosphorus.id,
      email: "klinik@mizan-demo.tr",
      name: "Dr. Deniz Kaya",
      role: "ORG_ADMIN",
      status: "active",
      title: "Klinik Başuzmanı",
      isDemoAccount: true,
      passwordHash: demoHash,
      createdAtIso: nowIso,
    },
  ];

  const athletes: RosterAthlete[] = [
    {
      id: "ath-kerem",
      organizationId: orgAnadolu.id,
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
      createdAtIso: nowIso,
    },
    {
      id: "ath-elif",
      organizationId: orgAnadolu.id,
      teamId: "team-core-lab",
      fullName: "Elif Aydın",
      birthYear: 2004,
      heightCm: 172,
      weightKg: 62,
      primaryBranch: "tennis_serve",
      level: "İleri Seviye",
      status: "active",
      createdAtIso: nowIso,
    },
    {
      id: "ath-can",
      organizationId: orgAnadolu.id,
      teamId: "team-core-lab",
      fullName: "Can Öztürk",
      birthYear: 2005,
      heightCm: 178,
      weightKg: 71,
      primaryBranch: "pushup",
      level: "Başlangıç",
      status: "active",
      createdAtIso: nowIso,
    },
    {
      id: "ath-emre-clinic",
      organizationId: orgBosphorus.id,
      teamId: "team-clinic-rehab",
      fullName: "Emre Şahin",
      birthYear: 1996,
      heightCm: 179,
      weightKg: 77,
      primaryBranch: "plank",
      level: "Başlangıç",
      injuryNotes: "Bel stabilizasyon rehabilitasyon programı.",
      status: "active",
      createdAtIso: nowIso,
    },
  ];

  const seededOrgSessions: WorkoutSession[] =
    process.env.ALLOW_DEMO_SEED === "true"
      ? [
          ...INITIAL_SESSIONS.map((s) => ({
            ...s,
            organizationId: orgAnadolu.id,
            athleteId: "ath-kerem",
            athleteName: "Kerem Demir",
            coachId: "user-coach-1",
            reviewStatus: "REVIEWED" as const,
          })),
          {
            id: "sess-bosphorus-1",
            dateIso: "2026-12-11T14:30:00",
            exerciseId: "plank",
            exerciseLabel: "Statik Duruş (Plank)",
            reps: 2,
            formScore: 81,
            durationSeconds: 120,
            avgPrimaryAngle: 172,
            validHoldSeconds: 48,
            notes: "Klinik kontrol: kalça hizası ilk 48 saniyede stabil kaldı.",
            organizationId: orgBosphorus.id,
            athleteId: "ath-emre-clinic",
            athleteName: "Emre Şahin",
            coachId: "user-admin-2",
            reviewStatus: "REVIEWED",
          },
        ]
      : [];

  const auditLogs: AuditLogEntry[] = [
    {
      id: "audit-seed-1",
      organizationId: orgAnadolu.id,
      actorId: "user-admin-1",
      actorName: "Selin Demir",
      actorRole: "ORG_ADMIN",
      action: "ORG_INITIALIZED",
      targetType: "organization",
      targetId: orgAnadolu.id,
      summary: "Anadolu Performans Akademisi kurumsal çalışma alanı oluşturuldu.",
      createdAtIso: nowIso,
    },
    {
      id: "audit-seed-2",
      organizationId: orgBosphorus.id,
      actorId: "user-admin-2",
      actorName: "Dr. Deniz Kaya",
      actorRole: "ORG_ADMIN",
      action: "ORG_INITIALIZED",
      targetType: "organization",
      targetId: orgBosphorus.id,
      summary: "Boğaziçi Fizyoterapi Kliniği kurumsal çalışma alanı oluşturuldu.",
      createdAtIso: nowIso,
    },
  ];

  return {
    version: 1,
    organizations: [orgAnadolu, orgBosphorus],
    teams,
    users,
    athletes,
    sessions: seededOrgSessions,
    assignments: createSeedAssignments(),
    validationRecords: [],
    demoRequests: [],
    auditLogs,
  };
}

function createSeedAssignments(): ProgramAssignment[] {
  const nowIso = "2026-12-12T08:30:00.000Z";
  return [
    {
      id: "asg-kerem-1",
      organizationId: "org-anadolu",
      athleteId: "ath-kerem",
      athleteName: "Kerem Demir",
      assignedById: "user-coach-1",
      assignedByName: "Murat Yılmaz",
      exerciseId: "basketball_ft",
      exerciseLabel: EXERCISES.basketball_ft.label,
      title: "Haftalık Serbest Atış Mekanik Kontrolü",
      sets: 3,
      repsOrDuration: "10 atış",
      targetNotes: "Bırakış anında dirsek 85°-100° ve diz açısı dengeli kalmalı.",
      status: "assigned",
      createdAtIso: nowIso,
    },
    {
      id: "asg-elif-1",
      organizationId: "org-anadolu",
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
      createdAtIso: nowIso,
    },
    {
      id: "asg-emre-1",
      organizationId: "org-bosphorus",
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
      createdAtIso: nowIso,
    },
  ];
}

async function readStore(): Promise<MizanServerStoreData> {
  await mkdir(STORE_DIR, { recursive: true });
  try {
    const raw = await readFile(STORE_PATH, "utf8");
    const parsed = JSON.parse(raw) as MizanServerStoreData;
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.organizations)) {
      throw new Error("Invalid store shape");
    }
    if (!Array.isArray(parsed.assignments)) {
      parsed.assignments = createSeedAssignments();
    }
    if (!Array.isArray(parsed.calibrationProfiles)) {
      parsed.calibrationProfiles = [];
    }
    if (!Array.isArray(parsed.passwordResetTokens)) {
      parsed.passwordResetTokens = [];
    }
    return parsed;
  } catch {
    const seeded = createSeedStore();
    await persistStore(seeded);
    return seeded;
  }
}

async function persistStore(data: MizanServerStoreData): Promise<void> {
  await mkdir(STORE_DIR, { recursive: true });
  const tmpPath = `${STORE_PATH}.${Date.now()}.tmp`;
  await writeFile(tmpPath, JSON.stringify(data, null, 2), "utf8");
  await rename(tmpPath, STORE_PATH);
}

function mutateStore<T>(
  mutator: (data: MizanServerStoreData) => Promise<T> | T
): Promise<T> {
  const nextTask = writeQueue.then(async () => {
    const data = await readStore();
    const result = await mutator(data);
    await persistStore(data);
    return result;
  });
  writeQueue = nextTask.catch(() => {});
  return nextTask;
}

function appendAudit(
  data: MizanServerStoreData,
  entry: Omit<AuditLogEntry, "id" | "createdAtIso">
) {
  data.auditLogs.unshift({
    ...entry,
    id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    createdAtIso: new Date().toISOString(),
  });
  if (data.auditLogs.length > 200) {
    data.auditLogs.length = 200;
  }
}

export async function authenticateWithPassword(
  email: string,
  password: string
): Promise<{ user: MemberUser; organization: Organization } | null> {
  const data = await readStore();
  const normalized = email.trim().toLowerCase();
  const user = data.users.find(
    (u) => u.email.toLowerCase() === normalized && u.status === "active"
  );
  if (!user) return null;
  if (!verifyPassword(password, user.passwordHash)) return null;

  const organization = data.organizations.find(
    (o) => o.id === user.organizationId
  );
  if (!organization) return null;

  return { user: toPublicUser(user), organization };
}

export async function getAuthContextByUserId(
  userId: string,
  organizationId: string
): Promise<{ user: MemberUser; organization: Organization } | null> {
  const data = await readStore();
  const user = data.users.find(
    (u) =>
      u.id === userId &&
      u.organizationId === organizationId &&
      u.status === "active"
  );
  if (!user) return null;

  const organization = data.organizations.find(
    (o) => o.id === user.organizationId
  );
  if (!organization) return null;

  return { user: toPublicUser(user), organization };
}

export async function listDemoSwitchAccounts(): Promise<
  Array<{
    id: string;
    name: string;
    email: string;
    role: UserRole;
    title?: string;
    organizationId: string;
    organizationName: string;
  }>
> {
  const data = await readStore();
  return data.users
    .filter((u) => u.isDemoAccount && u.status === "active")
    .sort((a, b) => a.createdAtIso.localeCompare(b.createdAtIso))
    .map((u) => {
      const org = data.organizations.find((o) => o.id === u.organizationId);
      return {
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        title: u.title,
        organizationId: u.organizationId,
        organizationName: org?.name ?? "MİZAN Kurum",
      };
    });
}

export async function switchToDemoAccount(
  userId: string
): Promise<{ user: MemberUser; organization: Organization } | null> {
  return mutateStore((data) => {
    const user = data.users.find(
      (u) => u.id === userId && u.isDemoAccount && u.status === "active"
    );
    if (!user) return null;
    const organization = data.organizations.find(
      (o) => o.id === user.organizationId
    );
    if (!organization) return null;

    appendAudit(data, {
      organizationId: organization.id,
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: "DEMO_ROLE_SWITCH",
      targetType: "user",
      targetId: user.id,
      summary: `${user.name} (${user.role}) demo oturumuna geçti.`,
    });

    return { user: toPublicUser(user), organization };
  });
}

export async function registerOrganizationAndAdmin(input: {
  organizationName: string;
  sector: "clubs" | "clinics" | "studios" | "labs";
  planTier: PlanTier;
  adminName: string;
  email: string;
  password: string;
}): Promise<
  | { ok: true; user: MemberUser; organization: Organization }
  | { ok: false; error: string }
> {
  return mutateStore((data) => {
    const emailNorm = input.email.toLowerCase();
    if (data.users.some((u) => u.email.toLowerCase() === emailNorm)) {
      return {
        ok: false,
        error: "Bu e-posta adresiyle kayıtlı bir hesap zaten mevcut.",
      };
    }

    const nowIso = new Date().toISOString();
    const slugBase = input.organizationName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "kurum";

    const org: Organization = {
      id: `org_${Date.now()}`,
      name: input.organizationName,
      slug: `${slugBase}-${Math.random().toString(36).slice(2, 5)}`,
      sector: input.sector,
      planTier: input.planTier,
      whiteLabelTitle: `${input.organizationName} • Biyomekanik Raporu`,
      kvkkVideoPolicyNote:
        "Kamera görüntüsü tarayıcı belleğinde işlenir; video kaydı sunucuya yüklenmez.",
      dataRetentionDays: 365,
      createdAtIso: nowIso,
    };

    const user: StoredUser = {
      id: `user_${Date.now()}`,
      organizationId: org.id,
      email: emailNorm,
      name: input.adminName,
      role: "ORG_ADMIN",
      status: "active",
      title: "Kurum Yöneticisi",
      isDemoAccount: false,
      passwordHash: hashPassword(input.password),
      createdAtIso: nowIso,
    };

    data.organizations.push(org);
    data.users.push(user);
    appendAudit(data, {
      organizationId: org.id,
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: "ORG_REGISTERED",
      targetType: "organization",
      targetId: org.id,
      summary: `${org.name} kurumsal hesabı oluşturuldu.`,
    });

    return { ok: true, user: toPublicUser(user), organization: org };
  });
}

export async function updateOrganizationSettings(
  organizationId: string,
  actor: MemberUser,
  updates: {
    name: string;
    sector: "clubs" | "clinics" | "studios" | "labs";
    planTier: PlanTier;
    whiteLabelTitle: string;
    kvkkVideoPolicyNote: string;
    dataRetentionDays: number;
  }
): Promise<Organization | null> {
  return mutateStore((data) => {
    const org = data.organizations.find((o) => o.id === organizationId);
    if (!org) return null;

    org.name = updates.name;
    org.sector = updates.sector;
    org.planTier = updates.planTier;
    org.whiteLabelTitle = updates.whiteLabelTitle;
    org.kvkkVideoPolicyNote = updates.kvkkVideoPolicyNote;
    org.dataRetentionDays = updates.dataRetentionDays;

    appendAudit(data, {
      organizationId,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "ORG_UPDATED",
      targetType: "organization",
      targetId: organizationId,
      summary: "Kurum bilgileri ve KVKK/white-label ayarları güncellendi.",
    });

    return { ...org };
  });
}

export async function getOrgOverview(organizationId: string): Promise<{
  organization: Organization | null;
  teams: Team[];
  members: MemberUser[];
  athletesCount: number;
  sessionsCount: number;
  auditLogs: AuditLogEntry[];
}> {
  const data = await readStore();
  const organization =
    data.organizations.find((o) => o.id === organizationId) ?? null;
  const teams = data.teams.filter((t) => t.organizationId === organizationId);
  const members = data.users
    .filter((u) => u.organizationId === organizationId)
    .map(toPublicUser);
  const athletesCount = data.athletes.filter(
    (a) => a.organizationId === organizationId && a.status === "active"
  ).length;
  const sessionsCount = data.sessions.filter(
    (s) => s.organizationId === organizationId
  ).length;
  const auditLogs = data.auditLogs
    .filter((l) => l.organizationId === organizationId)
    .slice(0, 20);

  return {
    organization,
    teams,
    members,
    athletesCount,
    sessionsCount,
    auditLogs,
  };
}

export async function inviteOrgMember(
  organizationId: string,
  actor: MemberUser,
  input: { name: string; email: string; role: UserRole; title: string }
): Promise<
  | { ok: true; member: MemberUser; inviteToken: string }
  | { ok: false; status?: number; error: string }
> {
  return mutateStore((data) => {
    const org = data.organizations.find((o) => o.id === organizationId);
    if (org) {
      const quota = PLAN_QUOTAS[org.planTier];
      const currentMembers = data.users.filter(
        (u) => u.organizationId === organizationId && u.status !== "disabled"
      ).length;
      if (currentMembers >= quota.maxMembers) {
        return {
          ok: false,
          status: 403,
          error: `${quota.label} paket üye kotası doldu (maks. ${quota.maxMembers} aktif/davetli üye).`,
        };
      }
    }

    const emailNorm = input.email.toLowerCase();
    if (data.users.some((u) => u.email.toLowerCase() === emailNorm)) {
      return {
        ok: false,
        status: 409,
        error: "Bu e-posta adresi sistemde zaten kayıtlı.",
      };
    }

    const newMember: StoredUser = {
      id: `user_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      organizationId,
      email: emailNorm,
      name: input.name,
      role: input.role,
      status: "invited",
      title: input.title || undefined,
      isDemoAccount: false,
      passwordHash: hashPassword(randomBytes(32).toString("hex")),
      createdAtIso: new Date().toISOString(),
    };

    data.users.push(newMember);
    const inviteToken = createInviteToken(
      newMember.id,
      organizationId,
      newMember.email,
      newMember.passwordHash
    );
    appendAudit(data, {
      organizationId,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "MEMBER_INVITED",
      targetType: "user",
      targetId: newMember.id,
      summary: `${newMember.name} (${newMember.role}) tek kullanımlık davet belirteci ile kuruma davet edildi.`,
    });

    return { ok: true, member: toPublicUser(newMember), inviteToken };
  });
}

export async function removeInvitedMemberRollback(
  organizationId: string,
  userId: string
): Promise<void> {
  await mutateStore((data) => {
    const target = data.users.find(
      (u) =>
        u.id === userId &&
        u.organizationId === organizationId &&
        u.status === "invited"
    );
    if (!target) return;
    data.users = data.users.filter((u) => u.id !== target.id);
    data.auditLogs = data.auditLogs.filter((l) => l.targetId !== target.id);
  });
}

export async function acceptOrgMemberInvite(
  token: string,
  newPassword: string
): Promise<
  | { ok: true; user: MemberUser; organization: Organization }
  | { ok: false; status: number; error: string }
> {
  const payload = verifyInviteToken(token);
  if (!payload) {
    return {
      ok: false,
      status: 400,
      error: "Davet bağlantısı geçersiz veya süresi dolmuş.",
    };
  }

  return mutateStore((data) => {
    const target = data.users.find(
      (u) =>
        u.id === payload.userId &&
        u.organizationId === payload.organizationId &&
        u.email.toLowerCase() === payload.email
    );
    if (!target || target.status === "disabled") {
      return { ok: false, status: 404, error: "Davet edilen üye bulunamadı." };
    }
    if (target.passwordHash.slice(0, 16) !== payload.pwVer) {
      return {
        ok: false,
        status: 400,
        error: "Bu tek kullanımlık davet bağlantısı daha önce kullanılmış.",
      };
    }

    target.passwordHash = hashPassword(newPassword);
    target.status = "active";

    const organization = data.organizations.find(
      (o) => o.id === target.organizationId
    );
    if (!organization) {
      return { ok: false, status: 404, error: "Kurum bulunamadı." };
    }

    appendAudit(data, {
      organizationId: organization.id,
      actorId: target.id,
      actorName: target.name,
      actorRole: target.role,
      action: "MEMBER_INVITE_ACCEPTED",
      targetType: "user",
      targetId: target.id,
      summary: `${target.name} şifresini belirleyerek kurumsal hesabını aktifleştirdi.`,
    });

    return { ok: true, user: toPublicUser(target), organization };
  });
}

export async function updateOrgMember(
  organizationId: string,
  memberId: string,
  actor: MemberUser,
  updates: { role?: UserRole; status?: MemberStatus; title?: string }
): Promise<{ ok: true; member: MemberUser } | { ok: false; error: string }> {
  return mutateStore((data) => {
    const target = data.users.find(
      (u) => u.id === memberId && u.organizationId === organizationId
    );
    if (!target) {
      return { ok: false, error: "Kullanıcı bu kurumda bulunamadı." };
    }

    if (
      target.id === actor.id &&
      ((updates.role && updates.role !== "ORG_ADMIN") ||
        (updates.status && updates.status !== "active"))
    ) {
      return {
        ok: false,
        error: "Kendi yönetici yetkinizi veya aktif durumunuzu kaldıramazsınız.",
      };
    }

    if (updates.role) target.role = updates.role;
    if (updates.status) target.status = updates.status;
    if (updates.title !== undefined) target.title = updates.title || undefined;

    appendAudit(data, {
      organizationId,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "MEMBER_UPDATED",
      targetType: "user",
      targetId: target.id,
      summary: `${target.name} için rol/durum güncellendi (${target.role} • ${target.status}).`,
    });

    return { ok: true, member: toPublicUser(target) };
  });
}

export async function listAthletesForOrg(
  organizationId: string,
  user: MemberUser
): Promise<RosterAthlete[]> {
  const data = await readStore();
  const orgAthletes = data.athletes.filter(
    (a) => a.organizationId === organizationId
  );
  const visible =
    user.role === "ATHLETE"
      ? orgAthletes.filter((a) => a.userId === user.id)
      : orgAthletes;
  return [...visible].sort((a, b) =>
    b.createdAtIso.localeCompare(a.createdAtIso)
  );
}

export async function createAthleteForOrg(
  organizationId: string,
  actor: MemberUser,
  input: Omit<RosterAthlete, "id" | "organizationId" | "status" | "createdAtIso">
): Promise<
  | { ok: true; athlete: RosterAthlete }
  | { ok: false; status: number; error: string }
> {
  return mutateStore((data) => {
    const org = data.organizations.find((o) => o.id === organizationId);
    if (org) {
      const quota = PLAN_QUOTAS[org.planTier];
      const activeAthletes = data.athletes.filter(
        (a) => a.organizationId === organizationId && a.status === "active"
      ).length;
      if (activeAthletes >= quota.maxAthletes) {
        return {
          ok: false,
          status: 403,
          error: `${quota.label} paket sporcu kotası doldu (maks. ${quota.maxAthletes} aktif sporcu).`,
        };
      }
    }

    const athlete: RosterAthlete = {
      ...input,
      id: `ath_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      organizationId,
      status: "active",
      createdAtIso: new Date().toISOString(),
    };
    data.athletes.unshift(athlete);
    appendAudit(data, {
      organizationId,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "ATHLETE_CREATED",
      targetType: "athlete",
      targetId: athlete.id,
      summary: `${athlete.fullName} kadroya eklendi.`,
    });
    return { ok: true, athlete };
  });
}

export async function listSessionsForOrg(
  organizationId: string,
  user: MemberUser,
  athleteIdFilter?: string
): Promise<WorkoutSession[]> {
  const data = await readStore();
  let items = data.sessions.filter((s) => s.organizationId === organizationId);

  if (user.role === "ATHLETE") {
    const linkedIds = new Set(
      data.athletes
        .filter((a) => a.organizationId === organizationId && a.userId === user.id)
        .map((a) => a.id)
    );
    items = items.filter((s) => s.athleteId && linkedIds.has(s.athleteId));
  } else if (athleteIdFilter) {
    items = items.filter((s) => s.athleteId === athleteIdFilter);
  }

  return [...items].sort((a, b) => a.dateIso.localeCompare(b.dateIso));
}

export async function createSessionForOrg(
  organizationId: string,
  actor: MemberUser,
  input: Omit<
    WorkoutSession,
    "id" | "organizationId" | "coachId" | "athleteName" | "reviewStatus"
  > & { id?: string }
): Promise<
  | {
      ok: true;
      session: WorkoutSession;
      completedAssignment?: CompletedAssignmentInfo;
    }
  | { ok: false; status?: number; error: string }
> {
  return mutateStore((data) => {
    let resolvedAthlete: RosterAthlete | undefined;
    if (input.athleteId) {
      resolvedAthlete = data.athletes.find(
        (a) => a.id === input.athleteId && a.organizationId === organizationId
      );
      if (!resolvedAthlete) {
        return { ok: false, error: "Belirtilen sporcu bu kurumda bulunamadı." };
      }
      if (actor.role === "ATHLETE" && resolvedAthlete.userId !== actor.id) {
        return {
          ok: false,
          status: 403,
          error: "Yalnızca kendi sporcu profiliniz için oturum kaydedebilirsiniz.",
        };
      }
    } else if (actor.role === "ATHLETE") {
      resolvedAthlete = data.athletes.find(
        (a) => a.organizationId === organizationId && a.userId === actor.id
      );
    }

    const sessionId =
      input.id &&
      !data.sessions.some(
        (s) => s.id === input.id && s.organizationId !== organizationId
      )
        ? input.id
        : `sess_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;

    const existingIdx = data.sessions.findIndex(
      (s) => s.id === sessionId && s.organizationId === organizationId
    );
    if (existingIdx >= 0) {
      return { ok: true, session: data.sessions[existingIdx] };
    }

    const created: WorkoutSession = {
      ...input,
      id: sessionId,
      organizationId,
      athleteId: resolvedAthlete?.id,
      athleteName: resolvedAthlete?.fullName,
      coachId: actor.role !== "ATHLETE" ? actor.id : undefined,
      reviewStatus: actor.role !== "ATHLETE" ? "REVIEWED" : "PENDING",
    };

    data.sessions.push(created);

    // Bağlı veya aynı sporcu+branşa ait uygun program görevi varsa otomatik tamamla ve ilişkilendir
    let completedAssignment: CompletedAssignmentInfo | undefined;
    if (
      input.assignmentId &&
      Array.isArray(data.assignments) &&
      isSessionMeaningfulForAssignment(created)
    ) {
      const targetAsg = data.assignments.find(
        (a) =>
          a.id === input.assignmentId &&
          a.organizationId === organizationId &&
          (!resolvedAthlete || a.athleteId === resolvedAthlete.id)
      );
      if (targetAsg && targetAsg.status !== "completed") {
        targetAsg.status = "completed";
        targetAsg.completedAtIso = new Date().toISOString();
        appendAudit(data, {
          organizationId,
          actorId: actor.id,
          actorName: actor.name,
          actorRole: actor.role,
          action: "ASSIGNMENT_AUTO_COMPLETED",
          targetType: "assignment",
          targetId: targetAsg.id,
          summary: `"${targetAsg.title}" görevi analiz oturumu (${created.id}) ile otomatik tamamlandı.`,
        });
        completedAssignment = {
          id: targetAsg.id,
          title: targetAsg.title,
          exerciseId: targetAsg.exerciseId,
          exerciseLabel: targetAsg.exerciseLabel,
          autoMatched: false,
        };
      }
    } else if (
      !input.assignmentId &&
      resolvedAthlete &&
      Array.isArray(data.assignments) &&
      isSessionMeaningfulForAssignment(created)
    ) {
      const pending = data.assignments.filter(
        (a) =>
          a.organizationId === organizationId &&
          a.athleteId === resolvedAthlete!.id &&
          a.exerciseId === input.exerciseId &&
          a.status === "assigned"
      );
      const matched = selectAutoMatchingAssignment(pending, created);
      if (matched) {
        matched.status = "completed";
        matched.completedAtIso = new Date().toISOString();
        created.assignmentId = matched.id;
        appendAudit(data, {
          organizationId,
          actorId: actor.id,
          actorName: actor.name,
          actorRole: actor.role,
          action: "ASSIGNMENT_AUTO_COMPLETED",
          targetType: "assignment",
          targetId: matched.id,
          summary: `"${matched.title}" görevi sporcu/branş eşleşmesiyle analiz oturumu (${created.id}) üzerinden otomatik tamamlandı.`,
        });
        completedAssignment = {
          id: matched.id,
          title: matched.title,
          exerciseId: matched.exerciseId,
          exerciseLabel: matched.exerciseLabel,
          autoMatched: true,
        };
      }
    }

    appendAudit(data, {
      organizationId,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "SESSION_RECORDED",
      targetType: "session",
      targetId: created.id,
      summary: `${created.exerciseLabel} (${created.reps} tekrar) oturumu kaydedildi.`,
    });

    return {
      ok: true,
      session: created,
      ...(completedAssignment ? { completedAssignment } : {}),
    };
  });
}

export async function deleteSessionForOrg(
  organizationId: string,
  sessionId: string,
  actor: MemberUser
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  return mutateStore((data) => {
    const idx = data.sessions.findIndex(
      (s) => s.id === sessionId && s.organizationId === organizationId
    );
    if (idx < 0) {
      return { ok: false, status: 404, error: "Oturum kaydı bulunamadı." };
    }

    const target = data.sessions[idx];
    data.sessions.splice(idx, 1);

    appendAudit(data, {
      organizationId,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "SESSION_DELETED",
      targetType: "session",
      targetId: sessionId,
      summary: `${target.exerciseLabel} oturumu silindi.`,
    });

    return { ok: true };
  });
}

export async function createDemoRequestRecord(
  input: Omit<DemoRequestRecord, "id" | "createdAtIso" | "status">
): Promise<DemoRequestRecord> {
  return mutateStore((data) => {
    const record: DemoRequestRecord = {
      ...input,
      id: `demo_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      createdAtIso: new Date().toISOString(),
      status: "new",
    };
    data.demoRequests.unshift(record);
    return record;
  });
}

export async function listDemoRequests(): Promise<DemoRequestRecord[]> {
  const data = await readStore();
  return [...data.demoRequests].sort((a, b) =>
    b.createdAtIso.localeCompare(a.createdAtIso)
  );
}

export async function getAthleteDetailForOrg(
  organizationId: string,
  athleteId: string,
  actor: MemberUser
): Promise<{
  ok: true;
  athlete: RosterAthlete;
  team: Team | null;
  sessions: WorkoutSession[];
  assignments: ProgramAssignment[];
} | { ok: false; status: number; error: string }> {
  const data = await readStore();
  const athlete = data.athletes.find(
    (a) => a.id === athleteId && a.organizationId === organizationId
  );
  if (!athlete) {
    return { ok: false, status: 404, error: "Sporcu bu kurumda bulunamadı." };
  }
  if (actor.role === "ATHLETE" && athlete.userId !== actor.id) {
    return { ok: false, status: 403, error: "Yalnızca kendi profilinizi görüntüleyebilirsiniz." };
  }

  const team = athlete.teamId
    ? data.teams.find(
        (t) => t.id === athlete.teamId && t.organizationId === organizationId
      ) ?? null
    : null;
  const sessions = data.sessions
    .filter(
      (s) => s.organizationId === organizationId && s.athleteId === athlete.id
    )
    .sort((a, b) => a.dateIso.localeCompare(b.dateIso));
  const assignments = (data.assignments ?? [])
    .filter(
      (a) => a.organizationId === organizationId && a.athleteId === athlete.id
    )
    .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));

  return { ok: true, athlete, team, sessions, assignments };
}

export async function updateAthleteForOrg(
  organizationId: string,
  athleteId: string,
  actor: MemberUser,
  updates: {
    fullName?: string;
    teamId?: string | null;
    primaryBranch?: ExerciseId;
    level?: AthleteLevel;
    heightCm?: number;
    weightKg?: number;
    injuryNotes?: string;
    status?: "active" | "archived";
  }
): Promise<{ ok: true; athlete: RosterAthlete } | { ok: false; error: string }> {
  return mutateStore((data) => {
    const athlete = data.athletes.find(
      (a) => a.id === athleteId && a.organizationId === organizationId
    );
    if (!athlete) {
      return { ok: false, error: "Sporcu bu kurumda bulunamadı." };
    }

    if (updates.teamId !== undefined) {
      if (updates.teamId === null) {
        athlete.teamId = undefined;
      } else {
        const teamExists = data.teams.some(
          (t) => t.id === updates.teamId && t.organizationId === organizationId
        );
        if (!teamExists) {
          return { ok: false, error: "Belirtilen takım bu kurumda bulunamadı." };
        }
        athlete.teamId = updates.teamId;
      }
    }

    if (updates.fullName !== undefined) athlete.fullName = updates.fullName;
    if (updates.primaryBranch !== undefined) athlete.primaryBranch = updates.primaryBranch;
    if (updates.level !== undefined) athlete.level = updates.level;
    if (updates.heightCm !== undefined) athlete.heightCm = updates.heightCm;
    if (updates.weightKg !== undefined) athlete.weightKg = updates.weightKg;
    if (updates.injuryNotes !== undefined) {
      athlete.injuryNotes = updates.injuryNotes || undefined;
    }
    if (updates.status !== undefined) athlete.status = updates.status;

    appendAudit(data, {
      organizationId,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "ATHLETE_UPDATED",
      targetType: "athlete",
      targetId: athlete.id,
      summary: `${athlete.fullName} profili güncellendi.`,
    });

    return { ok: true, athlete: { ...athlete } };
  });
}

export async function listTeamsForOrg(organizationId: string): Promise<Team[]> {
  const data = await readStore();
  return data.teams.filter((t) => t.organizationId === organizationId);
}

export async function createTeamForOrg(
  organizationId: string,
  actor: MemberUser,
  input: { name: string; branch: ExerciseId | "mixed"; season: string }
): Promise<Team> {
  return mutateStore((data) => {
    const team: Team = {
      id: `team_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      organizationId,
      name: input.name,
      branch: input.branch,
      season: input.season,
    };
    data.teams.push(team);
    appendAudit(data, {
      organizationId,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "TEAM_CREATED",
      targetType: "team",
      targetId: team.id,
      summary: `${team.name} takımı/grubu oluşturuldu.`,
    });
    return team;
  });
}

export async function listAssignmentsForOrg(
  organizationId: string,
  actor: MemberUser,
  athleteIdFilter?: string
): Promise<ProgramAssignment[]> {
  const data = await readStore();
  let list = (data.assignments ?? []).filter(
    (a) => a.organizationId === organizationId
  );

  if (actor.role === "ATHLETE") {
    const linkedIds = new Set(
      data.athletes
        .filter((a) => a.organizationId === organizationId && a.userId === actor.id)
        .map((a) => a.id)
    );
    list = list.filter((a) => linkedIds.has(a.athleteId));
  } else if (athleteIdFilter) {
    list = list.filter((a) => a.athleteId === athleteIdFilter);
  }

  return [...list].sort((a, b) =>
    b.createdAtIso.localeCompare(a.createdAtIso)
  );
}

export async function createAssignmentForOrg(
  organizationId: string,
  actor: MemberUser,
  input: {
    athleteId: string;
    exerciseId: ExerciseId;
    title: string;
    sets: number;
    repsOrDuration: string;
    targetNotes?: string;
    dueDateIso?: string;
  }
): Promise<
  { ok: true; assignment: ProgramAssignment } | { ok: false; error: string }
> {
  return mutateStore((data) => {
    const athlete = data.athletes.find(
      (a) => a.id === input.athleteId && a.organizationId === organizationId
    );
    if (!athlete) {
      return { ok: false, error: "Hedef sporcu bu kurumda bulunamadı." };
    }

    const assignment: ProgramAssignment = {
      id: `asg_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      organizationId,
      athleteId: athlete.id,
      athleteName: athlete.fullName,
      assignedById: actor.id,
      assignedByName: actor.name,
      exerciseId: input.exerciseId,
      exerciseLabel: EXERCISES[input.exerciseId].label,
      title: input.title,
      sets: input.sets,
      repsOrDuration: input.repsOrDuration,
      targetNotes: input.targetNotes,
      dueDateIso: input.dueDateIso,
      status: "assigned",
      createdAtIso: new Date().toISOString(),
    };

    if (!Array.isArray(data.assignments)) {
      data.assignments = [];
    }
    data.assignments.unshift(assignment);

    appendAudit(data, {
      organizationId,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "ASSIGNMENT_CREATED",
      targetType: "assignment",
      targetId: assignment.id,
      summary: `${athlete.fullName} için "${assignment.title}" görevi atandı.`,
    });

    return { ok: true, assignment };
  });
}

export async function updateAssignmentStatusForOrg(
  organizationId: string,
  assignmentId: string,
  actor: MemberUser,
  status: "assigned" | "completed"
): Promise<
  | { ok: true; assignment: ProgramAssignment }
  | { ok: false; status: number; error: string }
> {
  return mutateStore((data) => {
    const list = data.assignments ?? [];
    const target = list.find(
      (a) => a.id === assignmentId && a.organizationId === organizationId
    );
    if (!target) {
      return { ok: false, status: 404, error: "Program görevi bulunamadı." };
    }

    if (actor.role === "ATHLETE") {
      const linked = data.athletes.some(
        (a) =>
          a.id === target.athleteId &&
          a.organizationId === organizationId &&
          a.userId === actor.id
      );
      if (!linked) {
        return {
          ok: false,
          status: 403,
          error: "Yalnızca size atanan görevlerin durumunu güncelleyebilirsiniz.",
        };
      }
    }

    target.status = status;
    target.completedAtIso =
      status === "completed" ? new Date().toISOString() : undefined;

    appendAudit(data, {
      organizationId,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "ASSIGNMENT_STATUS_UPDATED",
      targetType: "assignment",
      targetId: target.id,
      summary: `"${target.title}" durumu ${status === "completed" ? "tamamlandı" : "bekliyor"} olarak işaretlendi.`,
    });

    return { ok: true, assignment: { ...target } };
  });
}

export async function updateSessionReviewForOrg(
  organizationId: string,
  sessionId: string,
  actor: MemberUser,
  updates: { coachNotes: string; reviewStatus: "PENDING" | "REVIEWED" }
): Promise<
  | { ok: true; session: WorkoutSession }
  | { ok: false; status: number; error: string }
> {
  return mutateStore((data) => {
    const session = data.sessions.find(
      (s) => s.id === sessionId && s.organizationId === organizationId
    );
    if (!session) {
      return { ok: false, status: 404, error: "Oturum kaydı bulunamadı." };
    }

    session.coachNotes = updates.coachNotes || undefined;
    session.reviewStatus = updates.reviewStatus;
    session.coachId = actor.id;

    appendAudit(data, {
      organizationId,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "SESSION_REVIEWED",
      targetType: "session",
      targetId: session.id,
      summary: `${session.exerciseLabel} oturumu için antrenör notu güncellendi.`,
    });

    return { ok: true, session: { ...session } };
  });
}

export async function cleanupExpiredRetentionRecords(): Promise<{
  organizationsProcessed: number;
  sessionsDeleted: number;
  auditLogsDeleted: number;
}> {
  return mutateStore((data) => {
    const nowMs = Date.now();
    let sessionsDeleted = 0;
    let auditLogsDeleted = 0;

    for (const org of data.organizations) {
      const retentionDays = Math.max(1, org.dataRetentionDays || 365);
      const cutoffMs = nowMs - retentionDays * 86_400_000;

      const beforeSess = data.sessions.length;
      data.sessions = data.sessions.filter((s) => {
        if (s.organizationId !== org.id) return true;
        const ts = Date.parse(s.dateIso);
        return Number.isNaN(ts) || ts >= cutoffMs;
      });
      sessionsDeleted += beforeSess - data.sessions.length;

      const beforeLogs = data.auditLogs.length;
      data.auditLogs = data.auditLogs.filter((l) => {
        if (l.organizationId !== org.id) return true;
        const ts = Date.parse(l.createdAtIso);
        return Number.isNaN(ts) || ts >= cutoffMs;
      });
      auditLogsDeleted += beforeLogs - data.auditLogs.length;
    }

    return {
      organizationsProcessed: data.organizations.length,
      sessionsDeleted,
      auditLogsDeleted,
    };
  });
}

export async function listCalibrationProfilesForAthlete(
  organizationId: string,
  athleteId: string,
  actor: MemberUser,
  exerciseKey?: ExerciseId
): Promise<
  | { ok: true; profiles: CalibrationProfileRecord[] }
  | { ok: false; status: number; error: string }
> {
  const data = await readStore();
  const athlete = data.athletes.find(
    (a) => a.id === athleteId && a.organizationId === organizationId
  );
  if (!athlete) {
    return { ok: false, status: 404, error: "Sporcu bu kurumda bulunamadı." };
  }
  if (actor.role === "ATHLETE" && athlete.userId !== actor.id) {
    return {
      ok: false,
      status: 403,
      error: "Yalnızca kendi kalibrasyon profilinizi görüntüleyebilirsiniz.",
    };
  }

  const profiles = (data.calibrationProfiles ?? [])
    .filter(
      (c) =>
        c.organizationId === organizationId &&
        c.athleteId === athlete.id &&
        (!exerciseKey || c.exerciseKey === exerciseKey)
    )
    .sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));

  return { ok: true, profiles };
}

export async function upsertCalibrationProfileForAthlete(
  organizationId: string,
  athleteId: string,
  actor: MemberUser,
  input: ValidatedCalibrationUpsert
): Promise<
  | { ok: true; profile: CalibrationProfileRecord }
  | { ok: false; status: number; error: string }
> {
  return mutateStore((data) => {
    const athlete = data.athletes.find(
      (a) => a.id === athleteId && a.organizationId === organizationId
    );
    if (!athlete) {
      return { ok: false, status: 404, error: "Sporcu bu kurumda bulunamadı." };
    }
    if (actor.role === "ATHLETE" && athlete.userId !== actor.id) {
      return {
        ok: false,
        status: 403,
        error: "Yalnızca kendi kalibrasyon profilinizi güncelleyebilirsiniz.",
      };
    }

    let sampleCount = 0;
    let meanAngles: Record<string, number> = {};
    let stdAngles: Record<string, number> = {};
    let referenceCurve: number[] | undefined;
    let sourceSessionIds: string[] | undefined;
    const isActive = input.isActive ?? true;

    if (input.mode === "from_sessions") {
      const candidateSessions = data.sessions.filter(
        (s) =>
          s.organizationId === organizationId &&
          s.athleteId === athlete.id &&
          s.exerciseId === input.exerciseKey &&
          (!input.sessionIds ||
            input.sessionIds.length === 0 ||
            input.sessionIds.includes(s.id))
      );

      const built = buildCalibrationFromSessions({
        exerciseKey: input.exerciseKey,
        sessions: candidateSessions,
        minFormScore: input.minFormScore,
      });
      if (!built.ok) {
        return { ok: false, status: 400, error: built.error };
      }

      sampleCount = built.corridor.sampleCount;
      meanAngles = built.corridor.meanAngles;
      stdAngles = built.corridor.stdAngles;
      referenceCurve = built.corridor.referenceCurve;
      sourceSessionIds = built.corridor.sourceSessionIds;
    } else {
      sampleCount = input.sampleCount;
      meanAngles = input.meanAngles;
      stdAngles = input.stdAngles;
      referenceCurve = input.referenceCurve;
      sourceSessionIds = input.sourceSessionIds;
    }

    if (!Array.isArray(data.calibrationProfiles)) {
      data.calibrationProfiles = [];
    }

    const nowIso = new Date().toISOString();
    const existingIdx = data.calibrationProfiles.findIndex(
      (c) =>
        c.organizationId === organizationId &&
        c.athleteId === athlete.id &&
        c.exerciseKey === input.exerciseKey
    );

    let saved: CalibrationProfileRecord;
    if (existingIdx >= 0) {
      const prev = data.calibrationProfiles[existingIdx];
      saved = {
        ...prev,
        sampleCount,
        meanAngles,
        stdAngles,
        referenceCurve,
        sourceSessionIds,
        isActive,
        updatedAtIso: nowIso,
      };
      data.calibrationProfiles[existingIdx] = saved;
    } else {
      saved = {
        id: `cal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        organizationId,
        athleteId: athlete.id,
        exerciseKey: input.exerciseKey,
        sampleCount,
        meanAngles,
        stdAngles,
        referenceCurve,
        sourceSessionIds,
        isActive,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };
      data.calibrationProfiles.push(saved);
    }

    appendAudit(data, {
      organizationId,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "CALIBRATION_UPDATED",
      targetType: "calibration",
      targetId: saved.id,
      summary: `${athlete.fullName} için ${EXERCISES[input.exerciseKey].label} kişisel kalibrasyonu güncellendi (${sampleCount} örnek).`,
    });

    return { ok: true, profile: saved };
  });
}

export async function toggleCalibrationProfileForAthlete(
  organizationId: string,
  athleteId: string,
  actor: MemberUser,
  exerciseKey: ExerciseId,
  isActive: boolean
): Promise<
  | { ok: true; profile: CalibrationProfileRecord }
  | { ok: false; status: number; error: string }
> {
  return mutateStore((data) => {
    const athlete = data.athletes.find(
      (a) => a.id === athleteId && a.organizationId === organizationId
    );
    if (!athlete) {
      return { ok: false, status: 404, error: "Sporcu bu kurumda bulunamadı." };
    }
    if (actor.role === "ATHLETE" && athlete.userId !== actor.id) {
      return {
        ok: false,
        status: 403,
        error: "Yalnızca kendi kalibrasyon profilinizi güncelleyebilirsiniz.",
      };
    }

    const target = (data.calibrationProfiles ?? []).find(
      (c) =>
        c.organizationId === organizationId &&
        c.athleteId === athlete.id &&
        c.exerciseKey === exerciseKey
    );
    if (!target) {
      return {
        ok: false,
        status: 404,
        error: "Bu branş için kayıtlı kalibrasyon profili bulunamadı.",
      };
    }

    target.isActive = isActive;
    target.updatedAtIso = new Date().toISOString();

    appendAudit(data, {
      organizationId,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "CALIBRATION_TOGGLED",
      targetType: "calibration",
      targetId: target.id,
      summary: `${athlete.fullName} (${EXERCISES[exerciseKey].label}) kalibrasyonu ${isActive ? "etkinleştirildi" : "pasife alındı"}.`,
    });

    return { ok: true, profile: { ...target } };
  });
}

export async function deleteCalibrationProfileForAthlete(
  organizationId: string,
  athleteId: string,
  actor: MemberUser,
  exerciseKey: ExerciseId
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  return mutateStore((data) => {
    const athlete = data.athletes.find(
      (a) => a.id === athleteId && a.organizationId === organizationId
    );
    if (!athlete) {
      return { ok: false, status: 404, error: "Sporcu bu kurumda bulunamadı." };
    }
    if (actor.role === "ATHLETE" && athlete.userId !== actor.id) {
      return {
        ok: false,
        status: 403,
        error: "Yalnızca kendi kalibrasyon profilinizi silebilirsiniz.",
      };
    }

    const list = data.calibrationProfiles ?? [];
    const idx = list.findIndex(
      (c) =>
        c.organizationId === organizationId &&
        c.athleteId === athlete.id &&
        c.exerciseKey === exerciseKey
    );
    if (idx < 0) {
      return {
        ok: false,
        status: 404,
        error: "Bu branş için kayıtlı kalibrasyon profili bulunamadı.",
      };
    }

    const [removed] = list.splice(idx, 1);

    appendAudit(data, {
      organizationId,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "CALIBRATION_DELETED",
      targetType: "calibration",
      targetId: removed.id,
      summary: `${athlete.fullName} (${EXERCISES[exerciseKey].label}) kalibrasyon profili sıfırlandı.`,
    });

    return { ok: true };
  });
}

export async function createPasswordResetRequest(email: string): Promise<
  | { issued: false }
  | {
      issued: true;
      user: MemberUser;
      rawToken: string;
      expiresAtIso: string;
    }
> {
  return mutateStore((data) => {
    const normalized = email.trim().toLowerCase();
    const user = data.users.find(
      (u) => u.email.toLowerCase() === normalized && u.status === "active"
    );
    if (!user) {
      return { issued: false as const };
    }

    if (!Array.isArray(data.passwordResetTokens)) {
      data.passwordResetTokens = [];
    }

    const nowIso = new Date().toISOString();
    for (const existing of data.passwordResetTokens) {
      if (existing.userId === user.id && !existing.usedAtIso) {
        existing.usedAtIso = nowIso;
      }
    }

    const { rawToken, tokenHash, expiresAt } = createOpaquePasswordResetToken();
    data.passwordResetTokens.push({
      id: `prt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      userId: user.id,
      tokenHash,
      expiresAtIso: expiresAt.toISOString(),
      createdAtIso: nowIso,
    });

    appendAudit(data, {
      organizationId: user.organizationId,
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: "PASSWORD_RESET_REQUESTED",
      targetType: "user",
      targetId: user.id,
      summary: `${user.name} için şifre sıfırlama bağlantısı üretildi.`,
    });

    return {
      issued: true as const,
      user: toPublicUser(user),
      rawToken,
      expiresAtIso: expiresAt.toISOString(),
    };
  });
}

export async function resetPasswordWithToken(
  rawToken: string,
  newPassword: string
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  return mutateStore((data) => {
    const tokenHash = hashPasswordResetToken(rawToken);
    const list = data.passwordResetTokens ?? [];
    const record = list.find((t) => t.tokenHash === tokenHash);

    if (!record) {
      return {
        ok: false,
        status: 400,
        error: "Şifre sıfırlama bağlantısı geçersiz veya süresi dolmuş.",
      };
    }

    const user = data.users.find(
      (u) => u.id === record.userId && u.status === "active"
    );
    if (!user) {
      return {
        ok: false,
        status: 400,
        error: "Şifre sıfırlama bağlantısı geçersiz veya süresi dolmuş.",
      };
    }

    const nowMs = Date.now();
    if (record.usedAtIso || Date.parse(record.expiresAtIso) < nowMs) {
      return {
        ok: false,
        status: 400,
        error: "Bu şifre sıfırlama bağlantısı daha önce kullanılmış veya süresi dolmuş.",
      };
    }

    const nowIso = new Date(nowMs).toISOString();
    user.passwordHash = hashPassword(newPassword);
    for (const item of list) {
      if (item.userId === user.id && !item.usedAtIso) {
        item.usedAtIso = nowIso;
      }
    }

    appendAudit(data, {
      organizationId: user.organizationId,
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: "PASSWORD_RESET_COMPLETED",
      targetType: "user",
      targetId: user.id,
      summary: `${user.name} şifre sıfırlama bağlantısıyla şifresini güncelledi.`,
    });

    return { ok: true };
  });
}

export async function listValidationRecordsForOrg(
  organizationId: string
): Promise<ValidationRecordItem[]> {
  const store = await readStore();
  return (store.validationRecords ?? [])
    .filter((r) => r.organizationId === organizationId)
    .sort((a, b) => a.createdAtIso.localeCompare(b.createdAtIso));
}

export async function createValidationRecordsForOrg(
  organizationId: string,
  actor: MemberUser,
  items: ValidatedValidationPairInput[],
  replace: boolean
): Promise<ValidationRecordItem[]> {
  return mutateStore((data) => {
    const existing = data.validationRecords ?? [];
    const baseList = replace
      ? existing.filter((r) => r.organizationId !== organizationId)
      : [...existing];

    const nowMs = Date.now();
    const created: ValidationRecordItem[] = items.map((item, idx) => ({
      id: `val_${nowMs}_${idx}_${randomBytes(3).toString("hex")}`,
      organizationId,
      createdById: actor.id,
      createdByName: actor.name,
      label: item.label,
      reference: item.reference,
      camera: item.camera,
      exerciseKey: item.exerciseKey,
      sourceMethod: item.sourceMethod,
      createdAtIso: new Date(nowMs + idx).toISOString(),
    }));

    data.validationRecords = [...baseList, ...created];

    appendAudit(data, {
      organizationId,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: replace
        ? "VALIDATION_RECORDS_REPLACED"
        : "VALIDATION_RECORDS_ADDED",
      targetType: "validation",
      summary: `${created.length} adet doğrulama ölçüm çifti kaydedildi.`,
    });

    return data.validationRecords
      .filter((r) => r.organizationId === organizationId)
      .sort((a, b) => a.createdAtIso.localeCompare(b.createdAtIso));
  });
}

export async function deleteValidationRecordForOrg(
  organizationId: string,
  actor: MemberUser,
  options: { id?: string; clearAll?: boolean }
): Promise<
  | { ok: true; deletedCount: number }
  | { ok: false; status: number; error: string }
> {
  return mutateStore((data) => {
    const list = data.validationRecords ?? [];
    if (options.clearAll) {
      const canClearOrg =
        actor.role === "ORG_ADMIN" || actor.role === "COACH";
      if (!canClearOrg) {
        const before = list.length;
        data.validationRecords = list.filter(
          (r) => !(r.organizationId === organizationId && r.createdById === actor.id)
        );
        return { ok: true, deletedCount: before - data.validationRecords.length };
      }

      const before = list.length;
      data.validationRecords = list.filter(
        (r) => r.organizationId !== organizationId
      );
      const deletedCount = before - data.validationRecords.length;
      if (deletedCount > 0) {
        appendAudit(data, {
          organizationId,
          actorId: actor.id,
          actorName: actor.name,
          actorRole: actor.role,
          action: "VALIDATION_RECORDS_CLEARED",
          targetType: "validation",
          summary: `${deletedCount} adet doğrulama ölçüm kaydı temizlendi.`,
        });
      }
      return { ok: true, deletedCount };
    }

    if (!options.id) {
      return { ok: false, status: 400, error: "Silinecek kayıt kimliği gerekli." };
    }

    const target = list.find(
      (r) => r.id === options.id && r.organizationId === organizationId
    );
    if (!target) {
      return { ok: false, status: 404, error: "Doğrulama kaydı bulunamadı." };
    }
    if (
      actor.role === "ATHLETE" &&
      target.createdById &&
      target.createdById !== actor.id
    ) {
      return {
        ok: false,
        status: 403,
        error: "Yalnızca kendi eklediğiniz ölçüm kayıtlarını silebilirsiniz.",
      };
    }

    data.validationRecords = list.filter((r) => r.id !== target.id);
    return { ok: true, deletedCount: 1 };
  });
}

export async function getLatestMlModelArtifactForOrg(
  organizationId: string,
  modelKey?: string
): Promise<MlModelArtifactRecord | null> {
  const data = await readStore();
  const list = (data.mlModelArtifacts ?? [])
    .filter(
      (a) =>
        a.organizationId === organizationId &&
        (!modelKey || a.modelKey === modelKey)
    )
    .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));

  return list[0] ?? null;
}

export async function saveMlModelArtifactForOrg(
  organizationId: string,
  actor: MemberUser,
  input: ValidatedMlModelArtifactInput
): Promise<MlModelArtifactRecord> {
  return mutateStore((data) => {
    const nowIso = new Date().toISOString();
    const record: MlModelArtifactRecord = {
      id: `ml_${Date.now()}_${randomBytes(3).toString("hex")}`,
      organizationId,
      modelKey: input.modelKey,
      version: input.version,
      featureNames: [...input.featureNames],
      weights: input.weights,
      intercept: input.intercept,
      metrics: input.metrics,
      sampleCount: input.sampleCount,
      createdById: actor.id,
      createdAtIso: nowIso,
    };

    data.mlModelArtifacts = [record, ...(data.mlModelArtifacts ?? [])].slice(
      0,
      100
    );

    appendAudit(data, {
      organizationId,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "ML_MODEL_ARTIFACT_SAVED",
      targetType: "ml_model",
      targetId: record.id,
      summary: `${input.modelKey} (${input.version}) modeli ${input.sampleCount} örnekle kaydedildi.`,
    });

    return record;
  });
}
