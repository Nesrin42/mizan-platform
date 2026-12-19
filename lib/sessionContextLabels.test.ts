import { describe, expect, it } from "vitest";
import { buildSessionsCsv } from "./exportData";
import {
  computePressureComparison,
  formatShotOutcomeLabel,
  formatStressProtocolLabel,
  isShootingExerciseId,
} from "./sessionContextLabels";
import type { WorkoutSession } from "./types";

function makeShotSession(
  id: string,
  formScore: number,
  shotOutcome?: WorkoutSession["shotOutcome"],
  stressProtocol?: WorkoutSession["stressProtocol"]
): WorkoutSession {
  return {
    id,
    dateIso: "2026-12-19T10:00:00.000Z",
    exerciseId: "basketball_ft",
    exerciseLabel: "Basketbol Serbest Atış",
    reps: 10,
    formScore,
    durationSeconds: 45,
    avgPrimaryAngle: 162,
    notes: "Test",
    shotOutcome,
    stressProtocol,
  };
}

describe("atış sonucu ve baskı protokolü yardımcıları", () => {
  it("atış branşlarını ve Türkçe etiketleri doğru çözümler", () => {
    expect(isShootingExerciseId("basketball_ft")).toBe(true);
    expect(isShootingExerciseId("tennis_serve")).toBe(true);
    expect(isShootingExerciseId("dart_throw")).toBe(true);
    expect(isShootingExerciseId("pushup")).toBe(false);

    expect(formatShotOutcomeLabel("sag_sapma")).toBe("Sağ Sapma");
    expect(formatShotOutcomeLabel("sol_sapma")).toBe("Sol Sapma");
    expect(formatShotOutcomeLabel("belirtilmedi")).toBeNull();
    expect(formatStressProtocolLabel("baski_alti")).toContain("Baskı Altı");
  });

  it("normal antrenman vs baskı altı ortalama skor farkını ve CSV sütunlarını üretir", () => {
    const sessions: WorkoutSession[] = [
      makeShotSession("s1", 88, "isabet", "normal"),
      makeShotSession("s2", 84, "kisa", "normal"),
      makeShotSession("s3", 76, "sag_sapma", "baski_alti"),
      makeShotSession("s4", 80, "uzun", "baski_alti"),
    ];

    const stats = computePressureComparison(sessions);
    expect(stats.normalCount).toBe(2);
    expect(stats.pressureCount).toBe(2);
    expect(stats.normalAvgScore).toBe(86);
    expect(stats.pressureAvgScore).toBe(78);
    expect(stats.scoreDelta).toBe(-8);

    const csv = buildSessionsCsv(sessions);
    expect(csv).toContain("Atis Sonucu;Calisma Kosulu");
    expect(csv).toContain("İsabet;Normal Antrenman");
    expect(csv).toContain("Sağ Sapma;Baskı Altı");
  });
});
