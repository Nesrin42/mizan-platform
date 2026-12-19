import { BIOMECHANICS_THRESHOLDS, type BiomechanicsThresholdsMap } from "./biomechanicsThresholds";
import { EXERCISES } from "./exercises";
import { calculateAngle3D, OneEuroFilter } from "./filters";
import type {
  CalibrationProfileRecord,
  ExerciseId,
  JointMetricConfig,
  PoseLandmark,
  RecordedSkeletonFrame,
  WorkoutSession,
} from "./types";
import {
  computeAdaptivePriorWeights,
  type ReferenceMetricStat,
} from "./xaiScore";

export const MIN_CALIBRATION_SAMPLES = 3;
export const MAX_CALIBRATION_SAMPLES = 5;
export const DEFAULT_CALIBRATION_MIN_FORM_SCORE = 70;
export const MIN_CORRIDOR_STD_DEG = 3;
export const DEFAULT_CURVE_POINTS = 24;

export interface CalibrationCorridorBundle {
  exerciseKey: ExerciseId;
  sampleCount: number;
  meanAngles: Record<string, number>;
  stdAngles: Record<string, number>;
  referenceCurve?: number[];
  sourceSessionIds: string[];
}

export type BuildCalibrationResult =
  | { ok: true; corridor: CalibrationCorridorBundle }
  | {
      ok: false;
      error: string;
      qualifyingCount: number;
      requiredCount: number;
    };

export interface DtwComparisonResult {
  distance: number;
  pathLength: number;
  normalizedMeanErrorDeg: number;
  similarityScore: number;
}

export interface CalibratedMetricResolution {
  metrics: JointMetricConfig[];
  isCalibrated: boolean;
  sampleCount: number;
}

export interface CalibratedThresholdsResolution<T extends ExerciseId = ExerciseId> {
  exerciseId: T;
  isCalibrated: boolean;
  sampleCount: number;
  thresholds: BiomechanicsThresholdsMap[T];
  corridors: Record<string, { targetMin: number; targetMax: number; mean?: number; std?: number }>;
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function computeMeanAndStd(values: number[]): { mean: number; std: number } {
  if (values.length === 0) return { mean: 0, std: MIN_CORRIDOR_STD_DEG };
  const mean = values.reduce((acc, v) => acc + v, 0) / values.length;
  if (values.length === 1) {
    return { mean: round1(mean), std: MIN_CORRIDOR_STD_DEG };
  }
  const variance =
    values.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) /
    (values.length - 1);
  const std = Math.max(MIN_CORRIDOR_STD_DEG, Math.sqrt(Math.max(0, variance)));
  return { mean: round1(mean), std: round1(std) };
}

/**
 * Zaman serisi açı eğrisini doğrusal enterpolasyon ile sabit nokta sayısına yeniden örnekler.
 */
export function resampleAngleCurve(
  curve: number[],
  targetLength = DEFAULT_CURVE_POINTS
): number[] {
  const valid = curve.filter((v) => Number.isFinite(v));
  if (valid.length === 0) return [];
  if (targetLength <= 1) return [round1(valid[0])];
  if (valid.length === 1) {
    return Array.from({ length: targetLength }, () => round1(valid[0]));
  }

  const out: number[] = [];
  const lastIdx = valid.length - 1;
  for (let i = 0; i < targetLength; i++) {
    const pos = (i / (targetLength - 1)) * lastIdx;
    const low = Math.floor(pos);
    const high = Math.min(lastIdx, Math.ceil(pos));
    const t = pos - low;
    const interp = valid[low] * (1 - t) + valid[high] * t;
    out.push(round1(interp));
  }
  return out;
}

function tupleToLandmark(joint: [number, number, number] | undefined): PoseLandmark | null {
  if (!joint || joint.length < 2) return null;
  return { x: joint[0], y: joint[1], z: joint[2] ?? 0 };
}

/**
 * Kaydedilmiş 33 noktalı iskelet karelerinden ilgili branşın birincil eklem açısı eğrisini çıkarır.
 */
