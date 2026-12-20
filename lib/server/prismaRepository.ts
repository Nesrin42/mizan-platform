import { randomBytes } from "crypto";
import { Prisma } from "@prisma/client";
import type {
  AthleteLevel,
  AuditLogEntry,
  CalibrationProfileRecord,
  DemoRequestRecord,
  ExerciseId,
  MemberStatus,
  MemberUser,
  MlModelArtifactMetricsPayload,
  MlModelArtifactRecord,
  MlModelArtifactWeightsPayload,
  Organization,
  PlanTier,
  ProgramAssignment,
  RecordedSkeletonFrame,
  RosterAthlete,
  SessionMetricSummary,
  Team,
  UserRole,
  ValidationRecordItem,
  WorkoutSession,
} from "@/lib/types";
import { buildCalibrationFromSessions } from "@/lib/calibration";
import { EXERCISES } from "@/lib/exercises";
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
import { getPrismaClient } from "./prisma";
import { PLAN_QUOTAS } from "./quotas";
import type {
  ValidatedCalibrationUpsert,
  ValidatedMlModelArtifactInput,
  ValidatedValidationPairInput,
} from "./validators";

function toOrganization(row: {
  id: string;
  name: string;
  slug: string;
  sector: string;
  planTier: string;
  whiteLabelTitle: string | null;
  kvkkVideoPolicyNote: string;
  dataRetentionDays: number;
  createdAt: Date;
}): Organization {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    sector: row.sector as Organization["sector"],
    planTier: row.planTier as PlanTier,
    whiteLabelTitle: row.whiteLabelTitle ?? undefined,
    kvkkVideoPolicyNote: row.kvkkVideoPolicyNote,
    dataRetentionDays: row.dataRetentionDays,
    createdAtIso: row.createdAt.toISOString(),
  };
}

function toMemberUser(row: {
  id: string;
  organizationId: string;
  email: string;
  name: string;
  role: string;
  status: string;
  title: string | null;
  isDemoAccount: boolean;
  createdAt: Date;
}): MemberUser {
  return {
    id: row.id,
    organizationId: row.organizationId,
    email: row.email,
    name: row.name,
    role: row.role as UserRole,
    status: row.status as MemberStatus,
    title: row.title ?? undefined,
    isDemoAccount: row.isDemoAccount,
    createdAtIso: row.createdAt.toISOString(),
  };
}

function toTeam(row: {
  id: string;
  organizationId: string;
  name: string;
  branch: string;
  season: string;
}): Team {
  return {
    id: row.id,
    organizationId: row.organizationId,
    name: row.name,
    branch: row.branch as ExerciseId | "mixed",
    season: row.season,
  };
}

function toAthlete(row: {
  id: string;
  organizationId: string;
  teamId: string | null;
  userId: string | null;
  fullName: string;
  birthYear: number;
  heightCm: number;
  weightKg: number;
  primaryBranch: string;
  level: string;
  injuryNotes: string | null;
  status: string;
  createdAt: Date;
}): RosterAthlete {
  return {
    id: row.id,
    organizationId: row.organizationId,
    teamId: row.teamId ?? undefined,
    userId: row.userId ?? undefined,
    fullName: row.fullName,
    birthYear: row.birthYear,
    heightCm: row.heightCm,
    weightKg: row.weightKg,
    primaryBranch: row.primaryBranch as ExerciseId,
    level: row.level as AthleteLevel,
    injuryNotes: row.injuryNotes ?? undefined,
    status: row.status as "active" | "archived",
    createdAtIso: row.createdAt.toISOString(),
  };
}

function toSession(row: {
  id: string;
  organizationId: string;
  athleteId: string | null;
  athleteName: string | null;
  coachId: string | null;
  dateIso: string;
  exerciseId: string;
  exerciseLabel: string;
  reps: number;
  formScore: number;
  durationSeconds: number;
  avgPrimaryAngle: number | null;
  notes: string;
  correctReps: number | null;
  incorrectReps: number | null;
  validHoldSeconds: number | null;
  metricsSummaryJson: Prisma.JsonValue | null;
  detectedErrorsJson: Prisma.JsonValue | null;
  summaryText: string | null;
  activeSide: string | null;
  tracked3DJointCount: number | null;
  skeletonFramesJson?: Prisma.JsonValue | null;
  shotOutcome?: string | null;
  stressProtocol?: string | null;
  assignmentId?: string | null;
  coachNotes: string | null;
  reviewStatus: string | null;
}): WorkoutSession {
  return {
    id: row.id,
    dateIso: row.dateIso,
    exerciseId: row.exerciseId as ExerciseId,
    exerciseLabel: row.exerciseLabel,
    reps: row.reps,
    formScore: row.formScore,
    durationSeconds: row.durationSeconds,
    avgPrimaryAngle: row.avgPrimaryAngle,
    notes: row.notes,
    correctReps: row.correctReps ?? undefined,
    incorrectReps: row.incorrectReps ?? undefined,
    validHoldSeconds: row.validHoldSeconds ?? undefined,
    metricsSummary: Array.isArray(row.metricsSummaryJson)
      ? (row.metricsSummaryJson as unknown as SessionMetricSummary[])
      : undefined,
    detectedErrors: Array.isArray(row.detectedErrorsJson)
      ? (row.detectedErrorsJson as unknown as string[])
      : undefined,
    summaryText: row.summaryText ?? undefined,
    activeSide:
      row.activeSide === "left" || row.activeSide === "right"
        ? row.activeSide
        : undefined,
    tracked3DJointCount: row.tracked3DJointCount ?? undefined,
    skeletonFrames: Array.isArray(row.skeletonFramesJson)
      ? (row.skeletonFramesJson as unknown as RecordedSkeletonFrame[])
      : undefined,
    shotOutcome:
      (row.shotOutcome as WorkoutSession["shotOutcome"]) ?? undefined,
    stressProtocol:
      (row.stressProtocol as WorkoutSession["stressProtocol"]) ?? undefined,
    assignmentId: row.assignmentId ?? undefined,
    organizationId: row.organizationId,
    athleteId: row.athleteId ?? undefined,
    athleteName: row.athleteName ?? undefined,
    coachId: row.coachId ?? undefined,
    coachNotes: row.coachNotes ?? undefined,
    reviewStatus:
      row.reviewStatus === "PENDING" || row.reviewStatus === "REVIEWED"
        ? row.reviewStatus
        : undefined,
  };
}

