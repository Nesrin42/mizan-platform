import { BIOMECHANICS_THRESHOLDS } from "./biomechanicsThresholds";
import {
  resolveCalibratedMetricConfigs,
  toXaiReferenceStats,
} from "./calibration";
import { EXERCISES } from "./exercises";
import { evaluateWithXai, type XaiEvaluationOutput } from "./xaiScore";
import type {
  CalibrationProfileRecord,
  JointMetricReading,
  PoseLandmark,
} from "./types";

export type StrengthExerciseId = "pushup" | "situp" | "plank";

export type StrengthStage =
  | "idle"
  | "eccentric"
  | "peak"
  | "concentric"
  | "hold_aligning"
  | "hold_active"
  | "hold_fault";

export interface StrengthMovementState {
  exerciseId: StrengthExerciseId;
  stage: StrengthStage;
  smoothedPrimary: number | null;
  smoothedPosture: number | null;
  smoothedAux: number | null;
  stageConfirmFrames: number;
  faultConfirmFrames: number;
  repStartMs: number | null;
  lastRepCompletedMs: number | null;
  peakAngle: number | null;
  minPostureDuringRep: number;
  reachedTargetDepth: boolean;
  formFaultTriggeredDuringRep: boolean;
  completedRepCount: number;
  incompleteRepCount: number;
  holdGraceElapsedMs: number;
  lastCueAtMs: number | null;
  lastCueKind: string | null;
  baselineAngle?: number | null;
  neckPullFrames?: number;
  repDurationsMs?: number[];
  repRomExcursions?: number[];
  fatigueDetected?: boolean;
  symmetryFaultFrames?: number;
  announcedMilestones?: string[];
}

export interface StrengthJointAngles {
  elbowAngle: number;
  shoulderAngle: number;
  kneeAngle: number;
  torsoHipKneeAngle: number;
  torsoHipAnkleAngle: number;
}

export interface StrengthBodyPoints {
  shoulder: PoseLandmark;
  elbow: PoseLandmark;
  wrist: PoseLandmark;
  hip: PoseLandmark;
  knee: PoseLandmark;
  ankle: PoseLandmark;
  nose?: PoseLandmark;
  leftShoulder?: PoseLandmark;
  rightShoulder?: PoseLandmark;
}

export interface StrengthEvaluationInput {
  exerciseId: StrengthExerciseId;
  angles: StrengthJointAngles;
  kneeAngle?: number;
  points: StrengthBodyPoints;
  prevState?: StrengthMovementState;
  holdValidSeconds: number;
  timestampMs: number;
  dtSeconds: number;
  baselineAngle?: number | null;
  targetGoal?: number;
  calibrationProfile?: CalibrationProfileRecord | null;
}

export interface StrengthCue {
  message: string;
  severity: "info" | "success" | "warning";
}

export interface StrengthEvaluationResult {
  nextState: StrengthMovementState;
  mappedPhase: "idle" | "loaded" | "peak";
  holdValidSeconds: number;
  repIncremented: boolean;
  incompleteRepDetected: boolean;
  computedAngles: Record<string, number>;
  metrics: JointMetricReading[];
  instantScore: number;
  xai?: XaiEvaluationOutput;
  fatigueDetected?: boolean;
  spokenMilestone?: string;
  cue?: StrengthCue;
}

export interface DynamicStrengthProfile {
  kind: "dynamic";
  primaryMetricId: "elbow" | "torso";
  postureMetricId: "torso" | "knee";
  auxMetricId: "shoulder";
  readyThreshold: number;
  descentEnterThreshold: number;
  targetDepthMax: number;
  incompleteMinExcursion: number;
  minRepDurationMs: number;
  minCooldownBetweenRepsMs: number;
  postureMinAngle: number;
  postureMaxAngle: number;
  smoothingTauSec: number;
}

export interface HoldStrengthProfile {
  kind: "hold";
  primaryMetricId: "torso";
  auxMetricIds: ["elbow", "shoulder"];
  validMinAngle: number;
  validMaxAngle: number;
  graceMs: number;
  smoothingTauSec: number;
}

export type StrengthProfile = DynamicStrengthProfile | HoldStrengthProfile;

const STRENGTH_PROFILES: Record<StrengthExerciseId, StrengthProfile> = {
  pushup: {
    kind: "dynamic",
    primaryMetricId: "elbow",
    postureMetricId: "torso",
    auxMetricId: "shoulder",
    readyThreshold: BIOMECHANICS_THRESHOLDS.pushup.readyThreshold,
    descentEnterThreshold: BIOMECHANICS_THRESHOLDS.pushup.descentEnterThreshold,
    targetDepthMax: BIOMECHANICS_THRESHOLDS.pushup.targetDepthMax,
    incompleteMinExcursion: BIOMECHANICS_THRESHOLDS.pushup.incompleteMinExcursion + 1,
    minRepDurationMs: 320,
    minCooldownBetweenRepsMs: 350,
    postureMinAngle: BIOMECHANICS_THRESHOLDS.pushup.torsoTargetMin,
    postureMaxAngle: BIOMECHANICS_THRESHOLDS.pushup.torsoTargetMax,
    smoothingTauSec: 0.022,
  },
  situp: {
    kind: "dynamic",
    primaryMetricId: "torso",
    postureMetricId: "knee",
    auxMetricId: "shoulder",
    readyThreshold: BIOMECHANICS_THRESHOLDS.situp.readyThreshold,
    descentEnterThreshold: BIOMECHANICS_THRESHOLDS.situp.descentEnterThreshold,
    targetDepthMax: BIOMECHANICS_THRESHOLDS.situp.targetDepthMax,
    incompleteMinExcursion: BIOMECHANICS_THRESHOLDS.situp.incompleteMinExcursion + 1,
    minRepDurationMs: 260,
    minCooldownBetweenRepsMs: 350,
    postureMinAngle: BIOMECHANICS_THRESHOLDS.situp.kneeTargetMin,
    postureMaxAngle: BIOMECHANICS_THRESHOLDS.situp.kneeTargetMax,
    smoothingTauSec: 0.025,
  },
  plank: {
    kind: "hold",
    primaryMetricId: "torso",
    auxMetricIds: ["elbow", "shoulder"],
    validMinAngle: BIOMECHANICS_THRESHOLDS.plank.torsoTargetMin,
    validMaxAngle: BIOMECHANICS_THRESHOLDS.plank.torsoTargetMax,
    graceMs: BIOMECHANICS_THRESHOLDS.plank.graceMs,
    smoothingTauSec: 0.12,
  },
};

