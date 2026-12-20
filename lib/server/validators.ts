import type {
  AthleteLevel,
  ExerciseId,
  MemberStatus,
  PlanTier,
  RecordedSkeletonFrame,
  SessionMetricSummary,
  ShotOutcome,
  StressProtocol,
  UserRole,
} from "@/lib/types";

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

const VALID_EXERCISES = new Set<ExerciseId>([
  "pushup",
  "situp",
  "plank",
  "basketball_ft",
  "tennis_serve",
  "dart_throw",
]);

const VALID_ROLES = new Set<UserRole>(["ORG_ADMIN", "COACH", "ATHLETE"]);
const VALID_STATUSES = new Set<MemberStatus>(["active", "invited", "disabled"]);
const VALID_PLANS = new Set<PlanTier>(["studio", "club", "enterprise"]);
const VALID_SECTORS = new Set(["clubs", "clinics", "studios", "labs"]);
const VALID_LEVELS = new Set<AthleteLevel>([
  "Başlangıç",
  "Orta Seviye",
  "İleri Seviye",
]);
const VALID_SHOT_OUTCOMES = new Set<ShotOutcome>([
  "isabet",
  "kacirma",
  "kisa",
  "uzun",
  "sag_sapma",
  "sol_sapma",
  "sapma",
  "belirtilmedi",
]);
const VALID_STRESS_PROTOCOLS = new Set<StressProtocol>([
  "normal",
  "baski_alti",
  "baski",
]);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function asObject(val: unknown): Record<string, unknown> | null {
  if (!val || typeof val !== "object" || Array.isArray(val)) return null;
  return val as Record<string, unknown>;
}

function trimmedStr(val: unknown): string {
  return typeof val === "string" ? val.trim() : "";
}

export function validateLoginInput(
  body: unknown
): ValidationResult<{ email: string; password: string }> {
  const obj = asObject(body);
  if (!obj) return { ok: false, error: "Geçersiz istek gövdesi." };

  const email = trimmedStr(obj.email).toLowerCase();
  const password = typeof obj.password === "string" ? obj.password : "";

  const fieldErrors: Record<string, string> = {};
  if (!EMAIL_RE.test(email)) fieldErrors.email = "Geçerli bir e-posta girin.";
  if (password.length < 6)
    fieldErrors.password = "Şifre en az 6 karakter olmalıdır.";

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      error: "Giriş bilgileri doğrulanamadı.",
      fieldErrors,
    };
  }

  return { ok: true, data: { email, password } };
}

export function validateRegisterOrgInput(body: unknown): ValidationResult<{
  organizationName: string;
  sector: "clubs" | "clinics" | "studios" | "labs";
  planTier: PlanTier;
  adminName: string;
  email: string;
  password: string;
}> {
  const obj = asObject(body);
  if (!obj) return { ok: false, error: "Geçersiz istek gövdesi." };

  const organizationName = trimmedStr(obj.organizationName);
  const sectorRaw = trimmedStr(obj.sector) || "clubs";
  const planRaw = (trimmedStr(obj.planTier) || "club") as PlanTier;
  const adminName = trimmedStr(obj.adminName);
  const email = trimmedStr(obj.email).toLowerCase();
  const password = typeof obj.password === "string" ? obj.password : "";

  const fieldErrors: Record<string, string> = {};
  if (organizationName.length < 2)
    fieldErrors.organizationName = "Kurum adı en az 2 karakter olmalıdır.";
  if (!VALID_SECTORS.has(sectorRaw))
    fieldErrors.sector = "Geçersiz sektör seçimi.";
  if (!VALID_PLANS.has(planRaw))
    fieldErrors.planTier = "Geçersiz paket seçimi.";
  if (adminName.length < 2)
    fieldErrors.adminName = "Yönetici adı en az 2 karakter olmalıdır.";
  if (!EMAIL_RE.test(email)) fieldErrors.email = "Geçerli bir e-posta girin.";
  if (password.length < 8)
    fieldErrors.password = "Şifre en az 8 karakter olmalıdır.";

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      error: "Kurum kayıt bilgileri eksik veya geçersiz.",
      fieldErrors,
    };
  }

  return {
    ok: true,
    data: {
      organizationName,
      sector: sectorRaw as "clubs" | "clinics" | "studios" | "labs",
      planTier: planRaw,
      adminName,
      email,
      password,
    },
  };
}