function toCalibrationProfile(row: {
  id: string;
  organizationId: string;
  athleteId: string;
  exerciseKey: string;
  sampleCount: number;
  meanAnglesJson: Prisma.JsonValue;
  stdAnglesJson: Prisma.JsonValue;
  referenceCurveJson: Prisma.JsonValue | null;
  sourceSessionIdsJson: Prisma.JsonValue | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}): CalibrationProfileRecord {
  const meanAngles =
    row.meanAnglesJson &&
    typeof row.meanAnglesJson === "object" &&
    !Array.isArray(row.meanAnglesJson)
      ? (row.meanAnglesJson as Record<string, number>)
      : {};
  const stdAngles =
    row.stdAnglesJson &&
    typeof row.stdAnglesJson === "object" &&
    !Array.isArray(row.stdAnglesJson)
      ? (row.stdAnglesJson as Record<string, number>)
      : {};
  return {
    id: row.id,
    organizationId: row.organizationId,
    athleteId: row.athleteId,
    exerciseKey: row.exerciseKey as ExerciseId,
    sampleCount: row.sampleCount,
    meanAngles,
    stdAngles,
    referenceCurve: Array.isArray(row.referenceCurveJson)
      ? (row.referenceCurveJson as number[])
      : undefined,
    sourceSessionIds: Array.isArray(row.sourceSessionIdsJson)
      ? (row.sourceSessionIdsJson as string[])
      : undefined,
    isActive: row.isActive,
    createdAtIso: row.createdAt.toISOString(),
    updatedAtIso: row.updatedAt.toISOString(),
  };
}

function toAssignment(row: {
  id: string;
  organizationId: string;
  athleteId: string;
  athleteName: string;
  assignedById: string;
  assignedByName: string;
  exerciseId: string;
  exerciseLabel: string;
  title: string;
  sets: number;
  repsOrDuration: string;
  targetNotes: string | null;
  dueDateIso: string | null;
  status: string;
  completedAtIso: string | null;
  createdAt: Date;
}): ProgramAssignment {
  return {
    id: row.id,
    organizationId: row.organizationId,
    athleteId: row.athleteId,
    athleteName: row.athleteName,
    assignedById: row.assignedById,
    assignedByName: row.assignedByName,
    exerciseId: row.exerciseId as ExerciseId,
    exerciseLabel: row.exerciseLabel,
    title: row.title,
    sets: row.sets,
    repsOrDuration: row.repsOrDuration,
    targetNotes: row.targetNotes ?? undefined,
    dueDateIso: row.dueDateIso ?? undefined,
    status: row.status === "completed" ? "completed" : "assigned",
    completedAtIso: row.completedAtIso ?? undefined,
    createdAtIso: row.createdAt.toISOString(),
  };
}

function toAuditLog(row: {
  id: string;
  organizationId: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string | null;
  summary: string;
  createdAt: Date;
}): AuditLogEntry {
  return {
    id: row.id,
    organizationId: row.organizationId,
    actorId: row.actorId,
    actorName: row.actorName,
    actorRole: row.actorRole as UserRole,
    action: row.action,
    targetType: row.targetType,
    targetId: row.targetId ?? undefined,
    summary: row.summary,
    createdAtIso: row.createdAt.toISOString(),
  };
}

function toDemoRequest(row: {
  id: string;
  createdAt: Date;
  fullName: string;
  email: string;
  phone: string;
  organization: string;
  sector: string;
  plan: string;
  athleteScale: string;
  selectedModulesJson: Prisma.JsonValue;
  notes: string;
  status: string;
}): DemoRequestRecord {
  return {
    id: row.id,
    createdAtIso: row.createdAt.toISOString(),
    fullName: row.fullName,
    email: row.email,
    phone: row.phone,
    organization: row.organization,
    sector: row.sector,
    plan: row.plan,
    athleteScale: row.athleteScale,
    selectedModules: Array.isArray(row.selectedModulesJson)
      ? (row.selectedModulesJson as unknown as ExerciseId[])
      : [],
    notes: row.notes,
    status: (row.status as DemoRequestRecord["status"]) || "new",
  };
}

async function appendAuditDb(
  organizationId: string,
  entry: Omit<AuditLogEntry, "id" | "organizationId" | "createdAtIso">
) {
  const prisma = getPrismaClient();
  await prisma.auditLog.create({
    data: {
      id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      organizationId,
      actorId: entry.actorId,
      actorName: entry.actorName,
      actorRole: entry.actorRole,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId ?? null,
      summary: entry.summary,
    },
  });
}

export async function authenticateWithPasswordDb(
  email: string,
  password: string
): Promise<{ user: MemberUser; organization: Organization } | null> {
  const prisma = getPrismaClient();
  const normalized = email.trim().toLowerCase();
  const user = await prisma.user.findFirst({
    where: { email: normalized, status: "active" },
    include: { organization: true },
  });
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return null;
  }
  return {
    user: toMemberUser(user),
    organization: toOrganization(user.organization),
  };
}

export async function getAuthContextByUserIdDb(
  userId: string,
  organizationId: string
): Promise<{ user: MemberUser; organization: Organization } | null> {
  const prisma = getPrismaClient();
  const user = await prisma.user.findFirst({
    where: { id: userId, organizationId, status: "active" },
    include: { organization: true },
  });
  if (!user) return null;
  return {
    user: toMemberUser(user),
    organization: toOrganization(user.organization),
  };
}

export async function listDemoSwitchAccountsDb() {
  const prisma = getPrismaClient();
  const users = await prisma.user.findMany({
    where: { isDemoAccount: true, status: "active" },
    include: { organization: true },
    orderBy: { createdAt: "asc" },
  });
  return users.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role as UserRole,
    title: u.title ?? undefined,
    organizationId: u.organizationId,
    organizationName: u.organization.name,
  }));
}

export async function switchToDemoAccountDb(
  userId: string
): Promise<{ user: MemberUser; organization: Organization } | null> {
  const prisma = getPrismaClient();
  const user = await prisma.user.findFirst({
    where: { id: userId, isDemoAccount: true, status: "active" },
    include: { organization: true },
  });
  if (!user) return null;

  await appendAuditDb(user.organizationId, {
    actorId: user.id,
    actorName: user.name,
    actorRole: user.role as UserRole,
    action: "DEMO_ROLE_SWITCH",
    targetType: "user",
    targetId: user.id,
    summary: `${user.name} (${user.role}) demo oturumuna geçti.`,
  });

  return {
    user: toMemberUser(user),
    organization: toOrganization(user.organization),
  };
}

export async function registerOrganizationAndAdminDb(input: {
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
  const prisma = getPrismaClient();
  const emailNorm = input.email.toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email: emailNorm } });
  if (existing) {
    return {
      ok: false,
      error: "Bu e-posta adresiyle kayıtlı bir hesap zaten mevcut.",
    };
  }

  const slugBase =
    input.organizationName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "kurum";
  const orgId = `org_${Date.now()}`;
  const userId = `user_${Date.now()}`;

  const created = await prisma.$transaction(async (tx) => {
    const org = await tx.organization.create({
      data: {
        id: orgId,
        name: input.organizationName,
        slug: `${slugBase}-${Math.random().toString(36).slice(2, 5)}`,
        sector: input.sector,
        planTier: input.planTier,
        whiteLabelTitle: `${input.organizationName} • Biyomekanik Raporu`,
        kvkkVideoPolicyNote:
          "Kamera görüntüsü tarayıcı belleğinde işlenir; video kaydı sunucuya yüklenmez.",
        dataRetentionDays: 365,
      },
    });

    const user = await tx.user.create({
      data: {
        id: userId,
        organizationId: org.id,
        email: emailNorm,
        name: input.adminName,
        role: "ORG_ADMIN",
        status: "active",
        title: "Kurum Yöneticisi",
        isDemoAccount: false,
        passwordHash: hashPassword(input.password),
      },
    });

    await tx.auditLog.create({
      data: {
        id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        organizationId: org.id,
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: "ORG_REGISTERED",
        targetType: "organization",
        targetId: org.id,
        summary: `${org.name} kurumsal hesabı oluşturuldu.`,
      },
    });

    return { org, user };
  });

  return {
    ok: true,
    user: toMemberUser(created.user),
    organization: toOrganization(created.org),
  };
}