export function isStrengthExerciseId(id: string): id is StrengthExerciseId {
  return id === "pushup" || id === "situp" || id === "plank";
}

export function createInitialStrengthState(
  exerciseId: StrengthExerciseId
): StrengthMovementState {
  return {
    exerciseId,
    stage: "idle",
    smoothedPrimary: null,
    smoothedPosture: null,
    smoothedAux: null,
    stageConfirmFrames: 0,
    faultConfirmFrames: 0,
    repStartMs: null,
    lastRepCompletedMs: null,
    peakAngle: null,
    minPostureDuringRep: 180,
    reachedTargetDepth: false,
    formFaultTriggeredDuringRep: false,
    completedRepCount: 0,
    incompleteRepCount: 0,
    holdGraceElapsedMs: 0,
    lastCueAtMs: null,
    lastCueKind: null,
    baselineAngle: null,
    neckPullFrames: 0,
    repDurationsMs: [],
    repRomExcursions: [],
    fatigueDetected: false,
    symmetryFaultFrames: 0,
    announcedMilestones: [],
  };
}

const MIN_SHOULDER_SPAN_RATIO = 0.22;

/**
 * Şınav ve plank için sağ-sol omuz simetrisi kontrolü.
 * Yan profil çekimlerinde (omuz açıklığı < minShoulderSpanRatio * gövde) kilidi kapatarak
 * hatalı simetri uyarısını önler.
 */
function checkShoulderSymmetryWithAngleLock(
  state: StrengthMovementState,
  points: StrengthBodyPoints,
  timestampMs: number
): StrengthCue | undefined {
  const ls = points.leftShoulder;
  const rs = points.rightShoulder;
  if (!ls || !rs || (ls.visibility ?? 0) < 0.45 || (rs.visibility ?? 0) < 0.45) {
    state.symmetryFaultFrames = 0;
    return undefined;
  }

  const torsoSpan = Math.hypot(
    points.shoulder.x - points.hip.x,
    points.shoulder.y - points.hip.y
  );
  if (torsoSpan < 0.04) {
    state.symmetryFaultFrames = 0;
    return undefined;
  }

  const shoulderSpanX = Math.abs(ls.x - rs.x);
  const shoulderSpanRatio = shoulderSpanX / torsoSpan;
  if (shoulderSpanRatio < MIN_SHOULDER_SPAN_RATIO) {
    // Yan profil çekimi: çift omuz simetri kontrolü kilitlenir
    state.symmetryFaultFrames = 0;
    return undefined;
  }

  const shoulderSpan2D = Math.hypot(ls.x - rs.x, ls.y - rs.y);
  const verticalTiltRatio =
    shoulderSpan2D > 0.03 ? Math.abs(ls.y - rs.y) / shoulderSpan2D : 0;

  if (verticalTiltRatio > 0.26) {
    state.symmetryFaultFrames = (state.symmetryFaultFrames ?? 0) + 1;
    if (state.symmetryFaultFrames >= 3) {
      state.formFaultTriggeredDuringRep = true;
      return emitThrottledCue(
        state,
        "shoulder_symmetry",
        {
          message:
            "Sağ-sol omuz simetrin bozuldu, her iki omzunu aynı yükseklikte tut.",
          severity: "warning",
        },
        timestampMs,
        5500
      );
    }
  } else {
    state.symmetryFaultFrames = 0;
  }
  return undefined;
}

function recordRepAndCheckFatigue(
  state: StrengthMovementState,
  repDurationMs: number,
  peakAngle: number,
  readyThreshold: number
): boolean {
  const durations = [...(state.repDurationsMs ?? []), repDurationMs];
  const roms = [
    ...(state.repRomExcursions ?? []),
    Math.max(0, readyThreshold - peakAngle),
  ];
  state.repDurationsMs = durations;
  state.repRomExcursions = roms;

  if (durations.length < 4 || roms.length < 4) {
    return Boolean(state.fatigueDetected);
  }

  const earlyDur = (durations[0] + durations[1]) / 2;
  const lateDur = (durations[durations.length - 2] + durations[durations.length - 1]) / 2;
  const earlyRom = (roms[0] + roms[1]) / 2;
  const lateRom = (roms[roms.length - 2] + roms[roms.length - 1]) / 2;

  const tempoSlowed = earlyDur > 0 && lateDur >= earlyDur * 1.35;
  const romDropped = earlyRom > 10 && lateRom <= earlyRom * 0.78;

  if (tempoSlowed || romDropped) {
    state.fatigueDetected = true;
  }
  return Boolean(state.fatigueDetected);
}

