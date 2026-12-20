import type {
  AthleteLevel,
  DemoRequestRecord,
  ExerciseId,
  MemberStatus,
  MemberUser,
  Organization,
  PlanTier,
  RosterAthlete,
  Team,
  UserRole,
  WorkoutSession,
} from "@/lib/types";
import * as localRepo from "./localRepository";
import { isPostgresConfigured } from "./prisma";
import * as prismaRepo from "./prismaRepository";
import type {
  ValidatedCalibrationUpsert,
  ValidatedMlModelArtifactInput,
  ValidatedValidationPairInput,
} from "./validators";

export function getActiveDatabaseMode(): "postgresql" | "local-fallback" {
  return isPostgresConfigured() ? "postgresql" : "local-fallback";
}

function shouldUsePostgresRepo(): boolean {
  if (isPostgresConfigured()) {
    return true;
  }
  if (
    process.env.VERCEL === "1" &&
    process.env.NEXT_PHASE !== "phase-production-build" &&
    process.env.MIZAN_FORCE_LOCAL_STORE !== "1"
  ) {
    throw new Error(
      "Vercel dağıtımında DATABASE_URL tanımlı olmalıdır; geçici /tmp JSON deposuna düşme devre dışı bırakıldı."
    );
  }
  return false;
}

export async function authenticateWithPassword(email: string, password: string) {
  return shouldUsePostgresRepo()
    ? prismaRepo.authenticateWithPasswordDb(email, password)
    : localRepo.authenticateWithPassword(email, password);
}

export async function getAuthContextByUserId(
  userId: string,
  organizationId: string
) {
  return shouldUsePostgresRepo()
    ? prismaRepo.getAuthContextByUserIdDb(userId, organizationId)
    : localRepo.getAuthContextByUserId(userId, organizationId);
}

export async function listDemoSwitchAccounts() {
  return shouldUsePostgresRepo()
    ? prismaRepo.listDemoSwitchAccountsDb()
    : localRepo.listDemoSwitchAccounts();
}

export async function switchToDemoAccount(userId: string) {
  return shouldUsePostgresRepo()
    ? prismaRepo.switchToDemoAccountDb(userId)
    : localRepo.switchToDemoAccount(userId);
}

export async function registerOrganizationAndAdmin(input: {
  organizationName: string;
  sector: "clubs" | "clinics" | "studios" | "labs";
  planTier: PlanTier;
  adminName: string;
  email: string;
  password: string;
}) {
  return shouldUsePostgresRepo()
    ? prismaRepo.registerOrganizationAndAdminDb(input)
    : localRepo.registerOrganizationAndAdmin(input);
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
  return shouldUsePostgresRepo()
    ? prismaRepo.updateOrganizationSettingsDb(organizationId, actor, updates)
    : localRepo.updateOrganizationSettings(organizationId, actor, updates);
}

export async function getOrgOverview(organizationId: string) {
  return shouldUsePostgresRepo()
    ? prismaRepo.getOrgOverviewDb(organizationId)
    : localRepo.getOrgOverview(organizationId);
}

export async function inviteOrgMember(
  organizationId: string,
  actor: MemberUser,
  input: { name: string; email: string; role: UserRole; title: string }
) {
  return shouldUsePostgresRepo()
    ? prismaRepo.inviteOrgMemberDb(organizationId, actor, input)
    : localRepo.inviteOrgMember(organizationId, actor, input);
}

export async function updateOrgMember(
  organizationId: string,
  memberId: string,
  actor: MemberUser,
  updates: { role?: UserRole; status?: MemberStatus; title?: string }
) {
  return shouldUsePostgresRepo()
    ? prismaRepo.updateOrgMemberDb(organizationId, memberId, actor, updates)
    : localRepo.updateOrgMember(organizationId, memberId, actor, updates);
}

export async function listAthletesForOrg(
  organizationId: string,
  user: MemberUser
) {
  return shouldUsePostgresRepo()
    ? prismaRepo.listAthletesForOrgDb(organizationId, user)
    : localRepo.listAthletesForOrg(organizationId, user);
}

export async function createAthleteForOrg(
  organizationId: string,
  actor: MemberUser,
  input: Omit<RosterAthlete, "id" | "organizationId" | "status" | "createdAtIso">
) {
  return shouldUsePostgresRepo()
    ? prismaRepo.createAthleteForOrgDb(organizationId, actor, input)
    : localRepo.createAthleteForOrg(organizationId, actor, input);
}

export async function listSessionsForOrg(
  organizationId: string,
  user: MemberUser,
  athleteIdFilter?: string
) {
  return shouldUsePostgresRepo()
    ? prismaRepo.listSessionsForOrgDb(organizationId, user, athleteIdFilter)
    : localRepo.listSessionsForOrg(organizationId, user, athleteIdFilter);
}

