export type ThemeMode = "light" | "dark";

export type ExerciseId =
  | "pushup"
  | "situp"
  | "plank"
  | "basketball_ft"
  | "tennis_serve"
  | "dart_throw";

export type AnalysisSourceMode = "camera" | "video";
export type CameraFacingMode = "user" | "environment";
export type PoseModelComplexity = "lite" | "full";

export type ShotOutcome =
  | "isabet"
  | "kacirma"
  | "kisa"
  | "uzun"
  | "sag_sapma"
  | "sol_sapma"
  | "sapma"
  | "belirtilmedi";
export type StressProtocol = "normal" | "baski_alti" | "baski";

export interface CalibrationProfileRecord {
  id: string;
  organizationId: string;
  athleteId: string;
  exerciseKey: ExerciseId;
  sampleCount: number;
  meanAngles: Record<string, number>;
  stdAngles: Record<string, number>;
  referenceCurve?: number[];
  sourceSessionIds?: string[];
  isActive: boolean;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface RecordedSkeletonFrame {
  tMs: number;
  joints: Array<[number, number, number]>;
  activeSide?: "left" | "right";
  hasWarning?: boolean;
  formScore?: number;
}

export type CameraStatus =
  | "ready"
  | "standby"
  | "active"
  | "denied"
  | "unsupported";

export type AthleteLevel = "Başlangıç" | "Orta Seviye" | "İleri Seviye";

export interface PoseLandmark {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

export interface PoseLandmarkerLikeResult {
  landmarks: PoseLandmark[][];
  worldLandmarks?: PoseLandmark[][];
}

export interface PoseDetectorProvider {
  initialize: () => Promise<void>;
  detectForVideo: (
    video: HTMLVideoElement,
    timestampMs: number
  ) => PoseLandmarkerLikeResult | null;
  dispose: () => void;
}

export interface JointMetricConfig {
  id: string;
  label: string;
  unit: string;
  targetMin: number;
  targetMax: number;
  description: string;
}

export interface ExerciseDefinition {
  id: ExerciseId;
  label: string;
  category: string;
  shortDesc: string;
  cameraPlacement: string;
  difficulty: string;
  focusMuscles: string;
  isStaticHold?: boolean;
  metrics: JointMetricConfig[];
}

export interface JointMetricReading extends JointMetricConfig {
  angle: number | null;
  status: "idle" | "optimal" | "warning";
}

export interface CoachingLogEntry {
  id: string;
  timestamp: string;
  message: string;
  severity: "info" | "success" | "warning";
}

export interface SessionMetricSummary {
  id: string;
  label: string;
  unit: string;
  targetMin: number;
  targetMax: number;
  avgAngle: number | null;
  minAngle: number | null;
  maxAngle: number | null;
}

export interface WorkoutSession {
  id: string;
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
  // B2B Çok Kiracılı (Multi-Tenant) Bağlam Alanları
  organizationId?: string;
  athleteId?: string;
  athleteName?: string;
  coachId?: string;
  coachNotes?: string;
  reviewStatus?: "PENDING" | "REVIEWED";
}

export type UserRole = "ORG_ADMIN" | "COACH" | "ATHLETE";
export type PlanTier = "studio" | "club" | "enterprise";
export type MemberStatus = "active" | "invited" | "disabled";

export interface Organization {
  id: string;
  name: string;
  slug: string;
  sector: "clubs" | "clinics" | "studios" | "labs";
  planTier: PlanTier;
  whiteLabelTitle?: string;
  kvkkVideoPolicyNote: string;
  dataRetentionDays: number;
  createdAtIso: string;
}

export interface Team {
  id: string;
  organizationId: string;
  name: string;
  branch: ExerciseId | "mixed";
  season: string;
}

export interface MemberUser {
  id: string;
  organizationId: string;
  email: string;
  name: string;
  role: UserRole;
  status: MemberStatus;
  title?: string;
  isDemoAccount?: boolean;
  createdAtIso: string;
}

export interface RosterAthlete {
  id: string;
  organizationId: string;
  teamId?: string;
  userId?: string;
  fullName: string;
  birthYear: number;
  heightCm: number;
  weightKg: number;
  primaryBranch: ExerciseId;
  level: AthleteLevel;
  injuryNotes?: string;
  status: "active" | "archived";
  createdAtIso: string;
}

export interface DemoRequestRecord {
  id: string;
  createdAtIso: string;
  fullName: string;
  email: string;
  phone: string;
  organization: string;
  sector: string;
  plan: string;
  athleteScale: string;
  selectedModules: ExerciseId[];
  notes: string;
  status: "new" | "contacted" | "pilot";
}

export interface AuditLogEntry {
  id: string;
  organizationId: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  targetType: string;
  targetId?: string;
  summary: string;
  createdAtIso: string;
}

export interface AuthSessionContext {
  user: MemberUser;
  organization: Organization;
}

export interface ProgramAssignment {
  id: string;
  organizationId: string;
  athleteId: string;
  athleteName: string;
  assignedById: string;
  assignedByName: string;
  exerciseId: ExerciseId;
  exerciseLabel: string;
  title: string;
  sets: number;
  repsOrDuration: string;
  targetNotes?: string;
  dueDateIso?: string;
  status: "assigned" | "completed";
  completedAtIso?: string;
  createdAtIso: string;
}

export interface AthleteProfile {
  name: string;
  age: number;
  heightCm: number;
  weightKg: number;
  primaryBranch: ExerciseId;
  level: AthleteLevel;
  speechRate: number;
  mirrorCamera: boolean;
  weeklySessionGoal: number;
  weeklyRepsGoal: number;
}

export interface DailyExercisePlanItem {
  id: string;
  dayName: string;
  name: string;
  exerciseId: ExerciseId;
  sets: number;
  repsOrDuration: string;
  focus: string;
  restSeconds: number;
}

export interface ValidationRecordItem {
  id: string;
  organizationId: string;
  createdById?: string;
  createdByName?: string;
  label: string;
  reference: number;
  camera: number;
  exerciseKey?: ExerciseId;
  sourceMethod: "manual" | "csv";
  createdAtIso: string;
  // Geriye uyumlu ML eğitim hazırlık alanları (varsa dışa aktarılır)
  workoutSessionId?: string;
  measurementDimension?: "3D_world" | "2D_tahmini";
  estimatedYawDeg?: number;
  jointName?: string;
  repPhase?: string;
  outcomeClass?: string;
  jointSeriesSummary?: Record<string, unknown>;
}

export interface MlModelArtifactWeightsPayload {
  ridgeWeights: number[];
  means?: number[];
  stds?: number[];
  l2Lambda?: number;
  logisticWeights?: number[];
  logisticBias?: number;
  datasetOrigin?: "real_sessions" | "validation_pairs" | "mixed";
  hasFieldGroundTruth?: boolean;
}

export interface MlModelArtifactMetricsPayload {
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
}

export interface MlModelArtifactRecord {
  id: string;
  organizationId: string;
  modelKey: string;
  version: string;
  featureNames: string[];
  weights: MlModelArtifactWeightsPayload;
  intercept: number;
  metrics: MlModelArtifactMetricsPayload;
  sampleCount: number;
  createdById?: string;
  createdAtIso: string;
}
