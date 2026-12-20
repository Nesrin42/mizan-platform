import { MEDIAPIPE_POSE_CONNECTIONS } from "@/services/poseLandmarkerService";
import { BIOMECHANICS_THRESHOLDS } from "./biomechanicsThresholds";
import {
  resolveCalibratedMetricConfigs,
  toXaiReferenceStats,
} from "./calibration";
import { EXERCISES } from "./exercises";
import { OneEuroFilter, calculateAngle3D } from "./filters";
import {
  evaluateStrengthMovement,
  isStrengthExerciseId,
  type StrengthMovementState,
} from "./strengthMovementEngine";
import { evaluateWithXai, type XaiEvaluationOutput } from "./xaiScore";
import type {
  CalibrationProfileRecord,
  ExerciseId,
  JointMetricReading,
  PoseLandmark,
  ShotOutcome,
  ThemeMode,
} from "./types";

export { calculateAngle3D, OneEuroFilter, butterworthFiltFilt, segmentActiveWindow } from "./filters";
export { evaluateWithXai, type XaiEvaluationOutput, type XaiMetricContribution } from "./xaiScore";
export {
  assessCameraAngleQuality,
  computeTorsoTiltFromVerticalDeg,
  evaluateBranchValidationGate,
  type BranchGateDecision,
  type BranchValidationSample,
  type CameraAngleGuide,
  type CameraAngleStatus,
} from "./biomechanicsGuards";

export const POSE_INDEX = {
  NOSE: 0,
  LEFT_EAR: 7,
  RIGHT_EAR: 8,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
} as const;

export interface PoseStateContext {
  phase: "idle" | "loaded" | "peak";
  holdValidSeconds: number;
  lastTimestampMs: number | null;
  prevShoulderY: number | null;
  activeSide: "left" | "right";
  strength?: StrengthMovementState;
  lastRepCompletedMs?: number | null;
  stageEnterMs?: number | null;
  peakElbowAngle?: number | null;
  shoulderWarnFrames?: number;
  supportWarnFrames?: number;
  faultInRep?: boolean;
  angleFilters?: Record<string, OneEuroFilter>;
  coordinateFilters?: Record<string, OneEuroFilter>;
}

export function createInitialPoseContext(): PoseStateContext {
  return {
    phase: "idle",
    holdValidSeconds: 0,
    lastTimestampMs: null,
    prevShoulderY: null,
    activeSide: "right",
    strength: undefined,
    lastRepCompletedMs: null,
    stageEnterMs: null,
    peakElbowAngle: null,
    shoulderWarnFrames: 0,
    supportWarnFrames: 0,
    faultInRep: false,
    angleFilters: {},
    coordinateFilters: {},
  };
}

/**
 * Üç eklem noktası (A - B - C) arasındaki açıyı B tepe noktası olacak şekilde derece cinsinden hesaplar.
 */
export function calculateAngle(
  a: PoseLandmark,
  b: PoseLandmark,
  c: PoseLandmark
): number {
  const abX = a.x - b.x;
  const abY = a.y - b.y;
  const cbX = c.x - b.x;
  const cbY = c.y - b.y;

  const dot = abX * cbX + abY * cbY;
  const magAB = Math.hypot(abX, abY);
  const magCB = Math.hypot(cbX, cbY);

  if (magAB === 0 || magCB === 0) return 0;

  const cosine = Math.min(1, Math.max(-1, dot / (magAB * magCB)));
  return Math.round((Math.acos(cosine) * 180) / Math.PI);
}

interface DominantSideJoints {
  side: "left" | "right";
  shoulder: PoseLandmark;
  elbow: PoseLandmark;
  wrist: PoseLandmark;
  hip: PoseLandmark;
  knee: PoseLandmark;
  ankle: PoseLandmark;
  nose: PoseLandmark;
  avgVisibility: number;
}

/**
 * 33 MediaPipe noktasından görünürlük (visibility) skoru daha yüksek olan tarafı (sağ/sol) seçer.
 */
export function selectDominantSide(
  landmarks: PoseLandmark[]
): DominantSideJoints | null {
  if (landmarks.length < 29) return null;

  const leftIndices = [
    POSE_INDEX.LEFT_SHOULDER,
    POSE_INDEX.LEFT_ELBOW,
    POSE_INDEX.LEFT_WRIST,
    POSE_INDEX.LEFT_HIP,
    POSE_INDEX.LEFT_KNEE,
    POSE_INDEX.LEFT_ANKLE,
  ];
  const rightIndices = [
    POSE_INDEX.RIGHT_SHOULDER,
    POSE_INDEX.RIGHT_ELBOW,
    POSE_INDEX.RIGHT_WRIST,
    POSE_INDEX.RIGHT_HIP,
    POSE_INDEX.RIGHT_KNEE,
    POSE_INDEX.RIGHT_ANKLE,
  ];

  const leftScore = leftIndices.reduce(
    (sum, idx) => sum + (landmarks[idx]?.visibility ?? 0.5),
    0
  );
  const rightScore = rightIndices.reduce(
    (sum, idx) => sum + (landmarks[idx]?.visibility ?? 0.5),
    0
  );

  const side: "left" | "right" = leftScore > rightScore ? "left" : "right";
  const avgVisibility = Math.max(leftScore, rightScore) / 6;

  if (avgVisibility < 0.25) return null;

  return {
    side,
    shoulder:
      landmarks[
        side === "left" ? POSE_INDEX.LEFT_SHOULDER : POSE_INDEX.RIGHT_SHOULDER
      ],
    elbow:
      landmarks[
        side === "left" ? POSE_INDEX.LEFT_ELBOW : POSE_INDEX.RIGHT_ELBOW
      ],
    wrist:
      landmarks[
        side === "left" ? POSE_INDEX.LEFT_WRIST : POSE_INDEX.RIGHT_WRIST
      ],
    hip: landmarks[
      side === "left" ? POSE_INDEX.LEFT_HIP : POSE_INDEX.RIGHT_HIP
    ],
    knee: landmarks[
      side === "left" ? POSE_INDEX.LEFT_KNEE : POSE_INDEX.RIGHT_KNEE
    ],
    ankle:
      landmarks[
        side === "left" ? POSE_INDEX.LEFT_ANKLE : POSE_INDEX.RIGHT_ANKLE
      ],
    nose: landmarks[POSE_INDEX.NOSE],
    avgVisibility,
  };
}