function evaluateMilestoneCountdown(
  state: StrengthMovementState,
  currentProgress: number,
  targetGoal: number | undefined,
  isStaticHold: boolean
): string | undefined {
  if (!targetGoal || targetGoal < 3 || currentProgress <= 0) {
    return undefined;
  }
  const announced = new Set(state.announcedMilestones ?? []);
  const mark = (key: string, text: string): string => {
    announced.add(key);
    state.announcedMilestones = Array.from(announced);
    return text;
  };

  const remaining = targetGoal - currentProgress;
  if (remaining <= 0 && !announced.has("done")) {
    return mark("done", "Hedef tamamlandı");
  }
  if (remaining === 1 && !announced.has("cd1")) {
    return mark("cd1", "1");
  }
  if (remaining === 2 && !announced.has("cd2")) {
    return mark("cd2", "2");
  }
  if (remaining === 3 && !announced.has("cd3")) {
    return mark("cd3", "3");
  }
  if (
    remaining === 5 &&
    ((isStaticHold && targetGoal >= 20) || (!isStaticHold && targetGoal >= 10)) &&
    !announced.has("last5")
  ) {
    return mark("last5", "Son 5");
  }
  const halfwayThreshold = Math.ceil(targetGoal / 2);
  if (
    currentProgress >= halfwayThreshold &&
    remaining > 3 &&
    ((isStaticHold && targetGoal >= 20) || (!isStaticHold && targetGoal >= 6)) &&
    !announced.has("halfway")
  ) {
    return mark("halfway", "Yarı yoldasın");
  }
  return undefined;
}

function smoothAngle(
  prev: number | null,
  raw: number,
  dtSeconds: number,
  tauSeconds: number,
  minAlpha = 0.45,
  maxAlpha = 0.8
): number {
  if (prev === null) return raw;
  const alpha =
    dtSeconds <= 0
      ? 0.55
      : Math.min(maxAlpha, Math.max(minAlpha, dtSeconds / (tauSeconds + dtSeconds)));
  return Math.round(prev + alpha * (raw - prev));
}

function areKeyJointsReliable(
  exerciseId: StrengthExerciseId,
  points: StrengthBodyPoints
): boolean {
  const torsoLength = Math.hypot(
    points.shoulder.x - points.hip.x,
    points.shoulder.y - points.hip.y
  );
  if (torsoLength < 0.04) return false;

  const required: PoseLandmark[] =
    exerciseId === "pushup"
      ? [points.shoulder, points.elbow, points.wrist, points.hip]
      : exerciseId === "situp"
      ? [points.shoulder, points.hip, points.knee]
      : [points.shoulder, points.hip];

  if (!required.every((pt) => (pt.visibility ?? 1) >= 0.35)) {
    return false;
  }

  if (exerciseId === "plank") {
    const ankleVisible = (points.ankle.visibility ?? 1) >= 0.3;
    const kneeVisible = (points.knee.visibility ?? 1) >= 0.3;
    return ankleVisible || kneeVisible;
  }

  return true;
}

function getPlankEndpoint(points: StrengthBodyPoints): PoseLandmark {
  const ankleVisible = (points.ankle.visibility ?? 1) >= 0.3;
  return ankleVisible ? points.ankle : points.knee;
}

function isUprightStandingPosture(
  exerciseId: StrengthExerciseId,
  points: StrengthBodyPoints,
  kneeAngle: number
): boolean {
  const { shoulder, hip, ankle } = points;
  const endpoint = exerciseId === "plank" ? getPlankEndpoint(points) : ankle;
  const endpointVisible = (endpoint.visibility ?? 1) >= 0.3;
  if (!endpointVisible) return false;

  const verticalOrder = shoulder.y < hip.y && hip.y < endpoint.y;
  if (!verticalOrder) return false;

  const verticalSpan = endpoint.y - shoulder.y;
  const horizontalSpan = Math.abs(endpoint.x - shoulder.x);

  if (verticalSpan <= 0.35 || verticalSpan <= horizontalSpan * 2.1) {
    return false;
  }

  if (exerciseId === "situp") {
    return kneeAngle > 145;
  }

  if (exerciseId === "plank") {
    const torsoVerticalGap = hip.y - shoulder.y;
    // Ayakta dik duruşta kalça dirsek ve omuzun belirgin şekilde altındadır; çapraz önkol plankta dirsek kalçaya yakın destek seviyesindedir
    return torsoVerticalGap > 0.2 && hip.y > points.elbow.y + 0.08;
  }

  return true;
}

function emitThrottledCue(
  state: StrengthMovementState,
  kind: string,
  cue: StrengthCue,
  nowMs: number,
  minIntervalMs = 2600
): StrengthCue | undefined {
  if (state.lastCueAtMs !== null) {
    if (
      state.lastCueKind === kind &&
      nowMs - state.lastCueAtMs < minIntervalMs
    ) {
      return undefined;
    }
    if (
      nowMs - state.lastCueAtMs < 1400 &&
      kind !== "rep_complete" &&
      kind !== "rep_incomplete" &&
      kind !== "plank_recovered"
    ) {
      return undefined;
    }
  }
  state.lastCueAtMs = nowMs;
  state.lastCueKind = kind;
  return cue;
}

function buildMetricsAndScore(
  exerciseId: StrengthExerciseId,
  computedAngles: Record<string, number>
): { metrics: JointMetricReading[]; instantScore: number } {
  const def = EXERCISES[exerciseId];
  const xai = evaluateWithXai({
    exerciseId,
    metricDefs: def.metrics,
    computedAngles,
  });
  return { metrics: xai.metrics, instantScore: xai.score };
}