export async function createSessionForOrg(
  organizationId: string,
  actor: MemberUser,
  input: Omit<
    WorkoutSession,
    "id" | "organizationId" | "coachId" | "athleteName" | "reviewStatus"
  > & { id?: string }
) {
  return shouldUsePostgresRepo()
    ? prismaRepo.createSessionForOrgDb(organizationId, actor, input)
    : localRepo.createSessionForOrg(organizationId, actor, input);
}

export async function deleteSessionForOrg(
  organizationId: string,
  sessionId: string,
  actor: MemberUser
) {
  return shouldUsePostgresRepo()
    ? prismaRepo.deleteSessionForOrgDb(organizationId, sessionId, actor)
    : localRepo.deleteSessionForOrg(organizationId, sessionId, actor);
}

export async function createDemoRequestRecord(
  input: Omit<DemoRequestRecord, "id" | "createdAtIso" | "status">
) {
  return shouldUsePostgresRepo()
    ? prismaRepo.createDemoRequestRecordDb(input)
    : localRepo.createDemoRequestRecord(input);
}

export async function listDemoRequests() {
  return shouldUsePostgresRepo()
    ? prismaRepo.listDemoRequestsDb()
    : localRepo.listDemoRequests();
}

export async function getAthleteDetailForOrg(
  organizationId: string,
  athleteId: string,
  actor: MemberUser
) {
  return shouldUsePostgresRepo()
    ? prismaRepo.getAthleteDetailForOrgDb(organizationId, athleteId, actor)
    : localRepo.getAthleteDetailForOrg(organizationId, athleteId, actor);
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
) {
  return shouldUsePostgresRepo()
    ? prismaRepo.updateAthleteForOrgDb(organizationId, athleteId, actor, updates)
    : localRepo.updateAthleteForOrg(organizationId, athleteId, actor, updates);
}

export async function listTeamsForOrg(organizationId: string): Promise<Team[]> {
  return shouldUsePostgresRepo()
    ? prismaRepo.listTeamsForOrgDb(organizationId)
    : localRepo.listTeamsForOrg(organizationId);
}

export async function createTeamForOrg(
  organizationId: string,
  actor: MemberUser,
  input: { name: string; branch: ExerciseId | "mixed"; season: string }
): Promise<Team> {
  return shouldUsePostgresRepo()
    ? prismaRepo.createTeamForOrgDb(organizationId, actor, input)
    : localRepo.createTeamForOrg(organizationId, actor, input);
}

export async function listAssignmentsForOrg(
  organizationId: string,
  actor: MemberUser,
  athleteIdFilter?: string
) {
  return shouldUsePostgresRepo()
    ? prismaRepo.listAssignmentsForOrgDb(organizationId, actor, athleteIdFilter)
    : localRepo.listAssignmentsForOrg(organizationId, actor, athleteIdFilter);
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
) {
  return shouldUsePostgresRepo()
    ? prismaRepo.createAssignmentForOrgDb(organizationId, actor, input)
    : localRepo.createAssignmentForOrg(organizationId, actor, input);
}

export async function updateAssignmentStatusForOrg(
  organizationId: string,
  assignmentId: string,
  actor: MemberUser,
  status: "assigned" | "completed"
) {
  return shouldUsePostgresRepo()
    ? prismaRepo.updateAssignmentStatusForOrgDb(
        organizationId,
        assignmentId,
        actor,
        status
      )
    : localRepo.updateAssignmentStatusForOrg(
        organizationId,
        assignmentId,
        actor,
        status
      );
}

export async function acceptOrgMemberInvite(
  token: string,
  newPassword: string
) {
  return shouldUsePostgresRepo()
    ? prismaRepo.acceptOrgMemberInviteDb(token, newPassword)
    : localRepo.acceptOrgMemberInvite(token, newPassword);
}

export async function removeInvitedMemberRollback(
  organizationId: string,
  userId: string
) {
  return shouldUsePostgresRepo()
    ? prismaRepo.removeInvitedMemberRollbackDb(organizationId, userId)
    : localRepo.removeInvitedMemberRollback(organizationId, userId);
}

export async function cleanupExpiredRetentionRecords() {
  return shouldUsePostgresRepo()
    ? prismaRepo.cleanupExpiredRetentionRecordsDb()
    : localRepo.cleanupExpiredRetentionRecords();
}

