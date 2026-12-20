import { extractPrimaryAngleCurveFromFrames } from "../calibration";
import { isPressureProtocol } from "../sessionContextLabels";
import type {
  ExerciseId,
  MlModelArtifactRecord,
  RecordedSkeletonFrame,
  ValidationRecordItem,
  WorkoutSession,
} from "../types";

export const BIOMECHANICS_ML_MODEL_VERSION = "mizan-ml-ridge-logistic-v2";
export const LEGACY_BIOMECHANICS_ML_MODEL_VERSIONS = [
  "mizan-ml-ridge-logistic-v1",
] as const;
export const BASKETBALL_FT_ML_MODEL_KEY = "basketball_ft_ridge_v1";

export const KINEMATIC_FEATURE_NAMES = [
  "primaryAngleMeanDeg",
  "primaryAngleRomDeg",
  "secondaryAngleMeanDeg",
  "torsoStabilityDeg",
  "frameWarningRatio",
  "correctRepRatio",
  "isPressureProtocol",
] as const;

export const VALIDATION_CALIBRATION_FEATURE_NAMES = [
  "cameraDeg",
  "cameraDegSqNorm",
  "isManualSource",
] as const;

export const FEATURE_LABELS_TR: Record<string, string> = {
  primaryAngleMeanDeg: "Birincil Eklem Ort. Açısı (°)",
  primaryAngleRomDeg: "Birincil Eklem Hareket Açıklığı (°)",
  secondaryAngleMeanDeg: "İkincil Eklem Ort. Açısı (°)",
  torsoStabilityDeg: "Gövde / Duruş Açısı (°)",
  frameWarningRatio: "Kare Uyarı Oranı",
  correctRepRatio: "Doğru Tekrar Oranı",
  isPressureProtocol: "Baskı Altı Çalışma Koşulu",
  cameraDeg: "Kamera Ölçüm Açısı (°)",
  cameraDegSqNorm: "Doğrusal Olmayan Açı Terimi",
  isManualSource: "Manuel Doğrulama Kaynağı",
};

export interface BiomechanicsTrainingSample {
  id: string;
  exerciseId?: ExerciseId;
  features: number[];
  targetValue: number;
  isFault: boolean;
}

export interface TrainedBiomechanicsModel {
  modelVersion: string;
  trainedAtIso: string;
  sampleCount: number;
  featureNames: string[];
  means: number[];
  stds: number[];
  weights: number[];
  bias: number;
  l2Lambda: number;
  logisticWeights: number[];
  logisticBias: number;
  datasetOrigin: "real_sessions" | "validation_pairs" | "mixed";
  hasFieldGroundTruth: boolean;
  trainMetrics: {
    mae: number;
    rmse: number;
    r2: number;
    classificationAccuracy: number;
  };
}

export interface FeatureContribution {
  feature: string;
  labelTr: string;
  rawValue: number;
  normalizedZ: number;
  weight: number;
  contribution: number;
  direction: "positive" | "negative" | "neutral";
  missing?: boolean;
}

export interface BiomechanicsModelPrediction {
  predictedScore: number;
  rawScore: number;
  faultRiskProb: number;
  isFaultPredicted: boolean;
  contributions: FeatureContribution[];
  explanationTr: string;
  modelVersion: string;
  hasFieldGroundTruth: boolean;
  missingFeatures?: string[];
}

export type TrainBiomechanicsModelResult =
  | { ok: true; model: TrainedBiomechanicsModel }
  | { ok: false; error: string };

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function sigmoid(z: number): number {
  const clamped = Math.max(-30, Math.min(30, z));
  return 1 / (1 + Math.exp(-clamped));
}

function computeTorsoStabilityFromFrames(
  frames: RecordedSkeletonFrame[] | undefined
): number | null {
  if (!frames || frames.length === 0) return null;
  const tilts: number[] = [];
  for (const frame of frames) {
    const ls = frame.joints[11];
    const rs = frame.joints[12];
    const lh = frame.joints[23];
    const rh = frame.joints[24];
    if (!ls || !rs || !lh || !rh) continue;
    const sx = (ls[0] + rs[0]) / 2;
    const sy = (ls[1] + rs[1]) / 2;
    const hx = (lh[0] + rh[0]) / 2;
    const hy = (lh[1] + rh[1]) / 2;
    const dx = sx - hx;
    const dy = hy - sy;
    if (Math.hypot(dx, dy) < 1e-4) continue;
    const deg = (Math.atan2(Math.abs(dx), Math.max(1e-4, Math.abs(dy))) * 180) / Math.PI;
    tilts.push(deg);
  }
  if (tilts.length === 0) return null;
  return tilts.reduce((a, b) => a + b, 0) / tilts.length;
}