function mapStageToPhase(stage: StrengthStage): "idle" | "loaded" | "peak" {
  if (stage === "idle") return "idle";
  if (stage === "peak" || stage === "concentric" || stage === "hold_active") {
    return "peak";
  }
  return "loaded";
}

function evaluateDynamicStrength(
  profile: DynamicStrengthProfile,
  input: StrengthEvaluationInput,
  state: StrengthMovementState
): StrengthEvaluationResult {
  const { exerciseId, angles, points, timestampMs, dtSeconds } = input;

  const rawPrimary =
    profile.primaryMetricId === "elbow"
      ? angles.elbowAngle
      : angles.torsoHipKneeAngle;
  const rawPosture =
    profile.postureMetricId === "torso"
      ? angles.torsoHipAnkleAngle
      : angles.kneeAngle;
  const rawAux = angles.shoulderAngle;

  const primary = smoothAngle(
    state.smoothedPrimary,
    rawPrimary,
    dtSeconds,
    profile.smoothingTauSec
  );
  const posture = smoothAngle(
    state.smoothedPosture,
    rawPosture,
    dtSeconds,
    profile.smoothingTauSec
  );
  const aux = smoothAngle(
    state.smoothedAux,
    rawAux,
    dtSeconds,
    profile.smoothingTauSec
  );

  state.smoothedPrimary = primary;
  state.smoothedPosture = posture;
  state.smoothedAux = aux;

  const computedAngles: Record<string, number> = {
    [profile.primaryMetricId]: primary,
    [profile.postureMetricId]: posture,
    [profile.auxMetricId]: aux,
  };

  let repIncremented = false;
  let incompleteRepDetected = false;
  let cue: StrengthCue | undefined;

  if (!areKeyJointsReliable(exerciseId, points)) {
    const { metrics, instantScore } = buildMetricsAndScore(exerciseId, computedAngles);
    return {
      nextState: state,
      mappedPhase: mapStageToPhase(state.stage),
      holdValidSeconds: input.holdValidSeconds,
      repIncremented: false,
      incompleteRepDetected: false,
      computedAngles,
      metrics,
      instantScore,
    };
  }

  if (isUprightStandingPosture(exerciseId, points, angles.kneeAngle)) {
    state.stage = "idle";
    state.stageConfirmFrames = 0;
    state.faultConfirmFrames = 0;
    state.repStartMs = null;
    state.peakAngle = null;
    state.reachedTargetDepth = false;
    state.formFaultTriggeredDuringRep = false;

    const postureMsg =
      exerciseId === "pushup"
        ? "Şınav için yere paralel pozisyon alıp yan profilden görün."
        : "Mekik için mata uzanıp dizlerini bükerek yan profil ver.";
    cue = emitThrottledCue(
      state,
      "posture_upright",
      { message: postureMsg, severity: "info" },
      timestampMs
    );

    const { metrics, instantScore } = buildMetricsAndScore(exerciseId, computedAngles);
    return {
      nextState: state,
      mappedPhase: "idle",
      holdValidSeconds: input.holdValidSeconds,
      repIncremented: false,
      incompleteRepDetected: false,
      computedAngles,
      metrics,
      instantScore,
      cue,
    };
  }

  const isPostureFaultNow =
    posture < profile.postureMinAngle || posture > profile.postureMaxAngle;

  if (state.stage === "idle") {
    if (primary < profile.descentEnterThreshold) {
      if (state.stageConfirmFrames === 0) {
        state.repStartMs = timestampMs;
      }
      state.stageConfirmFrames += 1;
      if (
        state.stageConfirmFrames >= 2 ||
        primary <= profile.descentEnterThreshold - 6
      ) {
        state.stage = "eccentric";
        state.stageConfirmFrames = 0;
        state.faultConfirmFrames = 0;
        state.repStartMs = state.repStartMs ?? timestampMs;
        state.peakAngle = primary;
        state.minPostureDuringRep = posture;
        state.reachedTargetDepth = primary <= profile.targetDepthMax;
        state.formFaultTriggeredDuringRep = false;
        if (state.reachedTargetDepth) {
          state.stage = "peak";
        }
      }
    } else {
      state.stageConfirmFrames = 0;
      state.repStartMs = null;
      if (isPostureFaultNow) {
        state.faultConfirmFrames += 1;
        if (state.faultConfirmFrames >= 4) {
          const msg =
            exerciseId === "pushup"
              ? "Kalçanı ve belini düşürme, omuz-kalça-ayak bileğini düz tut."
              : `Diz açısını ${profile.postureMinAngle}° ile ${profile.postureMaxAngle}° arasında sabit tut.`;
          cue = emitThrottledCue(
            state,
            "idle_posture_warn",
            {
              message: msg,
              severity: exerciseId === "pushup" ? "warning" : "info",
            },
            timestampMs
          );
        }
      } else {
        state.faultConfirmFrames = 0;
      }
    }
  } else {
    state.peakAngle =
      state.peakAngle === null ? primary : Math.min(state.peakAngle, primary);
    state.minPostureDuringRep = Math.min(state.minPostureDuringRep, posture);

    if (isPostureFaultNow) {
      state.faultConfirmFrames += 1;
      if (
        (exerciseId === "pushup" && state.faultConfirmFrames >= 3) ||
        (exerciseId === "situp" && state.faultConfirmFrames >= 4)
      ) {
        state.formFaultTriggeredDuringRep = true;
        const msg =
          exerciseId === "pushup"
            ? "Kalçanı ve belini düşürme, omuz-kalça-ayak bileğini düz tut."
            : `Diz açısını ${profile.postureMinAngle}° ile ${profile.postureMaxAngle}° arasında sabit tut.`;
        cue = emitThrottledCue(
          state,
          "active_posture_warn",
          {
            message: msg,
            severity: exerciseId === "pushup" ? "warning" : "info",
          },
          timestampMs
        );
      }
    } else {
      state.faultConfirmFrames = 0;
    }

    const symCue =
      exerciseId === "pushup"
        ? checkShoulderSymmetryWithAngleLock(state, points, timestampMs)
        : undefined;
    if (!cue && symCue) {
      cue = symCue;
    }

    if (primary <= profile.targetDepthMax) {
      state.stageConfirmFrames += 1;
      if (
        state.stageConfirmFrames >= 2 ||
        primary <= profile.targetDepthMax - 4
      ) {
        state.reachedTargetDepth = true;
        state.stage = "peak";
      }
    } else if (
      state.stage === "peak" &&
      state.peakAngle !== null &&
      primary > state.peakAngle + 8
    ) {
      state.stage = "concentric";
      state.stageConfirmFrames = 0;
    } else if (primary < profile.readyThreshold) {
      state.stageConfirmFrames = 0;
    }

    if (primary >= profile.readyThreshold) {
      state.stageConfirmFrames += 1;
      if (
        state.stageConfirmFrames >= 2 ||
        primary >= profile.readyThreshold + 4
      ) {
        const repDurationMs =
          state.repStartMs !== null ? timestampMs - state.repStartMs : 0;
        const cooldownOk =
          state.lastRepCompletedMs === null ||
          timestampMs - state.lastRepCompletedMs >=
            profile.minCooldownBetweenRepsMs;
        const peak = state.peakAngle ?? primary;
        const reachedDepth = state.reachedTargetDepth;
        const hadFormFault = state.formFaultTriggeredDuringRep;

        state.stage = "idle";
        state.stageConfirmFrames = 0;
        state.faultConfirmFrames = 0;
        state.repStartMs = null;
        state.peakAngle = null;
        state.reachedTargetDepth = false;
        state.formFaultTriggeredDuringRep = false;

        if (repDurationMs >= profile.minRepDurationMs && cooldownOk) {
          if (reachedDepth) {
            repIncremented = true;
            state.completedRepCount += 1;
            state.lastRepCompletedMs = timestampMs;
            const prevFatigue = Boolean(state.fatigueDetected);
            const nowFatigued = recordRepAndCheckFatigue(
              state,
              repDurationMs,
              peak,
              profile.readyThreshold
            );

            if (exerciseId === "pushup") {
              cue = emitThrottledCue(
                state,
                "rep_complete",
                !prevFatigue && nowFatigued
                  ? {
                      message: `Şınav sayıldı (${peak}°); mekanik yorgunluk algılandı, formu koru.`,
                      severity: "warning",
                    }
                  : hadFormFault
                  ? {
                      message: `Şınav sayıldı (${peak}°); bel hattını biraz daha sıkı tut.`,
                      severity: "warning",
                    }
                  : {
                      message: `Tam şınav tekrarı sayıldı (${peak}°). Gövde hizası dengeli.`,
                      severity: "success",
                    },
                timestampMs,
                0
              );
            } else {
              cue = emitThrottledCue(
                state,
                "rep_complete",
                hadFormFault
                  ? {
                      message: `Mekik sayıldı (${peak}°); diz açısını 75°–110° arasında sabit tut.`,
                      severity: "warning",
                    }
                  : {
                      message: `Tam mekik tekrarı sayıldı (${peak}°). Kalkış ve iniş kontrollü.`,
                      severity: "success",
                    },
                timestampMs,
                0
              );
            }
          } else if (peak <= profile.incompleteMinExcursion) {
            incompleteRepDetected = true;
            state.incompleteRepCount += 1;
            state.lastRepCompletedMs = timestampMs;

            const incompleteMsg =
              exerciseId === "pushup"
                ? `Eksik şınav tekrarı (${peak}°): Dirseği 95° altına indirerek tam tekrar yap.`
                : `Eksik mekik tekrarı (${peak}°): Gövdeyi 65° altına kadar kaldır.`;
            cue = emitThrottledCue(
              state,
              "rep_incomplete",
              { message: incompleteMsg, severity: "warning" },
              timestampMs,
              0
            );
          }
        }
      }
    }
  }

  const { metrics, instantScore } = buildMetricsAndScore(exerciseId, computedAngles);
  return {
    nextState: state,
    mappedPhase: mapStageToPhase(state.stage),
    holdValidSeconds: input.holdValidSeconds,
    repIncremented,
    incompleteRepDetected,
    computedAngles,
    metrics,
    instantScore,
    cue,
  };
}