export function extractPrimaryAngleCurveFromFrames(
  frames: RecordedSkeletonFrame[] | undefined,
  exerciseId: ExerciseId,
  targetLength = DEFAULT_CURVE_POINTS
): number[] {
  if (!frames || frames.length < 2) return [];

  const angles: number[] = [];
  for (const frame of frames) {
    const joints = frame.joints;
    if (!joints || joints.length < 29) continue;

    const isLeft = frame.activeSide === "left";
    const shoulder = tupleToLandmark(joints[isLeft ? 11 : 12]);
    const elbow = tupleToLandmark(joints[isLeft ? 13 : 14]);
    const wrist = tupleToLandmark(joints[isLeft ? 15 : 16]);
    const hip = tupleToLandmark(joints[isLeft ? 23 : 24]);
    const knee = tupleToLandmark(joints[isLeft ? 25 : 26]);
    const ankle = tupleToLandmark(joints[isLeft ? 27 : 28]);

    if (!shoulder || !hip) continue;

    let angle: number | null = null;
    if (exerciseId === "situp") {
      if (knee) angle = calculateAngle3D(shoulder, hip, knee);
    } else if (exerciseId === "plank") {
      if (ankle) angle = calculateAngle3D(shoulder, hip, ankle);
    } else {
      if (elbow && wrist) angle = calculateAngle3D(shoulder, elbow, wrist);
    }

    if (angle !== null && Number.isFinite(angle)) {
      angles.push(angle);
    }
  }

  return angles.length >= 2 ? resampleAngleCurve(angles, targetLength) : [];
}

/**
 * İki 1B açı zaman serisi arasındaki Dinamik Zaman Bükme (DTW) mesafesini hesaplar.
 * Tempo farklılıklarını tolere ederek hareket eğrisi benzerliğini ölçer.
 */
export function computeDtwDistance(
  seriesA: number[],
  seriesB: number[]
): DtwComparisonResult {
  const a = seriesA.filter((v) => Number.isFinite(v));
  const b = seriesB.filter((v) => Number.isFinite(v));

  if (a.length === 0 || b.length === 0) {
    return {
      distance: 0,
      pathLength: 0,
      normalizedMeanErrorDeg: 0,
      similarityScore: 0,
    };
  }

  const n = a.length;
  const m = b.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () =>
    Array.from({ length: m + 1 }, () => Number.POSITIVE_INFINITY)
  );
  const steps: number[][] = Array.from({ length: n + 1 }, () =>
    Array.from({ length: m + 1 }, () => 0)
  );

  dp[0][0] = 0;

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const cost = Math.abs(a[i - 1] - b[j - 1]);
      const diag = dp[i - 1][j - 1];
      const up = dp[i - 1][j];
      const left = dp[i][j - 1];

      if (diag <= up && diag <= left) {
        dp[i][j] = cost + diag;
        steps[i][j] = steps[i - 1][j - 1] + 1;
      } else if (up <= left) {
        dp[i][j] = cost + up;
        steps[i][j] = steps[i - 1][j] + 1;
      } else {
        dp[i][j] = cost + left;
        steps[i][j] = steps[i][j - 1] + 1;
      }
    }
  }

  const distance = round1(dp[n][m]);
  const pathLength = Math.max(1, steps[n][m] || Math.max(n, m));
  const normalizedMeanErrorDeg = round1(dp[n][m] / pathLength);
  const similarityScore = Math.max(
    0,
    Math.min(100, Math.round(100 - normalizedMeanErrorDeg * 2.5))
  );

  return {
    distance,
    pathLength,
    normalizedMeanErrorDeg,
    similarityScore,
  };
}

/**
 * Birden fazla başarılı açı örneğinden kişisel ortalama ve standart sapma koridoru üretir.
 */