export interface SessionKinematicExtractionResult {
  ok: boolean;
  features: number[];
  missingFeatures: string[];
  torsoSource: "metric_torso" | "skeleton_frames" | "missing";
  featureNames: readonly string[];
  reasonTr?: string;
}

/**
 * Bir WorkoutSession ve varsa 3B skeletonFrames dizisinden sabit sıralı
 * deterministik kinematik öznitelik vektörü çıkarır ve eksik veri bilgisini raporlar.
 * NOT: torsoStabilityDeg yalnızca gerçek id === "torso" metriğinden veya
 * skeletonFrames gövde eğimi hesabından alınır; metricsSummary[2] ("shoulder"/"knee")
 * veya sabit varsayılan değer asla kullanılmaz.
 */
export function extractSessionKinematicFeaturesDetailed(
  session: WorkoutSession
): SessionKinematicExtractionResult {
  const primaryMetric = session.metricsSummary?.[0];
  const secondaryMetric = session.metricsSummary?.[1];
  const explicitTorsoMetric = session.metricsSummary?.find(
    (m) =>
      m.id === "torso" &&
      typeof m.avgAngle === "number" &&
      Number.isFinite(m.avgAngle)
  );

  const frameCurve = extractPrimaryAngleCurveFromFrames(
    session.skeletonFrames,
    session.exerciseId,
    24
  );

  const curveMean =
    frameCurve.length > 0
      ? frameCurve.reduce((a, b) => a + b, 0) / frameCurve.length
      : null;
  const curveRom =
    frameCurve.length >= 2
      ? Math.max(...frameCurve) - Math.min(...frameCurve)
      : null;

  const primaryMean =
    typeof session.avgPrimaryAngle === "number" &&
    Number.isFinite(session.avgPrimaryAngle)
      ? session.avgPrimaryAngle
      : typeof primaryMetric?.avgAngle === "number" &&
          Number.isFinite(primaryMetric.avgAngle)
        ? primaryMetric.avgAngle
        : curveMean;

  const metricRom =
    primaryMetric &&
    typeof primaryMetric.maxAngle === "number" &&
    Number.isFinite(primaryMetric.maxAngle) &&
    typeof primaryMetric.minAngle === "number" &&
    Number.isFinite(primaryMetric.minAngle)
      ? Math.max(0, primaryMetric.maxAngle - primaryMetric.minAngle)
      : null;
  const primaryRom = metricRom ?? curveRom;

  const secondaryMean =
    typeof secondaryMetric?.avgAngle === "number" &&
    Number.isFinite(secondaryMetric.avgAngle)
      ? secondaryMetric.avgAngle
      : null;

  const frameTorsoStability = computeTorsoStabilityFromFrames(
    session.skeletonFrames
  );

  let torsoStability: number | null = null;
  let torsoSource: SessionKinematicExtractionResult["torsoSource"] = "missing";
  if (explicitTorsoMetric && explicitTorsoMetric.avgAngle !== null) {
    torsoStability = explicitTorsoMetric.avgAngle;
    torsoSource = "metric_torso";
  } else if (frameTorsoStability !== null && Number.isFinite(frameTorsoStability)) {
    torsoStability = frameTorsoStability;
    torsoSource = "skeleton_frames";
  }

  const missingFeatures: string[] = [];
  if (primaryMean === null || !Number.isFinite(primaryMean)) {
    missingFeatures.push("primaryAngleMeanDeg");
  }
  if (primaryRom === null || !Number.isFinite(primaryRom)) {
    missingFeatures.push("primaryAngleRomDeg");
  }
  if (secondaryMean === null || !Number.isFinite(secondaryMean)) {
    missingFeatures.push("secondaryAngleMeanDeg");
  }
  if (torsoStability === null || !Number.isFinite(torsoStability)) {
    missingFeatures.push("torsoStabilityDeg");
  }

  const frameCount = session.skeletonFrames?.length ?? 0;
  const frameWarnings =
    frameCount > 0
      ? session.skeletonFrames!.filter((f) => Boolean(f.hasWarning)).length
      : 0;

  const correct =
    typeof session.correctReps === "number"
      ? Math.max(0, session.correctReps)
      : Math.max(0, session.reps);
  const incorrect =
    typeof session.incorrectReps === "number"
      ? Math.max(0, session.incorrectReps)
      : 0;
  const totalReps = correct + incorrect;
  const correctRepRatio = totalReps > 0 ? correct / totalReps : 1;

  const warningRatio =
    frameCount > 0
      ? frameWarnings / frameCount
      : totalReps > 0
      ? incorrect / totalReps
      : (session.detectedErrors?.length ?? 0) > 0
      ? 0.25
      : 0;

  const pressureFlag = isPressureProtocol(session.stressProtocol) ? 1 : 0;

  const features = [
    primaryMean !== null && Number.isFinite(primaryMean)
      ? round2(primaryMean)
      : Number.NaN,
    primaryRom !== null && Number.isFinite(primaryRom)
      ? round2(primaryRom)
      : Number.NaN,
    secondaryMean !== null && Number.isFinite(secondaryMean)
      ? round2(secondaryMean)
      : Number.NaN,
    torsoStability !== null && Number.isFinite(torsoStability)
      ? round2(torsoStability)
      : Number.NaN,
    round4(Math.max(0, Math.min(1, warningRatio))),
    round4(Math.max(0, Math.min(1, correctRepRatio))),
    pressureFlag,
  ];

  const ok = missingFeatures.length === 0;
  const missingLabels = missingFeatures
    .map((f) => FEATURE_LABELS_TR[f] ?? f)
    .join(", ");

  return {
    ok,
    features,
    missingFeatures,
    torsoSource,
    featureNames: KINEMATIC_FEATURE_NAMES,
    reasonTr: ok
      ? undefined
      : `Eksik ölçüm nedeniyle tam kinematik özellik vektörü oluşturulamadı (${missingLabels}).`,
  };
}