/**
 * Mekik ve Plank için egzersize kritik eklem ağırlığına göre aktif tarafı seçer.
 */
function selectExerciseFocusedSide(
  landmarks: PoseLandmark[],
  exerciseId: "situp" | "plank"
): DominantSideJoints | null {
  if (landmarks.length < 29) return null;

  const scoreSide = (side: "left" | "right"): number => {
    const s =
      landmarks[
        side === "left" ? POSE_INDEX.LEFT_SHOULDER : POSE_INDEX.RIGHT_SHOULDER
      ]?.visibility ?? 0.5;
    const h =
      landmarks[side === "left" ? POSE_INDEX.LEFT_HIP : POSE_INDEX.RIGHT_HIP]
        ?.visibility ?? 0.5;
    const k =
      landmarks[side === "left" ? POSE_INDEX.LEFT_KNEE : POSE_INDEX.RIGHT_KNEE]
        ?.visibility ?? 0.5;
    const a =
      landmarks[
        side === "left" ? POSE_INDEX.LEFT_ANKLE : POSE_INDEX.RIGHT_ANKLE
      ]?.visibility ?? 0.5;

    if (exerciseId === "situp") {
      return (s + h + k) / 3;
    }
    return (s + h + Math.max(k, a)) / 3;
  };

  const leftScore = scoreSide("left");
  const rightScore = scoreSide("right");
  const side: "left" | "right" = leftScore > rightScore ? "left" : "right";
  const avgVisibility = Math.max(leftScore, rightScore);

  if (avgVisibility < 0.25) return null;

  return {
    side,
    shoulder:
      landmarks[
        side === "left" ? POSE_INDEX.LEFT_SHOULDER : POSE_INDEX.RIGHT_SHOULDER
      ],
    elbow:
      landmarks[
        side === "left" ? POSE_INDEX.LEFT_ELBOW : POSE_INDEX.RIGHT_ELBOW
      ],
    wrist:
      landmarks[
        side === "left" ? POSE_INDEX.LEFT_WRIST : POSE_INDEX.RIGHT_WRIST
      ],
    hip: landmarks[
      side === "left" ? POSE_INDEX.LEFT_HIP : POSE_INDEX.RIGHT_HIP
    ],
    knee: landmarks[
      side === "left" ? POSE_INDEX.LEFT_KNEE : POSE_INDEX.RIGHT_KNEE
    ],
    ankle:
      landmarks[
        side === "left" ? POSE_INDEX.LEFT_ANKLE : POSE_INDEX.RIGHT_ANKLE
      ],
    nose: landmarks[POSE_INDEX.NOSE],
    avgVisibility,
  };
}

export interface PoseEvaluationOutput {
  metrics: JointMetricReading[];
  nextContext: PoseStateContext;
  repIncremented: boolean;
  incompleteRepDetected?: boolean;
  instantScore: number;
  xai?: XaiEvaluationOutput;
  fatigueDetected?: boolean;
  spokenMilestone?: string;
  activeSide: "left" | "right";
  cue?: {
    message: string;
    severity: "info" | "success" | "warning";
  };
}

function getOrCreateAngleFilter(
  filters: Record<string, OneEuroFilter>,
  key: string
): OneEuroFilter {
  let f = filters[key];
  if (!f) {
    f = new OneEuroFilter({ minCutoff: 2.2, beta: 0.12, dCutoff: 1.0 });
    filters[key] = f;
  }
  return f;
}

const SHOOTING_COORDINATE_INDICES = [
  POSE_INDEX.NOSE,
  POSE_INDEX.LEFT_SHOULDER,
  POSE_INDEX.RIGHT_SHOULDER,
  POSE_INDEX.LEFT_ELBOW,
  POSE_INDEX.RIGHT_ELBOW,
  POSE_INDEX.LEFT_WRIST,
  POSE_INDEX.RIGHT_WRIST,
  POSE_INDEX.LEFT_HIP,
  POSE_INDEX.RIGHT_HIP,
  POSE_INDEX.LEFT_KNEE,
  POSE_INDEX.RIGHT_KNEE,
  POSE_INDEX.LEFT_ANKLE,
  POSE_INDEX.RIGHT_ANKLE,
] as const;