function evaluateSitupStrength(
  profile: DynamicStrengthProfile,
  input: StrengthEvaluationInput,
  state: StrengthMovementState
): StrengthEvaluationResult {
  const { angles, points, timestampMs, dtSeconds } = input;

  const primary = smoothAngle(
    state.smoothedPrimary,
    angles.torsoHipKneeAngle,
    dtSeconds,
    profile.smoothingTauSec
  );
  const posture = smoothAngle(
    state.smoothedPosture,
    angles.kneeAngle,
    dtSeconds,
    profile.smoothingTauSec
  );
  const aux = smoothAngle(
    state.smoothedAux,
    angles.shoulderAngle,
    dtSeconds,
    profile.smoothingTauSec
  );

  state.smoothedPrimary = primary;
  state.smoothedPosture = posture;
  state.smoothedAux = aux;

  const computedAngles: Record<string, number> = {
    torso: primary,
    knee: posture,
    shoulder: aux,
  };

  let repIncremented = false;
  let incompleteRepDetected = false;
  let cue: StrengthCue | undefined;

  if (!areKeyJointsReliable("situp", points)) {
    const { metrics, instantScore } = buildMetricsAndScore("situp", computedAngles);
    return {
      nextState: state,
      mappedPhase: mapStageToPhase(state.stage),
      holdValidSeconds: input.holdValidSeconds,
      repIncremented: false,
      incompleteRepDetected: false,
      computedAngles,
      metrics,
      instantScore,
    };
  }

  if (isUprightStandingPosture("situp", points, angles.kneeAngle)) {
    state.stage = "idle";
    state.stageConfirmFrames = 0;
    state.faultConfirmFrames = 0;
    state.repStartMs = null;
    state.peakAngle = null;
    state.reachedTargetDepth = false;
    state.formFaultTriggeredDuringRep = false;
    state.baselineAngle = null;

    cue = emitThrottledCue(
      state,
      "posture_upright",
      {
        message: "Mekik için mata uzanıp dizlerini bükerek yan profil ver.",
        severity: "info",
      },
      timestampMs
    );

    const { metrics, instantScore } = buildMetricsAndScore("situp", computedAngles);
    return {
      nextState: state,
      mappedPhase: "idle",
      holdValidSeconds: input.holdValidSeconds,
      repIncremented: false,
      incompleteRepDetected: false,
      computedAngles,
      metrics,
      instantScore,
      cue,
    };
  }

  const isKneeFaultNow =
    (points.ankle.visibility ?? 1) >= 0.3 &&
    (posture < profile.postureMinAngle || posture > profile.postureMaxAngle);

  const torsoSpan = Math.hypot(
    points.shoulder.x - points.hip.x,
    points.shoulder.y - points.hip.y
  );
  const neckPoint = points.nose;
  const isWristNearHeadAndTight =
    Boolean(neckPoint) &&
    (neckPoint?.visibility ?? 0) >= 0.35 &&
    (points.wrist.visibility ?? 0) >= 0.35 &&
    torsoSpan > 0.04 &&
    Math.hypot(points.wrist.x - neckPoint!.x, points.wrist.y - neckPoint!.y) <=
      torsoSpan * BIOMECHANICS_THRESHOLDS.situp.neckPullWristNoseRatioMax &&
    angles.elbowAngle <= BIOMECHANICS_THRESHOLDS.situp.neckPullElbowMax;

  if (state.stage !== "idle" && isWristNearHeadAndTight) {
    state.neckPullFrames = (state.neckPullFrames ?? 0) + 1;
  } else {
    state.neckPullFrames = 0;
  }
  const isNeckPullFaultNow = (state.neckPullFrames ?? 0) >= 3;

  // Sırtüstü yatış baz açısını dinamik öğren (dizler yakın tutulduğunda 94°-108° arasında da çalışabilmesi için)
  const currentBaseline = state.baselineAngle ?? primary;
  if (state.stage === "idle" && primary >= 92) {
    state.baselineAngle = Math.max(currentBaseline, primary);
  }
  const learnedBaseline = state.baselineAngle ?? 112;
  const effectiveReady =
    learnedBaseline >= 92 && learnedBaseline < profile.readyThreshold + 4
      ? Math.max(90, Math.min(profile.readyThreshold, learnedBaseline - 5))
      : profile.readyThreshold;
  const effectiveEnter = Math.min(
    profile.descentEnterThreshold,
    effectiveReady - 6
  );

  if (state.stage === "idle") {
    if (primary < effectiveEnter) {
      if (state.stageConfirmFrames === 0) {
        state.repStartMs = timestampMs;
      }
      state.stageConfirmFrames += 1;
      if (state.stageConfirmFrames >= 2 || primary <= effectiveEnter - 6) {
        state.stage = "eccentric";
        state.stageConfirmFrames = 0;
        state.faultConfirmFrames = 0;
        state.repStartMs = state.repStartMs ?? timestampMs;
        state.peakAngle = primary;
        state.minPostureDuringRep = posture;
        const hitTop =
          primary <= profile.targetDepthMax ||
          (learnedBaseline < 102 &&
            primary <= 76 &&
            learnedBaseline - primary >= 24);
        state.reachedTargetDepth = hitTop;
        state.formFaultTriggeredDuringRep = false;
        if (hitTop) {
          state.stage = "peak";
        }
      }
    } else {
      state.stageConfirmFrames = 0;
      state.repStartMs = null;
      if (isKneeFaultNow) {
        state.faultConfirmFrames += 1;
        if (state.faultConfirmFrames >= 4) {
          cue = emitThrottledCue(
            state,
            "idle_posture_warn",
            {
              message: `Diz açısını ${profile.postureMinAngle}° ile ${profile.postureMaxAngle}° arasında sabit tut.`,
              severity: "info",
            },
            timestampMs
          );
        }
      } else {
        state.faultConfirmFrames = 0;
      }
    }
  } else {
    state.peakAngle =
      state.peakAngle === null ? primary : Math.min(state.peakAngle, primary);
    state.minPostureDuringRep = Math.min(state.minPostureDuringRep, posture);

    if (isNeckPullFaultNow) {
      state.formFaultTriggeredDuringRep = true;
      cue = emitThrottledCue(
        state,
        "situp_neck_pull",
        {
          message:
            "Boyundan çekme algılandı: Ellerini şakaklarına hafif koy veya göğsünde çaprazla.",
          severity: "warning",
        },
        timestampMs,
        3600
      );
    } else if (isKneeFaultNow) {
      state.faultConfirmFrames += 1;
      if (state.faultConfirmFrames >= 4) {
        state.formFaultTriggeredDuringRep = true;
        cue = emitThrottledCue(
          state,
          "active_posture_warn",
          {
            message: `Diz açısını ${profile.postureMinAngle}° ile ${profile.postureMaxAngle}° arasında sabit tut.`,
            severity: "info",
          },
          timestampMs
        );
      }
    } else {
      state.faultConfirmFrames = 0;
    }

    const hitTargetTop =
      primary <= profile.targetDepthMax ||
      (learnedBaseline < 102 &&
        primary <= 76 &&
        learnedBaseline - primary >= 24);

    if (hitTargetTop) {
      state.stageConfirmFrames += 1;
      if (
        state.stageConfirmFrames >= 2 ||
        primary <= profile.targetDepthMax - 4
      ) {
        state.reachedTargetDepth = true;
        state.stage = "peak";
      }
    } else if (
      state.stage === "peak" &&
      state.peakAngle !== null &&
      primary > state.peakAngle + 8
    ) {
      state.stage = "concentric";
      state.stageConfirmFrames = 0;
    } else if (primary < effectiveReady) {
      state.stageConfirmFrames = 0;
    }

    if (primary >= effectiveReady) {
      state.stageConfirmFrames += 1;
      if (state.stageConfirmFrames >= 2 || primary >= effectiveReady + 4) {
        const repDurationMs =
          state.repStartMs !== null ? timestampMs - state.repStartMs : 0;
        const cooldownOk =
          state.lastRepCompletedMs === null ||
          timestampMs - state.lastRepCompletedMs >=
            profile.minCooldownBetweenRepsMs;
        const peak = state.peakAngle ?? primary;
        const reachedDepth = state.reachedTargetDepth;
        const hadFormFault = state.formFaultTriggeredDuringRep;

        state.stage = "idle";
        state.stageConfirmFrames = 0;
        state.faultConfirmFrames = 0;
        state.repStartMs = null;
        state.peakAngle = null;
        state.reachedTargetDepth = false;
        state.formFaultTriggeredDuringRep = false;

        if (repDurationMs >= profile.minRepDurationMs && cooldownOk) {
          if (reachedDepth) {
            repIncremented = true;
            state.completedRepCount += 1;
            state.lastRepCompletedMs = timestampMs;
            const prevFatigue = Boolean(state.fatigueDetected);
            const nowFatigued = recordRepAndCheckFatigue(
              state,
              repDurationMs,
              peak,
              effectiveReady
            );
            cue = emitThrottledCue(
              state,
              "rep_complete",
              !prevFatigue && nowFatigued
                ? {
                    message: `Mekik sayıldı (${peak}°); mekanik yorgunluk algılandı, tempoyu koru.`,
                    severity: "warning",
                  }
                : hadFormFault
                ? {
                    message: `Mekik sayıldı (${peak}°); boyun ve diz hizanı (${profile.postureMinAngle}°–${profile.postureMaxAngle}°) koru.`,
                    severity: "warning",
                  }
                : {
                    message: `Tam mekik tekrarı sayıldı (${peak}°). Kalkış ve iniş kontrollü.`,
                    severity: "success",
                  },
              timestampMs,
              0
            );
          } else if (peak <= profile.incompleteMinExcursion) {
            incompleteRepDetected = true;
            state.incompleteRepCount += 1;
            state.lastRepCompletedMs = timestampMs;
            cue = emitThrottledCue(
              state,
              "rep_incomplete",
              {
                message: `Eksik mekik tekrarı (${peak}°): Gövdeyi 72° altına kadar kaldır.`,
                severity: "warning",
              },
              timestampMs,
              0
            );
          }
        }
      }
    }
  }

  const { metrics, instantScore } = buildMetricsAndScore("situp", computedAngles);
  return {
    nextState: state,
    mappedPhase: mapStageToPhase(state.stage),
    holdValidSeconds: input.holdValidSeconds,
    repIncremented,
    incompleteRepDetected,
    computedAngles,
    metrics,
    instantScore,
    cue,
  };
}