export function calibrateFromAngleSamples(input: {
  exerciseKey: ExerciseId;
  samples: Array<{
    sessionId?: string;
    angles: Record<string, number>;
    curve?: number[];
  }>;
  minSamples?: number;
  maxSamples?: number;
}): BuildCalibrationResult {
  const minSamples = Math.max(1, input.minSamples ?? MIN_CALIBRATION_SAMPLES);
  const maxSamples = Math.max(minSamples, input.maxSamples ?? MAX_CALIBRATION_SAMPLES);
  const selected = input.samples.slice(0, maxSamples);

  if (selected.length < minSamples) {
    return {
      ok: false,
      error: `Kişisel kalibrasyon için en az ${minSamples} başarılı örnek gereklidir.`,
      qualifyingCount: selected.length,
      requiredCount: minSamples,
    };
  }

  const metricDefs = EXERCISES[input.exerciseKey].metrics;
  const meanAngles: Record<string, number> = {};
  const stdAngles: Record<string, number> = {};

  for (const def of metricDefs) {
    const vals = selected
      .map((s) => s.angles[def.id])
      .filter((v): v is number => typeof v === "number" && Number.isFinite(v));

    if (vals.length > 0) {
      const stats = computeMeanAndStd(vals);
      meanAngles[def.id] = stats.mean;
      stdAngles[def.id] = stats.std;
    }
  }

  if (Object.keys(meanAngles).length === 0) {
    return {
      ok: false,
      error: "Örnek oturumlarda kalibrasyon çıkarılabilecek geçerli eklem açısı bulunamadı.",
      qualifyingCount: 0,
      requiredCount: minSamples,
    };
  }

  const resampledCurves = selected
    .map((s) => (s.curve && s.curve.length >= 2 ? resampleAngleCurve(s.curve) : []))
    .filter((c) => c.length === DEFAULT_CURVE_POINTS);

  let referenceCurve: number[] | undefined;
  if (resampledCurves.length >= 2) {
    referenceCurve = Array.from({ length: DEFAULT_CURVE_POINTS }, (_, idx) => {
      const avg =
        resampledCurves.reduce((acc, c) => acc + c[idx], 0) /
        resampledCurves.length;
      return round1(avg);
    });
  }

  return {
    ok: true,
    corridor: {
      exerciseKey: input.exerciseKey,
      sampleCount: selected.length,
      meanAngles,
      stdAngles,
      referenceCurve,
      sourceSessionIds: selected
        .map((s) => s.sessionId)
        .filter((id): id is string => Boolean(id)),
    },
  };
}

/**
 * Sporcunun geçmiş başarılı oturumlarından (varsayılan 3–5 seans) kişisel hareket koridoru çıkarır.
 */
export function buildCalibrationFromSessions(input: {
  exerciseKey: ExerciseId;
  sessions: WorkoutSession[];
  minSamples?: number;
  maxSamples?: number;
  minFormScore?: number;
}): BuildCalibrationResult {
  const minSamples = input.minSamples ?? MIN_CALIBRATION_SAMPLES;
  const maxSamples = input.maxSamples ?? MAX_CALIBRATION_SAMPLES;
  const minFormScore = input.minFormScore ?? DEFAULT_CALIBRATION_MIN_FORM_SCORE;
  const primaryMetricId = EXERCISES[input.exerciseKey].metrics[0]?.id;

  const qualifying = [...input.sessions]
    .filter((s) => s.exerciseId === input.exerciseKey && s.formScore >= minFormScore)
    .sort((a, b) => b.dateIso.localeCompare(a.dateIso))
    .map((s) => {
      const angles: Record<string, number> = {};
      if (Array.isArray(s.metricsSummary)) {
        for (const m of s.metricsSummary) {
          if (typeof m.avgAngle === "number" && Number.isFinite(m.avgAngle)) {
            angles[m.id] = m.avgAngle;
          }
        }
      }
      if (
        primaryMetricId &&
        angles[primaryMetricId] === undefined &&
        typeof s.avgPrimaryAngle === "number" &&
        Number.isFinite(s.avgPrimaryAngle)
      ) {
        angles[primaryMetricId] = s.avgPrimaryAngle;
      }

      const curve = extractPrimaryAngleCurveFromFrames(
        s.skeletonFrames,
        input.exerciseKey
      );
      return {
        sessionId: s.id,
        angles,
        curve,
      };
    })
    .filter((item) => Object.keys(item.angles).length > 0);

  if (qualifying.length < minSamples) {
    return {
      ok: false,
      error: `Kişisel kalibrasyon için ${EXERCISES[input.exerciseKey].label} branşında ≥${minFormScore} form puanlı en az ${minSamples} oturum gereklidir (mevcut: ${qualifying.length}).`,
      qualifyingCount: qualifying.length,
      requiredCount: minSamples,
    };
  }

  return calibrateFromAngleSamples({
    exerciseKey: input.exerciseKey,
    samples: qualifying,
    minSamples,
    maxSamples,
  });
}

export function isCalibrationProfileUsable(
  profile: CalibrationProfileRecord | null | undefined,
  exerciseId?: ExerciseId
): profile is CalibrationProfileRecord {
  if (!profile || !profile.isActive) return false;
  if (profile.sampleCount < MIN_CALIBRATION_SAMPLES) return false;
  if (exerciseId && profile.exerciseKey !== exerciseId) return false;
  return Object.keys(profile.meanAngles).length > 0;
}

/**
 * XAI puanlama motoru için CalibrationProfile'dan { mean, std } referans sözlüğü üretir.
 */