function isShootingExercise(exerciseId: ExerciseId): boolean {
  return (
    exerciseId === "basketball_ft" ||
    exerciseId === "tennis_serve" ||
    exerciseId === "dart_throw"
  );
}

function getOrCreateCoordinateFilter(
  filters: Record<string, OneEuroFilter>,
  key: string
): OneEuroFilter {
  let f = filters[key];
  if (!f) {
    f = new OneEuroFilter({ minCutoff: 2.0, beta: 0.14, dCutoff: 1.0 });
    filters[key] = f;
  }
  return f;
}

/**
 * Atış branşlarında eklem açılarına ve pozisyon eşiklerine girmeden önce
 * 2B / 3B eklem koordinatlarını 1€ (One Euro) adaptif filtresinden geçirir.
 */
function filterShootingLandmarks(
  rawLandmarks: PoseLandmark[],
  filters: Record<string, OneEuroFilter>,
  spaceKey: string,
  timestampMs: number
): PoseLandmark[] {
  const out = [...rawLandmarks];
  for (const idx of SHOOTING_COORDINATE_INDICES) {
    const lm = rawLandmarks[idx];
    if (!lm || (lm.visibility ?? 1) < 0.2) continue;

    const fx = getOrCreateCoordinateFilter(filters, `${spaceKey}:${idx}:x`).filter(
      lm.x,
      timestampMs
    );
    const fy = getOrCreateCoordinateFilter(filters, `${spaceKey}:${idx}:y`).filter(
      lm.y,
      timestampMs
    );
    const fz =
      typeof lm.z === "number"
        ? getOrCreateCoordinateFilter(filters, `${spaceKey}:${idx}:z`).filter(
            lm.z,
            timestampMs
          )
        : lm.z;

    out[idx] = {
      ...lm,
      x: fx,
      y: fy,
      z: fz,
    };
  }
  return out;
}

function buildBasketballReleaseCue(
  isMadeShot: boolean,
  issue:
    | "support_hand"
    | "shoulder_align"
    | "prep_balance"
    | "early_leg"
    | "incomplete_elbow",
  warningMessage: string
): PoseEvaluationOutput["cue"] {
  if (!isMadeShot) {
    return {
      message: warningMessage,
      severity: "warning",
    };
  }

  const constructiveByIssue: Record<typeof issue, string> = {
    support_hand:
      "İsabetli şut; bir sonraki atışta destek elini bırakış anında topun yanında sabit tutmaya çalış.",
    shoulder_align:
      "İsabetli şut; bir sonraki atışta omuz hizanı koruyup kolu yukarı biraz daha tam uzatabilirsin.",
    prep_balance:
      "İsabetli şut; bir sonraki atışta hazırlıkta omuz ve destek eli dengesini koruyarak istikrarı artır.",
    early_leg:
      "İsabetli şut; bir sonraki atışta bacak itişini kol uzanımıyla daha eşzamanlı tamamlayabilirsin.",
    incomplete_elbow:
      "İsabetli şut; bir sonraki atışta dirseği bırakış sonunda biraz daha tam uzatmak tutarlılığı artırır.",
  };

  return {
    message: constructiveByIssue[issue],
    severity: "info",
  };
}

function computeJointAnglePreferring3D(
  landmarks2D: PoseLandmark[],
  worldLandmarks3D: PoseLandmark[] | undefined,
  idxA: number,
  idxB: number,
  idxC: number
): number {
  if (worldLandmarks3D && worldLandmarks3D.length >= 29) {
    const wa = worldLandmarks3D[idxA];
    const wb = worldLandmarks3D[idxB];
    const wc = worldLandmarks3D[idxC];
    if (
      wa &&
      wb &&
      wc &&
      (wa.visibility ?? landmarks2D[idxA]?.visibility ?? 1) >= 0.35 &&
      (wb.visibility ?? landmarks2D[idxB]?.visibility ?? 1) >= 0.35 &&
      (wc.visibility ?? landmarks2D[idxC]?.visibility ?? 1) >= 0.35
    ) {
      return calculateAngle3D(wa, wb, wc);
    }
  }
  return calculateAngle(landmarks2D[idxA], landmarks2D[idxB], landmarks2D[idxC]);
}

/**
 * Gerçek kamera karesinden gelen 33 eklem noktasıyla (ve varsa 3B worldLandmarks ile)
 * seçili branşın durum makinesini çalıştırır.
 */