/**
 * Bir WorkoutSession ve varsa 3B skeletonFrames dizisinden sabit sıralı
 * deterministik kinematik öznitelik vektörü çıkarır.
 * Eksik ölçümler yapay sayıyla doldurulmaz; NaN bırakılır.
 */
export function extractSessionKinematicFeatures(session: WorkoutSession): number[] {
  return extractSessionKinematicFeaturesDetailed(session).features;
}

export interface TrainingDatasetBuildResult {
  samples: BiomechanicsTrainingSample[];
  skippedCount: number;
  skippedSessions: Array<{ sessionId: string; missingFeatures: string[] }>;
  skippedReasons: Record<string, number>;
}

/**
 * Kaydedilmiş oturumları ML eğitimi için örnek listesine dönüştürür;
 * reps >= 1 olmayan, tekrarlı ID'li, metricsSummary/skeletonFrames eksik olan
 * veya gerçek gövde/eklem ölçümü bulunmayan oturumları dışarıda bırakır.
 * NOT: Bir oturumdaki tekrarlar ayrı oturum sayılmaz (1 benzersiz oturum = 1 örnek).
 */
export function buildTrainingSamplesFromSessionsWithReport(
  sessions: WorkoutSession[],
  options?: {
    faultScoreThreshold?: number;
    minReps?: number;
    deduplicateById?: boolean;
  }
): TrainingDatasetBuildResult {
  const faultThreshold = options?.faultScoreThreshold ?? 75;
  const minReps = options?.minReps ?? 1;
  const deduplicateById = options?.deduplicateById ?? true;

  const samples: BiomechanicsTrainingSample[] = [];
  const skippedSessions: Array<{ sessionId: string; missingFeatures: string[] }> =
    [];
  const skippedReasons: Record<string, number> = {};
  const seenIds = new Set<string>();

  const recordSkip = (
    sessionId: string,
    reasonKey: string,
    missingFeatures: string[]
  ) => {
    skippedReasons[reasonKey] = (skippedReasons[reasonKey] ?? 0) + 1;
    skippedSessions.push({ sessionId, missingFeatures });
  };

  for (const session of sessions) {
    if (deduplicateById) {
      if (!session.id || seenIds.has(session.id)) {
        recordSkip(session.id || "(empty)", "duplicate_session_id", [
          "duplicateSessionId",
        ]);
        continue;
      }
      seenIds.add(session.id);
    }

    if (
      !Number.isFinite(session.formScore) ||
      session.formScore < 0 ||
      session.formScore > 100
    ) {
      recordSkip(session.id, "invalid_form_score", ["formScore"]);
      continue;
    }

    if (
      typeof session.reps !== "number" ||
      !Number.isFinite(session.reps) ||
      session.reps < minReps
    ) {
      recordSkip(session.id, "invalid_or_zero_reps", ["reps"]);
      continue;
    }

    if (
      (session.correctReps !== undefined &&
        (!Number.isFinite(session.correctReps) || session.correctReps < 0)) ||
      (session.incorrectReps !== undefined &&
        (!Number.isFinite(session.incorrectReps) || session.incorrectReps < 0))
    ) {
      recordSkip(session.id, "invalid_class_label_counts", ["classLabels"]);
      continue;
    }

    if (
      !Array.isArray(session.metricsSummary) ||
      session.metricsSummary.length === 0
    ) {
      recordSkip(session.id, "missing_metrics_summary", ["metricsSummary"]);
      continue;
    }

    const extracted = extractSessionKinematicFeaturesDetailed(session);
    if (!extracted.ok) {
      recordSkip(
        session.id,
        "missing_biomechanical_features",
        extracted.missingFeatures
      );
      continue;
    }

    if (
      extracted.torsoSource === "skeleton_frames" &&
      (!Array.isArray(session.skeletonFrames) ||
        session.skeletonFrames.length < 2)
    ) {
      recordSkip(session.id, "insufficient_skeleton_frames", [
        "skeletonFrames",
      ]);
      continue;
    }

    samples.push({
      id: session.id,
      exerciseId: session.exerciseId,
      features: extracted.features,
      targetValue: Math.max(0, Math.min(100, session.formScore)),
      isFault:
        session.formScore < faultThreshold ||
        (session.detectedErrors?.length ?? 0) > 0 ||
        (session.incorrectReps ?? 0) > 0,
    });
  }

  return {
    samples,
    skippedCount: skippedSessions.length,
    skippedSessions,
    skippedReasons,
  };
}