export function toXaiReferenceStats(
  profile?: CalibrationProfileRecord | null
): Record<string, ReferenceMetricStat> | undefined {
  if (!isCalibrationProfileUsable(profile)) return undefined;

  const out: Record<string, ReferenceMetricStat> = {};
  for (const [metricId, mean] of Object.entries(profile.meanAngles)) {
    if (!Number.isFinite(mean)) continue;
    const rawStd = profile.stdAngles[metricId];
    out[metricId] = {
      mean,
      std: Math.max(
        MIN_CORRIDOR_STD_DEG,
        Number.isFinite(rawStd) ? rawStd : MIN_CORRIDOR_STD_DEG
      ),
    };
  }

  return Object.keys(out).length > 0 ? out : undefined;
}

/**
 * Kalibrasyon profili varsa kişisel eklem hedef koridorunu, yoksa BIOMECHANICS_THRESHOLDS varsayılanını döndürür.
 */
export function resolveCalibratedMetricConfigs(
  exerciseId: ExerciseId,
  profile?: CalibrationProfileRecord | null,
  stdMultiplier = 1.65
): CalibratedMetricResolution {
  const defaultMetrics = EXERCISES[exerciseId].metrics;
  const rawSampleCount = profile?.sampleCount ?? 0;
  if (!isCalibrationProfileUsable(profile, exerciseId)) {
    return {
      metrics: defaultMetrics,
      isCalibrated: false,
      sampleCount: rawSampleCount,
    };
  }

  const { syntheticPriorWeight, empiricalWeight } = computeAdaptivePriorWeights(
    profile.sampleCount
  );

  const personalized = defaultMetrics.map((def) => {
    const mean = profile.meanAngles[def.id];
    if (typeof mean !== "number" || !Number.isFinite(mean)) {
      return def;
    }

    const priorCenter = (def.targetMin + def.targetMax) / 2;
    const priorStd = Math.max(
      MIN_CORRIDOR_STD_DEG,
      ((def.targetMax - def.targetMin) / 2) * 0.65
    );
    const empStd = Math.max(
      MIN_CORRIDOR_STD_DEG,
      profile.stdAngles[def.id] ?? MIN_CORRIDOR_STD_DEG
    );

    // Seans biriktikçe sentetik ön ağırlığı azalır, kişisel koridor ağırlığı artar
    const blendedMean = syntheticPriorWeight * priorCenter + empiricalWeight * mean;
    const blendedStd = syntheticPriorWeight * priorStd + empiricalWeight * empStd;
    const halfBand = Math.max(5, Math.min(24, blendedStd * stdMultiplier));

    // Fizyolojik güvenlik sınırları içinde kişisel koridor belirle
    const outerMin = Math.max(0, def.targetMin - 20);
    const outerMax = Math.min(180, def.targetMax + 20);
    const clampedMean = Math.max(outerMin, Math.min(outerMax, blendedMean));

    const targetMin = Math.max(outerMin, Math.round(clampedMean - halfBand));
    const targetMax = Math.min(
      outerMax,
      Math.max(targetMin + 8, Math.round(clampedMean + halfBand))
    );

    return {
      ...def,
      targetMin,
      targetMax,
    };
  });

  return {
    metrics: personalized,
    isCalibrated: true,
    sampleCount: profile.sampleCount,
  };
}

/**
 * Merkezi BIOMECHANICS_THRESHOLDS yapısını kişisel kalibrasyon koridoruyla birlikte çözümler.
 * Kalibrasyon yoksa varsayılan eşiklere güvenli fallback yapar.
 */
export function resolveCalibratedThresholds<T extends ExerciseId>(
  exerciseId: T,
  profile?: CalibrationProfileRecord | null
): CalibratedThresholdsResolution<T> {
  const metricRes = resolveCalibratedMetricConfigs(exerciseId, profile);
  const corridors: CalibratedThresholdsResolution<T>["corridors"] = {};

  for (const m of metricRes.metrics) {
    const mean = metricRes.isCalibrated ? profile?.meanAngles[m.id] : undefined;
    const std = metricRes.isCalibrated ? profile?.stdAngles[m.id] : undefined;
    corridors[m.id] = {
      targetMin: m.targetMin,
      targetMax: m.targetMax,
      ...(typeof mean === "number" ? { mean } : {}),
      ...(typeof std === "number" ? { std } : {}),
    };
  }

  return {
    exerciseId,
    isCalibrated: metricRes.isCalibrated,
    sampleCount: metricRes.sampleCount,
    thresholds: BIOMECHANICS_THRESHOLDS[exerciseId],
    corridors,
  };
}