export function evaluatePoseFrame(
  exerciseId: ExerciseId,
  landmarks: PoseLandmark[],
  prevContext: PoseStateContext,
  timestampMs: number,
  worldLandmarks?: PoseLandmark[],
  targetGoal?: number,
  calibrationProfile?: CalibrationProfileRecord | null,
  shotOutcome?: ShotOutcome
): PoseEvaluationOutput {
  const def = EXERCISES[exerciseId];
  const coordFilters = { ...(prevContext.coordinateFilters ?? {}) };
  const shootingMode = isShootingExercise(exerciseId);

  const evalLandmarks =
    shootingMode && landmarks.length >= 29
      ? filterShootingLandmarks(
          landmarks,
          coordFilters,
          `${exerciseId}:2d`,
          timestampMs
        )
      : landmarks;

  const evalWorldLandmarks =
    shootingMode && worldLandmarks && worldLandmarks.length >= 29
      ? filterShootingLandmarks(
          worldLandmarks,
          coordFilters,
          `${exerciseId}:3d`,
          timestampMs
        )
      : worldLandmarks;

  const joints =
    exerciseId === "situp" || exerciseId === "plank"
      ? selectExerciseFocusedSide(evalLandmarks, exerciseId)
      : selectDominantSide(evalLandmarks);

  if (!joints) {
    return {
      metrics: def.metrics.map((m) => ({ ...m, angle: null, status: "idle" })),
      nextContext: {
        ...prevContext,
        lastTimestampMs: timestampMs,
        coordinateFilters: coordFilters,
      },
      repIncremented: false,
      instantScore: 0,
      activeSide: prevContext.activeSide,
    };
  }

  const { shoulder, elbow, wrist, hip, knee, ankle, nose, side } = joints;
  const sidePrefix = side === "left" ? "LEFT" : "RIGHT";
  const shoulderIdx =
    sidePrefix === "LEFT" ? POSE_INDEX.LEFT_SHOULDER : POSE_INDEX.RIGHT_SHOULDER;
  const elbowIdx =
    sidePrefix === "LEFT" ? POSE_INDEX.LEFT_ELBOW : POSE_INDEX.RIGHT_ELBOW;
  const wristIdx =
    sidePrefix === "LEFT" ? POSE_INDEX.LEFT_WRIST : POSE_INDEX.RIGHT_WRIST;
  const hipIdx =
    sidePrefix === "LEFT" ? POSE_INDEX.LEFT_HIP : POSE_INDEX.RIGHT_HIP;
  const kneeIdx =
    sidePrefix === "LEFT" ? POSE_INDEX.LEFT_KNEE : POSE_INDEX.RIGHT_KNEE;
  const ankleIdx =
    sidePrefix === "LEFT" ? POSE_INDEX.LEFT_ANKLE : POSE_INDEX.RIGHT_ANKLE;
  const plankEndIdx =
    exerciseId === "plank" &&
    (ankle.visibility ?? 1) < 0.3 &&
    (knee.visibility ?? 1) >= 0.3
      ? kneeIdx
      : ankleIdx;

  const filters = { ...(prevContext.angleFilters ?? {}) };

  const rawElbow = computeJointAnglePreferring3D(
    evalLandmarks,
    evalWorldLandmarks,
    shoulderIdx,
    elbowIdx,
    wristIdx
  );
  const rawShoulder = computeJointAnglePreferring3D(
    evalLandmarks,
    evalWorldLandmarks,
    hipIdx,
    shoulderIdx,
    elbowIdx
  );
  const rawKnee = computeJointAnglePreferring3D(
    evalLandmarks,
    evalWorldLandmarks,
    hipIdx,
    kneeIdx,
    ankleIdx
  );
  const rawTorsoHipKnee = computeJointAnglePreferring3D(
    evalLandmarks,
    evalWorldLandmarks,
    shoulderIdx,
    hipIdx,
    kneeIdx
  );
  const rawTorsoHipAnkle = computeJointAnglePreferring3D(
    evalLandmarks,
    evalWorldLandmarks,
    shoulderIdx,
    hipIdx,
    plankEndIdx
  );

  // Atış branşlarında koordinatlar zaten 1€ filtreden geçtiği için çift gecikmeyi önlemek üzere açılar doğrudan alınır
  const elbowAngle = shootingMode
    ? rawElbow
    : Math.round(
        getOrCreateAngleFilter(filters, `${exerciseId}:elbow`).filter(
          rawElbow,
          timestampMs
        )
      );
  const shoulderAngle = shootingMode
    ? rawShoulder
    : Math.round(
        getOrCreateAngleFilter(filters, `${exerciseId}:shoulder`).filter(
          rawShoulder,
          timestampMs
        )
      );
  const kneeAngle = shootingMode
    ? rawKnee
    : Math.round(
        getOrCreateAngleFilter(filters, `${exerciseId}:knee`).filter(
          rawKnee,
          timestampMs
        )
      );
  const torsoHipKneeAngle = shootingMode
    ? rawTorsoHipKnee
    : Math.round(
        getOrCreateAngleFilter(filters, `${exerciseId}:torsoHipKnee`).filter(
          rawTorsoHipKnee,
          timestampMs
        )
      );
  const torsoHipAnkleAngle = shootingMode
    ? rawTorsoHipAnkle
    : Math.round(
        getOrCreateAngleFilter(filters, `${exerciseId}:torsoHipAnkle`).filter(
          rawTorsoHipAnkle,
          timestampMs
        )
      );

  const computedAngles: Record<string, number> = {};
  let nextPhase = prevContext.phase;
  const holdValidSeconds = prevContext.holdValidSeconds;
  let prevShoulderY = prevContext.prevShoulderY;
  let repIncremented = false;
  let incompleteRepDetected = false;
  let cue: PoseEvaluationOutput["cue"] = undefined;
  let lastRepCompletedMs = prevContext.lastRepCompletedMs ?? null;
  let stageEnterMs = prevContext.stageEnterMs ?? null;
  let peakElbowAngle = prevContext.peakElbowAngle ?? null;
  let shoulderWarnFrames = prevContext.shoulderWarnFrames ?? 0;
  let supportWarnFrames = prevContext.supportWarnFrames ?? 0;
  let faultInRep = prevContext.faultInRep ?? false;

  const dtSeconds =
    prevContext.lastTimestampMs !== null
      ? Math.max(0, Math.min(0.25, (timestampMs - prevContext.lastTimestampMs) / 1000))
      : 0;

  if (isStrengthExerciseId(exerciseId)) {
    const strengthOut = evaluateStrengthMovement({
      exerciseId,
      angles: {
        elbowAngle,
        shoulderAngle,
        kneeAngle,
        torsoHipKneeAngle,
        torsoHipAnkleAngle,
      },
      points: {
        shoulder,
        elbow,
        wrist,
        hip,
        knee,
        ankle,
        nose,
        leftShoulder: landmarks[POSE_INDEX.LEFT_SHOULDER],
        rightShoulder: landmarks[POSE_INDEX.RIGHT_SHOULDER],
      },
      prevState: prevContext.strength,
      holdValidSeconds,
      timestampMs,
      dtSeconds,
      targetGoal,
      calibrationProfile,
    });

    return {
      metrics: strengthOut.metrics,
      nextContext: {
        phase: strengthOut.mappedPhase,
        holdValidSeconds: strengthOut.holdValidSeconds,
        lastTimestampMs: timestampMs,
        prevShoulderY,
        activeSide: side,
        strength: strengthOut.nextState,
        angleFilters: filters,
      },
      repIncremented: strengthOut.repIncremented,
      incompleteRepDetected: strengthOut.incompleteRepDetected,
      instantScore: strengthOut.instantScore,
      xai: strengthOut.xai,
      fatigueDetected: strengthOut.fatigueDetected,
      spokenMilestone: strengthOut.spokenMilestone,
      activeSide: side,
      cue: strengthOut.cue,
    };
  } else if (exerciseId === "basketball_ft") {
    const bt = BIOMECHANICS_THRESHOLDS.basketball_ft;
    computedAngles.elbow = elbowAngle;
    computedAngles.knee = kneeAngle;
    computedAngles.shoulder = shoulderAngle;

    const leftShoulder = evalLandmarks[POSE_INDEX.LEFT_SHOULDER];
    const rightShoulder = evalLandmarks[POSE_INDEX.RIGHT_SHOULDER];
    const otherWrist =
      evalLandmarks[
        side === "left" ? POSE_INDEX.RIGHT_WRIST : POSE_INDEX.LEFT_WRIST
      ];
    const torsoScale = Math.max(0.12, Math.hypot(shoulder.x - hip.x, shoulder.y - hip.y));

    // Omuz hizası kontrolü (her iki omuz görünür ve yatay ayrım varsa omuz eğimi ölçülür)
    const shouldersVisibleAndFrontal =
      leftShoulder &&
      rightShoulder &&
      (leftShoulder.visibility ?? 0) >= 0.4 &&
      (rightShoulder.visibility ?? 0) >= 0.4 &&
      Math.abs(leftShoulder.x - rightShoulder.x) > 0.08;
    const normalizedShoulderTilt = shouldersVisibleAndFrontal
      ? Math.abs(leftShoulder.y - rightShoulder.y) / torsoScale
      : 0;
    const hasShoulderTiltFault =
      normalizedShoulderTilt > bt.shoulderTiltMaxNormalized;

    // Destek eli konumu kontrolü
    const otherWristVisible = Boolean(otherWrist) && (otherWrist?.visibility ?? 0) >= 0.4;
    const wristSeparation = otherWristVisible
      ? Math.hypot(otherWrist.x - wrist.x, otherWrist.y - wrist.y) / torsoScale
      : 0;
    const supportHandTooFarInLoad =
      otherWristVisible &&
      prevContext.phase === "loaded" &&
      wristSeparation > bt.supportHandLoadMaxDist * 2.1;
    const supportHandOvertakingOnRelease =
      otherWristVisible &&
      otherWrist.y < wrist.y - bt.supportHandReleaseOvertakeY;

    const inLoadPosture =
      kneeAngle >= bt.loadKneeMin &&
      kneeAngle <= bt.loadKneeMax &&
      elbowAngle >= bt.loadElbowMin &&
      elbowAngle <= bt.loadElbowMax;

    const wristAboveHeadOrShoulder =
      wrist.y < shoulder.y && wrist.y < nose.y + 0.06;
    const isReleaseExtended =
      elbowAngle > bt.releaseElbowMin &&
      kneeAngle > bt.releaseKneeMin &&
      wristAboveHeadOrShoulder;
    const isEarlyArmReleaseOnly =
      elbowAngle > bt.releaseElbowMin &&
      wristAboveHeadOrShoulder &&
      kneeAngle <= bt.releaseKneeMin;

    const cooldownOk =
      lastRepCompletedMs === null ||
      timestampMs - lastRepCompletedMs >= bt.minCooldownBetweenRepsMs;

    if (prevContext.phase === "idle" && inLoadPosture) {
      nextPhase = "loaded";
      stageEnterMs = timestampMs;
      peakElbowAngle = elbowAngle;
      shoulderWarnFrames = 0;
      supportWarnFrames = 0;
      faultInRep = false;
      cue = {
        message: "Atış hazırlığı algılandı, diz ve kolu birlikte yukarı uzat.",
        severity: "info",
      };
    } else if (prevContext.phase === "loaded") {
      peakElbowAngle =
        peakElbowAngle === null ? elbowAngle : Math.max(peakElbowAngle, elbowAngle);

      if (hasShoulderTiltFault) {
        shoulderWarnFrames += 1;
        if (shoulderWarnFrames >= 3) {
          faultInRep = true;
          cue = {
            message: "Omuz hizan bozuldu, serbest atışta omuzlarını yatay dengede tut.",
            severity: "warning",
          };
        }
      } else {
        shoulderWarnFrames = 0;
      }

      if (supportHandTooFarInLoad) {
        supportWarnFrames += 1;
        if (supportWarnFrames >= 4) {
          faultInRep = true;
          cue = {
            message: "Destek elini topun yanına dengeli ve yakın konumlandır.",
            severity: "warning",
          };
        }
      } else {
        supportWarnFrames = 0;
      }

      if (isReleaseExtended && cooldownOk) {
        const supportFaultOnRelease = supportHandOvertakingOnRelease;
        const lowShoulderAlign = shoulderAngle < bt.releaseShoulderMin;
        const anyFault = faultInRep || supportFaultOnRelease || lowShoulderAlign || hasShoulderTiltFault;

        nextPhase = "idle";
        stageEnterMs = null;
        peakElbowAngle = null;
        shoulderWarnFrames = 0;
        supportWarnFrames = 0;
        faultInRep = false;
        repIncremented = true;
        lastRepCompletedMs = timestampMs;

        const isMadeShot = shotOutcome === "isabet";

        if (supportFaultOnRelease) {
          cue = buildBasketballReleaseCue(
            isMadeShot,
            "support_hand",
            "Atış sayıldı; destek elini bırakış anında topun üstüne çıkarma."
          );
        } else if (hasShoulderTiltFault || lowShoulderAlign) {
          cue = buildBasketballReleaseCue(
            isMadeShot,
            "shoulder_align",
            "Atış sayıldı; omuz hizanı koruyup kolu yukarı tam uzat."
          );
        } else if (anyFault) {
          cue = buildBasketballReleaseCue(
            isMadeShot,
            "prep_balance",
            "Atış sayıldı; hazırlıkta omuz ve destek eli dengesini koru."
          );
        } else {
          cue = {
            message: isMadeShot
              ? "İsabetli şut! Kol uzanımı, omuz hizası ve bırakış dengeli."
              : "Serbest atış algılandı! Kol uzanımı, omuz hizası ve bırakış dengeli.",
            severity: "success",
          };
        }
      } else if (isEarlyArmReleaseOnly && cooldownOk) {
        // Bacak itişi tamamlanmadan erken kol bırakışı
        nextPhase = "idle";
        stageEnterMs = null;
        peakElbowAngle = null;
        shoulderWarnFrames = 0;
        supportWarnFrames = 0;
        faultInRep = false;
        incompleteRepDetected = true;
        lastRepCompletedMs = timestampMs;
        cue = buildBasketballReleaseCue(
          shotOutcome === "isabet",
          "early_leg",
          `Erken bırakış algılandı: Bacak itişini (diz >${bt.releaseKneeMin}°) kol uzanımıyla eşzamanlı tamamla.`
        );
      } else if (
        peakElbowAngle >= bt.incompleteReleaseElbowMin &&
        elbowAngle < bt.loadElbowMax &&
        wrist.y > shoulder.y + 0.04 &&
        cooldownOk
      ) {
        // Tam bırakışa çıkmadan yarım bırakılan atış denemesi
        nextPhase = "idle";
        stageEnterMs = null;
        peakElbowAngle = null;
        shoulderWarnFrames = 0;
        supportWarnFrames = 0;
        faultInRep = false;
        incompleteRepDetected = true;
        lastRepCompletedMs = timestampMs;
        cue = buildBasketballReleaseCue(
          shotOutcome === "isabet",
          "incomplete_elbow",
          `Eksik veya erken bırakış (${peakElbowAngle}°): Dirseği >${bt.releaseElbowMin}° tam uzat.`
        );
      }
    }
  } else if (exerciseId === "tennis_serve") {
    const tt = BIOMECHANICS_THRESHOLDS.tennis_serve;
    computedAngles.elbow = elbowAngle;
    computedAngles.shoulder = shoulderAngle;
    computedAngles.knee = kneeAngle;

    const atContactPeak = wrist.y < nose.y && elbowAngle > tt.contactElbowMin;
    const isElevatedPrep = wrist.y < shoulder.y;
    const completedFollowThrough =
      wrist.y > shoulder.y && elbowAngle < tt.followThroughElbowMax;
    const cooldownOk =
      lastRepCompletedMs === null ||
      timestampMs - lastRepCompletedMs >= tt.minCooldownBetweenRepsMs;

    if (prevContext.phase === "idle" && atContactPeak) {
      nextPhase = "peak";
      peakElbowAngle = elbowAngle;
      faultInRep = shoulderAngle < tt.contactShoulderMin;
    } else if (prevContext.phase === "idle" && isElevatedPrep && elbowAngle >= tt.incompletePeakElbowMin) {
      nextPhase = "loaded";
      peakElbowAngle = elbowAngle;
      faultInRep = false;
    } else if (prevContext.phase === "loaded") {
      peakElbowAngle =
        peakElbowAngle === null ? elbowAngle : Math.max(peakElbowAngle, elbowAngle);
      if (atContactPeak) {
        nextPhase = "peak";
        faultInRep = shoulderAngle < tt.contactShoulderMin;
      } else if (completedFollowThrough && cooldownOk) {
        const peak = peakElbowAngle ?? elbowAngle;
        nextPhase = "idle";
        peakElbowAngle = null;
        faultInRep = false;
        incompleteRepDetected = true;
        lastRepCompletedMs = timestampMs;
        cue = {
          message: `Eksik servis uzanımı (${peak}°): Temas anında dirseği >${tt.contactElbowMin}° baş üzerinde aç.`,
          severity: "warning",
        };
      }
    } else if (prevContext.phase === "peak" && completedFollowThrough && cooldownOk) {
      const hadShoulderFault = faultInRep;
      nextPhase = "idle";
      peakElbowAngle = null;
      faultInRep = false;
      repIncremented = true;
      lastRepCompletedMs = timestampMs;
      cue = hadShoulderFault
        ? {
            message: `Tenis servisi sayıldı; temas noktasında omuzu ≥${tt.contactShoulderMin}° yukarı aç.`,
            severity: "warning",
          }
        : {
            message: "Tenis servisi algılandı. Temas yüksekliği ve takip akıcı.",
            severity: "success",
          };
    }
  } else if (exerciseId === "dart_throw") {
    const dt = BIOMECHANICS_THRESHOLDS.dart_throw;
    computedAngles.elbow = elbowAngle;
    computedAngles.shoulder = shoulderAngle;
    computedAngles.torso = torsoHipAnkleAngle;

    const inSetBack = elbowAngle >= dt.setBackElbowMin && elbowAngle <= dt.setBackElbowMax;
    const cooldownOk =
      lastRepCompletedMs === null ||
      timestampMs - lastRepCompletedMs >= dt.minCooldownBetweenRepsMs;

    if (prevContext.phase === "idle" && inSetBack) {
      nextPhase = "loaded";
      prevShoulderY = shoulder.y;
      peakElbowAngle = elbowAngle;
    } else if (prevContext.phase === "loaded") {
      peakElbowAngle =
        peakElbowAngle === null ? elbowAngle : Math.max(peakElbowAngle, elbowAngle);

      if (elbowAngle > dt.releaseElbowMin && cooldownOk) {
        const shoulderDrift =
          prevShoulderY !== null ? Math.abs(shoulder.y - prevShoulderY) : 0;
        const torsoUnstable = torsoHipAnkleAngle < dt.torsoTargetMin;
        nextPhase = "idle";
        prevShoulderY = null;
        peakElbowAngle = null;
        repIncremented = true;
        lastRepCompletedMs = timestampMs;
        if (shoulderDrift >= dt.shoulderDriftMax) {
          cue = {
            message: "Atış sayıldı; bırakış sırasında omuzunu sabit tut.",
            severity: "warning",
          };
        } else if (torsoUnstable) {
          cue = {
            message: "Atış sayıldı; gövdeni öne eğmeden dik hizada tut.",
            severity: "warning",
          };
        } else {
          cue = {
            message: "Dart atışı algılandı. Omuz sabitliği ve gövde dengesi korundu.",
            severity: "success",
          };
        }
      } else if (
        peakElbowAngle >= dt.incompleteReleaseElbowMin &&
        elbowAngle <= dt.setBackElbowMax &&
        cooldownOk
      ) {
        const peak = peakElbowAngle;
        nextPhase = "idle";
        prevShoulderY = null;
        peakElbowAngle = null;
        incompleteRepDetected = true;
        lastRepCompletedMs = timestampMs;
        cue = {
          message: `Eksik dart bırakışı (${peak}°): Dirseği >${dt.releaseElbowMin}° tam öne aç.`,
          severity: "warning",
        };
      }
    }
  }

  const calibrated = resolveCalibratedMetricConfigs(exerciseId, calibrationProfile);
  const referenceStats = toXaiReferenceStats(calibrationProfile);

  const xaiOut = evaluateWithXai({
    exerciseId,
    metricDefs: calibrated.metrics,
    computedAngles,
    referenceStats,
    sampleCount: calibrationProfile?.sampleCount ?? 0,
    shotOutcome,
    hasPersonalCalibration: Boolean(
      calibrationProfile?.isActive && calibrationProfile.sampleCount >= 3
    ),
  });

  return {
    metrics: xaiOut.metrics,
    nextContext: {
      phase: nextPhase,
      holdValidSeconds,
      lastTimestampMs: timestampMs,
      prevShoulderY,
      activeSide: side,
      lastRepCompletedMs,
      stageEnterMs,
      peakElbowAngle,
      shoulderWarnFrames,
      supportWarnFrames,
      faultInRep,
      angleFilters: filters,
      coordinateFilters: coordFilters,
    },
    repIncremented,
    incompleteRepDetected,
    instantScore: xaiOut.score,
    xai: xaiOut,
    activeSide: side,
    cue,
  };
}