export function validateOrgUpdateInput(body: unknown): ValidationResult<{
  name: string;
  sector: "clubs" | "clinics" | "studios" | "labs";
  planTier: PlanTier;
  whiteLabelTitle: string;
  kvkkVideoPolicyNote: string;
  dataRetentionDays: number;
}> {
  const obj = asObject(body);
  if (!obj) return { ok: false, error: "Geçersiz istek gövdesi." };

  const name = trimmedStr(obj.name);
  const sectorRaw = trimmedStr(obj.sector);
  const planRaw = trimmedStr(obj.planTier) as PlanTier;
  const whiteLabelTitle = trimmedStr(obj.whiteLabelTitle);
  const kvkkVideoPolicyNote = trimmedStr(obj.kvkkVideoPolicyNote);
  const retentionNum = Number(obj.dataRetentionDays);

  if (name.length < 2) {
    return { ok: false, error: "Kurum adı en az 2 karakter olmalıdır." };
  }
  if (!VALID_SECTORS.has(sectorRaw)) {
    return { ok: false, error: "Geçersiz sektör değeri." };
  }
  if (!VALID_PLANS.has(planRaw)) {
    return { ok: false, error: "Geçersiz lisans paketi." };
  }
  if (!Number.isFinite(retentionNum) || retentionNum < 30 || retentionNum > 3650) {
    return {
      ok: false,
      error: "Veri saklama süresi 30 ile 3650 gün arasında olmalıdır.",
    };
  }

  return {
    ok: true,
    data: {
      name,
      sector: sectorRaw as "clubs" | "clinics" | "studios" | "labs",
      planTier: planRaw,
      whiteLabelTitle,
      kvkkVideoPolicyNote:
        kvkkVideoPolicyNote ||
        "Kamera görüntüsü tarayıcı belleğinde işlenir ve sunucuya kaydedilmez.",
      dataRetentionDays: Math.round(retentionNum),
    },
  };
}

export function validateInviteMemberInput(body: unknown): ValidationResult<{
  name: string;
  email: string;
  role: UserRole;
  title: string;
}> {
  const obj = asObject(body);
  if (!obj) return { ok: false, error: "Geçersiz istek gövdesi." };

  const name = trimmedStr(obj.name);
  const email = trimmedStr(obj.email).toLowerCase();
  const role = trimmedStr(obj.role) as UserRole;
  const title = trimmedStr(obj.title);

  if (name.length < 2) {
    return { ok: false, error: "Üye adı en az 2 karakter olmalıdır." };
  }
  if (!EMAIL_RE.test(email)) {
    return { ok: false, error: "Geçerli bir e-posta adresi girin." };
  }
  if (!VALID_ROLES.has(role)) {
    return { ok: false, error: "Geçersiz rol seçimi." };
  }

  return { ok: true, data: { name, email, role, title } };
}

export function validateUpdateMemberInput(body: unknown): ValidationResult<{
  role?: UserRole;
  status?: MemberStatus;
  title?: string;
}> {
  const obj = asObject(body);
  if (!obj) return { ok: false, error: "Geçersiz istek gövdesi." };

  const out: { role?: UserRole; status?: MemberStatus; title?: string } = {};
  if (obj.role !== undefined) {
    const role = trimmedStr(obj.role) as UserRole;
    if (!VALID_ROLES.has(role)) {
      return { ok: false, error: "Geçersiz kullanıcı rolü." };
    }
    out.role = role;
  }
  if (obj.status !== undefined) {
    const status = trimmedStr(obj.status) as MemberStatus;
    if (!VALID_STATUSES.has(status)) {
      return { ok: false, error: "Geçersiz üyelik durumu." };
    }
    out.status = status;
  }
  if (obj.title !== undefined) {
    out.title = trimmedStr(obj.title);
  }

  if (out.role === undefined && out.status === undefined && out.title === undefined) {
    return { ok: false, error: "Güncellenecek alan belirtilmedi." };
  }

  return { ok: true, data: out };
}

export function validateCreateAthleteInput(body: unknown): ValidationResult<{
  fullName: string;
  birthYear: number;
  heightCm: number;
  weightKg: number;
  primaryBranch: ExerciseId;
  level: AthleteLevel;
  teamId?: string;
  injuryNotes?: string;
}> {
  const obj = asObject(body);
  if (!obj) return { ok: false, error: "Geçersiz istek gövdesi." };

  const fullName = trimmedStr(obj.fullName);
  const birthYear = Number(obj.birthYear || 2002);
  const heightCm = Number(obj.heightCm || 175);
  const weightKg = Number(obj.weightKg || 70);
  const primaryBranch = trimmedStr(obj.primaryBranch) as ExerciseId;
  const level = (trimmedStr(obj.level) || "Orta Seviye") as AthleteLevel;
  const teamId = trimmedStr(obj.teamId) || undefined;
  const injuryNotes = trimmedStr(obj.injuryNotes) || undefined;

  if (fullName.length < 2) {
    return { ok: false, error: "Sporcu / danışan adı en az 2 karakter olmalıdır." };
  }
  if (!VALID_EXERCISES.has(primaryBranch)) {
    return { ok: false, error: "Geçersiz branş/egzersiz seçimi." };
  }
  if (!VALID_LEVELS.has(level)) {
    return { ok: false, error: "Geçersiz seviye seçimi." };
  }
  if (
    !Number.isFinite(birthYear) ||
    birthYear < 1940 ||
    birthYear > 2022 ||
    !Number.isFinite(heightCm) ||
    heightCm < 100 ||
    heightCm > 240 ||
    !Number.isFinite(weightKg) ||
    weightKg < 25 ||
    weightKg > 220
  ) {
    return {
      ok: false,
      error: "Doğum yılı, boy veya kilo aralık dışında.",
    };
  }

  return {
    ok: true,
    data: {
      fullName,
      birthYear: Math.round(birthYear),
      heightCm: Math.round(heightCm),
      weightKg: Math.round(weightKg),
      primaryBranch,
      level,
      teamId,
      injuryNotes,
    },
  };
}

