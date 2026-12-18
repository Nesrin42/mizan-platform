import type { ExerciseId, ProgramAssignment, WorkoutSession } from "@/lib/types";

export interface CompletedAssignmentInfo {
  id: string;
  title: string;
  exerciseId: ExerciseId;
  exerciseLabel: string;
  autoMatched: boolean;
}

type ParsedTarget =
  | { kind: "reps"; value: number }
  | { kind: "seconds"; value: number }
  | { kind: "any" };

export function parseAssignmentTarget(
  repsOrDuration: string,
  exerciseId: ExerciseId
): ParsedTarget {
  const match = repsOrDuration.match(/(\d+)/);
  if (!match) {
    return { kind: "any" };
  }
  const num = Number(match[1]);
  if (!Number.isFinite(num) || num <= 0) {
    return { kind: "any" };
  }

  if (/(\bdakika\b|\bdk\b|\bmin\b)/i.test(repsOrDuration)) {
    return { kind: "seconds", value: num * 60 };
  }
  if (
    /(\bsn\b|\bsaniye\b|\bsec\b)/i.test(repsOrDuration) ||
    exerciseId === "plank"
  ) {
    return { kind: "seconds", value: num };
  }
  return { kind: "reps", value: num };
}

export function isAssignmentDueEligible(
  dueDateIso: string | undefined,
  sessionDateIso: string
): boolean {
  if (!dueDateIso || !dueDateIso.trim()) return true;
  const trimmed = dueDateIso.trim();
  const dueMs = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? Date.parse(`${trimmed}T23:59:59.999Z`)
    : Date.parse(trimmed);
  if (!Number.isFinite(dueMs)) return true;

  const sessionMs = Date.parse(sessionDateIso);
  const effectiveSessionMs = Number.isFinite(sessionMs) ? sessionMs : Date.now();
  return effectiveSessionMs <= dueMs;
}

export function isSessionMeaningfulForAssignment(
  session: Pick<
    WorkoutSession,
    "exerciseId" | "reps" | "correctReps" | "durationSeconds" | "validHoldSeconds"
  >
): boolean {
  const validReps = session.correctReps ?? session.reps;
  const holdSec = session.validHoldSeconds ?? session.durationSeconds;
  if (session.exerciseId === "plank") {
    return holdSec >= 5 || validReps >= 1;
  }
  return validReps >= 1;
}

export function doesSessionSatisfyAssignment(
  assignment: ProgramAssignment,
  session: Pick<
    WorkoutSession,
    | "organizationId"
    | "athleteId"
    | "exerciseId"
    | "dateIso"
    | "reps"
    | "correctReps"
    | "durationSeconds"
    | "validHoldSeconds"
  >
): boolean {
  if (assignment.status !== "assigned") return false;
  if (
    session.organizationId &&
    assignment.organizationId !== session.organizationId
  ) {
    return false;
  }
  if (!session.athleteId || assignment.athleteId !== session.athleteId) {
    return false;
  }
  if (assignment.exerciseId !== session.exerciseId) return false;
  if (!isSessionMeaningfulForAssignment(session)) return false;
  if (!isAssignmentDueEligible(assignment.dueDateIso, session.dateIso)) {
    return false;
  }

  const target = parseAssignmentTarget(
    assignment.repsOrDuration,
    assignment.exerciseId
  );
  if (target.kind === "seconds") {
    const measuredSec = session.validHoldSeconds ?? session.durationSeconds;
    return measuredSec >= target.value;
  }
  if (target.kind === "reps") {
    const measuredReps = session.correctReps ?? session.reps;
    return measuredReps >= target.value;
  }
  return true;
}

/**
 * Aynı kurum, sporcu ve branşa ait bekleyen görevler arasından tarih ve hedef kriterini
 * karşılayan en öncelikli görevi seçer (son teslim tarihi en yakın olan, ardından en eski görev).
 */
export function selectAutoMatchingAssignment(
  candidates: ProgramAssignment[],
  session: Pick<
    WorkoutSession,
    | "organizationId"
    | "athleteId"
    | "exerciseId"
    | "dateIso"
    | "reps"
    | "correctReps"
    | "durationSeconds"
    | "validHoldSeconds"
  >
): ProgramAssignment | null {
  const eligible = candidates.filter((asg) =>
    doesSessionSatisfyAssignment(asg, session)
  );
  if (eligible.length === 0) return null;

  eligible.sort((a, b) => {
    const aHasDue = Boolean(a.dueDateIso?.trim());
    const bHasDue = Boolean(b.dueDateIso?.trim());
    if (aHasDue && bHasDue) {
      const cmp = (a.dueDateIso ?? "").localeCompare(b.dueDateIso ?? "");
      if (cmp !== 0) return cmp;
    } else if (aHasDue !== bHasDue) {
      return aHasDue ? -1 : 1;
    }
    return a.createdAtIso.localeCompare(b.createdAtIso);
  });

  return eligible[0];
}