/**
 * Yeni oturumun 3B iskelet karelerini kişisel DTW referans eğrisiyle karşılaştırır.
 */
export function compareSessionFramesWithCalibration(
  frames: RecordedSkeletonFrame[] | undefined,
  exerciseId: ExerciseId,
  profile?: CalibrationProfileRecord | null
): DtwComparisonResult | null {
  if (
    !isCalibrationProfileUsable(profile, exerciseId) ||
    !profile.referenceCurve ||
    profile.referenceCurve.length < 4
  ) {
    return null;
  }
  const currentCurve = extractPrimaryAngleCurveFromFrames(
    frames,
    exerciseId,
    profile.referenceCurve.length
  );
  if (currentCurve.length < 4) return null;

  return computeDtwDistance(currentCurve, profile.referenceCurve);
}

/**
 * 1€ Adaptif Filtre ile ham açı sinyali arasındaki RMS farkını ve tepe koruma kıyasını hesaplar.
 */
export function compareOneEuroVsRawSignal(
  rawAngles: number[],
  sampleRateHz = 30
): {
  sampleCount: number;
  rmsDeltaDeg: number;
  peakRetentionRatio: number;
  filteredAngles: number[];
} | null {
  const valid = rawAngles.filter((v) => Number.isFinite(v));
  if (valid.length < 2) return null;

  const filter = new OneEuroFilter({ minCutoff: 1.2, beta: 0.04, dCutoff: 1.0 });
  const stepMs = 1000 / Math.max(1, sampleRateHz);
  const filteredAngles = valid.map((val, idx) =>
    filter.filter(val, Math.round(idx * stepMs))
  );

  let sqSum = 0;
  for (let i = 0; i < valid.length; i += 1) {
    sqSum += Math.pow(valid[i] - filteredAngles[i], 2);
  }
  const rawSpan = Math.max(...valid) - Math.min(...valid);
  const filtSpan = Math.max(...filteredAngles) - Math.min(...filteredAngles);
  const peakRetentionRatio =
    rawSpan > 1e-3 ? Number(Math.min(1.1, filtSpan / rawSpan).toFixed(3)) : 1;

  return {
    sampleCount: valid.length,
    rmsDeltaDeg: Number(Math.sqrt(sqSum / valid.length).toFixed(2)),
    peakRetentionRatio,
    filteredAngles,
  };
}

function rotateDistalAroundVertexToAngle(
  proximal: PoseLandmark,
  vertex: PoseLandmark,
  distal: PoseLandmark,
  targetDeg: number
): PoseLandmark {
  const uxRaw = proximal.x - vertex.x;
  const uyRaw = proximal.y - vertex.y;
  const uzRaw = (proximal.z ?? 0) - (vertex.z ?? 0);
  const uMag = Math.hypot(uxRaw, uyRaw, uzRaw);
  if (uMag < 1e-5) return { ...distal };

  const ux = uxRaw / uMag;
  const uy = uyRaw / uMag;
  const uz = uzRaw / uMag;

  const vx = distal.x - vertex.x;
  const vy = distal.y - vertex.y;
  const vz = (distal.z ?? 0) - (vertex.z ?? 0);
  const vMag = Math.hypot(vx, vy, vz);
  if (vMag < 1e-5) return { ...distal };

  const proj = vx * ux + vy * uy + vz * uz;
  let px = vx - proj * ux;
  let py = vy - proj * uy;
  let pz = vz - proj * uz;
  let pMag = Math.hypot(px, py, pz);

  if (pMag < 1e-5) {
    // Doğrusal uzama durumunda deterministik dik eksen seç
    const refX = Math.abs(ux) < 0.8 ? 1 : 0;
    const refY = Math.abs(ux) < 0.8 ? 0 : 1;
    const cx = uy * 0 - uz * refY;
    const cy = uz * refX - ux * 0;
    const cz = ux * refY - uy * refX;
    const cMag = Math.hypot(cx, cy, cz) || 1;
    px = cx / cMag;
    py = cy / cMag;
    pz = cz / cMag;
    pMag = 1;
  } else {
    px /= pMag;
    py /= pMag;
    pz /= pMag;
  }

  const rad = (Math.max(5, Math.min(179, targetDeg)) * Math.PI) / 180;
  const cosT = Math.cos(rad);
  const sinT = Math.sin(rad);

  return {
    x: vertex.x + vMag * (cosT * ux + sinT * px),
    y: vertex.y + vMag * (cosT * uy + sinT * py),
    z: (vertex.z ?? 0) + vMag * (cosT * uz + sinT * pz),
    visibility: 0.99,
  };
}