export function validateCreateSessionInput(body: unknown): ValidationResult<{
  id?: string;
  dateIso: string;
  exerciseId: ExerciseId;
  exerciseLabel: string;
  reps: number;
  formScore: number;
  durationSeconds: number;
  avgPrimaryAngle: number | null;
  notes: string;
  correctReps?: number;
  incorrectReps?: number;
  validHoldSeconds?: number;
  metricsSummary?: SessionMetricSummary[];
  detectedErrors?: string[];
  summaryText?: string;
  activeSide?: "left" | "right";
  tracked3DJointCount?: number;
  skeletonFrames?: RecordedSkeletonFrame[];
  shotOutcome?: ShotOutcome;
  stressProtocol?: StressProtocol;
  assignmentId?: string;
  athleteId?: string;
  coachNotes?: string;
}> {
  const obj = asObject(body);
  if (!obj) return { ok: false, error: "Geçersiz oturum verisi." };

  const exerciseId = trimmedStr(obj.exerciseId) as ExerciseId;
  const exerciseLabel = trimmedStr(obj.exerciseLabel);
  const dateIso = trimmedStr(obj.dateIso) || new Date().toISOString();
  const reps = Number(obj.reps);
  const formScore = Number(obj.formScore);
  const durationSeconds = Number(obj.durationSeconds);

  if (!VALID_EXERCISES.has(exerciseId) || !exerciseLabel) {
    return { ok: false, error: "Geçersiz egzersiz bilgisi." };
  }
  if (
    !Number.isFinite(reps) ||
    reps < 0 ||
    !Number.isFinite(formScore) ||
    formScore < 0 ||
    formScore > 100 ||
    !Number.isFinite(durationSeconds) ||
    durationSeconds < 0
  ) {
    return { ok: false, error: "Oturum sayısal metrikleri geçersiz." };
  }

  const avgPrimaryAngle =
    obj.avgPrimaryAngle === null || obj.avgPrimaryAngle === undefined
      ? null
      : Number(obj.avgPrimaryAngle);

  return {
    ok: true,
    data: {
      id: trimmedStr(obj.id) || undefined,
      dateIso,
      exerciseId,
      exerciseLabel,
      reps: Math.round(reps),
      formScore: Math.round(formScore),
      durationSeconds: Math.round(durationSeconds),
      avgPrimaryAngle:
        avgPrimaryAngle !== null && Number.isFinite(avgPrimaryAngle)
          ? Math.round(avgPrimaryAngle)
          : null,
      notes: trimmedStr(obj.notes),
      correctReps:
        typeof obj.correctReps === "number" ? Math.round(obj.correctReps) : undefined,
      incorrectReps:
        typeof obj.incorrectReps === "number"
          ? Math.round(obj.incorrectReps)
          : undefined,
      validHoldSeconds:
        typeof obj.validHoldSeconds === "number"
          ? Math.round(obj.validHoldSeconds)
          : undefined,
      metricsSummary: Array.isArray(obj.metricsSummary)
        ? (obj.metricsSummary as SessionMetricSummary[])
        : undefined,
      detectedErrors: Array.isArray(obj.detectedErrors)
        ? obj.detectedErrors.filter((e): e is string => typeof e === "string")
        : undefined,
      summaryText: trimmedStr(obj.summaryText) || undefined,
      activeSide:
        obj.activeSide === "left" || obj.activeSide === "right"
          ? obj.activeSide
          : undefined,
      tracked3DJointCount:
        typeof obj.tracked3DJointCount === "number" &&
        Number.isFinite(obj.tracked3DJointCount)
          ? Math.round(obj.tracked3DJointCount)
          : undefined,
      skeletonFrames: Array.isArray(obj.skeletonFrames)
        ? (obj.skeletonFrames as RecordedSkeletonFrame[])
            .filter(
              (f) =>
                f &&
                typeof f.tMs === "number" &&
                Number.isFinite(f.tMs) &&
                f.tMs >= 0 &&
                Array.isArray(f.joints) &&
                f.joints.length === 33 &&
                f.joints.every(
                  (j) =>
                    Array.isArray(j) &&
                    j.length >= 2 &&
                    Number.isFinite(Number(j[0])) &&
                    Number.isFinite(Number(j[1])) &&
                    Number.isFinite(Number(j[2] ?? 0))
                )
            )
            .slice(0, 450)
            .map((f) => ({
              tMs: Math.round(f.tMs),
              joints: f.joints.map((j) => [
                Math.round(Number(j[0]) * 1000) / 1000,
                Math.round(Number(j[1]) * 1000) / 1000,
                Math.round(Number(j[2] ?? 0) * 1000) / 1000,
              ]) as Array<[number, number, number]>,
              ...(f.activeSide === "left" || f.activeSide === "right"
                ? { activeSide: f.activeSide }
                : {}),
              ...(typeof f.hasWarning === "boolean"
                ? { hasWarning: f.hasWarning }
                : {}),
              ...(typeof f.formScore === "number" && Number.isFinite(f.formScore)
                ? { formScore: Math.max(0, Math.min(100, Math.round(f.formScore))) }
                : {}),
            }))
        : undefined,
      shotOutcome: VALID_SHOT_OUTCOMES.has(trimmedStr(obj.shotOutcome) as ShotOutcome)
        ? (trimmedStr(obj.shotOutcome) as ShotOutcome)
        : undefined,
      stressProtocol: VALID_STRESS_PROTOCOLS.has(
        trimmedStr(obj.stressProtocol) as StressProtocol
      )
        ? (trimmedStr(obj.stressProtocol) as StressProtocol)
        : undefined,
      assignmentId: trimmedStr(obj.assignmentId) || undefined,
      athleteId: trimmedStr(obj.athleteId) || undefined,
      coachNotes: trimmedStr(obj.coachNotes) || undefined,
    },
  };
}