export async function updateOrganizationSettingsDb(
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
  const prisma = getPrismaClient();
  const existing = await prisma.organization.findUnique({
    where: { id: organizationId },
  });
  if (!existing) return null;

  const updated = await prisma.organization.update({
    where: { id: organizationId },
    data: {
      name: updates.name,
      sector: updates.sector,
      planTier: updates.planTier,
      whiteLabelTitle: updates.whiteLabelTitle,
      kvkkVideoPolicyNote: updates.kvkkVideoPolicyNote,
      dataRetentionDays: updates.dataRetentionDays,
    },
  });

  await appendAuditDb(organizationId, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: "ORG_UPDATED",
    targetType: "organization",
    targetId: organizationId,
    summary: "Kurum bilgileri ve KVKK/white-label ayarları güncellendi.",
  });

  return toOrganization(updated);
}

export async function getOrgOverviewDb(organizationId: string): Promise<{
  organization: Organization | null;
  teams: Team[];
  members: MemberUser[];
  athletesCount: number;
  sessionsCount: number;
  auditLogs: AuditLogEntry[];
}> {
  const prisma = getPrismaClient();
  const [org, teams, users, athletesCount, sessionsCount, logs] =
    await Promise.all([
      prisma.organization.findUnique({ where: { id: organizationId } }),
      prisma.team.findMany({ where: { organizationId } }),
      prisma.user.findMany({
        where: { organizationId },
        orderBy: { createdAt: "asc" },
      }),
      prisma.athleteProfile.count({
        where: { organizationId, status: "active" },
      }),
      prisma.workoutSession.count({ where: { organizationId } }),
      prisma.auditLog.findMany({
        where: { organizationId },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
    ]);

  return {
    organization: org ? toOrganization(org) : null,
    teams: teams.map(toTeam),
    members: users.map(toMemberUser),
    athletesCount,
    sessionsCount,
    auditLogs: logs.map(toAuditLog),
  };
}

export async function inviteOrgMemberDb(
  organizationId: string,
  actor: MemberUser,
  input: { name: string; email: string; role: UserRole; title: string }
): Promise<
  | { ok: true; member: MemberUser; inviteToken: string }
  | { ok: false; status?: number; error: string }
> {
  const prisma = getPrismaClient();
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { planTier: true },
  });
  if (org) {
    const quota = PLAN_QUOTAS[(org.planTier as PlanTier) || "club"] ?? PLAN_QUOTAS.club;
    const currentMembers = await prisma.user.count({
      where: { organizationId, status: { not: "disabled" } },
    });
    if (currentMembers >= quota.maxMembers) {
      return {
        ok: false,
        status: 403,
        error: `${quota.label} paket üye kotası doldu (maks. ${quota.maxMembers} aktif/davetli üye).`,
      };
    }
  }

  const emailNorm = input.email.toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email: emailNorm } });
  if (existing) {
    return {
      ok: false,
      status: 409,
      error: "Bu e-posta adresi sistemde zaten kayıtlı.",
    };
  }

  const initialPasswordHash = hashPassword(randomBytes(32).toString("hex"));
  const created = await prisma.user.create({
    data: {
      id: `user_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      organizationId,
      email: emailNorm,
      name: input.name,
      role: input.role,
      status: "invited",
      title: input.title || null,
      isDemoAccount: false,
      passwordHash: initialPasswordHash,
    },
  });

  const inviteToken = createInviteToken(
    created.id,
    organizationId,
    created.email,
    initialPasswordHash
  );

  await appendAuditDb(organizationId, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: "MEMBER_INVITED",
    targetType: "user",
    targetId: created.id,
    summary: `${created.name} (${created.role}) tek kullanımlık davet belirteci ile kuruma davet edildi.`,
  });

  return { ok: true, member: toMemberUser(created), inviteToken };
}

export async function removeInvitedMemberRollbackDb(
  organizationId: string,
  userId: string
): Promise<void> {
  const prisma = getPrismaClient();
  await prisma.user.deleteMany({
    where: {
      id: userId,
      organizationId,
      status: "invited",
    },
  });
}

export async function acceptOrgMemberInviteDb(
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

  const prisma = getPrismaClient();
  const target = await prisma.user.findFirst({
    where: {
      id: payload.userId,
      organizationId: payload.organizationId,
      email: payload.email,
    },
    include: { organization: true },
  });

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

  const updated = await prisma.user.update({
    where: { id: target.id },
    data: {
      passwordHash: hashPassword(newPassword),
      status: "active",
    },
  });

  await appendAuditDb(target.organizationId, {
    actorId: updated.id,
    actorName: updated.name,
    actorRole: updated.role as UserRole,
    action: "MEMBER_INVITE_ACCEPTED",
    targetType: "user",
    targetId: updated.id,
    summary: `${updated.name} şifresini belirleyerek kurumsal hesabını aktifleştirdi.`,
  });

  return {
    ok: true,
    user: toMemberUser(updated),
    organization: toOrganization(target.organization),
  };
}

export async function updateOrgMemberDb(
  organizationId: string,
  memberId: string,
  actor: MemberUser,
  updates: { role?: UserRole; status?: MemberStatus; title?: string }
): Promise<{ ok: true; member: MemberUser } | { ok: false; error: string }> {
  const prisma = getPrismaClient();
  const target = await prisma.user.findFirst({
    where: { id: memberId, organizationId },
  });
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

  const updated = await prisma.user.update({
    where: { id: target.id },
    data: {
      role: updates.role ?? target.role,
      status: updates.status ?? target.status,
      title:
        updates.title !== undefined ? updates.title || null : target.title,
    },
  });

  await appendAuditDb(organizationId, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: "MEMBER_UPDATED",
    targetType: "user",
    targetId: updated.id,
    summary: `${updated.name} için rol/durum güncellendi (${updated.role} • ${updated.status}).`,
  });

  return { ok: true, member: toMemberUser(updated) };
}

export async function listAthletesForOrgDb(
  organizationId: string,
  user: MemberUser
): Promise<RosterAthlete[]> {
  const prisma = getPrismaClient();
  const rows = await prisma.athleteProfile.findMany({
    where:
      user.role === "ATHLETE"
        ? { organizationId, userId: user.id }
        : { organizationId },
    orderBy: { createdAt: "desc" },
  });
  return rows.map(toAthlete);
}

export async function createAthleteForOrgDb(
  organizationId: string,
  actor: MemberUser,
  input: Omit<RosterAthlete, "id" | "organizationId" | "status" | "createdAtIso">
): Promise<
  | { ok: true; athlete: RosterAthlete }
  | { ok: false; status: number; error: string }
> {
  const prisma = getPrismaClient();
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { planTier: true },
  });
  if (org) {
    const quota = PLAN_QUOTAS[(org.planTier as PlanTier) || "club"] ?? PLAN_QUOTAS.club;
    const activeAthletes = await prisma.athleteProfile.count({
      where: { organizationId, status: "active" },
    });
    if (activeAthletes >= quota.maxAthletes) {
      return {
        ok: false,
        status: 403,
        error: `${quota.label} paket sporcu kotası doldu (maks. ${quota.maxAthletes} aktif sporcu).`,
      };
    }
  }

  const created = await prisma.athleteProfile.create({
    data: {
      id: `ath_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      organizationId,
      teamId: input.teamId ?? null,
      userId: input.userId ?? null,
      fullName: input.fullName,
      birthYear: input.birthYear,
      heightCm: input.heightCm,
      weightKg: input.weightKg,
      primaryBranch: input.primaryBranch,
      level: input.level,
      injuryNotes: input.injuryNotes ?? null,
      status: "active",
    },
  });

  await appendAuditDb(organizationId, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: "ATHLETE_CREATED",
    targetType: "athlete",
    targetId: created.id,
    summary: `${created.fullName} kadroya eklendi.`,
  });

  return { ok: true, athlete: toAthlete(created) };
}