/**
 * Kaydedilmiş oturumları ML eğitimi için örnek listesine dönüştürür.
 */
export function buildTrainingSamplesFromSessions(
  sessions: WorkoutSession[],
  options?: {
    faultScoreThreshold?: number;
    minReps?: number;
    deduplicateById?: boolean;
  }
): BiomechanicsTrainingSample[] {
  return buildTrainingSamplesFromSessionsWithReport(sessions, options).samples;
}

/**
 * /dogrulama dışa aktarımındaki ValidationRecord çiftlerini
 * kamera açı kalibrasyon modeli eğitimi için örneklere dönüştürür.
 */
export function buildTrainingSamplesFromValidationRecords(
  records: ValidationRecordItem[],
  options?: { errorToleranceDeg?: number }
): BiomechanicsTrainingSample[] {
  const tolerance = options?.errorToleranceDeg ?? 5;
  return records
    .filter((r) => Number.isFinite(r.camera) && Number.isFinite(r.reference))
    .map((r) => ({
      id: r.id,
      exerciseId: r.exerciseKey,
      features: [
        round2(r.camera),
        round4((r.camera * r.camera) / 180),
        r.sourceMethod === "manual" ? 1 : 0,
      ],
      targetValue: r.reference,
      isFault: Math.abs(r.camera - r.reference) > tolerance,
    }));
}

/**
 * Kısmi pivotlu Gauss eliminasyonu ile (Z^T Z + lambda I) w = Z^T y sistemini çözer.
 */
function solveLinearSystem(matrix: number[][], rhs: number[]): number[] {
  const n = rhs.length;
  const a = matrix.map((row, idx) => [...row, rhs[idx]]);

  for (let col = 0; col < n; col += 1) {
    let pivotRow = col;
    let maxAbs = Math.abs(a[col][col]);
    for (let r = col + 1; r < n; r += 1) {
      const val = Math.abs(a[r][col]);
      if (val > maxAbs) {
        maxAbs = val;
        pivotRow = r;
      }
    }
    if (pivotRow !== col) {
      const tmp = a[col];
      a[col] = a[pivotRow];
      a[pivotRow] = tmp;
    }

    const diag = a[col][col];
    if (Math.abs(diag) < 1e-10) {
      a[col][col] = 1e-6;
    }

    for (let r = col + 1; r < n; r += 1) {
      const factor = a[r][col] / a[col][col];
      if (factor === 0) continue;
      for (let c = col; c <= n; c += 1) {
        a[r][c] -= factor * a[col][c];
      }
    }
  }

  const sol = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i -= 1) {
    let sum = a[i][n];
    for (let j = i + 1; j < n; j += 1) {
      sum -= a[i][j] * sol[j];
    }
    sol[i] = sum / a[i][i];
  }
  return sol;
}