export function validateDemoRequestInput(body: unknown): ValidationResult<{
  fullName: string;
  email: string;
  phone: string;
  organization: string;
  sector: string;
  plan: string;
  athleteScale: string;
  selectedModules: ExerciseId[];
  notes: string;
}> {
  const obj = asObject(body);
  if (!obj) return { ok: false, error: "Geçersiz talep gövdesi." };

  const fullName = trimmedStr(obj.fullName);
  const email = trimmedStr(obj.email).toLowerCase();
  const phone = trimmedStr(obj.phone);
  const organization = trimmedStr(obj.organization);
  const sector = trimmedStr(obj.sector) || "clubs";
  const plan = trimmedStr(obj.plan) || "club";
  const athleteScale = trimmedStr(obj.athleteScale) || "26 - 100 Sporcu / Danışan";
  const notes = trimmedStr(obj.notes);

  const selectedModules = Array.isArray(obj.selectedModules)
    ? obj.selectedModules.filter((id): id is ExerciseId =>
        VALID_EXERCISES.has(id as ExerciseId)
      )
    : [];

  if (fullName.length < 2 || organization.length < 2) {
    return {
      ok: false,
      error: "Lütfen ad soyad ve kurum/kulüp adı alanlarını doldurun.",
    };
  }
  if (!EMAIL_RE.test(email)) {
    return { ok: false, error: "Lütfen geçerli bir kurumsal e-posta adresi girin." };
  }
  if (selectedModules.length === 0) {
    return {
      ok: false,
      error: "Lütfen ilgilendiğiniz en az bir egzersiz veya branş modülü seçin.",
    };
  }

  return {
    ok: true,
    data: {
      fullName,
      email,
      phone,
      organization,
      sector,
      plan,
      athleteScale,
      selectedModules,
      notes,
    },
  };
}

export function validateUpdateAthleteInput(body: unknown): ValidationResult<{
  fullName?: string;
  teamId?: string | null;
  primaryBranch?: ExerciseId;
  level?: AthleteLevel;
  heightCm?: number;
  weightKg?: number;
  injuryNotes?: string;
  status?: "active" | "archived";
}> {
  const obj = asObject(body);
  if (!obj) return { ok: false, error: "Geçersiz sporcu güncelleme verisi." };

  const out: {
    fullName?: string;
    teamId?: string | null;
    primaryBranch?: ExerciseId;
    level?: AthleteLevel;
    heightCm?: number;
    weightKg?: number;
    injuryNotes?: string;
    status?: "active" | "archived";
  } = {};

  if (obj.fullName !== undefined) {
    const val = trimmedStr(obj.fullName);
    if (val.length < 2) return { ok: false, error: "Ad soyad en az 2 karakter olmalıdır." };
    out.fullName = val;
  }
  if (obj.teamId !== undefined) {
    out.teamId = obj.teamId === null ? null : trimmedStr(obj.teamId) || null;
  }
  if (obj.primaryBranch !== undefined) {
    const br = trimmedStr(obj.primaryBranch) as ExerciseId;
    if (!VALID_EXERCISES.has(br)) return { ok: false, error: "Geçersiz branş." };
    out.primaryBranch = br;
  }
  if (obj.level !== undefined) {
    const lvl = trimmedStr(obj.level) as AthleteLevel;
    if (!VALID_LEVELS.has(lvl)) return { ok: false, error: "Geçersiz seviye." };
    out.level = lvl;
  }
  if (obj.heightCm !== undefined) {
    const h = Number(obj.heightCm);
    if (!Number.isFinite(h) || h < 100 || h > 240) {
      return { ok: false, error: "Boy değeri 100-240 cm aralığında olmalıdır." };
    }
    out.heightCm = Math.round(h);
  }
  if (obj.weightKg !== undefined) {
    const w = Number(obj.weightKg);
    if (!Number.isFinite(w) || w < 25 || w > 220) {
      return { ok: false, error: "Kilo değeri 25-220 kg aralığında olmalıdır." };
    }
    out.weightKg = Math.round(w);
  }
  if (obj.injuryNotes !== undefined) {
    out.injuryNotes = trimmedStr(obj.injuryNotes);
  }
  if (obj.status !== undefined) {
    const st = trimmedStr(obj.status);
    if (st !== "active" && st !== "archived") {
      return { ok: false, error: "Geçersiz sporcu durumu." };
    }
    out.status = st;
  }

  if (Object.keys(out).length === 0) {
    return { ok: false, error: "Güncellenecek alan belirtilmedi." };
  }

  return { ok: true, data: out };
}