export async function listSessionsForOrgDb(
  organizationId: string,
  user: MemberUser,
  athleteIdFilter?: string
): Promise<WorkoutSession[]> {
  const prisma = getPrismaClient();
  let where: Prisma.WorkoutSessionWhereInput = { organizationId };

  if (user.role === "ATHLETE") {
    const linked = await prisma.athleteProfile.findMany({
      where: { organizationId, userId: user.id },
      select: { id: true },
    });
    const ids = linked.map((a) => a.id);
    if (ids.length === 0) return [];
    where = { organizationId, athleteId: { in: ids } };
  } else if (athleteIdFilter) {
    where = { organizationId, athleteId: athleteIdFilter };
  }

  const rows = await prisma.workoutSession.findMany({
    where,
    orderBy: { dateIso: "asc" },
  });
  return rows.map(toSession);
}

export async function createSessionForOrgDb(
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
  const prisma = getPrismaClient();

  let resolvedAthlete: { id: string; fullName: string; userId: string | null } | null = null;
  if (input.athleteId) {
    resolvedAthlete = await prisma.athleteProfile.findFirst({
      where: { id: input.athleteId, organizationId },
      select: { id: true, fullName: true, userId: true },
    });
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
    resolvedAthlete = await prisma.athleteProfile.findFirst({
      where: { organizationId, userId: actor.id },
      select: { id: true, fullName: true, userId: true },
    });
  }

  const requestedId = input.id;
  let sessionId = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;

  if (requestedId) {
    const existingOwn = await prisma.workoutSession.findFirst({
      where: { id: requestedId, organizationId },
    });
    if (existingOwn) {
      return { ok: true, session: toSession(existingOwn) };
    }
    const existingOther = await prisma.workoutSession.findUnique({
      where: { id: requestedId },
      select: { id: true },
    });
    if (!existingOther) {
      sessionId = requestedId;
    }
  }

  const created = await prisma.workoutSession.create({
    data: {
      id: sessionId,
      organizationId,
      athleteId: resolvedAthlete?.id ?? null,
      athleteName: resolvedAthlete?.fullName ?? null,
      coachId: actor.role !== "ATHLETE" ? actor.id : null,
      dateIso: input.dateIso,
      exerciseId: input.exerciseId,
      exerciseLabel: input.exerciseLabel,
      reps: input.reps,
      formScore: input.formScore,
      durationSeconds: input.durationSeconds,
      avgPrimaryAngle: input.avgPrimaryAngle,
      notes: input.notes,
      correctReps: input.correctReps ?? null,
      incorrectReps: input.incorrectReps ?? null,
      validHoldSeconds: input.validHoldSeconds ?? null,
      metricsSummaryJson: input.metricsSummary
        ? (input.metricsSummary as unknown as Prisma.InputJsonValue)
        : Prisma.DbNull,
      detectedErrorsJson: input.detectedErrors
        ? (input.detectedErrors as unknown as Prisma.InputJsonValue)
        : Prisma.DbNull,
      summaryText: input.summaryText ?? null,
      activeSide: input.activeSide ?? null,
      tracked3DJointCount: input.tracked3DJointCount ?? null,
      skeletonFramesJson: input.skeletonFrames
        ? (input.skeletonFrames.slice(0, 450) as unknown as Prisma.InputJsonValue)
        : Prisma.DbNull,
      shotOutcome: input.shotOutcome ?? null,
      stressProtocol: input.stressProtocol ?? null,
      assignmentId: input.assignmentId ?? null,
      coachNotes: input.coachNotes ?? null,
      reviewStatus: actor.role !== "ATHLETE" ? "REVIEWED" : "PENDING",
    },
  });

  await appendAuditDb(organizationId, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: "SESSION_RECORDED",
    targetType: "session",
    targetId: created.id,
    summary: `${created.exerciseLabel} (${created.reps} tekrar) oturumu kaydedildi.`,
  });

  // Bağlı veya aynı sporcu+branşa ait uygun program görevi varsa otomatik tamamla ve ilişkilendir
  let finalRow = created;
  let completedAssignment: CompletedAssignmentInfo | undefined;
  const createdSession = toSession(created);

  if (input.assignmentId && isSessionMeaningfulForAssignment(createdSession)) {
    const targetAsg = await prisma.programAssignment.findFirst({
      where: {
        id: input.assignmentId,
        organizationId,
        ...(resolvedAthlete ? { athleteId: resolvedAthlete.id } : {}),
      },
    });
    if (targetAsg && targetAsg.status !== "completed") {
      await prisma.programAssignment.update({
        where: { id: targetAsg.id },
        data: {
          status: "completed",
          completedAtIso: new Date().toISOString(),
        },
      });
      await appendAuditDb(organizationId, {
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
        exerciseId: targetAsg.exerciseId as ExerciseId,
        exerciseLabel: targetAsg.exerciseLabel,
        autoMatched: false,
      };
    }
  } else if (
    !input.assignmentId &&
    resolvedAthlete &&
    isSessionMeaningfulForAssignment(createdSession)
  ) {
    const pendingRows = await prisma.programAssignment.findMany({
      where: {
        organizationId,
        athleteId: resolvedAthlete.id,
        exerciseId: input.exerciseId,
        status: "assigned",
      },
    });
    const matched = selectAutoMatchingAssignment(
      pendingRows.map(toAssignment),
      createdSession
    );
    if (matched) {
      const completedAtIso = new Date().toISOString();
      const [, updatedSessionRow] = await Promise.all([
        prisma.programAssignment.update({
          where: { id: matched.id },
          data: {
            status: "completed",
            completedAtIso,
          },
        }),
        prisma.workoutSession.update({
          where: { id: created.id },
          data: { assignmentId: matched.id },
        }),
      ]);
      finalRow = updatedSessionRow;
      await appendAuditDb(organizationId, {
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

  return {
    ok: true,
    session: toSession(finalRow),
    ...(completedAssignment ? { completedAssignment } : {}),
  };
}

export async function deleteSessionForOrgDb(
  organizationId: string,
  sessionId: string,
  actor: MemberUser
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const prisma = getPrismaClient();
  const target = await prisma.workoutSession.findFirst({
    where: { id: sessionId, organizationId },
  });
  if (!target) {
    return { ok: false, status: 404, error: "Oturum kaydı bulunamadı." };
  }

  await prisma.workoutSession.delete({ where: { id: target.id } });

  await appendAuditDb(organizationId, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: "SESSION_DELETED",
    targetType: "session",
    targetId: sessionId,
    summary: `${target.exerciseLabel} oturumu silindi.`,
  });

  return { ok: true };
}

export async function createDemoRequestRecordDb(
  input: Omit<DemoRequestRecord, "id" | "createdAtIso" | "status">
): Promise<DemoRequestRecord> {
  const prisma = getPrismaClient();
  const created = await prisma.demoRequest.create({
    data: {
      id: `demo_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      fullName: input.fullName,
      email: input.email,
      phone: input.phone,
      organization: input.organization,
      sector: input.sector,
      plan: input.plan,
      athleteScale: input.athleteScale,
      selectedModulesJson: input.selectedModules as unknown as Prisma.InputJsonValue,
      notes: input.notes,
      status: "new",
    },
  });
  return toDemoRequest(created);
}

export async function listDemoRequestsDb(): Promise<DemoRequestRecord[]> {
  const prisma = getPrismaClient();
  const rows = await prisma.demoRequest.findMany({
    orderBy: { createdAt: "desc" },
  });
  return rows.map(toDemoRequest);
}

export async function getAthleteDetailForOrgDb(
  organizationId: string,
  athleteId: string,
  actor: MemberUser
): Promise<
  | {
      ok: true;
      athlete: RosterAthlete;
      team: Team | null;
      sessions: WorkoutSession[];
      assignments: ProgramAssignment[];
    }
  | { ok: false; status: number; error: string }
> {
  const prisma = getPrismaClient();
  const athlete = await prisma.athleteProfile.findFirst({
    where: { id: athleteId, organizationId },
    include: { team: true },
  });
  if (!athlete) {
    return { ok: false, status: 404, error: "Sporcu bu kurumda bulunamadı." };
  }
  if (actor.role === "ATHLETE" && athlete.userId !== actor.id) {
    return {
      ok: false,
      status: 403,
      error: "Yalnızca kendi profilinizi görüntüleyebilirsiniz.",
    };
  }

  const [sessions, assignments] = await Promise.all([
    prisma.workoutSession.findMany({
      where: { organizationId, athleteId: athlete.id },
      orderBy: { dateIso: "asc" },
    }),
    prisma.programAssignment.findMany({
      where: { organizationId, athleteId: athlete.id },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return {
    ok: true,
    athlete: toAthlete(athlete),
    team: athlete.team ? toTeam(athlete.team) : null,
    sessions: sessions.map(toSession),
    assignments: assignments.map(toAssignment),
  };
}

export async function updateAthleteForOrgDb(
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
  const prisma = getPrismaClient();
  const athlete = await prisma.athleteProfile.findFirst({
    where: { id: athleteId, organizationId },
  });
  if (!athlete) {
    return { ok: false, error: "Sporcu bu kurumda bulunamadı." };
  }

  let resolvedTeamId = athlete.teamId;
  if (updates.teamId !== undefined) {
    if (updates.teamId === null) {
      resolvedTeamId = null;
    } else {
      const team = await prisma.team.findFirst({
        where: { id: updates.teamId, organizationId },
        select: { id: true },
      });
      if (!team) {
        return { ok: false, error: "Belirtilen takım bu kurumda bulunamadı." };
      }
      resolvedTeamId = team.id;
    }
  }

  const updated = await prisma.athleteProfile.update({
    where: { id: athlete.id },
    data: {
      teamId: resolvedTeamId,
      fullName: updates.fullName ?? athlete.fullName,
      primaryBranch: updates.primaryBranch ?? athlete.primaryBranch,
      level: updates.level ?? athlete.level,
      heightCm: updates.heightCm ?? athlete.heightCm,
      weightKg: updates.weightKg ?? athlete.weightKg,
      injuryNotes:
        updates.injuryNotes !== undefined
          ? updates.injuryNotes || null
          : athlete.injuryNotes,
      status: updates.status ?? athlete.status,
    },
  });

  await appendAuditDb(organizationId, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: "ATHLETE_UPDATED",
    targetType: "athlete",
    targetId: updated.id,
    summary: `${updated.fullName} profili güncellendi.`,
  });

  return { ok: true, athlete: toAthlete(updated) };
}

export async function listTeamsForOrgDb(organizationId: string): Promise<Team[]> {
  const prisma = getPrismaClient();
  const rows = await prisma.team.findMany({ where: { organizationId } });
  return rows.map(toTeam);
}

export async function createTeamForOrgDb(
  organizationId: string,
  actor: MemberUser,
  input: { name: string; branch: ExerciseId | "mixed"; season: string }
): Promise<Team> {
  const prisma = getPrismaClient();
  const created = await prisma.team.create({
    data: {
      id: `team_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      organizationId,
      name: input.name,
      branch: input.branch,
      season: input.season,
    },
  });

  await appendAuditDb(organizationId, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: "TEAM_CREATED",
    targetType: "team",
    targetId: created.id,
    summary: `${created.name} takımı/grubu oluşturuldu.`,
  });

  return toTeam(created);
}

export async function listAssignmentsForOrgDb(
  organizationId: string,
  actor: MemberUser,
  athleteIdFilter?: string
): Promise<ProgramAssignment[]> {
  const prisma = getPrismaClient();
  let where: Prisma.ProgramAssignmentWhereInput = { organizationId };

  if (actor.role === "ATHLETE") {
    const linked = await prisma.athleteProfile.findMany({
      where: { organizationId, userId: actor.id },
      select: { id: true },
    });
    const ids = linked.map((a) => a.id);
    if (ids.length === 0) return [];
    where = { organizationId, athleteId: { in: ids } };
  } else if (athleteIdFilter) {
    where = { organizationId, athleteId: athleteIdFilter };
  }

  const rows = await prisma.programAssignment.findMany({
    where,
    orderBy: { createdAt: "desc" },
  });
  return rows.map(toAssignment);
}

export async function createAssignmentForOrgDb(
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
  const prisma = getPrismaClient();
  const athlete = await prisma.athleteProfile.findFirst({
    where: { id: input.athleteId, organizationId },
  });
  if (!athlete) {
    return { ok: false, error: "Hedef sporcu bu kurumda bulunamadı." };
  }

  const created = await prisma.programAssignment.create({
    data: {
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
      targetNotes: input.targetNotes ?? null,
      dueDateIso: input.dueDateIso ?? null,
      status: "assigned",
    },
  });

  await appendAuditDb(organizationId, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: "ASSIGNMENT_CREATED",
    targetType: "assignment",
    targetId: created.id,
    summary: `${athlete.fullName} için "${created.title}" görevi atandı.`,
  });

  return { ok: true, assignment: toAssignment(created) };
}

export async function updateAssignmentStatusForOrgDb(
  organizationId: string,
  assignmentId: string,
  actor: MemberUser,
  status: "assigned" | "completed"
): Promise<
  | { ok: true; assignment: ProgramAssignment }
  | { ok: false; status: number; error: string }
> {
  const prisma = getPrismaClient();
  const target = await prisma.programAssignment.findFirst({
    where: { id: assignmentId, organizationId },
  });
  if (!target) {
    return { ok: false, status: 404, error: "Program görevi bulunamadı." };
  }

  if (actor.role === "ATHLETE") {
    const linked = await prisma.athleteProfile.findFirst({
      where: {
        id: target.athleteId,
        organizationId,
        userId: actor.id,
      },
      select: { id: true },
    });
    if (!linked) {
      return {
        ok: false,
        status: 403,
        error: "Yalnızca size atanan görevlerin durumunu güncelleyebilirsiniz.",
      };
    }
  }

  const updated = await prisma.programAssignment.update({
    where: { id: target.id },
    data: {
      status,
      completedAtIso:
        status === "completed" ? new Date().toISOString() : null,
    },
  });

  await appendAuditDb(organizationId, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: "ASSIGNMENT_STATUS_UPDATED",
    targetType: "assignment",
    targetId: updated.id,
    summary: `"${updated.title}" durumu ${status === "completed" ? "tamamlandı" : "bekliyor"} olarak işaretlendi.`,
  });

  return { ok: true, assignment: toAssignment(updated) };
}

