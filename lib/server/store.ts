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

export const DEMO_SHARED_PASSWORD = localRepo.DEMO_SHARED_PASSWORD;

export function getActiveDatabaseMode(): "postgresql" | "local-fallback" {
  return isPostgresConfigured() ? "postgresql" : "local-fallback";
}

export async function authenticateWithPassword(email: string, password: string) {
  return isPostgresConfigured()
    ? prismaRepo.authenticateWithPasswordDb(email, password)
    : localRepo.authenticateWithPassword(email, password);
}

export async function getAuthContextByUserId(
  userId: string,
  organizationId: string
) {
  return isPostgresConfigured()
    ? prismaRepo.getAuthContextByUserIdDb(userId, organizationId)
    : localRepo.getAuthContextByUserId(userId, organizationId);
}

export async function listDemoSwitchAccounts() {
  return isPostgresConfigured()
    ? prismaRepo.listDemoSwitchAccountsDb()
    : localRepo.listDemoSwitchAccounts();
}

export async function switchToDemoAccount(userId: string) {
  return isPostgresConfigured()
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
  return isPostgresConfigured()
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
  return isPostgresConfigured()
    ? prismaRepo.updateOrganizationSettingsDb(organizationId, actor, updates)
    : localRepo.updateOrganizationSettings(organizationId, actor, updates);
}

export async function getOrgOverview(organizationId: string) {
  return isPostgresConfigured()
    ? prismaRepo.getOrgOverviewDb(organizationId)
    : localRepo.getOrgOverview(organizationId);
}

export async function inviteOrgMember(
  organizationId: string,
  actor: MemberUser,
  input: { name: string; email: string; role: UserRole; title: string }
) {
  return isPostgresConfigured()
    ? prismaRepo.inviteOrgMemberDb(organizationId, actor, input)
    : localRepo.inviteOrgMember(organizationId, actor, input);
}

export async function updateOrgMember(
  organizationId: string,
  memberId: string,
  actor: MemberUser,
  updates: { role?: UserRole; status?: MemberStatus; title?: string }
) {
  return isPostgresConfigured()
    ? prismaRepo.updateOrgMemberDb(organizationId, memberId, actor, updates)
    : localRepo.updateOrgMember(organizationId, memberId, actor, updates);
}

export async function listAthletesForOrg(
  organizationId: string,
  user: MemberUser
) {
  return isPostgresConfigured()
    ? prismaRepo.listAthletesForOrgDb(organizationId, user)
    : localRepo.listAthletesForOrg(organizationId, user);
}

export async function createAthleteForOrg(
  organizationId: string,
  actor: MemberUser,
  input: Omit<RosterAthlete, "id" | "organizationId" | "status" | "createdAtIso">
) {
  return isPostgresConfigured()
    ? prismaRepo.createAthleteForOrgDb(organizationId, actor, input)
    : localRepo.createAthleteForOrg(organizationId, actor, input);
}

export async function listSessionsForOrg(
  organizationId: string,
  user: MemberUser,
  athleteIdFilter?: string
) {
  return isPostgresConfigured()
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
  return isPostgresConfigured()
    ? prismaRepo.createSessionForOrgDb(organizationId, actor, input)
    : localRepo.createSessionForOrg(organizationId, actor, input);
}

export async function deleteSessionForOrg(
  organizationId: string,
  sessionId: string,
  actor: MemberUser
) {
  return isPostgresConfigured()
    ? prismaRepo.deleteSessionForOrgDb(organizationId, sessionId, actor)
    : localRepo.deleteSessionForOrg(organizationId, sessionId, actor);
}

export async function createDemoRequestRecord(
  input: Omit<DemoRequestRecord, "id" | "createdAtIso" | "status">
) {
  return isPostgresConfigured()
    ? prismaRepo.createDemoRequestRecordDb(input)
    : localRepo.createDemoRequestRecord(input);
}

export async function listDemoRequests() {
  return isPostgresConfigured()
    ? prismaRepo.listDemoRequestsDb()
    : localRepo.listDemoRequests();
}

export async function getAthleteDetailForOrg(
  organizationId: string,
  athleteId: string,
  actor: MemberUser
) {
  return isPostgresConfigured()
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
  return isPostgresConfigured()
    ? prismaRepo.updateAthleteForOrgDb(organizationId, athleteId, actor, updates)
    : localRepo.updateAthleteForOrg(organizationId, athleteId, actor, updates);
}

export async function listTeamsForOrg(organizationId: string): Promise<Team[]> {
  return isPostgresConfigured()
    ? prismaRepo.listTeamsForOrgDb(organizationId)
    : localRepo.listTeamsForOrg(organizationId);
}

export async function createTeamForOrg(
  organizationId: string,
  actor: MemberUser,
  input: { name: string; branch: ExerciseId | "mixed"; season: string }
): Promise<Team> {
  return isPostgresConfigured()
    ? prismaRepo.createTeamForOrgDb(organizationId, actor, input)
    : localRepo.createTeamForOrg(organizationId, actor, input);
}

export async function listAssignmentsForOrg(
  organizationId: string,
  actor: MemberUser,
  athleteIdFilter?: string
) {
  return isPostgresConfigured()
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
  return isPostgresConfigured()
    ? prismaRepo.createAssignmentForOrgDb(organizationId, actor, input)
    : localRepo.createAssignmentForOrg(organizationId, actor, input);
}

export async function updateAssignmentStatusForOrg(
  organizationId: string,
  assignmentId: string,
  actor: MemberUser,
  status: "assigned" | "completed"
) {
  return isPostgresConfigured()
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

export async function updateSessionReviewForOrg(
  organizationId: string,
  sessionId: string,
  actor: MemberUser,
  updates: { coachNotes: string; reviewStatus: "PENDING" | "REVIEWED" }
) {
  return isPostgresConfigured()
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