export async function updateSessionReviewForOrg(
  organizationId: string,
  sessionId: string,
  actor: MemberUser,
  updates: { coachNotes: string; reviewStatus: "PENDING" | "REVIEWED" }
) {
  return shouldUsePostgresRepo()
    ? prismaRepo.updateSessionReviewForOrgDb(
        organizationId,
        sessionId,
        actor,
        updates
      )
    : localRepo.updateSessionReviewForOrg(
        organizationId,
        sessionId,
        actor,
        updates
      );
}

export async function listCalibrationProfilesForAthlete(
  organizationId: string,
  athleteId: string,
  actor: MemberUser,
  exerciseKey?: ExerciseId
) {
  return shouldUsePostgresRepo()
    ? prismaRepo.listCalibrationProfilesForAthleteDb(
        organizationId,
        athleteId,
        actor,
        exerciseKey
      )
    : localRepo.listCalibrationProfilesForAthlete(
        organizationId,
        athleteId,
        actor,
        exerciseKey
      );
}

export async function upsertCalibrationProfileForAthlete(
  organizationId: string,
  athleteId: string,
  actor: MemberUser,
  input: ValidatedCalibrationUpsert
) {
  return shouldUsePostgresRepo()
    ? prismaRepo.upsertCalibrationProfileForAthleteDb(
        organizationId,
        athleteId,
        actor,
        input
      )
    : localRepo.upsertCalibrationProfileForAthlete(
        organizationId,
        athleteId,
        actor,
        input
      );
}

export async function toggleCalibrationProfileForAthlete(
  organizationId: string,
  athleteId: string,
  actor: MemberUser,
  exerciseKey: ExerciseId,
  isActive: boolean
) {
  return shouldUsePostgresRepo()
    ? prismaRepo.toggleCalibrationProfileForAthleteDb(
        organizationId,
        athleteId,
        actor,
        exerciseKey,
        isActive
      )
    : localRepo.toggleCalibrationProfileForAthlete(
        organizationId,
        athleteId,
        actor,
        exerciseKey,
        isActive
      );
}

export async function deleteCalibrationProfileForAthlete(
  organizationId: string,
  athleteId: string,
  actor: MemberUser,
  exerciseKey: ExerciseId
) {
  return shouldUsePostgresRepo()
    ? prismaRepo.deleteCalibrationProfileForAthleteDb(
        organizationId,
        athleteId,
        actor,
        exerciseKey
      )
    : localRepo.deleteCalibrationProfileForAthlete(
        organizationId,
        athleteId,
        actor,
        exerciseKey
      );
}

export async function createPasswordResetRequest(email: string) {
  return shouldUsePostgresRepo()
    ? prismaRepo.createPasswordResetRequestDb(email)
    : localRepo.createPasswordResetRequest(email);
}

export async function resetPasswordWithToken(
  rawToken: string,
  newPassword: string
) {
  return shouldUsePostgresRepo()
    ? prismaRepo.resetPasswordWithTokenDb(rawToken, newPassword)
    : localRepo.resetPasswordWithToken(rawToken, newPassword);
}

export async function listValidationRecordsForOrg(organizationId: string) {
  return shouldUsePostgresRepo()
    ? prismaRepo.listValidationRecordsForOrgDb(organizationId)
    : localRepo.listValidationRecordsForOrg(organizationId);
}

export async function createValidationRecordsForOrg(
  organizationId: string,
  actor: MemberUser,
  items: ValidatedValidationPairInput[],
  replace: boolean
) {
  return shouldUsePostgresRepo()
    ? prismaRepo.createValidationRecordsForOrgDb(
        organizationId,
        actor,
        items,
        replace
      )
    : localRepo.createValidationRecordsForOrg(
        organizationId,
        actor,
        items,
        replace
      );
}

export async function deleteValidationRecordForOrg(
  organizationId: string,
  actor: MemberUser,
  options: { id?: string; clearAll?: boolean }
) {
  return shouldUsePostgresRepo()
    ? prismaRepo.deleteValidationRecordForOrgDb(organizationId, actor, options)
    : localRepo.deleteValidationRecordForOrg(organizationId, actor, options);
}

export async function getLatestMlModelArtifactForOrg(
  organizationId: string,
  modelKey?: string
) {
  return shouldUsePostgresRepo()
    ? prismaRepo.getLatestMlModelArtifactForOrgDb(organizationId, modelKey)
    : localRepo.getLatestMlModelArtifactForOrg(organizationId, modelKey);
}

export async function saveMlModelArtifactForOrg(
  organizationId: string,
  actor: MemberUser,
  input: ValidatedMlModelArtifactInput
) {
  return shouldUsePostgresRepo()
    ? prismaRepo.saveMlModelArtifactForOrgDb(organizationId, actor, input)
    : localRepo.saveMlModelArtifactForOrg(organizationId, actor, input);
}