function evaluateHoldStrength(
  profile: HoldStrengthProfile,
  input: StrengthEvaluationInput,
  state: StrengthMovementState
): StrengthEvaluationResult {
  const { exerciseId, angles, points, timestampMs, dtSeconds } = input;

  const torso = smoothAngle(
    state.smoothedPrimary,
    angles.torsoHipAnkleAngle,
    dtSeconds,
    profile.smoothingTauSec,
    0.22,
    0.6
  );
  const elbow = smoothAngle(
    state.smoothedPosture,
    angles.elbowAngle,
    dtSeconds,
    profile.smoothingTauSec,
    0.22,
    0.6
  );
  const aux = smoothAngle(
    state.smoothedAux,
    angles.shoulderAngle,
    dtSeconds,
    profile.smoothingTauSec,
    0.22,
    0.6
  );

  state.smoothedPrimary = torso;
  state.smoothedPosture = elbow;
  state.smoothedAux = aux;

  const computedAngles: Record<string, number> = {
    torso,
    elbow,
    shoulder: aux,
  };

  let holdValidSeconds = input.holdValidSeconds;
  let cue: StrengthCue | undefined;

  if (!areKeyJointsReliable(exerciseId, points)) {
    const { metrics, instantScore } = buildMetricsAndScore(exerciseId, computedAngles);
    return {
      nextState: state,
      mappedPhase: mapStageToPhase(state.stage),
      holdValidSeconds,
      repIncremented: false,
      incompleteRepDetected: false,
      computedAngles,
      metrics,
      instantScore,
    };
  }

  if (isUprightStandingPosture(exerciseId, points, angles.kneeAngle)) {
    state.stage = "idle";
    state.stageConfirmFrames = 0;
    state.holdGraceElapsedMs = 0;
    cue = emitThrottledCue(
      state,
      "plank_upright",
      {
        message: "Plank için yere paralel pozisyon alıp yan profilden görün.",
        severity: "info",
      },
      timestampMs
    );
    const { metrics, instantScore } = buildMetricsAndScore(exerciseId, computedAngles);
    return {
      nextState: state,
      mappedPhase: "idle",
      holdValidSeconds,
      repIncremented: false,
      incompleteRepDetected: false,
      computedAngles,
      metrics,
      instantScore,
      cue,
    };
  }

  const inAlignment =
    torso >= profile.validMinAngle && torso <= profile.validMaxAngle;

  if (inAlignment) {
    state.holdGraceElapsedMs = 0;
    if (state.stage === "idle" || state.stage === "hold_aligning" || state.stage === "hold_fault") {
      state.stage = "hold_aligning";
      state.stageConfirmFrames += 1;
      if (state.stageConfirmFrames >= 2) {
        state.stage = "hold_active";
        state.stageConfirmFrames = 0;
        holdValidSeconds += dtSeconds;
        if (state.formFaultTriggeredDuringRep) {
          state.formFaultTriggeredDuringRep = false;
          cue = emitThrottledCue(
            state,
            "plank_recovered",
            {
              message: "Plank hizası düzeltildi, süre sayılıyor.",
              severity: "success",
            },
            timestampMs
          );
        }
      }
    } else {
      state.stage = "hold_active";
      holdValidSeconds += dtSeconds;
    }

    const plankSymCue = checkShoulderSymmetryWithAngleLock(
      state,
      points,
      timestampMs
    );
    if (!cue && plankSymCue) {
      cue = plankSymCue;
    }
  } else {
    state.stageConfirmFrames = 0;
    if (state.stage === "hold_active") {
      state.holdGraceElapsedMs += dtSeconds * 1000;
    }

    if (
      state.stage !== "hold_active" ||
      state.holdGraceElapsedMs >= profile.graceMs
    ) {
      state.stage = "hold_fault";
      state.formFaultTriggeredDuringRep = true;
      const endpoint = getPlankEndpoint(points);
      const midLineY = (points.shoulder.y + endpoint.y) / 2;
      const bodySpan = Math.hypot(
        points.shoulder.x - endpoint.x,
        points.shoulder.y - endpoint.y
      );
      const tol = Math.max(0.02, bodySpan * 0.035);

      if (points.hip.y > midLineY + tol) {
        cue = emitThrottledCue(
          state,
          "plank_sag",
          {
            message: "Kalçan düştü, karın kaslarını sıkıp gövdeyi kaldır.",
            severity: "warning",
          },
          timestampMs
        );
      } else if (points.hip.y < midLineY - tol) {
        cue = emitThrottledCue(
          state,
          "plank_pike",
          {
            message: "Kalçan çok yükseldi, gövde hattını yere paralel indir.",
            severity: "warning",
          },
          timestampMs
        );
      } else {
        cue = emitThrottledCue(
          state,
          "plank_align",
          {
            message: "Omuz, kalça ve bacak hizasını düz tut.",
            severity: "warning",
          },
          timestampMs
        );
      }
    }
  }

  const { metrics, instantScore } = buildMetricsAndScore(exerciseId, computedAngles);
  return {
    nextState: state,
    mappedPhase: mapStageToPhase(state.stage),
    holdValidSeconds,
    repIncremented: false,
    incompleteRepDetected: false,
    computedAngles,
    metrics,
    instantScore,
    cue,
  };
}