/**
 * Deterministik L2 Ridge Regresyon + L2 Lojistik Sınıflandırıcı eğitir.
 */
export function trainBiomechanicsModel(
  samples: BiomechanicsTrainingSample[],
  options?: {
    l2Lambda?: number;
    minSamples?: number;
    logisticEpochs?: number;
    logisticLearningRate?: number;
    featureNames?: readonly string[];
    datasetOrigin?: TrainedBiomechanicsModel["datasetOrigin"];
    hasFieldGroundTruth?: boolean;
  }
): TrainBiomechanicsModelResult {
  const minSamples = options?.minSamples ?? 4;
  if (samples.length < minSamples) {
    return {
      ok: false,
      error: `Model eğitimi için en az ${minSamples} örnek gerekir (mevcut: ${samples.length}).`,
    };
  }

  const dim = samples[0]?.features.length ?? 0;
  if (
    dim === 0 ||
    samples.some(
      (s) =>
        s.features.length !== dim ||
        s.features.some((v) => !Number.isFinite(v))
    )
  ) {
    return {
      ok: false,
      error:
        "Tüm eğitim örnekleri aynı boyutta ve geçerli (eksik/NaN olmayan) sayısal öznitelik vektörüne sahip olmalıdır.",
    };
  }

  const featureNames =
    options?.featureNames && options.featureNames.length === dim
      ? [...options.featureNames]
      : dim === KINEMATIC_FEATURE_NAMES.length
      ? [...KINEMATIC_FEATURE_NAMES]
      : dim === VALIDATION_CALIBRATION_FEATURE_NAMES.length
      ? [...VALIDATION_CALIBRATION_FEATURE_NAMES]
      : Array.from({ length: dim }, (_, i) => `feature_${i + 1}`);

  const n = samples.length;
  const l2Lambda = Math.max(0.01, options?.l2Lambda ?? 1.0);

  // 1. Öznitelik standardizasyonu (z-skoru)
  const means = new Array<number>(dim).fill(0);
  for (const s of samples) {
    for (let j = 0; j < dim; j += 1) {
      means[j] += s.features[j];
    }
  }
  for (let j = 0; j < dim; j += 1) {
    means[j] /= n;
  }

  const stds = new Array<number>(dim).fill(1);
  for (let j = 0; j < dim; j += 1) {
    let varSum = 0;
    for (const s of samples) {
      varSum += Math.pow(s.features[j] - means[j], 2);
    }
    const rawStd = Math.sqrt(varSum / n);
    stds[j] = rawStd > 1e-4 ? rawStd : 1;
  }

  const zMatrix = samples.map((s) =>
    s.features.map((val, j) => (val - means[j]) / stds[j])
  );

  // 2. Ridge normal denklemleri: (Z^T Z + lambda I) w = Z^T (y - yMean)
  const yMean =
    samples.reduce((acc, s) => acc + s.targetValue, 0) / n;

  const gram: number[][] = Array.from({ length: dim }, () =>
    new Array<number>(dim).fill(0)
  );
  const rhs = new Array<number>(dim).fill(0);

  for (let i = 0; i < n; i += 1) {
    const zi = zMatrix[i];
    const centeredY = samples[i].targetValue - yMean;
    for (let j = 0; j < dim; j += 1) {
      rhs[j] += zi[j] * centeredY;
      for (let k = 0; k < dim; k += 1) {
        gram[j][k] += zi[j] * zi[k];
      }
    }
  }
  for (let j = 0; j < dim; j += 1) {
    gram[j][j] += l2Lambda;
  }

  const weights = solveLinearSystem(gram, rhs).map(round4);
  const bias = round4(yMean);

  // 3. Hata/sapma olasılığı için deterministik L2 lojistik regresyon
  const epochs = Math.max(40, options?.logisticEpochs ?? 250);
  const lr = options?.logisticLearningRate ?? 0.2;
  const logW = new Array<number>(dim).fill(0);
  let logB = 0;

  for (let epoch = 0; epoch < epochs; epoch += 1) {
    const gradW = new Array<number>(dim).fill(0);
    let gradB = 0;
    for (let i = 0; i < n; i += 1) {
      const zi = zMatrix[i];
      let z = logB;
      for (let j = 0; j < dim; j += 1) {
        z += logW[j] * zi[j];
      }
      const p = sigmoid(z);
      const yBin = samples[i].isFault ? 1 : 0;
      const err = p - yBin;
      gradB += err;
      for (let j = 0; j < dim; j += 1) {
        gradW[j] += err * zi[j];
      }
    }
    logB -= (lr * gradB) / n;
    for (let j = 0; j < dim; j += 1) {
      const regGrad = gradW[j] / n + (l2Lambda * 0.05 * logW[j]) / n;
      logW[j] -= lr * regGrad;
    }
  }

  const model: TrainedBiomechanicsModel = {
    modelVersion: BIOMECHANICS_ML_MODEL_VERSION,
    trainedAtIso: new Date().toISOString(),
    sampleCount: n,
    featureNames,
    means: means.map(round4),
    stds: stds.map(round4),
    weights,
    bias,
    l2Lambda,
    logisticWeights: logW.map(round4),
    logisticBias: round4(logB),
    datasetOrigin: options?.datasetOrigin ?? "real_sessions",
    hasFieldGroundTruth: Boolean(options?.hasFieldGroundTruth),
    trainMetrics: {
      mae: 0,
      rmse: 0,
      r2: 0,
      classificationAccuracy: 0,
    },
  };

  model.trainMetrics = evaluateBiomechanicsModel(model, samples);
  return { ok: true, model };
}