/**
 * Ekranda (2B Canvas ve 3B sahne) çizilecek ana biyomekanik eklem indeksleri:
 * Omuz (11,12), Dirsek (13,14), El bileği (15,16), Kalça (23,24), Diz (25,26), Ayak bileği (27,28).
 * Yüz (0–10), parmak/el ucu (17–22) ve ayak ucu (29–32) yalnızca hesaplamada tutulur, çizilmez.
 */
export const VISIBLE_SKELETON_JOINT_INDICES = new Set<number>([
  POSE_INDEX.LEFT_SHOULDER,
  POSE_INDEX.RIGHT_SHOULDER,
  POSE_INDEX.LEFT_ELBOW,
  POSE_INDEX.RIGHT_ELBOW,
  POSE_INDEX.LEFT_WRIST,
  POSE_INDEX.RIGHT_WRIST,
  POSE_INDEX.LEFT_HIP,
  POSE_INDEX.RIGHT_HIP,
  POSE_INDEX.LEFT_KNEE,
  POSE_INDEX.RIGHT_KNEE,
  POSE_INDEX.LEFT_ANKLE,
  POSE_INDEX.RIGHT_ANKLE,
]);

export const VISIBLE_SKELETON_CONNECTIONS = MEDIAPIPE_POSE_CONNECTIONS.filter(
  (conn) =>
    VISIBLE_SKELETON_JOINT_INDICES.has(conn.start) &&
    VISIBLE_SKELETON_JOINT_INDICES.has(conn.end)
);