/**
 * Şınav, Mekik ve Plank egzersizleri için ortak hareket algılama,
 * duruş doğrulama ve tam/eksik tekrar ayrım motoru.
 */
export function evaluateStrengthMovement(
  input: StrengthEvaluationInput
): StrengthEvaluationResult {
  const profile = STRENGTH_PROFILES[input.exerciseId];
  const baseState =
    input.prevState && input.prevState.exerciseId === input.exerciseId
      ? { ...input.prevState }
      : createInitialStrengthState(input.exerciseId);

  const res =
    input.exerciseId === "situp" && profile.kind === "dynamic"
      ? evaluateSitupStrength(profile, input, baseState)
      : profile.kind === "dynamic"
      ? evaluateDynamicStrength(profile, input, baseState)
      : evaluateHoldStrength(profile, input, baseState);

  const calibrated = resolveCalibratedMetricConfigs(
    input.exerciseId,
    input.calibrationProfile
  );
  const referenceStats = toXaiReferenceStats(input.calibrationProfile);

  const xai = evaluateWithXai({
    exerciseId: input.exerciseId,
    metricDefs: calibrated.metrics,
    computedAngles: res.computedAngles,
    referenceStats,
    sampleCount: input.calibrationProfile?.sampleCount ?? 0,
  });

  const spokenMilestone =
    res.repIncremented || profile.kind === "hold"
      ? evaluateMilestoneCountdown(
          res.nextState,
          profile.kind === "hold"
            ? Math.floor(res.holdValidSeconds)
            : res.nextState.completedRepCount,
          input.targetGoal,
          profile.kind === "hold"
        )
      : undefined;

  return {
    ...res,
    xai,
    fatigueDetected: Boolean(res.nextState.fatigueDetected),
    spokenMilestone,
    instantScore: xai.score,
    metrics: xai.metrics,
  };
}