/**
 * Eğitilmiş model ile tahmin ve eklem/öznitelik bazlı toplamsal XAI katkısı üretir.
 */
export function predictWithBiomechanicsModel(
  model: TrainedBiomechanicsModel,
  features: number[]
): BiomechanicsModelPrediction {
  const missingFeatures: string[] = [];
  const contributions: FeatureContribution[] = model.featureNames.map(
    (feature, idx) => {
      const hasFiniteInput =
        idx < features.length && Number.isFinite(features[idx]);
      const rawValue = hasFiniteInput ? features[idx] : model.means[idx];
      if (!hasFiniteInput) {
        missingFeatures.push(feature);
      }
      const std = model.stds[idx] > 1e-6 ? model.stds[idx] : 1;
      const normalizedZ = hasFiniteInput
        ? (rawValue - model.means[idx]) / std
        : 0;
      const weight = model.weights[idx] ?? 0;
      const contribution = hasFiniteInput ? weight * normalizedZ : 0;
      const direction: FeatureContribution["direction"] =
        !hasFiniteInput
          ? "neutral"
          : contribution > 0.25
          ? "positive"
          : contribution < -0.25
          ? "negative"
          : "neutral";

      return {
        feature,
        labelTr: FEATURE_LABELS_TR[feature] ?? feature,
        rawValue: hasFiniteInput ? round2(rawValue) : Number.NaN,
        normalizedZ: round4(normalizedZ),
        weight,
        contribution: round4(contribution),
        direction,
        missing: !hasFiniteInput,
      };
    }
  );

  const contributionSum = contributions.reduce(
    (acc, c) => acc + c.contribution,
    0
  );
  const rawScore = round2(model.bias + contributionSum);
  const predictedScore = Math.max(0, Math.min(100, Math.round(rawScore)));

  let logit = model.logisticBias;
  for (let i = 0; i < contributions.length; i += 1) {
    logit +=
      (model.logisticWeights[i] ?? 0) * contributions[i].normalizedZ;
  }
  const faultRiskProb = round4(sigmoid(logit));

  const sorted = [...contributions].sort(
    (a, b) => Math.abs(b.contribution) - Math.abs(a.contribution)
  );
  const top = sorted.filter((c) => !c.missing).slice(0, 2);
  const topDesc = top
    .map((c) => {
      const sign = c.contribution >= 0 ? "+" : "";
      return `${c.labelTr}: ${sign}${c.contribution.toFixed(1)}p`;
    })
    .join(", ");

  const missingNote =
    missingFeatures.length > 0
      ? ` Eksik öznitelikler nötr tutuldu: ${missingFeatures
          .map((f) => FEATURE_LABELS_TR[f] ?? f)
          .join(", ")}.`
      : "";

  const groundTruthNote = model.hasFieldGroundTruth
    ? ""
    : " (Not: Gerçek saha etiketli veri seti yerine oturum/doğrulama örneklerinden eğitilmiştir.)";

  return {
    predictedScore,
    rawScore,
    faultRiskProb,
    isFaultPredicted: faultRiskProb >= 0.5,
    contributions: sorted,
    explanationTr: `ML tahmini ${predictedScore}/100, hata riski %${Math.round(
      faultRiskProb * 100
    )} — başlıca etkenler: ${topDesc || "yok"}.${missingNote}${groundTruthNote}`,
    modelVersion: model.modelVersion,
    hasFieldGroundTruth: model.hasFieldGroundTruth,
    missingFeatures: missingFeatures.length > 0 ? missingFeatures : undefined,
  };
}

