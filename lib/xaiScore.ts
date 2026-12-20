import type {
  ExerciseId,
  JointMetricConfig,
  JointMetricReading,
  ShotOutcome,
} from "./types";

export const XAI_MODEL_VERSION = "mizan-xai-v2.1-adaptive";

export interface ReferenceMetricStat {
  mean: number;
  std: number;
}

export type DeviationDirection = "optimal" | "low" | "high" | "unmeasured";
export type XaiEvaluationMode = "kural_destekli" | "hibrit_adaptif";

export interface XaiCurveFilterSummary {
  dtwAlignmentScore?: number;
  dtwMeanErrorDeg?: number;
  filterRmsDeltaDeg?: number;
  summaryText: string;
}

export interface XaiModelCard {
  modelVersion: string;
  mode: XaiEvaluationMode;
  sampleCount: number;
  syntheticPriorWeight: number;
  empiricalWeight: number;
  curveComparison?: XaiCurveFilterSummary;
}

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
  adaptiveWeight: number;
}

export interface XaiEvaluationOutput {
  score: number;
  totalLoss: number;
  contributions: XaiMetricContribution[];
  metrics: JointMetricReading[];
  modelCard: XaiModelCard;
  shotCalibratedGraceDeg: number;
}

const DYNAMIC_SWEEP_METRICS = new Set<string>([
  "pushup:elbow",
  "situp:torso",
  "basketball_ft:elbow",
  "tennis_serve:elbow",
  "dart_throw:elbow",
]);

/**
 * Sporcunun biriken gerçek seans sayısına (sampleCount) göre sentetik kural ön ağırlığını
 * düşürür (1.0 -> 0.15) ve ampirik adaptif ağırlığı yükseltir (0.0 -> 0.85).
 */
export function computeAdaptivePriorWeights(sampleCount: number): {
  sampleCount: number;
  syntheticPriorWeight: number;
  empiricalWeight: number;
  mode: XaiEvaluationMode;
} {
  const safeCount =
    typeof sampleCount === "number" && Number.isFinite(sampleCount)
      ? Math.max(0, Math.round(sampleCount))
      : 0;

  if (safeCount === 0) {
    return {
      sampleCount: 0,
      syntheticPriorWeight: 1,
      empiricalWeight: 0,
      mode: "kural_destekli",
    };
  }

  const rawPrior = Math.max(0.15, 1 / (1 + safeCount * 0.5));
  const syntheticPriorWeight = Math.round(rawPrior * 100) / 100;
  const empiricalWeight = Math.round((1 - syntheticPriorWeight) * 100) / 100;

  return {
    sampleCount: safeCount,
    syntheticPriorWeight,
    empiricalWeight,
    mode: "hibrit_adaptif",
  };
}

/**
 * DTW eğri hizalama sonucu ve 1€ filtre vs ham açı farkı için kısa özet üretir.
 */
export function computeCurveFilterSummary(input?: {
  dtwComparison?: {
    similarityScore: number;
    normalizedMeanErrorDeg: number;
  } | null;
  rawSignalAngles?: number[];
  filteredSignalAngles?: number[];
}): XaiCurveFilterSummary | undefined {
  if (!input) return undefined;
  const parts: string[] = [];
  let dtwAlignmentScore: number | undefined;
  let dtwMeanErrorDeg: number | undefined;
  let filterRmsDeltaDeg: number | undefined;

  if (input.dtwComparison) {
    dtwAlignmentScore = Math.max(
      0,
      Math.min(100, Math.round(input.dtwComparison.similarityScore))
    );
    dtwMeanErrorDeg = Number(
      input.dtwComparison.normalizedMeanErrorDeg.toFixed(1)
    );
    parts.push(
      `DTW eğri uyumu %${dtwAlignmentScore} (ort. ${dtwMeanErrorDeg}° sapma)`
    );
  }

  if (
    Array.isArray(input.rawSignalAngles) &&
    Array.isArray(input.filteredSignalAngles)
  ) {
    const len = Math.min(
      input.rawSignalAngles.length,
      input.filteredSignalAngles.length
    );
    let sqSum = 0;
    let validCount = 0;
    for (let i = 0; i < len; i += 1) {
      const r = input.rawSignalAngles[i];
      const f = input.filteredSignalAngles[i];
      if (Number.isFinite(r) && Number.isFinite(f)) {
        sqSum += Math.pow(r - f, 2);
        validCount += 1;
      }
    }
    if (validCount >= 2) {
      filterRmsDeltaDeg = Number(Math.sqrt(sqSum / validCount).toFixed(2));
      parts.push(`1€ vs ham sinyal RMS farkı ±${filterRmsDeltaDeg}°`);
    }
  }

  if (parts.length === 0) return undefined;
  return {
    ...(dtwAlignmentScore !== undefined ? { dtwAlignmentScore } : {}),
    ...(dtwMeanErrorDeg !== undefined ? { dtwMeanErrorDeg } : {}),
    ...(filterRmsDeltaDeg !== undefined ? { filterRmsDeltaDeg } : {}),
    summaryText: parts.join(" • "),
  };
}