export function validateCreateTeamInput(body: unknown): ValidationResult<{
  name: string;
  branch: ExerciseId | "mixed";
  season: string;
}> {
  const obj = asObject(body);
  if (!obj) return { ok: false, error: "Geçersiz takım verisi." };

  const name = trimmedStr(obj.name);
  const branchRaw = trimmedStr(obj.branch) || "mixed";
  const season = trimmedStr(obj.season) || "2026-2027";

  if (name.length < 2) {
    return { ok: false, error: "Takım / grup adı en az 2 karakter olmalıdır." };
  }
  if (branchRaw !== "mixed" && !VALID_EXERCISES.has(branchRaw as ExerciseId)) {
    return { ok: false, error: "Geçersiz takım branşı." };
  }

  return {
    ok: true,
    data: {
      name,
      branch: branchRaw as ExerciseId | "mixed",
      season,
    },
  };
}

export function validateCreateAssignmentInput(body: unknown): ValidationResult<{
  athleteId: string;
  exerciseId: ExerciseId;
  title: string;
  sets: number;
  repsOrDuration: string;
  targetNotes?: string;
  dueDateIso?: string;
}> {
  const obj = asObject(body);
  if (!obj) return { ok: false, error: "Geçersiz program atama verisi." };

  const athleteId = trimmedStr(obj.athleteId);
  const exerciseId = trimmedStr(obj.exerciseId) as ExerciseId;
  const title = trimmedStr(obj.title);
  const sets = Number(obj.sets || 3);
  const repsOrDuration = trimmedStr(obj.repsOrDuration);
  const targetNotes = trimmedStr(obj.targetNotes) || undefined;
  const dueDateIso = trimmedStr(obj.dueDateIso) || undefined;

  if (!athleteId) {
    return { ok: false, error: "Lütfen hedef sporcu seçin." };
  }
  if (!VALID_EXERCISES.has(exerciseId)) {
    return { ok: false, error: "Geçersiz egzersiz seçimi." };
  }
  if (title.length < 2) {
    return { ok: false, error: "Görev başlığı en az 2 karakter olmalıdır." };
  }
  if (!Number.isFinite(sets) || sets < 1 || sets > 20) {
    return { ok: false, error: "Set sayısı 1 ile 20 arasında olmalıdır." };
  }
  if (!repsOrDuration) {
    return { ok: false, error: "Tekrar veya süre hedefi belirtin." };
  }

  return {
    ok: true,
    data: {
      athleteId,
      exerciseId,
      title,
      sets: Math.round(sets),
      repsOrDuration,
      targetNotes,
      dueDateIso,
    },
  };
}

export function validateUpdateSessionReviewInput(body: unknown): ValidationResult<{
  coachNotes: string;
  reviewStatus: "PENDING" | "REVIEWED";
}> {
  const obj = asObject(body);
  if (!obj) return { ok: false, error: "Geçersiz seans inceleme verisi." };

  const coachNotes = trimmedStr(obj.coachNotes);
  const reviewStatusRaw = trimmedStr(obj.reviewStatus) || "REVIEWED";
  if (reviewStatusRaw !== "PENDING" && reviewStatusRaw !== "REVIEWED") {
    return { ok: false, error: "Geçersiz inceleme durumu." };
  }

  return {
    ok: true,
    data: {
      coachNotes,
      reviewStatus: reviewStatusRaw,
    },
  };
}

export type ValidatedCalibrationUpsert =
  | {
      mode: "from_sessions";
      exerciseKey: ExerciseId;
      sessionIds?: string[];
      minFormScore?: number;
      isActive?: boolean;
    }
  | {
      mode: "manual";
      exerciseKey: ExerciseId;
      sampleCount: number;
      meanAngles: Record<string, number>;
      stdAngles: Record<string, number>;
      referenceCurve?: number[];
      sourceSessionIds?: string[];
      isActive: boolean;
    };

function parseAngleMap(
  raw: unknown
): Record<string, number> | null {
  const obj = asObject(raw);
  if (!obj) return null;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(obj)) {
    const num = Number(v);
    if (!Number.isFinite(num) || num < 0 || num > 360) {
      return null;
    }
    out[k.slice(0, 32)] = Math.round(num * 10) / 10;
  }
  return Object.keys(out).length > 0 ? out : null;
}

export function isValidExerciseKey(val: string): val is ExerciseId {
  return VALID_EXERCISES.has(val as ExerciseId);
}