/**
 * Eğitilmiş modeli verilen örnek kümesi üzerinde MAE, RMSE, R² ve sınıflandırma doğruluğuyla değerlendirir.
 */
export function evaluateBiomechanicsModel(
  model: TrainedBiomechanicsModel,
  samples: BiomechanicsTrainingSample[]
): TrainedBiomechanicsModel["trainMetrics"] {
  if (samples.length === 0) {
    return { mae: 0, rmse: 0, r2: 0, classificationAccuracy: 0 };
  }

  let absErr = 0;
  let sqErr = 0;
  let clsCorrect = 0;
  const meanTarget =
    samples.reduce((acc, s) => acc + s.targetValue, 0) / samples.length;
  let ssTot = 0;

  for (const s of samples) {
    const pred = predictWithBiomechanicsModel(model, s.features);
    const diff = pred.rawScore - s.targetValue;
    absErr += Math.abs(diff);
    sqErr += diff * diff;
    ssTot += Math.pow(s.targetValue - meanTarget, 2);
    if (pred.isFaultPredicted === s.isFault) {
      clsCorrect += 1;
    }
  }

  const n = samples.length;
  const mae = round2(absErr / n);
  const rmse = round2(Math.sqrt(sqErr / n));
  const r2 = ssTot > 1e-6 ? round4(1 - sqErr / ssTot) : 1;
  const classificationAccuracy = round4(clsCorrect / n);

  return { mae, rmse, r2, classificationAccuracy };
}

/**
 * Eğitim örneklerini zamansal sızıntı olmadan eğitim (%75) ve held-out test (%25) kümelerine ayırır.
 */
export function splitTrainTestSamples<T>(
  samples: T[],
  options?: { testRatio?: number; minTestSamples?: number }
): {
  trainSamples: T[];
  testSamples: T[];
} {
  if (samples.length <= 1) {
    return { trainSamples: [...samples], testSamples: [] };
  }
  const ratio = Math.max(0.1, Math.min(0.45, options?.testRatio ?? 0.25));
  const minTest = Math.max(1, options?.minTestSamples ?? 2);
  const rawTestCount = Math.max(minTest, Math.round(samples.length * ratio));
  const testCount = Math.min(rawTestCount, Math.max(1, samples.length - 4));
  const splitIdx = samples.length - testCount;
  return {
    trainSamples: samples.slice(0, splitIdx),
    testSamples: samples.slice(splitIdx),
  };
}

export interface MlArtifactCompatibilityResult {
  compatible: boolean;
  requiresRetraining: boolean;
  artifactVersion?: string;
  reasonTr?: string;
}

export function isKinematicFeatureOrderMatching(
  featureNames: readonly string[] | undefined | null
): boolean {
  if (!Array.isArray(featureNames)) return false;
  if (featureNames.length !== KINEMATIC_FEATURE_NAMES.length) return false;
  return featureNames.every(
    (name, idx) => name === KINEMATIC_FEATURE_NAMES[idx]
  );
}

/**
 * Kayıtlı MLModelArtifact'ın güncel v2 gövde/eklem özellik tanımı ve sırasıyla
 * uyumlu olup olmadığını denetler. Eski v1 modelleri sessizce kullanılmaz.
 */