/**
 * Açıklanabilir Adaptif Biyomekanik Puanlama (0–100 kalibreli).
 * Her metriğin hedef aralık ve biriken gerçek seans koridorunun adaptif bileşimine göre
 * z-skorunu, sapma yönünü, toplam skor kaybındaki % etki payını ve model künyesini döndürür.
 */
export function evaluateWithXai(input: {
  exerciseId: ExerciseId;
  metricDefs: JointMetricConfig[];
  computedAngles: Record<string, number>;
  referenceStats?: Record<string, ReferenceMetricStat>;
  sampleCount?: number;
  shotOutcome?: ShotOutcome;
  hasPersonalCalibration?: boolean;
  dtwComparison?: {
    similarityScore: number;
    normalizedMeanErrorDeg: number;
  } | null;
  rawSignalAngles?: number[];
  filteredSignalAngles?: number[];
}): XaiEvaluationOutput {
  const {
    exerciseId,
    metricDefs,
    computedAngles,
    referenceStats,
    shotOutcome,
    hasPersonalCalibration,
  } = input;
  const hasRefStats = Boolean(
    referenceStats && Object.keys(referenceStats).length > 0
  );
  const isCalibrated = Boolean(hasPersonalCalibration || hasRefStats);
  // E-08: İsabetli şutlarda kişisel kalibrasyonla uyumlu gerçekçi anatomik tolerans bandı
  const shotCalibratedGraceDeg =
    shotOutcome === "isabet" ? (isCalibrated ? 5 : 2.5) : 0;
  const effectiveSampleCount =
    typeof input.sampleCount === "number"
      ? input.sampleCount
      : hasRefStats
      ? 3
      : 0;

  const priorMeta = computeAdaptivePriorWeights(
    hasRefStats || effectiveSampleCount > 0 ? effectiveSampleCount : 0
  );
  const wPrior = priorMeta.syntheticPriorWeight;
  const wEmp = priorMeta.empiricalWeight;

  const rawLosses: Array<{
    def: JointMetricConfig;
    angle: number | null;
    zScore: number | null;
    direction: DeviationDirection;
    rawLoss: number;
    adaptiveWeight: number;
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
        adaptiveWeight: 0,
        status: "idle",
      });
      continue;
    }

    const priorCenter = (def.targetMin + def.targetMax) / 2;
    const bandHalfWidth = Math.max(4, (def.targetMax - def.targetMin) / 2);
    const priorStd = Math.max(5, bandHalfWidth * 0.65);

    const customRef = referenceStats?.[def.id];
    const center = customRef
      ? wPrior * priorCenter + wEmp * customRef.mean
      : priorCenter;
    const effectiveStd = customRef
      ? Math.max(3, wPrior * priorStd + wEmp * Math.max(3, customRef.std))
      : priorStd;

    const isDynamicSweep = DYNAMIC_SWEEP_METRICS.has(`${exerciseId}:${def.id}`);
    const baseWeight = isDynamicSweep ? 0.32 : 1.0;

    // Gerçek oturum verisi biriktikçe tutarlı (düşük std'li) eklem metriğine adaptif vurgu ver
    const consistencyBonus = customRef
      ? Math.max(
          0,
          Math.min(0.35, (priorStd - Math.max(3, customRef.std)) / priorStd)
        )
      : 0;
    const adaptiveWeight = Number(
      (baseWeight * (1 + wEmp * consistencyBonus)).toFixed(3)
    );

    const effectiveTargetMin = Math.max(0, def.targetMin - shotCalibratedGraceDeg);
    const effectiveTargetMax = Math.min(180, def.targetMax + shotCalibratedGraceDeg);
    const inBand = angle >= effectiveTargetMin && angle <= effectiveTargetMax;
    const bandDistance =
      angle < effectiveTargetMin
        ? effectiveTargetMin - angle
        : angle > effectiveTargetMax
        ? angle - effectiveTargetMax
        : 0;

    const direction: DeviationDirection =
      angle < effectiveTargetMin
        ? "low"
        : angle > effectiveTargetMax
        ? "high"
        : "optimal";

    const signedZ = Number(((angle - center) / effectiveStd).toFixed(2));

    let rawLoss = 0;
    if (!inBand) {
      const normalizedExcess = bandDistance / effectiveStd;
      const madeShotDamping = shotOutcome === "isabet" ? 0.62 : 1;
      rawLoss =
        madeShotDamping *
        adaptiveWeight *
        (6 * normalizedExcess + 3.5 * Math.pow(normalizedExcess, 1.35));
    }

    const status: JointMetricReading["status"] =
      inBand || (isDynamicSweep && bandDistance < 42) ? "optimal" : "warning";

    rawLosses.push({
      def,
      angle,
      zScore: signedZ,
      direction,
      rawLoss,
      adaptiveWeight,
      status,
    });
  }

  const totalRawLoss = rawLosses.reduce((sum, item) => sum + item.rawLoss, 0);
  const rawScore = Math.max(0, Math.min(100, Math.round(100 - totalRawLoss)));

  // E-08: İsabetli şutlarda küçük/orta teknik sapmalarda gerçekçi taban kalibrasyonu
  const hasMeasuredMetric = rawLosses.some((item) => item.angle !== null);
  const maxNonSweepDeviation = rawLosses.reduce((maxDev, item) => {
    if (
      item.angle === null ||
      DYNAMIC_SWEEP_METRICS.has(`${exerciseId}:${item.def.id}`)
    ) {
      return maxDev;
    }
    const minT = Math.max(0, item.def.targetMin - shotCalibratedGraceDeg);
    const maxT = Math.min(180, item.def.targetMax + shotCalibratedGraceDeg);
    const dev =
      item.angle < minT ? minT - item.angle : item.angle > maxT ? item.angle - maxT : 0;
    return Math.max(maxDev, dev);
  }, 0);

  const madeShotFloor =
    shotOutcome === "isabet" && hasMeasuredMetric && maxNonSweepDeviation <= 25
      ? isCalibrated
        ? 74
        : 68
      : 0;
  const score = Math.max(madeShotFloor, rawScore);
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
      adaptiveWeight: item.adaptiveWeight,
    };
  });

  if (totalRawLoss > 0 && contributions.length > 0) {
    const sumPct = contributions.reduce((a, c) => a + c.contributionPct, 0);
    if (sumPct !== 100) {
      let maxIdx = 0;
      for (let i = 1; i < contributions.length; i++) {
        if (
          contributions[i].penaltyPoints > contributions[maxIdx].penaltyPoints
        ) {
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

  const curveComparison = computeCurveFilterSummary({
    dtwComparison: input.dtwComparison,
    rawSignalAngles: input.rawSignalAngles,
    filteredSignalAngles: input.filteredSignalAngles,
  });

  return {
    score,
    totalLoss,
    contributions,
    metrics,
    shotCalibratedGraceDeg,
    modelCard: {
      modelVersion: XAI_MODEL_VERSION,
      mode: priorMeta.mode,
      sampleCount: priorMeta.sampleCount,
      syntheticPriorWeight: priorMeta.syntheticPriorWeight,
      empiricalWeight: priorMeta.empiricalWeight,
      ...(curveComparison ? { curveComparison } : {}),
    },
  };
}

/**
 * E-08: Atış sonucuna göre geri bildirim tonunu kalibre eder.
 * İsabetli şutlarda sert hata dili yerine yapıcı geliştirme notu üretir.
 */
export function formatShotOutcomeFeedback(input: {
  shotOutcome?: ShotOutcome;
  primaryIssueTr?: string;
}): {
  tone: "constructive" | "corrective" | "neutral";
  message: string;
} {
  const issue = input.primaryIssueTr?.trim();
  if (input.shotOutcome === "isabet") {
    return {
      tone: "constructive",
      message: issue
        ? `İsabetli şut; bir sonraki atışta ${issue}`
        : "İsabetli şut; mekanik akış ve bırakış dengeli.",
    };
  }
  if (input.shotOutcome && input.shotOutcome !== "belirtilmedi") {
    return {
      tone: "corrective",
      message: issue
        ? `Şut isabet bulmadı; düzeltme odağı: ${issue}`
        : "Şut isabet bulmadı; bırakış açısı ve bacak itişini hizalayın.",
    };
  }
  return {
    tone: "neutral",
    message: issue || "Atış mekaniği değerlendirildi.",
  };
}

export const DEFAULT_ML_MIN_SAMPLES = 8;
export const DEFAULT_ML_MAX_TEST_MAE = 18;
export const DEFAULT_ML_MIN_TEST_R2 = 0.2;

/**
 * Kural tabanlı XAI skoru ile eğitilmiş ML model tahminini güvenlik eşikleriyle harmanlar.
 * Güvenlik kapıları aktifken (`enforceGuardrails: true` veya held-out test metrikleri verildiğinde)
 * yetersiz örnek (< 8) ya da düşük model kalitesinde (MAE > 18 veya R² < 0.20) saf kural skoruna geri döner.
 */
export function blendRuleAndLearnedScore(input: {
  ruleScore: number;
  learnedScore: number | null;
  sampleCount: number;
  testMae?: number;
  testR2?: number;
  enforceGuardrails?: boolean;
  minSampleCount?: number;
  maxTestMae?: number;
  minTestR2?: number;
}): {
  blendedScore: number;
  syntheticPriorWeight: number;
  empiricalWeight: number;
  mlApplied: boolean;
  fallbackReason?: string;
} {
  const clampedRule = Math.max(0, Math.min(100, Math.round(input.ruleScore)));
  const useGuardrails =
    input.enforceGuardrails === true ||
    input.testMae !== undefined ||
    input.testR2 !== undefined ||
    input.minSampleCount !== undefined;

  if (input.learnedScore === null || !Number.isFinite(input.learnedScore)) {
    return {
      blendedScore: clampedRule,
      syntheticPriorWeight: 1,
      empiricalWeight: 0,
      mlApplied: false,
      fallbackReason: "Geçerli ML tahmini yok; saf kural tabanlı XAI skoru kullanıldı.",
    };
  }

  if (useGuardrails) {
    const minSamples = input.minSampleCount ?? DEFAULT_ML_MIN_SAMPLES;
    const maxMae = input.maxTestMae ?? DEFAULT_ML_MAX_TEST_MAE;
    const minR2 = input.minTestR2 ?? DEFAULT_ML_MIN_TEST_R2;

    if (input.sampleCount < minSamples) {
      return {
        blendedScore: clampedRule,
        syntheticPriorWeight: 1,
        empiricalWeight: 0,
        mlApplied: false,
        fallbackReason: `ML örnek sayısı yetersiz (${input.sampleCount}/${minSamples}); kural tabanlı skora fallback yapıldı.`,
      };
    }

    if (typeof input.testMae === "number" && input.testMae > maxMae) {
      return {
        blendedScore: clampedRule,
        syntheticPriorWeight: 1,
        empiricalWeight: 0,
        mlApplied: false,
        fallbackReason: `ML test MAE (${input.testMae}) güvenlik eşiği >${maxMae} üzerinde; kural tabanlı skora fallback yapıldı.`,
      };
    }

    if (typeof input.testR2 === "number" && input.testR2 < minR2) {
      return {
        blendedScore: clampedRule,
        syntheticPriorWeight: 1,
        empiricalWeight: 0,
        mlApplied: false,
        fallbackReason: `ML test R² (${input.testR2}) güvenlik eşiği <${minR2} altında; kural tabanlı skora fallback yapıldı.`,
      };
    }
  }

  const weights = computeAdaptivePriorWeights(input.sampleCount);
  const blended = Math.round(
    weights.syntheticPriorWeight * clampedRule +
      weights.empiricalWeight * input.learnedScore
  );
  return {
    blendedScore: Math.max(0, Math.min(100, blended)),
    syntheticPriorWeight: weights.syntheticPriorWeight,
    empiricalWeight: weights.empiricalWeight,
    mlApplied: true,
  };
}