export function validateCalibrationUpsertInput(
  body: unknown
): ValidationResult<ValidatedCalibrationUpsert> {
  const obj = asObject(body);
  if (!obj) return { ok: false, error: "Geçersiz kalibrasyon verisi." };

  const exerciseKey = trimmedStr(obj.exerciseKey) as ExerciseId;
  if (!VALID_EXERCISES.has(exerciseKey)) {
    return { ok: false, error: "Geçersiz branş veya egzersiz anahtarı." };
  }

  const mode = trimmedStr(obj.mode) || (obj.meanAngles ? "manual" : "from_sessions");
  if (mode === "from_sessions") {
    const sessionIds = Array.isArray(obj.sessionIds)
      ? obj.sessionIds
          .filter((id): id is string => typeof id === "string" && id.trim().length > 0)
          .slice(0, 10)
      : undefined;
    const minFormScoreRaw =
      obj.minFormScore !== undefined ? Number(obj.minFormScore) : undefined;
    if (
      minFormScoreRaw !== undefined &&
      (!Number.isFinite(minFormScoreRaw) || minFormScoreRaw < 0 || minFormScoreRaw > 100)
    ) {
      return { ok: false, error: "Minimum form puanı 0 ile 100 arasında olmalıdır." };
    }
    const isActive =
      typeof obj.isActive === "boolean" ? obj.isActive : true;

    return {
      ok: true,
      data: {
        mode: "from_sessions",
        exerciseKey,
        sessionIds,
        minFormScore:
          minFormScoreRaw !== undefined ? Math.round(minFormScoreRaw) : undefined,
        isActive,
      },
    };
  }

  const sampleCount = Number(obj.sampleCount);
  if (!Number.isFinite(sampleCount) || sampleCount < 3 || sampleCount > 500) {
    return {
      ok: false,
      error: "Kalibrasyon örnek sayısı 3 ile 500 arasında olmalıdır.",
    };
  }

  const meanAngles = parseAngleMap(obj.meanAngles);
  const stdAngles = parseAngleMap(obj.stdAngles);
  if (!meanAngles || !stdAngles) {
    return {
      ok: false,
      error: "meanAngles ve stdAngles geçerli sayısal eklem açıları içermelidir.",
    };
  }

  let referenceCurve: number[] | undefined;
  if (obj.referenceCurve !== undefined) {
    if (!Array.isArray(obj.referenceCurve)) {
      return { ok: false, error: "referenceCurve bir sayı dizisi olmalıdır." };
    }
    referenceCurve = obj.referenceCurve
      .slice(0, 120)
      .map((n) => Number(n))
      .filter((n) => Number.isFinite(n) && n >= 0 && n <= 360)
      .map((n) => Math.round(n * 10) / 10);
  }

  const sourceSessionIds = Array.isArray(obj.sourceSessionIds)
    ? obj.sourceSessionIds
        .filter((id): id is string => typeof id === "string" && id.trim().length > 0)
        .slice(0, 20)
    : undefined;

  return {
    ok: true,
    data: {
      mode: "manual",
      exerciseKey,
      sampleCount: Math.round(sampleCount),
      meanAngles,
      stdAngles,
      referenceCurve,
      sourceSessionIds,
      isActive: typeof obj.isActive === "boolean" ? obj.isActive : true,
    },
  };
}

export function validateCalibrationToggleInput(body: unknown): ValidationResult<{
  exerciseKey: ExerciseId;
  isActive: boolean;
}> {
  const obj = asObject(body);
  if (!obj) return { ok: false, error: "Geçersiz güncelleme verisi." };

  const exerciseKey = trimmedStr(obj.exerciseKey) as ExerciseId;
  if (!VALID_EXERCISES.has(exerciseKey)) {
    return { ok: false, error: "Geçersiz branş veya egzersiz anahtarı." };
  }
  if (typeof obj.isActive !== "boolean") {
    return { ok: false, error: "isActive alanı boolean olmalıdır." };
  }

  return {
    ok: true,
    data: {
      exerciseKey,
      isActive: obj.isActive,
    },
  };
}

export function validateForgotPasswordInput(
  body: unknown
): ValidationResult<{ email: string }> {
  const obj = asObject(body);
  if (!obj) return { ok: false, error: "Geçersiz istek gövdesi." };

  const email = trimmedStr(obj.email).toLowerCase();
  if (!EMAIL_RE.test(email)) {
    return { ok: false, error: "Geçerli bir e-posta adresi girin." };
  }

  return { ok: true, data: { email } };
}

export function validateResetPasswordInput(
  body: unknown
): ValidationResult<{ token: string; password: string }> {
  const obj = asObject(body);
  if (!obj) return { ok: false, error: "Geçersiz istek gövdesi." };

  const token = trimmedStr(obj.token);
  const password = typeof obj.password === "string" ? obj.password : "";

  if (!token || token.length < 16 || token.length > 256) {
    return { ok: false, error: "Geçersiz veya eksik şifre sıfırlama bağlantısı." };
  }
  if (password.length < 8) {
    return { ok: false, error: "Yeni şifre en az 8 karakter olmalıdır." };
  }
  if (password.length > 128) {
    return { ok: false, error: "Yeni şifre en fazla 128 karakter olabilir." };
  }

  return { ok: true, data: { token, password } };
}

export interface ValidatedValidationPairInput {
  label: string;
  reference: number;
  camera: number;
  exerciseKey?: ExerciseId;
  sourceMethod: "manual" | "csv";
}