export function checkMlArtifactCompatibility(
  artifact: MlModelArtifactRecord | null | undefined,
  options?: { allowLegacyVersion?: boolean; allowCustomFeatures?: boolean }
): MlArtifactCompatibilityResult {
  if (!artifact) {
    return {
      compatible: false,
      requiresRetraining: false,
      reasonTr: "Kurum için henüz eğitilmiş ML modeli bulunmuyor.",
    };
  }

  const dim = Array.isArray(artifact.featureNames)
    ? artifact.featureNames.length
    : 0;
  const rw = artifact.weights?.ridgeWeights;
  if (
    dim === 0 ||
    !Array.isArray(rw) ||
    rw.length !== dim ||
    rw.some((v) => !Number.isFinite(v)) ||
    !Number.isFinite(artifact.intercept)
  ) {
    return {
      compatible: false,
      requiresRetraining: true,
      artifactVersion: artifact.version,
      reasonTr: "Model ağırlık vektörü bozuk veya özellik boyutuyla uyumsuz.",
    };
  }

  const isSessionModel = artifact.weights?.datasetOrigin !== "validation_pairs";
  if (isSessionModel && !options?.allowCustomFeatures) {
    if (!isKinematicFeatureOrderMatching(artifact.featureNames)) {
      return {
        compatible: false,
        requiresRetraining: true,
        artifactVersion: artifact.version,
        reasonTr:
          "Modelin öznitelik sırası güncel 7 kinematik özellik sırasıyla eşleşmiyor; yeniden eğitim gerekir.",
      };
    }
  }

  if (
    isSessionModel &&
    !options?.allowLegacyVersion &&
    artifact.version !== BIOMECHANICS_ML_MODEL_VERSION
  ) {
    const isKnownLegacy = (
      LEGACY_BIOMECHANICS_ML_MODEL_VERSIONS as readonly string[]
    ).includes(artifact.version);
    return {
      compatible: false,
      requiresRetraining: true,
      artifactVersion: artifact.version,
      reasonTr: isKnownLegacy
        ? `Eski model sürümü (${artifact.version}), torsoStabilityDeg özelliğinde omuz açısı hatasını düzelten ${BIOMECHANICS_ML_MODEL_VERSION} sürümüyle uyumsuz olduğu için devre dışı bırakıldı. Lütfen Kurum panelinden yeniden eğitin.`
        : `Model sürümü (${artifact.version}) güncel ${BIOMECHANICS_ML_MODEL_VERSION} sürümüyle eşleşmiyor; yeniden eğitim gerekir.`,
    };
  }

  return {
    compatible: true,
    requiresRetraining: false,
    artifactVersion: artifact.version,
  };
}

/**
 * Veritabanında saklanan MLModelArtifact kaydını çalışma zamanı tahmin modeline dönüştürür.
 * Eski v1 sürümleri veya uyumsuz featureNames sırası sessizce yüklenmez (null döner).
 */
export function artifactToTrainedModel(
  artifact: MlModelArtifactRecord | null | undefined,
  options?: { allowLegacyVersion?: boolean; allowCustomFeatures?: boolean }
): TrainedBiomechanicsModel | null {
  if (!artifact) return null;
  const compat = checkMlArtifactCompatibility(artifact, options);
  if (!compat.compatible) {
    return null;
  }

  const dim = artifact.featureNames.length;
  const rw = artifact.weights.ridgeWeights;

  const means =
    Array.isArray(artifact.weights.means) &&
    artifact.weights.means.length === dim
      ? artifact.weights.means
      : new Array<number>(dim).fill(0);
  const stds =
    Array.isArray(artifact.weights.stds) && artifact.weights.stds.length === dim
      ? artifact.weights.stds
      : new Array<number>(dim).fill(1);
  const logisticWeights =
    Array.isArray(artifact.weights.logisticWeights) &&
    artifact.weights.logisticWeights.length === dim
      ? artifact.weights.logisticWeights
      : new Array<number>(dim).fill(0);

  return {
    modelVersion: artifact.version,
    trainedAtIso: artifact.createdAtIso,
    sampleCount: artifact.sampleCount,
    featureNames: [...artifact.featureNames],
    means,
    stds,
    weights: [...rw],
    bias: artifact.intercept,
    l2Lambda: artifact.weights.l2Lambda ?? 1.0,
    logisticWeights,
    logisticBias: artifact.weights.logisticBias ?? 0,
    datasetOrigin: artifact.weights.datasetOrigin ?? "real_sessions",
    hasFieldGroundTruth: Boolean(artifact.weights.hasFieldGroundTruth),
    trainMetrics: {
      mae: artifact.metrics.mae,
      rmse: artifact.metrics.rmse,
      r2: artifact.metrics.r2,
      classificationAccuracy: artifact.metrics.classificationAccuracy,
    },
  };
}