/**
 * Gerçek video çözünürlüğüyle eşleşen Canvas üzerinde ana biyomekanik eklem noktalarını
 * ve gövde/kol/bacak bağlantılarını canlı çizer.
 */
export function drawSkeletonOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  landmarks: PoseLandmark[],
  metrics: JointMetricReading[],
  activeSide: "left" | "right",
  mirror: boolean,
  theme: ThemeMode
): void {
  ctx.save();

  const getCoord = (lm: PoseLandmark) => ({
    x: (mirror ? 1 - lm.x : lm.x) * width,
    y: lm.y * height,
  });

  const hasWarning = metrics.some((m) => m.status === "warning");

  const lineStroke =
    theme === "dark"
      ? hasWarning
        ? "rgba(245, 158, 11, 0.88)"
        : "rgba(56, 189, 248, 0.9)"
      : hasWarning
      ? "rgba(249, 115, 22, 0.9)"
      : "rgba(29, 78, 216, 0.88)";

  const jointBorder =
    theme === "dark"
      ? hasWarning
        ? "#F59E0B"
        : "#38BDF8"
      : hasWarning
      ? "#F97316"
      : "#1D4ED8";

  const jointFill = theme === "dark" ? "#09090B" : "#FFFFFF";

  // 1. Ana biyomekanik eklemler arası gövde, kol ve bacak bağlantıları
  ctx.lineCap = "round";
  for (const conn of VISIBLE_SKELETON_CONNECTIONS) {
    const a = landmarks[conn.start];
    const b = landmarks[conn.end];
    if (!a || !b || (a.visibility ?? 1) < 0.35 || (b.visibility ?? 1) < 0.35) {
      continue;
    }
    const p1 = getCoord(a);
    const p2 = getCoord(b);

    ctx.strokeStyle = lineStroke;
    ctx.lineWidth = Math.max(2.5, width * 0.003);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
  }

  // 2. Yalnızca ana biyomekanik eklem noktaları (omuz, dirsek, bilek, kalça, diz, ayak bileği)
  const radius = Math.max(4, width * 0.0045);
  for (let i = 0; i < landmarks.length; i++) {
    if (!VISIBLE_SKELETON_JOINT_INDICES.has(i)) continue;
    const lm = landmarks[i];
    if (!lm || (lm.visibility ?? 1) < 0.35) continue;
    const pt = getCoord(lm);

    ctx.fillStyle = jointFill;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = jointBorder;
    ctx.lineWidth = Math.max(2, width * 0.0022);
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 3. Seçili aktif tarafın dirsek/kalça açısı etiketi
  const elbowIdx =
    activeSide === "left" ? POSE_INDEX.LEFT_ELBOW : POSE_INDEX.RIGHT_ELBOW;
  const hipIdx =
    activeSide === "left" ? POSE_INDEX.LEFT_HIP : POSE_INDEX.RIGHT_HIP;
  const primaryMetric = metrics[0];
  const anchorJoint =
    primaryMetric?.id === "torso" ? landmarks[hipIdx] : landmarks[elbowIdx];

  if (
    primaryMetric &&
    primaryMetric.angle !== null &&
    anchorJoint &&
    (anchorJoint.visibility ?? 1) >= 0.35
  ) {
    const pt = getCoord(anchorJoint);
    const labelText = `${primaryMetric.angle}°`;
    const fontSize = Math.max(13, Math.round(width * 0.014));
    ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    const textWidth = ctx.measureText(labelText).width;
    const boxW = textWidth + 16;
    const boxH = fontSize + 12;
    const boxX = Math.min(width - boxW - 10, Math.max(10, pt.x + 12));
    const boxY = Math.max(boxH + 8, pt.y - 10);

    ctx.fillStyle =
      theme === "dark" ? "rgba(24, 24, 27, 0.9)" : "rgba(255, 255, 255, 0.92)";
    ctx.strokeStyle = jointBorder;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY - boxH + 4, boxW, boxH, 7);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = theme === "dark" ? "#F4F4F5" : "#0F172A";
    ctx.fillText(labelText, boxX + 8, boxY);
  }

  ctx.restore();
}