export function validateValidationCreateInput(body: unknown): ValidationResult<{
  items: ValidatedValidationPairInput[];
  replace: boolean;
}> {
  const obj = asObject(body);
  if (!obj) return { ok: false, error: "Geçersiz doğrulama verisi." };

  const replace = obj.replace === true;
  const rawItems = Array.isArray(obj.items) ? obj.items : [obj];
  if (rawItems.length === 0) {
    return { ok: false, error: "En az bir ölçüm çifti gönderilmelidir." };
  }
  if (rawItems.length > 500) {
    return {
      ok: false,
      error: "Tek seferde en fazla 500 ölçüm çifti kaydedilebilir.",
    };
  }

  const items: ValidatedValidationPairInput[] = [];
  for (let i = 0; i < rawItems.length; i += 1) {
    const item = asObject(rawItems[i]);
    if (!item) {
      return { ok: false, error: `${i + 1}. ölçüm satırı geçersiz.` };
    }
    const reference = Number(item.reference);
    const camera = Number(item.camera);
    if (
      !Number.isFinite(reference) ||
      !Number.isFinite(camera) ||
      reference < -360 ||
      reference > 360 ||
      camera < -360 ||
      camera > 360
    ) {
      return {
        ok: false,
        error: `${i + 1}. ölçüm satırındaki açı değerleri -360° ile 360° arasında olmalıdır.`,
      };
    }

    const rawExercise = trimmedStr(item.exerciseKey) as ExerciseId;
    const exerciseKey = VALID_EXERCISES.has(rawExercise)
      ? rawExercise
      : undefined;
    const sourceMethod = trimmedStr(item.sourceMethod) === "csv" ? "csv" : "manual";
    const label =
      trimmedStr(item.label).slice(0, 120) || `Ölçüm #${i + 1}`;

    items.push({
      label,
      reference: Math.round(reference * 100) / 100,
      camera: Math.round(camera * 100) / 100,
      exerciseKey,
      sourceMethod,
    });
  }

  return { ok: true, data: { items, replace } };
}

export interface ValidatedMlModelArtifactInput {
  modelKey: string;
  version: string;
  featureNames: string[];
  weights: {
    ridgeWeights: number[];
    means?: number[];
    stds?: number[];
    l2Lambda?: number;
    logisticWeights?: number[];
    logisticBias?: number;
    datasetOrigin?: "real_sessions" | "validation_pairs" | "mixed";
    hasFieldGroundTruth?: boolean;
  };
  intercept: number;
  metrics: {
    mae: number;
    rmse: number;
    r2: number;
    classificationAccuracy: number;
    testMae?: number;
    testRmse?: number;
    testR2?: number;
    testClassificationAccuracy?: number;
    trainSampleCount?: number;
    testSampleCount?: number;
  };
  sampleCount: number;
}

function isFiniteNumberArray(val: unknown, expectedLen?: number): val is number[] {
  if (!Array.isArray(val) || val.length === 0) return false;
  if (expectedLen !== undefined && val.length !== expectedLen) return false;
  return val.every((v) => typeof v === "number" && Number.isFinite(v));
}