/**
 * 3B tekrar oynatıcıda mevcut kareye karşılık gelen referans iskeleti (33 nokta) üretir.
 * Referans oturum varsa zaman-normalize edilmiş kareyi döndürür; yoksa aktif CalibrationProfile'ın
 * referans eğrisini veya ortalama açısını sporcunun kendi uzuv oranlarına uygular.
 */
export function buildReferencePoseLandmarksForFrame(input: {
  currentFrame: RecordedSkeletonFrame;
  frameIndex: number;
  totalFrames: number;
  exerciseId: ExerciseId;
  calibrationProfile?: CalibrationProfileRecord | null;
  referenceSessionFrames?: RecordedSkeletonFrame[];
}): { landmarks: PoseLandmark[]; sourceLabel: string } | null {
  const {
    currentFrame,
    frameIndex,
    totalFrames,
    exerciseId,
    calibrationProfile,
    referenceSessionFrames,
  } = input;

  if (referenceSessionFrames && referenceSessionFrames.length >= 2) {
    const progress =
      totalFrames > 1 ? Math.max(0, Math.min(1, frameIndex / (totalFrames - 1))) : 0;
    const refIdx = Math.min(
      referenceSessionFrames.length - 1,
      Math.round(progress * (referenceSessionFrames.length - 1))
    );
    const refFrame = referenceSessionFrames[refIdx];
    if (refFrame && refFrame.joints.length === 33) {
      return {
        landmarks: refFrame.joints.map(([x, y, z]) => ({
          x,
          y,
          z,
          visibility: 0.99,
        })),
        sourceLabel: "Referans Oturum İskeleti",
      };
    }
  }

  if (!isCalibrationProfileUsable(calibrationProfile, exerciseId)) {
    return null;
  }
  if (!currentFrame.joints || currentFrame.joints.length !== 33) {
    return null;
  }

  const baseLandmarks: PoseLandmark[] = currentFrame.joints.map(([x, y, z]) => ({
    x,
    y,
    z,
    visibility: 0.99,
  }));

  const curve = calibrationProfile.referenceCurve;
  const primaryMetricId = EXERCISES[exerciseId].metrics[0]?.id ?? "elbow";
  let targetAngleDeg: number | undefined;
  let sourceLabel = "Kişisel Referans Koridoru";

  if (curve && curve.length >= 2) {
    const progress =
      totalFrames > 1 ? Math.max(0, Math.min(1, frameIndex / (totalFrames - 1))) : 0;
    const idx = Math.min(curve.length - 1, Math.round(progress * (curve.length - 1)));
    targetAngleDeg = curve[idx];
    sourceLabel = "Kişisel DTW Referans Eğrisi";
  } else if (typeof calibrationProfile.meanAngles[primaryMetricId] === "number") {
    targetAngleDeg = calibrationProfile.meanAngles[primaryMetricId];
  }

  if (typeof targetAngleDeg !== "number" || !Number.isFinite(targetAngleDeg)) {
    return null;
  }

  const isLeft = currentFrame.activeSide === "left";
  const shoulderIdx = isLeft ? 11 : 12;
  const elbowIdx = isLeft ? 13 : 14;
  const wristIdx = isLeft ? 15 : 16;
  const hipIdx = isLeft ? 23 : 24;
  const kneeIdx = isLeft ? 25 : 26;
  const ankleIdx = isLeft ? 27 : 28;

  if (exerciseId === "situp") {
    baseLandmarks[shoulderIdx] = rotateDistalAroundVertexToAngle(
      baseLandmarks[kneeIdx],
      baseLandmarks[hipIdx],
      baseLandmarks[shoulderIdx],
      targetAngleDeg
    );
  } else if (exerciseId === "plank") {
    baseLandmarks[shoulderIdx] = rotateDistalAroundVertexToAngle(
      baseLandmarks[ankleIdx],
      baseLandmarks[hipIdx],
      baseLandmarks[shoulderIdx],
      targetAngleDeg
    );
  } else {
    baseLandmarks[wristIdx] = rotateDistalAroundVertexToAngle(
      baseLandmarks[shoulderIdx],
      baseLandmarks[elbowIdx],
      baseLandmarks[wristIdx],
      targetAngleDeg
    );
  }

  return {
    landmarks: baseLandmarks,
    sourceLabel,
  };
}
