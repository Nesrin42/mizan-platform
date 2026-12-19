import type {
  ExerciseId,
  ShotOutcome,
  StressProtocol,
  WorkoutSession,
} from "./types";

const SHOOTING_EXERCISES = new Set<ExerciseId>([
  "basketball_ft",
  "tennis_serve",
  "dart_throw",
]);

export function isShootingExerciseId(id: ExerciseId): boolean {
  return SHOOTING_EXERCISES.has(id);
}

const SHOT_OUTCOME_LABELS: Record<ShotOutcome, string> = {
  isabet: "İsabet",
  kacirma: "Kaçırma",
  kisa: "Kısa",
  uzun: "Uzun",
  sag_sapma: "Sağ Sapma",
  sol_sapma: "Sol Sapma",
  sapma: "Yanal Sapma",
  belirtilmedi: "Belirtilmedi",
};

const STRESS_PROTOCOL_LABELS: Record<StressProtocol, string> = {
  normal: "Normal Antrenman",
  baski_alti: "Baskı Altı (Süre / Seyirci Baskısı)",
  baski: "Baskı Altı",
};

export function formatShotOutcomeLabel(
  outcome?: ShotOutcome | null
): string | null {
  if (!outcome || outcome === "belirtilmedi") return null;
  return SHOT_OUTCOME_LABELS[outcome] ?? null;
}

export function isPressureProtocol(protocol?: StressProtocol | null): boolean {
  return protocol === "baski_alti" || protocol === "baski";
}

export function formatStressProtocolLabel(
  protocol?: StressProtocol | null
): string | null {
  if (!protocol) return null;
  return STRESS_PROTOCOL_LABELS[protocol] ?? null;
}

export interface PressureComparisonStats {
  normalCount: number;
  pressureCount: number;
  normalAvgScore: number | null;
  pressureAvgScore: number | null;
  scoreDelta: number | null;
}

/**
 * Normal antrenman ile baskı altı oturumların ortalama form puanı farkını hesaplar.
 */
export function computePressureComparison(
  sessions: WorkoutSession[]
): PressureComparisonStats {
  const normalSessions = sessions.filter((s) => s.stressProtocol === "normal");
  const pressureSessions = sessions.filter((s) =>
    isPressureProtocol(s.stressProtocol)
  );

  const normalAvgScore =
    normalSessions.length > 0
      ? Math.round(
          normalSessions.reduce((acc, s) => acc + s.formScore, 0) /
            normalSessions.length
        )
      : null;

  const pressureAvgScore =
    pressureSessions.length > 0
      ? Math.round(
          pressureSessions.reduce((acc, s) => acc + s.formScore, 0) /
            pressureSessions.length
        )
      : null;

  const scoreDelta =
    normalAvgScore !== null && pressureAvgScore !== null
      ? pressureAvgScore - normalAvgScore
      : null;

  return {
    normalCount: normalSessions.length,
    pressureCount: pressureSessions.length,
    normalAvgScore,
    pressureAvgScore,
    scoreDelta,
  };
}