export function validateMlModelArtifactCreateInput(
  body: unknown
): ValidationResult<ValidatedMlModelArtifactInput> {
  const obj = asObject(body);
  if (!obj) return { ok: false, error: "Geçersiz model artefakt verisi." };

  const modelKey = trimmedStr(obj.modelKey).slice(0, 64);
  const version = trimmedStr(obj.version).slice(0, 64);
  if (!modelKey || !/^[a-zA-Z0-9_.:-]+$/.test(modelKey)) {
    return {
      ok: false,
      error: "Geçerli bir model anahtarı (modelKey) belirtin.",
    };
  }
  if (!version) {
    return { ok: false, error: "Model sürümü (version) zorunludur." };
  }

  if (
    !Array.isArray(obj.featureNames) ||
    obj.featureNames.length === 0 ||
    obj.featureNames.length > 64
  ) {
    return {
      ok: false,
      error: "featureNames en az 1, en fazla 64 öznitelik içermelidir.",
    };
  }
  const featureNames = obj.featureNames.map((f) =>
    typeof f === "string" ? f.trim() : ""
  );
  if (featureNames.some((f) => f.length === 0 || f.length > 80)) {
    return { ok: false, error: "Geçersiz öznitelik adı bulundu." };
  }

  const weightsObj = asObject(obj.weights);
  if (!weightsObj || !isFiniteNumberArray(weightsObj.ridgeWeights, featureNames.length)) {
    return {
      ok: false,
      error: "weights.ridgeWeights dizisi featureNames uzunluğuyla eşleşen sayısal değerler içermelidir.",
    };
  }

  const means =
    weightsObj.means !== undefined
      ? isFiniteNumberArray(weightsObj.means, featureNames.length)
        ? weightsObj.means
        : null
      : undefined;
  const stds =
    weightsObj.stds !== undefined
      ? isFiniteNumberArray(weightsObj.stds, featureNames.length)
        ? weightsObj.stds
        : null
      : undefined;
  const logisticWeights =
    weightsObj.logisticWeights !== undefined
      ? isFiniteNumberArray(weightsObj.logisticWeights, featureNames.length)
        ? weightsObj.logisticWeights
        : null
      : undefined;

  if (means === null || stds === null || logisticWeights === null) {
    return {
      ok: false,
      error: "Model ağırlık yardımcı dizileri featureNames boyutuyla uyumlu olmalıdır.",
    };
  }

  const intercept = Number(obj.intercept);
  if (!Number.isFinite(intercept)) {
    return { ok: false, error: "Geçersiz model kesişim (intercept) değeri." };
  }

  const sampleCount = Number(obj.sampleCount);
  if (!Number.isFinite(sampleCount) || sampleCount < 1 || sampleCount > 1_000_000) {
    return { ok: false, error: "sampleCount en az 1 olmalıdır." };
  }

  const metricsObj = asObject(obj.metrics);
  if (!metricsObj) {
    return { ok: false, error: "metrics nesnesi zorunludur." };
  }
  const mae = Number(metricsObj.mae);
  const rmse = Number(metricsObj.rmse);
  const r2 = Number(metricsObj.r2);
  const classificationAccuracy = Number(metricsObj.classificationAccuracy);
  if (
    !Number.isFinite(mae) ||
    !Number.isFinite(rmse) ||
    !Number.isFinite(r2) ||
    !Number.isFinite(classificationAccuracy)
  ) {
    return { ok: false, error: "metrics değerleri geçerli sayılar olmalıdır." };
  }

  const optFinite = (v: unknown): number | undefined =>
    typeof v === "number" && Number.isFinite(v) ? v : undefined;

  const rawOrigin = trimmedStr(weightsObj.datasetOrigin);
  const datasetOrigin =
    rawOrigin === "validation_pairs" || rawOrigin === "mixed"
      ? rawOrigin
      : rawOrigin === "real_sessions"
      ? "real_sessions"
      : undefined;

  return {
    ok: true,
    data: {
      modelKey,
      version,
      featureNames,
      weights: {
        ridgeWeights: weightsObj.ridgeWeights,
        ...(means ? { means } : {}),
        ...(stds ? { stds } : {}),
        ...(typeof weightsObj.l2Lambda === "number" &&
        Number.isFinite(weightsObj.l2Lambda)
          ? { l2Lambda: weightsObj.l2Lambda }
          : {}),
        ...(logisticWeights ? { logisticWeights } : {}),
        ...(typeof weightsObj.logisticBias === "number" &&
        Number.isFinite(weightsObj.logisticBias)
          ? { logisticBias: weightsObj.logisticBias }
          : {}),
        ...(datasetOrigin ? { datasetOrigin } : {}),
        ...(typeof weightsObj.hasFieldGroundTruth === "boolean"
          ? { hasFieldGroundTruth: weightsObj.hasFieldGroundTruth }
          : {}),
      },
      intercept,
      metrics: {
        mae,
        rmse,
        r2,
        classificationAccuracy,
        ...(optFinite(metricsObj.testMae) !== undefined
          ? { testMae: optFinite(metricsObj.testMae) }
          : {}),
        ...(optFinite(metricsObj.testRmse) !== undefined
          ? { testRmse: optFinite(metricsObj.testRmse) }
          : {}),
        ...(optFinite(metricsObj.testR2) !== undefined
          ? { testR2: optFinite(metricsObj.testR2) }
          : {}),
        ...(optFinite(metricsObj.testClassificationAccuracy) !== undefined
          ? {
              testClassificationAccuracy: optFinite(
                metricsObj.testClassificationAccuracy
              ),
            }
          : {}),
        ...(optFinite(metricsObj.trainSampleCount) !== undefined
          ? { trainSampleCount: Math.round(optFinite(metricsObj.trainSampleCount)!) }
          : {}),
        ...(optFinite(metricsObj.testSampleCount) !== undefined
          ? { testSampleCount: Math.round(optFinite(metricsObj.testSampleCount)!) }
          : {}),
      },
      sampleCount: Math.round(sampleCount),
    },
  };
}

export function validateMlTrainRequest(body: unknown): ValidationResult<{
  modelKey: string;
  exerciseId: ExerciseId;
  testRatio: number;
  l2Lambda: number;
}> {
  const obj = body === undefined || body === null ? {} : asObject(body);
  if (!obj) {
    return { ok: false, error: "Geçersiz ML eğitim isteği gövdesi." };
  }

  const modelKey =
    trimmedStr(obj.modelKey).slice(0, 64) || "basketball_ft_ridge_v1";
  if (!/^[a-zA-Z0-9_.:-]+$/.test(modelKey)) {
    return { ok: false, error: "Geçersiz model anahtarı (modelKey)." };
  }

  const rawEx = trimmedStr(obj.exerciseId) || "basketball_ft";
  if (!VALID_EXERCISES.has(rawEx as ExerciseId)) {
    return { ok: false, error: "Geçersiz branş/egzersiz anahtarı." };
  }

  const rawTestRatio =
    obj.testRatio !== undefined ? Number(obj.testRatio) : 0.25;
  if (
    !Number.isFinite(rawTestRatio) ||
    rawTestRatio < 0.1 ||
    rawTestRatio > 0.45
  ) {
    return {
      ok: false,
      error: "testRatio 0.10 ile 0.45 arasında olmalıdır.",
    };
  }

  const rawLambda = obj.l2Lambda !== undefined ? Number(obj.l2Lambda) : 1.0;
  if (!Number.isFinite(rawLambda) || rawLambda < 0.01 || rawLambda > 50) {
    return {
      ok: false,
      error: "l2Lambda 0.01 ile 50 arasında olmalıdır.",
    };
  }

  return {
    ok: true,
    data: {
      modelKey,
      exerciseId: rawEx as ExerciseId,
      testRatio: rawTestRatio,
      l2Lambda: rawLambda,
    },
  };
}