export async function updateSessionReviewForOrgDb(
  organizationId: string,
  sessionId: string,
  actor: MemberUser,
  updates: { coachNotes: string; reviewStatus: "PENDING" | "REVIEWED" }
): Promise<
  | { ok: true; session: WorkoutSession }
  | { ok: false; status: number; error: string }
> {
  const prisma = getPrismaClient();
  const target = await prisma.workoutSession.findFirst({
    where: { id: sessionId, organizationId },
  });
  if (!target) {
    return { ok: false, status: 404, error: "Oturum kaydı bulunamadı." };
  }

  const updated = await prisma.workoutSession.update({
    where: { id: target.id },
    data: {
      coachNotes: updates.coachNotes || null,
      reviewStatus: updates.reviewStatus,
      coachId: actor.id,
    },
  });

  await appendAuditDb(organizationId, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: "SESSION_REVIEWED",
    targetType: "session",
    targetId: updated.id,
    summary: `${updated.exerciseLabel} oturumu için antrenör notu güncellendi.`,
  });

  return { ok: true, session: toSession(updated) };
}

export async function cleanupExpiredRetentionRecordsDb(): Promise<{
  organizationsProcessed: number;
  sessionsDeleted: number;
  auditLogsDeleted: number;
}> {
  const prisma = getPrismaClient();
  const orgs = await prisma.organization.findMany({
    select: { id: true, dataRetentionDays: true },
  });
  const nowMs = Date.now();
  let sessionsDeleted = 0;
  let auditLogsDeleted = 0;

  for (const org of orgs) {
    const retentionDays = Math.max(1, org.dataRetentionDays || 365);
    const cutoffDate = new Date(nowMs - retentionDays * 86_400_000);
    const cutoffIso = cutoffDate.toISOString();

    const delSess = await prisma.workoutSession.deleteMany({
      where: { organizationId: org.id, dateIso: { lt: cutoffIso } },
    });
    sessionsDeleted += delSess.count;

    const delLogs = await prisma.auditLog.deleteMany({
      where: { organizationId: org.id, createdAt: { lt: cutoffDate } },
    });
    auditLogsDeleted += delLogs.count;
  }

  return {
    organizationsProcessed: orgs.length,
    sessionsDeleted,
    auditLogsDeleted,
  };
}

