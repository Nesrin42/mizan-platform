import type {
  ExerciseId,
  JointMetricConfig,
  JointMetricReading,
} from "./types";

export interface ReferenceMetricStat {
  mean: number;
  std: number;
}

export type DeviationDirection = "optimal" | "low" | "high" | "unmeasured";

export interface XaiMetricContribution {
  metricId: string;
  label: string;
  measuredAngle: number | null;
  targetMin: number;
  targetMax: number;
  zScore: number | null;
  direction: DeviationDirection;
  penaltyPoints: number;
  contributionPct: number;
}

export interface XaiEvaluationOutput {
  score: number;
  totalLoss: number;
  contributions: XaiMetricContribution[];
  metrics: JointMetricReading[];
}

const DYNAMIC_SWEEP_METRICS = new Set<string>([
  "pushup:elbow",
  "situp:torso",
  "basketball_ft:elbow",
  "tennis_serve:elbow",
  "dart_throw:elbow",
]);

/**
 * Açıklanabilir Biyomekanik Puanlama (0–100 kalibreli).
 * Her metriğin hedef aralık veya kişiselleştirilmiş referansa göre z-skorunu,
 * sapma yönünü ve toplam skor kaybındaki % etki payını hesaplar.
 */
export function evaluateWithXai(input: {
  exerciseId: ExerciseId;
  metricDefs: JointMetricConfig[];
  computedAngles: Record<string, number>;
  referenceStats?: Record<string, ReferenceMetricStat>;
}): XaiEvaluationOutput {
  const { exerciseId, metricDefs, computedAngles, referenceStats } = input;

  const rawLosses: Array<{
    def: JointMetricConfig;
    angle: number | null;
    zScore: number | null;
    direction: DeviationDirection;
    rawLoss: number;
    status: JointMetricReading["status"];
  }> = [];

  for (const def of metricDefs) {
    const angle = computedAngles[def.id] ?? null;
    if (angle === null || !Number.isFinite(angle)) {
      rawLosses.push({
        def,
        angle: null,
        zScore: null,
        direction: "unmeasured",
        rawLoss: 0,
        status: "idle",
      });
      continue;
    }

    const customRef = referenceStats?.[def.id];
    const center = customRef
      ? customRef.mean
      : (def.targetMin + def.targetMax) / 2;
    const bandHalfWidth = Math.max(4, (def.targetMax - def.targetMin) / 2);
    const effectiveStd = customRef
      ? Math.max(3, customRef.std)
      : Math.max(5, bandHalfWidth * 0.65);

    const isDynamicSweep = DYNAMIC_SWEEP_METRICS.has(`${exerciseId}:${def.id}`);
    const weight = isDynamicSweep ? 0.32 : 1.0;

    const inBand = angle >= def.targetMin && angle <= def.targetMax;
    const bandDistance =
      angle < def.targetMin
        ? def.targetMin - angle
        : angle > def.targetMax
        ? angle - def.targetMax
        : 0;

    const direction: DeviationDirection =
      angle < def.targetMin
        ? "low"
        : angle > def.targetMax
        ? "high"
        : "optimal";

    const signedZ = Number(((angle - center) / effectiveStd).toFixed(2));

    // Hedef bandın içindeyse kayıp 0; dışındaysa z-mesafesine bağlı sürekli artış (0–100 aralığını tam kapsar)
    let rawLoss = 0;
    if (!inBand) {
      const normalizedExcess = bandDistance / effectiveStd;
      rawLoss = weight * (6 * normalizedExcess + 3.5 * Math.pow(normalizedExcess, 1.35));
    }

    const status: JointMetricReading["status"] =
      inBand || (isDynamicSweep && bandDistance < 42) ? "optimal" : "warning";

    rawLosses.push({
      def,
      angle,
      zScore: signedZ,
      direction,
      rawLoss,
      status,
    });
  }

  const totalRawLoss = rawLosses.reduce((sum, item) => sum + item.rawLoss, 0);
  // Puan doğrudan 0–100 arasında kalibre edilir (eski 40–98 sınırı kaldırılmıştır)
  const score = Math.max(0, Math.min(100, Math.round(100 - totalRawLoss)));
  const totalLoss = 100 - score;

  const metrics: JointMetricReading[] = rawLosses.map((item) => ({
    ...item.def,
    angle: item.angle,
    status: item.status,
  }));

  const contributions: XaiMetricContribution[] = rawLosses.map((item) => {
    const sharePct =
      totalRawLoss > 0 && item.rawLoss > 0
        ? Math.round((item.rawLoss / totalRawLoss) * 100)
        : 0;
    return {
      metricId: item.def.id,
      label: item.def.label,
      measuredAngle: item.angle,
      targetMin: item.def.targetMin,
      targetMax: item.def.targetMax,
      zScore: item.zScore,
      direction: item.direction,
      penaltyPoints: Number(item.rawLoss.toFixed(1)),
      contributionPct: sharePct,
    };
  });

  // Yuvarlama nedeniyle oluşan ±1% sapmayı en büyük etkiye sahip metriğe dengele
  if (totalRawLoss > 0 && contributions.length > 0) {
    const sumPct = contributions.reduce((a, c) => a + c.contributionPct, 0);
    if (sumPct !== 100) {
      let maxIdx = 0;
      for (let i = 1; i < contributions.length; i++) {
        if (contributions[i].penaltyPoints > contributions[maxIdx].penaltyPoints) {
          maxIdx = i;
        }
      }
      if (contributions[maxIdx].penaltyPoints > 0) {
        contributions[maxIdx].contributionPct = Math.max(
          0,
          contributions[maxIdx].contributionPct + (100 - sumPct)
        );
      }
    }
  }

  return {
    score,
    totalLoss,
    contributions,
    metrics,
  };
}
