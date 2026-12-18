import { describe, expect, it } from "vitest";
import type { ProgramAssignment } from "@/lib/types";
import { selectAutoMatchingAssignment } from "./assignmentMatcher";

function makeAssignment(
  overrides: Partial<ProgramAssignment> = {}
): ProgramAssignment {
  return {
    id: "asg-1",
    organizationId: "org-1",
    athleteId: "ath-1",
    athleteName: "Test Sporcu",
    assignedById: "coach-1",
    assignedByName: "Antrenör",
    exerciseId: "pushup",
    exerciseLabel: "Şınav",
    title: "Haftalık Şınav Hedefi",
    sets: 3,
    repsOrDuration: "12 tekrar",
    status: "assigned",
    createdAtIso: "2026-12-10T09:00:00.000Z",
    ...overrides,
  };
}

describe("assignmentMatcher oturum-görev otomatik eşleştirme", () => {
  it("aynı kurum, sporcu, branş ve hedefi karşılayan bekleyen görevi seçer", () => {
    const asg = makeAssignment({ id: "asg-match", repsOrDuration: "12 tekrar" });
    const matched = selectAutoMatchingAssignment([asg], {
      organizationId: "org-1",
      athleteId: "ath-1",
      exerciseId: "pushup",
      dateIso: "2026-12-18T12:00:00.000Z",
      reps: 14,
      correctReps: 13,
      durationSeconds: 35,
    });

    expect(matched?.id).toBe("asg-match");
  });

  it("hedef tekrar/süre veya tarih kriteri karşılanmazsa eşleştirme yapmaz", () => {
    const lowRepAsg = makeAssignment({
      id: "asg-rep",
      repsOrDuration: "15 tekrar",
    });
    const expiredAsg = makeAssignment({
      id: "asg-old",
      repsOrDuration: "10 tekrar",
      dueDateIso: "2026-12-10",
    });
    const otherOrgAsg = makeAssignment({
      id: "asg-other-org",
      organizationId: "org-2",
      repsOrDuration: "5 tekrar",
    });

    const matched = selectAutoMatchingAssignment(
      [lowRepAsg, expiredAsg, otherOrgAsg],
      {
        organizationId: "org-1",
        athleteId: "ath-1",
        exerciseId: "pushup",
        dateIso: "2026-12-18T12:00:00.000Z",
        reps: 10,
        correctReps: 10,
        durationSeconds: 30,
      }
    );

    expect(matched).toBeNull();
  });

  it("plank görevinde validHoldSeconds hedefini kontrol eder ve en yakın vadeli görevi öncelikler", () => {
    const laterAsg = makeAssignment({
      id: "asg-later",
      exerciseId: "plank",
      exerciseLabel: "Statik Duruş (Plank)",
      repsOrDuration: "30 sn doğru form",
      dueDateIso: "2026-12-25",
    });
    const soonerAsg = makeAssignment({
      id: "asg-sooner",
      exerciseId: "plank",
      exerciseLabel: "Statik Duruş (Plank)",
      repsOrDuration: "30 sn doğru form",
      dueDateIso: "2026-12-20",
    });

    const matched = selectAutoMatchingAssignment([laterAsg, soonerAsg], {
      organizationId: "org-1",
      athleteId: "ath-1",
      exerciseId: "plank",
      dateIso: "2026-12-18T12:00:00.000Z",
      reps: 2,
      durationSeconds: 40,
      validHoldSeconds: 32,
    });

    expect(matched?.id).toBe("asg-sooner");
  });
});