export async function listCalibrationProfilesForAthleteDb(
  organizationId: string,
  athleteId: string,
  actor: MemberUser,
  exerciseKey?: ExerciseId
): Promise<
  | { ok: true; profiles: CalibrationProfileRecord[] }
  | { ok: false; status: number; error: string }
> {
  const prisma = getPrismaClient();
  const athlete = await prisma.athleteProfile.findFirst({
    where: { id: athleteId, organizationId },
    select: { id: true, userId: true },
  });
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

  const rows = await prisma.calibrationProfile.findMany({
    where: {
      organizationId,
      athleteId: athlete.id,
      ...(exerciseKey ? { exerciseKey } : {}),
    },
    orderBy: { updatedAt: "desc" },
  });

  return { ok: true, profiles: rows.map(toCalibrationProfile) };
}

export async function upsertCalibrationProfileForAthleteDb(
  organizationId: string,
  athleteId: string,
  actor: MemberUser,
  input: ValidatedCalibrationUpsert
): Promise<
  | { ok: true; profile: CalibrationProfileRecord }
  | { ok: false; status: number; error: string }
> {
  const prisma = getPrismaClient();
  const athlete = await prisma.athleteProfile.findFirst({
    where: { id: athleteId, organizationId },
    select: { id: true, userId: true, fullName: true },
  });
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
    const dbSessions = await prisma.workoutSession.findMany({
      where: {
        organizationId,
        athleteId: athlete.id,
        exerciseId: input.exerciseKey,
        ...(input.sessionIds && input.sessionIds.length > 0
          ? { id: { in: input.sessionIds } }
          : {}),
      },
      orderBy: { dateIso: "desc" },
      take: 25,
    });

    const built = buildCalibrationFromSessions({
      exerciseKey: input.exerciseKey,
      sessions: dbSessions.map(toSession),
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

  const saved = await prisma.calibrationProfile.upsert({
    where: {
      athleteId_exerciseKey: {
        athleteId: athlete.id,
        exerciseKey: input.exerciseKey,
      },
    },
    create: {
      id: `cal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      organizationId,
      athleteId: athlete.id,
      exerciseKey: input.exerciseKey,
      sampleCount,
      meanAnglesJson: meanAngles as unknown as Prisma.InputJsonValue,
      stdAnglesJson: stdAngles as unknown as Prisma.InputJsonValue,
      referenceCurveJson: referenceCurve
        ? (referenceCurve as unknown as Prisma.InputJsonValue)
        : Prisma.DbNull,
      sourceSessionIdsJson: sourceSessionIds
        ? (sourceSessionIds as unknown as Prisma.InputJsonValue)
        : Prisma.DbNull,
      isActive,
    },
    update: {
      sampleCount,
      meanAnglesJson: meanAngles as unknown as Prisma.InputJsonValue,
      stdAnglesJson: stdAngles as unknown as Prisma.InputJsonValue,
      referenceCurveJson: referenceCurve
        ? (referenceCurve as unknown as Prisma.InputJsonValue)
        : Prisma.DbNull,
      sourceSessionIdsJson: sourceSessionIds
        ? (sourceSessionIds as unknown as Prisma.InputJsonValue)
        : Prisma.DbNull,
      isActive,
    },
  });

  await appendAuditDb(organizationId, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: "CALIBRATION_UPDATED",
    targetType: "calibration",
    targetId: saved.id,
    summary: `${athlete.fullName} için ${EXERCISES[input.exerciseKey].label} kişisel kalibrasyonu güncellendi (${sampleCount} örnek).`,
  });

  return { ok: true, profile: toCalibrationProfile(saved) };
}

export async function toggleCalibrationProfileForAthleteDb(
  organizationId: string,
  athleteId: string,
  actor: MemberUser,
  exerciseKey: ExerciseId,
  isActive: boolean
): Promise<
  | { ok: true; profile: CalibrationProfileRecord }
  | { ok: false; status: number; error: string }
> {
  const prisma = getPrismaClient();
  const athlete = await prisma.athleteProfile.findFirst({
    where: { id: athleteId, organizationId },
    select: { id: true, userId: true, fullName: true },
  });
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

  const existing = await prisma.calibrationProfile.findFirst({
    where: { organizationId, athleteId: athlete.id, exerciseKey },
  });
  if (!existing) {
    return {
      ok: false,
      status: 404,
      error: "Bu branş için kayıtlı kalibrasyon profili bulunamadı.",
    };
  }

  const updated = await prisma.calibrationProfile.update({
    where: { id: existing.id },
    data: { isActive },
  });

  await appendAuditDb(organizationId, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: "CALIBRATION_TOGGLED",
    targetType: "calibration",
    targetId: updated.id,
    summary: `${athlete.fullName} (${EXERCISES[exerciseKey].label}) kalibrasyonu ${isActive ? "etkinleştirildi" : "pasife alındı"}.`,
  });

  return { ok: true, profile: toCalibrationProfile(updated) };
}

export async function deleteCalibrationProfileForAthleteDb(
  organizationId: string,
  athleteId: string,
  actor: MemberUser,
  exerciseKey: ExerciseId
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const prisma = getPrismaClient();
  const athlete = await prisma.athleteProfile.findFirst({
    where: { id: athleteId, organizationId },
    select: { id: true, userId: true, fullName: true },
  });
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

  const existing = await prisma.calibrationProfile.findFirst({
    where: { organizationId, athleteId: athlete.id, exerciseKey },
  });
  if (!existing) {
    return {
      ok: false,
      status: 404,
      error: "Bu branş için kayıtlı kalibrasyon profili bulunamadı.",
    };
  }

  await prisma.calibrationProfile.delete({ where: { id: existing.id } });

  await appendAuditDb(organizationId, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: "CALIBRATION_DELETED",
    targetType: "calibration",
    targetId: existing.id,
    summary: `${athlete.fullName} (${EXERCISES[exerciseKey].label}) kalibrasyon profili sıfırlandı.`,
  });

  return { ok: true };
}

export async function createPasswordResetRequestDb(email: string): Promise<
  | { issued: false }
  | {
      issued: true;
      user: MemberUser;
      rawToken: string;
      expiresAtIso: string;
    }
> {
  const prisma = getPrismaClient();
  const normalized = email.trim().toLowerCase();
  const user = await prisma.user.findUnique({
    where: { email: normalized },
  });

  if (!user || user.status !== "active") {
    return { issued: false };
  }

  const now = new Date();
  const { rawToken, tokenHash, expiresAt } = createOpaquePasswordResetToken();

  await prisma.$transaction(async (tx) => {
    // Önceki kullanılmamış sıfırlama belirteçlerini geçersiz kıl
    await tx.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: now },
    });

    await tx.passwordResetToken.create({
      data: {
        id: `prt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });

    await tx.auditLog.create({
      data: {
        id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        organizationId: user.organizationId,
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: "PASSWORD_RESET_REQUESTED",
        targetType: "user",
        targetId: user.id,
        summary: `${user.name} için şifre sıfırlama bağlantısı üretildi.`,
      },
    });
  });

  return {
    issued: true,
    user: toMemberUser(user),
    rawToken,
    expiresAtIso: expiresAt.toISOString(),
  };
}

export async function resetPasswordWithTokenDb(
  rawToken: string,
  newPassword: string
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const prisma = getPrismaClient();
  const tokenHash = hashPasswordResetToken(rawToken);
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!record || !record.user || record.user.status !== "active") {
    return {
      ok: false,
      status: 400,
      error: "Şifre sıfırlama bağlantısı geçersiz veya süresi dolmuş.",
    };
  }

  const now = new Date();
  if (record.usedAt !== null || record.expiresAt.getTime() < now.getTime()) {
    return {
      ok: false,
      status: 400,
      error: "Bu şifre sıfırlama bağlantısı daha önce kullanılmış veya süresi dolmuş.",
    };
  }

  const outcome = await prisma.$transaction(async (tx) => {
    const claimed = await tx.passwordResetToken.updateMany({
      where: {
        id: record.id,
        usedAt: null,
        expiresAt: { gte: now },
      },
      data: { usedAt: now },
    });

    if (claimed.count !== 1) {
      return false;
    }

    await tx.user.update({
      where: { id: record.userId },
      data: { passwordHash: hashPassword(newPassword) },
    });

    await tx.passwordResetToken.updateMany({
      where: { userId: record.userId, usedAt: null },
      data: { usedAt: now },
    });

    await tx.auditLog.create({
      data: {
        id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        organizationId: record.user.organizationId,
        actorId: record.user.id,
        actorName: record.user.name,
        actorRole: record.user.role,
        action: "PASSWORD_RESET_COMPLETED",
        targetType: "user",
        targetId: record.user.id,
        summary: `${record.user.name} şifre sıfırlama bağlantısıyla şifresini güncelledi.`,
      },
    });

    return true;
  });

  if (!outcome) {
    return {
      ok: false,
      status: 400,
      error: "Bu şifre sıfırlama bağlantısı daha önce kullanılmış veya süresi dolmuş.",
    };
  }

  return { ok: true };
}

