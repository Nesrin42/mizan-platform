import { MEDIAPIPE_POSE_CONNECTIONS } from "@/services/poseLandmarkerService";
import { EXERCISES } from "./exercises";
import {
  evaluateStrengthMovement,
  isStrengthExerciseId,
  type StrengthMovementState,
} from "./strengthMovementEngine";
import type {
  ExerciseId,
  JointMetricReading,
  PoseLandmark,
  ThemeMode,
} from "./types";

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
}

export function createInitialPoseContext(): PoseStateContext {
  return {
    phase: "idle",
    holdValidSeconds: 0,
    lastTimestampMs: null,
    prevShoulderY: null,
    activeSide: "right",
    strength: undefined,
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
  activeSide: "left" | "right";
  cue?: {
    message: string;
    severity: "info" | "success" | "warning";
  };
}

/**
 * Gerçek kamera karesinden gelen 33 eklem noktasıyla seçili branşın durum makinesini çalıştırır.
 */
export function evaluatePoseFrame(
  exerciseId: ExerciseId,
  landmarks: PoseLandmark[],
  prevContext: PoseStateContext,
  timestampMs: number
): PoseEvaluationOutput {
  const def = EXERCISES[exerciseId];
  const joints =
    exerciseId === "situp" || exerciseId === "plank"
      ? selectExerciseFocusedSide(landmarks, exerciseId)
      : selectDominantSide(landmarks);

  if (!joints) {
    return {
      metrics: def.metrics.map((m) => ({ ...m, angle: null, status: "idle" })),
      nextContext: { ...prevContext, lastTimestampMs: timestampMs },
      repIncremented: false,
      instantScore: 0,
      activeSide: prevContext.activeSide,
    };
  }

  const { shoulder, elbow, wrist, hip, knee, ankle, nose, side } = joints;

  const elbowAngle = calculateAngle(shoulder, elbow, wrist);
  const shoulderAngle = calculateAngle(hip, shoulder, elbow);
  const kneeAngle = calculateAngle(hip, knee, ankle);
  const torsoHipKneeAngle = calculateAngle(shoulder, hip, knee);
  const plankEndpoint =
    exerciseId === "plank" && (ankle.visibility ?? 1) < 0.3 && (knee.visibility ?? 1) >= 0.3
      ? knee
      : ankle;
  const torsoHipAnkleAngle = calculateAngle(shoulder, hip, plankEndpoint);

  const computedAngles: Record<string, number> = {};
  let nextPhase = prevContext.phase;
  const holdValidSeconds = prevContext.holdValidSeconds;
  let prevShoulderY = prevContext.prevShoulderY;
  let repIncremented = false;
  let cue: PoseEvaluationOutput["cue"] = undefined;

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
      },
      prevState: prevContext.strength,
      holdValidSeconds,
      timestampMs,
      dtSeconds,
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
      },
      repIncremented: strengthOut.repIncremented,
      incompleteRepDetected: strengthOut.incompleteRepDetected,
      instantScore: strengthOut.instantScore,
      activeSide: side,
      cue: strengthOut.cue,
    };
  } else if (exerciseId === "basketball_ft") {
    computedAngles.elbow = elbowAngle;
    computedAngles.knee = kneeAngle;
    computedAngles.shoulder = shoulderAngle;

    // Basketbol Serbest Atış: Hazırlıkta diz (100°-135°) ve dirsek (70°-105°) bükülüp,
    // ardından kol ve bacak uzanarak dirsek >155° ve bilek omuz/baş üzerine çıktığında atışı say.
    const inLoadPosture =
      kneeAngle >= 100 &&
      kneeAngle <= 135 &&
      elbowAngle >= 70 &&
      elbowAngle <= 105;

    const wristAboveHeadOrShoulder =
      wrist.y < shoulder.y && wrist.y < nose.y + 0.06;
    const isReleaseExtended =
      elbowAngle > 155 && kneeAngle > 142 && wristAboveHeadOrShoulder;

    if (prevContext.phase === "idle" && inLoadPosture) {
      nextPhase = "loaded";
      cue = {
        message: "Atış hazırlığı algılandı, diz ve kolu birlikte yukarı uzat.",
        severity: "info",
      };
    } else if (prevContext.phase === "loaded" && isReleaseExtended) {
      nextPhase = "idle";
      repIncremented = true;
      cue =
        shoulderAngle >= 115
          ? {
              message: "Serbest atış algılandı! Kol uzanımı ve bırakış dengeli.",
              severity: "success",
            }
          : {
              message: "Atış sayıldı; bırakışta kolunu biraz daha yukarı uzat.",
              severity: "warning",
            };
    }
  } else if (exerciseId === "tennis_serve") {
    computedAngles.elbow = elbowAngle;
    computedAngles.shoulder = shoulderAngle;
    computedAngles.knee = kneeAngle;

    // Tenis Servisi: El bileği baş seviyesinin üzerine çıkıp dirsek >160° tam açıldığında (vuruş anı),
    // ardından kol aşağı takip (follow-through) hareketini tamamladığında servisi say.
    const atContactPeak = wrist.y < nose.y && elbowAngle > 160;
    const completedFollowThrough =
      wrist.y > shoulder.y && elbowAngle < 145;

    if (prevContext.phase === "idle" && atContactPeak) {
      nextPhase = "peak";
    } else if (prevContext.phase === "peak" && completedFollowThrough) {
      nextPhase = "idle";
      repIncremented = true;
      cue = {
        message: "Tenis servisi algılandı. Temas yüksekliği ve takip akıcı.",
        severity: "success",
      };
    }
  } else if (exerciseId === "dart_throw") {
    computedAngles.elbow = elbowAngle;
    computedAngles.shoulder = shoulderAngle;
    computedAngles.torso = torsoHipAnkleAngle;

    // Dart Atışı: Dirsek 65°-95° kurulup omuz sabit kalırken dirsek hızla 145° üstüne öne açıldığında atışı say.
    const inSetBack = elbowAngle >= 65 && elbowAngle <= 95;
    if (prevContext.phase === "idle" && inSetBack) {
      nextPhase = "loaded";
      prevShoulderY = shoulder.y;
    } else if (prevContext.phase === "loaded" && elbowAngle > 145) {
      const shoulderDrift =
        prevShoulderY !== null ? Math.abs(shoulder.y - prevShoulderY) : 0;
      nextPhase = "idle";
      prevShoulderY = null;
      repIncremented = true;
      cue =
        shoulderDrift < 0.045
          ? {
              message: "Dart atışı algılandı. Omuz sabitliği başarıyla korundu.",
              severity: "success",
            }
          : {
              message: "Atış sayıldı; bırakış sırasında omuzunu sabit tut.",
              severity: "warning",
            };
    }
  }

  let totalPenalty = 0;
  const metrics: JointMetricReading[] = def.metrics.map((m) => {
    const angle = computedAngles[m.id] ?? null;
    if (angle === null) {
      return { ...m, angle: null, status: "idle" };
    }

    const inTarget = angle >= m.targetMin && angle <= m.targetMax;
    const distance =
      angle < m.targetMin
        ? m.targetMin - angle
        : angle > m.targetMax
        ? angle - m.targetMax
        : 0;

    const isDynamicAngle =
      (exerciseId === "basketball_ft" && m.id === "elbow") ||
      (exerciseId === "tennis_serve" && m.id === "elbow") ||
      (exerciseId === "dart_throw" && m.id === "elbow");

    if (!inTarget) {
      totalPenalty += isDynamicAngle
        ? Math.min(12, distance * 0.2)
        : Math.min(28, distance * 0.85);
    }

    return {
      ...m,
      angle,
      status: inTarget || (isDynamicAngle && distance < 42) ? "optimal" : "warning",
    };
  });

  const instantScore = Math.max(40, Math.min(98, Math.round(95 - totalPenalty)));

  return {
    metrics,
    nextContext: {
      phase: nextPhase,
      holdValidSeconds,
      lastTimestampMs: timestampMs,
      prevShoulderY,
      activeSide: side,
    },
    repIncremented,
    instantScore,
    activeSide: side,
    cue,
  };
}

/**
 * Gerçek video çözünürlüğüyle eşleşen Canvas üzerinde 33 eklem noktasını ve MediaPipe bağlantılarını canlı çizer.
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

  // 1. Tüm 33 nokta arası MediaPipe POSE_CONNECTIONS bağlantıları
  ctx.lineCap = "round";
  for (const conn of MEDIAPIPE_POSE_CONNECTIONS) {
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

  // 2. Tüm görünür 33 eklem noktaları
  const radius = Math.max(4, width * 0.0045);
  for (let i = 0; i < landmarks.length; i++) {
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