function toValidationRecord(row: {
  id: string;
  organizationId: string;
  createdById: string | null;
  createdByName: string | null;
  label: string;
  referenceDeg: number;
  cameraDeg: number;
  exerciseKey: string | null;
  sourceMethod: string;
  createdAt: Date;
}): ValidationRecordItem {
  return {
    id: row.id,
    organizationId: row.organizationId,
    createdById: row.createdById ?? undefined,
    createdByName: row.createdByName ?? undefined,
    label: row.label,
    reference: row.referenceDeg,
    camera: row.cameraDeg,
    exerciseKey: (row.exerciseKey as ExerciseId | null) ?? undefined,
    sourceMethod: row.sourceMethod === "csv" ? "csv" : "manual",
    createdAtIso: row.createdAt.toISOString(),
  };
}

export async function listValidationRecordsForOrgDb(
  organizationId: string
): Promise<ValidationRecordItem[]> {
  const prisma = getPrismaClient();
  const rows = await prisma.validationRecord.findMany({
    where: { organizationId },
    orderBy: { createdAt: "asc" },
  });
  return rows.map(toValidationRecord);
}

export async function createValidationRecordsForOrgDb(
  organizationId: string,
  actor: MemberUser,
  items: ValidatedValidationPairInput[],
  replace: boolean
): Promise<ValidationRecordItem[]> {
  const prisma = getPrismaClient();
  const nowMs = Date.now();

  const rows = await prisma.$transaction(async (tx) => {
    if (replace) {
      await tx.validationRecord.deleteMany({
        where: { organizationId },
      });
    }

    const payload = items.map((item, idx) => ({
      id: `val_${nowMs}_${idx}_${randomBytes(3).toString("hex")}`,
      organizationId,
      createdById: actor.id,
      createdByName: actor.name,
      label: item.label,
      referenceDeg: item.reference,
      cameraDeg: item.camera,
      exerciseKey: item.exerciseKey ?? null,
      sourceMethod: item.sourceMethod,
      createdAt: new Date(nowMs + idx),
    }));

    await tx.validationRecord.createMany({
      data: payload,
    });

    await tx.auditLog.create({
      data: {
        id: `audit_${nowMs}_${randomBytes(2).toString("hex")}`,
        organizationId,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        action: replace
          ? "VALIDATION_RECORDS_REPLACED"
          : "VALIDATION_RECORDS_ADDED",
        targetType: "validation",
        summary: `${payload.length} adet doğrulama ölçüm çifti kaydedildi.`,
      },
    });

    return tx.validationRecord.findMany({
      where: { organizationId },
      orderBy: { createdAt: "asc" },
    });
  });

  return rows.map(toValidationRecord);
}

export async function deleteValidationRecordForOrgDb(
  organizationId: string,
  actor: MemberUser,
  options: { id?: string; clearAll?: boolean }
): Promise<
  | { ok: true; deletedCount: number }
  | { ok: false; status: number; error: string }
> {
  const prisma = getPrismaClient();

  if (options.clearAll) {
    const canClearOrg = actor.role === "ORG_ADMIN" || actor.role === "COACH";
    const result = await prisma.validationRecord.deleteMany({
      where: canClearOrg
        ? { organizationId }
        : { organizationId, createdById: actor.id },
    });
    if (result.count > 0 && canClearOrg) {
      await appendAuditDb(organizationId, {
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        action: "VALIDATION_RECORDS_CLEARED",
        targetType: "validation",
        summary: `${result.count} adet doğrulama ölçüm kaydı temizlendi.`,
      });
    }
    return { ok: true, deletedCount: result.count };
  }

  if (!options.id) {
    return { ok: false, status: 400, error: "Silinecek kayıt kimliği gerekli." };
  }

  const target = await prisma.validationRecord.findFirst({
    where: { id: options.id, organizationId },
  });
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

  await prisma.validationRecord.delete({ where: { id: target.id } });
  return { ok: true, deletedCount: 1 };
}

function toMlModelArtifact(row: {
  id: string;
  organizationId: string;
  modelKey: string;
  version: string;
  featureNamesJson: Prisma.JsonValue;
  weightsJson: Prisma.JsonValue;
  intercept: number;
  metricsJson: Prisma.JsonValue;
  sampleCount: number;
  createdById: string | null;
  createdAt: Date;
}): MlModelArtifactRecord {
  const featureNames = Array.isArray(row.featureNamesJson)
    ? row.featureNamesJson.filter((v): v is string => typeof v === "string")
    : [];
  const weights =
    row.weightsJson &&
    typeof row.weightsJson === "object" &&
    !Array.isArray(row.weightsJson)
      ? (row.weightsJson as unknown as MlModelArtifactWeightsPayload)
      : { ridgeWeights: [] };
  const metrics =
    row.metricsJson &&
    typeof row.metricsJson === "object" &&
    !Array.isArray(row.metricsJson)
      ? (row.metricsJson as unknown as MlModelArtifactMetricsPayload)
      : { mae: 0, rmse: 0, r2: 0, classificationAccuracy: 0 };

  return {
    id: row.id,
    organizationId: row.organizationId,
    modelKey: row.modelKey,
    version: row.version,
    featureNames,
    weights,
    intercept: row.intercept,
    metrics,
    sampleCount: row.sampleCount,
    createdById: row.createdById ?? undefined,
    createdAtIso: row.createdAt.toISOString(),
  };
}

export async function getLatestMlModelArtifactForOrgDb(
  organizationId: string,
  modelKey?: string
): Promise<MlModelArtifactRecord | null> {
  const prisma = getPrismaClient();
  const row = await prisma.mLModelArtifact.findFirst({
    where: {
      organizationId,
      ...(modelKey ? { modelKey } : {}),
    },
    orderBy: { createdAt: "desc" },
  });
  return row ? toMlModelArtifact(row) : null;
}

export async function saveMlModelArtifactForOrgDb(
  organizationId: string,
  actor: MemberUser,
  input: ValidatedMlModelArtifactInput
): Promise<MlModelArtifactRecord> {
  const prisma = getPrismaClient();
  const nowMs = Date.now();
  const id = `ml_${nowMs}_${randomBytes(3).toString("hex")}`;

  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.mLModelArtifact.create({
      data: {
        id,
        organizationId,
        modelKey: input.modelKey,
        version: input.version,
        featureNamesJson: input.featureNames as unknown as Prisma.InputJsonValue,
        weightsJson: input.weights as unknown as Prisma.InputJsonValue,
        intercept: input.intercept,
        metricsJson: input.metrics as unknown as Prisma.InputJsonValue,
        sampleCount: input.sampleCount,
        createdById: actor.id,
        createdAt: new Date(nowMs),
      },
    });

    await tx.auditLog.create({
      data: {
        id: `audit_${nowMs}_${randomBytes(2).toString("hex")}`,
        organizationId,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        action: "ML_MODEL_ARTIFACT_SAVED",
        targetType: "ml_model",
        targetId: id,
        summary: `${input.modelKey} (${input.version}) modeli ${input.sampleCount} örnekle kaydedildi.`,
      },
    });

    return row;
  });

  return toMlModelArtifact(created);
}
