import {
  defaultBasketballDetectorService,
  estimateExpectedBallRadiusNorm,
  type BallDetectionCandidate,
  type BallDetectorHints,
  type BasketballDetectionFrameResult,
  type BasketballDetectorService,
  type HoopObservation,
} from "./basketballDetectorService";
import type { PoseLandmark } from "./types";

export type BallTrackingStatus = "searching" | "in_hand" | "in_flight";
export type BallOcclusionState = "none" | "hand_occluded" | "brief_lost";
export type ShotPhase = "idle" | "prep" | "release" | "flight" | "completed";
export type ShotVerificationOutcome =
  | "verified_made"
  | "verified_missed"
  | "unverified";

export interface BallTrajectoryPoint {
  x: number; // 0..1 normalize
  y: number; // 0..1 normalize
  tMs: number;
}

export interface ShotAnalysisSummary {
  id: number;
  startPoint: BallTrajectoryPoint;
  releasePoint: BallTrajectoryPoint;
  peakPoint: BallTrajectoryPoint;
  endPoint: BallTrajectoryPoint;
  launchAngleDeg: number | null;
  hoopVisible: boolean;
  outcome: ShotVerificationOutcome;
  outcomeLabel: "İsabet" | "İsabet Yok" | "Doğrulanamadı";
  pointCount: number;
  trajectory?: BallTrajectoryPoint[];
  startedAtMs: number;
  endedAtMs: number;
}

export interface BasketballTrackerState {
  status: BallTrackingStatus;
  label: "Aranıyor" | "Elde" | "Uçuşta";
  occlusionState: BallOcclusionState;
  confidence: number;
  confidenceLevel: "Düşük" | "Orta" | "Yüksek";
  position: { x: number; y: number } | null;
  velocity: { vx: number; vy: number };
  radiusNorm: number;
  trajectory: BallTrajectoryPoint[];
  predictedArc: Array<{ x: number; y: number }>;
  lastInHandMs: number;
  lastSeenMs: number;
  lastCountedShotMs: number;
  flightFramesCount: number;
  flightConfirmed: boolean;
  missedFrames: number;
  jumpStreak: number;
  shotPhase: ShotPhase;
  prepStartPoint: BallTrajectoryPoint | null;
  activeReleasePoint: BallTrajectoryPoint | null;
  activePeakPoint: BallTrajectoryPoint | null;
  activeLaunchAngleDeg: number | null;
  shotCount: number;
  verifiedMadeCount: number;
  verifiedMissedCount: number;
  unverifiedCount: number;
  lastShot: ShotAnalysisSummary | null;
  hoop: HoopObservation;
  cameraMotionLevel: number;
  statusNotice: string;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function toConfidenceLevel(confidence: number): "Düşük" | "Orta" | "Yüksek" {
  if (confidence >= 0.72) return "Yüksek";
  if (confidence >= 0.44) return "Orta";
  return "Düşük";
}

function emptyHoop(): HoopObservation {
  return {
    visible: false,
    confidence: 0,
    rimCenter: null,
    rimRadiusNorm: 0,
    box: null,
  };
}

export function createInitialBasketballTrackerState(): BasketballTrackerState {
  return {
    status: "searching",
    label: "Aranıyor",
    occlusionState: "none",
    confidence: 0,
    confidenceLevel: "Düşük",
    position: null,
    velocity: { vx: 0, vy: 0 },
    radiusNorm: 0.038,
    trajectory: [],
    predictedArc: [],
    lastInHandMs: 0,
    lastSeenMs: 0,
    lastCountedShotMs: 0,
    flightFramesCount: 0,
    flightConfirmed: false,
    missedFrames: 0,
    jumpStreak: 0,
    shotPhase: "idle",
    prepStartPoint: null,
    activeReleasePoint: null,
    activePeakPoint: null,
    activeLaunchAngleDeg: null,
    shotCount: 0,
    verifiedMadeCount: 0,
    verifiedMissedCount: 0,
    unverifiedCount: 0,
    lastShot: null,
    hoop: emptyHoop(),
    cameraMotionLevel: 0,
    statusNotice: "Top aranıyor — basketbol topu kadraja girdiğinde takip başlar.",
  };
}

/**
 * Mevcut çağrıcılar ve testlerle uyumlu tek-kare top algılama sarmalayıcısı.
 * Arka planda çok özellikli `MultiFeatureBasketballDetector` kullanır.
 */
export function detectOrangeBasketballBlob(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  hints?: BallDetectorHints,
  detector: BasketballDetectorService = defaultBasketballDetectorService
): { x: number; y: number; radiusNorm: number; confidence: number } | null {
  const result = detector.detect({
    rgba,
    width,
    height,
    hints,
  });
  if (!result.ball) return null;
  return {
    x: result.ball.x,
    y: result.ball.y,
    radiusNorm: result.ball.radiusNorm,
    confidence: result.ball.confidence,
  };
}

export function buildDetectorHintsFromLandmarks(input: {
  tracker: BasketballTrackerState;
  landmarks?: PoseLandmark[];
  activeSide?: "left" | "right";
  dtMs?: number;
}): BallDetectorHints {
  const { landmarks, activeSide = "right", tracker, dtMs = 33 } = input;
  const wristIdx = activeSide === "left" ? 15 : 16;
  const otherWristIdx = activeSide === "left" ? 16 : 15;
  const shoulderIdx = activeSide === "left" ? 11 : 12;
  const otherShoulderIdx = activeSide === "left" ? 12 : 11;

  const wrist = landmarks?.[wristIdx];
  const otherWrist = landmarks?.[otherWristIdx];
  const shoulder = landmarks?.[shoulderIdx];
  const otherShoulder = landmarks?.[otherShoulderIdx];
  const nose = landmarks?.[0];

  const dtSec = clamp(dtMs / 1000, 0.01, 0.25);
  const predicted =
    tracker.position !== null
      ? {
          x: clamp(tracker.position.x + tracker.velocity.vx * dtSec, 0, 1),
          y: clamp(
            tracker.position.y +
              tracker.velocity.vy * dtSec +
              (tracker.status === "in_flight" ? 0.4 * dtSec * dtSec : 0),
            0,
            1
          ),
        }
      : null;

  return {
    wrist: wrist ? { x: wrist.x, y: wrist.y } : undefined,
    otherWrist: otherWrist ? { x: otherWrist.x, y: otherWrist.y } : undefined,
    shoulder: shoulder ? { x: shoulder.x, y: shoulder.y } : undefined,
    otherShoulder: otherShoulder
      ? { x: otherShoulder.x, y: otherShoulder.y }
      : undefined,
    nose: nose ? { x: nose.x, y: nose.y } : undefined,
    previous: tracker.position,
    predicted,
    expectedRadiusNorm: estimateExpectedBallRadiusNorm({
      shoulder: shoulder ? { x: shoulder.x, y: shoulder.y } : undefined,
      otherShoulder: otherShoulder
        ? { x: otherShoulder.x, y: otherShoulder.y }
        : undefined,
      expectedRadiusNorm: tracker.position ? tracker.radiusNorm : undefined,
    }),
    inFlight: tracker.status === "in_flight",
  };
}

export function detectBasketballFrame(
  input: {
    rgba: Uint8ClampedArray;
    width: number;
    height: number;
    prevLuma?: Uint8ClampedArray | null;
    currentLumaOut?: Uint8ClampedArray;
    dtMs?: number;
    tracker: BasketballTrackerState;
    landmarks?: PoseLandmark[];
    activeSide?: "left" | "right";
  },
  detector: BasketballDetectorService = defaultBasketballDetectorService
): BasketballDetectionFrameResult {
  const hints = buildDetectorHintsFromLandmarks({
    tracker: input.tracker,
    landmarks: input.landmarks,
    activeSide: input.activeSide,
    dtMs: input.dtMs,
  });

  return detector.detect({
    rgba: input.rgba,
    width: input.width,
    height: input.height,
    prevLuma: input.prevLuma,
    currentLumaOut: input.currentLumaOut,
    dtMs: input.dtMs,
    hints,
  });
}

function angle3PointsDeg(
  a: { x: number; y: number },
  b: { x: number; y: number },
  c: { x: number; y: number }
): number {
  const bax = a.x - b.x;
  const bay = a.y - b.y;
  const bcx = c.x - b.x;
  const bcy = c.y - b.y;
  const mag = Math.hypot(bax, bay) * Math.hypot(bcx, bcy);
  if (mag < 1e-6) return 180;
  const cos = clamp((bax * bcx + bay * bcy) / mag, -1, 1);
  return (Math.acos(cos) * 180) / Math.PI;
}

function computeLaunchAngleFromTrajectory(
  trajectory: BallTrajectoryPoint[]
): number | null {
  if (trajectory.length < 2) return null;
  const first = trajectory[0];
  let sample = trajectory[trajectory.length - 1];
  for (let i = 1; i < trajectory.length; i += 1) {
    const pt = trajectory[i];
    if (first.y - pt.y >= 0.04 || Math.hypot(pt.x - first.x, pt.y - first.y) >= 0.07) {
      sample = pt;
      if (i >= 3) break;
    }
  }
  const dx = Math.abs(sample.x - first.x);
  const dyUp = first.y - sample.y; // yukarı hareket pozitif
  if (dyUp <= 0.02) return null;
  const effectiveDx = Math.max(0.02, dx);
  const deg = (Math.atan2(dyUp, effectiveDx) * 180) / Math.PI;
  return Math.round(clamp(deg, 18, 82));
}

function buildPredictedArc(
  pos: { x: number; y: number },
  vel: { vx: number; vy: number },
  status: BallTrackingStatus
): Array<{ x: number; y: number }> {
  if (status !== "in_flight") return [];
  const speed = Math.hypot(vel.vx, vel.vy);
  if (speed < 0.14) return [];

  const arc: Array<{ x: number; y: number }> = [];
  const gravity = 0.95; // normalize y/s^2
  for (let step = 1; step <= 6; step += 1) {
    const dt = step * 0.07;
    const px = pos.x + vel.vx * dt;
    const py = pos.y + vel.vy * dt + 0.5 * gravity * dt * dt;
    if (px < -0.05 || px > 1.05 || py < -0.05 || py > 1.05) break;
    arc.push({ x: clamp(px, 0, 1), y: clamp(py, 0, 1) });
  }
  return arc;
}

function pointToSegmentDist(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const vx = bx - ax;
  const vy = by - ay;
  const len2 = vx * vx + vy * vy;
  if (len2 < 1e-8) return Math.hypot(px - ax, py - ay);
  const t = clamp(((px - ax) * vx + (py - ay) * vy) / len2, 0, 1);
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

function evaluateShotOutcome(
  trajectory: BallTrajectoryPoint[],
  hoop: HoopObservation
): {
  outcome: ShotVerificationOutcome;
  outcomeLabel: "İsabet" | "İsabet Yok" | "Doğrulanamadı";
} {
  if (!hoop.visible || !hoop.rimCenter || trajectory.length < 3) {
    return { outcome: "unverified", outcomeLabel: "Doğrulanamadı" };
  }

  const rim = hoop.rimCenter;
  const hitRadius = Math.max(hoop.rimRadiusNorm * 1.05, 0.036);
  const missOutsideRadius = Math.max(hoop.rimRadiusNorm * 1.5, 0.065);
  let minDist = Number.POSITIVE_INFINITY;
  let passedRimPlane = false;

  for (let i = 1; i < trajectory.length; i += 1) {
    const pt = trajectory[i];
    const prev = trajectory[i - 1];
    const segDist = pointToSegmentDist(rim.x, rim.y, prev.x, prev.y, pt.x, pt.y);
    if (segDist < minDist) minDist = segDist;

    // İniş fazında çember hizasını geçti mi?
    if (pt.y >= rim.y && prev.y <= rim.y + 0.05 && pt.y >= prev.y - 0.01) {
      passedRimPlane = true;
    }
  }

  if (minDist <= hitRadius) {
    return { outcome: "verified_made", outcomeLabel: "İsabet" };
  }
  if (passedRimPlane && minDist > missOutsideRadius) {
    return { outcome: "verified_missed", outcomeLabel: "İsabet Yok" };
  }
  return { outcome: "unverified", outcomeLabel: "Doğrulanamadı" };
}

function finalizeShot(
  prev: BasketballTrackerState,
  endTimeMs: number,
  hoop: HoopObservation
): {
  summary: ShotAnalysisSummary;
  outcome: ShotVerificationOutcome;
} {
  const traj = prev.trajectory;
  const startPoint = prev.prepStartPoint ?? traj[0] ?? {
    x: prev.position?.x ?? 0.5,
    y: prev.position?.y ?? 0.5,
    tMs: endTimeMs,
  };
  const releasePoint = prev.activeReleasePoint ?? traj[0] ?? startPoint;
  const endPoint = traj[traj.length - 1] ?? releasePoint;
  let peakPoint = prev.activePeakPoint ?? releasePoint;
  for (const pt of traj) {
    if (pt.y < peakPoint.y) peakPoint = pt;
  }

  const launchAngleDeg =
    prev.activeLaunchAngleDeg ?? computeLaunchAngleFromTrajectory(traj);
  const verification = evaluateShotOutcome(traj, hoop);

  const summary: ShotAnalysisSummary = {
    id: prev.shotCount,
    startPoint,
    releasePoint,
    peakPoint,
    endPoint,
    launchAngleDeg,
    hoopVisible: hoop.visible,
    outcome: verification.outcome,
    outcomeLabel: verification.outcomeLabel,
    pointCount: traj.length,
    trajectory: [...traj],
    startedAtMs: startPoint.tMs,
    endedAtMs: endTimeMs,
  };

  return { summary, outcome: verification.outcome };
}

export interface TrackerUpdateMetadata {
  hoop?: HoopObservation;
  cameraMotionLevel?: number;
}

export function updateBasketballTracker(
  prev: BasketballTrackerState,
  detection:
    | { x: number; y: number; radiusNorm: number; confidence: number }
    | BallDetectionCandidate
    | null,
  landmarks: PoseLandmark[] | undefined,
  activeSide: "left" | "right",
  timestampMs: number,
  metadata?: TrackerUpdateMetadata
): BasketballTrackerState {
  const wrist = landmarks?.[activeSide === "left" ? 15 : 16];
  const otherWrist = landmarks?.[activeSide === "left" ? 16 : 15];
  const elbow = landmarks?.[activeSide === "left" ? 13 : 14];
  const shoulder = landmarks?.[activeSide === "left" ? 11 : 12];
  const hoop = metadata?.hoop ?? (prev.hoop.visible ? prev.hoop : emptyHoop());
  const cameraMotionLevel = metadata?.cameraMotionLevel ?? prev.cameraMotionLevel;

  const dtSec =
    prev.lastSeenMs > 0
      ? clamp((timestampMs - prev.lastSeenMs) / 1000, 0.01, 0.35)
      : 0.033;

  // 1. Tespit yoksa: el örtülmesi veya kısa kadraj dışı uçuşta kararlı tahmin sürdür
  if (!detection) {
    const gapMs = prev.lastSeenMs > 0 ? timestampMs - prev.lastSeenMs : 9999;

    // Elde kısa süreli örtülme (<= 450 ms)
    if (prev.status === "in_hand" && gapMs <= 450 && prev.position) {
      const anchor = wrist
        ? {
            x: 0.65 * wrist.x + 0.35 * prev.position.x,
            y: 0.65 * wrist.y + 0.35 * prev.position.y,
          }
        : prev.position;
      const decayedConf = Number(Math.max(0.25, prev.confidence * 0.88).toFixed(2));
      return {
        ...prev,
        occlusionState: "hand_occluded",
        confidence: decayedConf,
        confidenceLevel: toConfidenceLevel(decayedConf),
        position: anchor,
        missedFrames: prev.missedFrames + 1,
        hoop,
        cameraMotionLevel,
        statusNotice: "Top el/vücut tarafından kısmen örtüldü — takip korunuyor.",
      };
    }

    // Uçuşta kısa süreli kadraj çıkışı veya kare düşmesi (üst kenarda tepe yayda 1100ms'ye kadar koru)
    const maxFlightCoastMs =
      prev.position && prev.position.y < 0.16 ? 1100 : 750;
    if (prev.status === "in_flight" && gapMs <= maxFlightCoastMs && prev.position) {
      const coastX = clamp(prev.position.x + prev.velocity.vx * 0.033, 0, 1);
      const coastY = clamp(
        prev.position.y + prev.velocity.vy * 0.033 + 0.5 * 0.9 * 0.033 * 0.033,
        0,
        1
      );
      const decayedConf = Number(Math.max(0.2, prev.confidence * 0.86).toFixed(2));
      const peakPoint =
        !prev.activePeakPoint || coastY < prev.activePeakPoint.y
          ? { x: coastX, y: coastY, tMs: timestampMs }
          : prev.activePeakPoint;

      return {
        ...prev,
        occlusionState: "brief_lost",
        confidence: decayedConf,
        confidenceLevel: toConfidenceLevel(decayedConf),
        position: { x: coastX, y: coastY },
        predictedArc: buildPredictedArc(
          { x: coastX, y: coastY },
          prev.velocity,
          "in_flight"
        ),
        activePeakPoint: peakPoint,
        missedFrames: prev.missedFrames + 1,
        hoop,
        cameraMotionLevel,
        statusNotice:
          "Top kısa süreli kadraj dışında — son yörünge tahmini sürdürülüyor.",
      };
    }

    // Süre aşımı: açık şut varsa dürüst şekilde sonuçlandır ve lastInHandMs'i sıfırla (ikinci şut bölünmesini önle)
    if (gapMs > 650 || prev.status === "searching") {
      let nextMade = prev.verifiedMadeCount;
      let nextMissed = prev.verifiedMissedCount;
      let nextUnverified = prev.unverifiedCount;
      let nextLastShot = prev.lastShot;
      let notice =
        "Top aranıyor — basketbol topu kadraja girdiğinde takip başlar.";

      if (prev.status === "in_flight" && prev.flightConfirmed && prev.trajectory.length >= 2) {
        const finalized = finalizeShot(prev, timestampMs, hoop);
        nextLastShot = finalized.summary;
        if (finalized.outcome === "verified_made") {
          nextMade += 1;
          notice = "Şut tamamlandı: potada isabet doğrulandı.";
        } else if (finalized.outcome === "verified_missed") {
          nextMissed += 1;
          notice = "Şut tamamlandı: potada isabet sağlanamadı.";
        } else {
          nextUnverified += 1;
          const angleTxt =
            finalized.summary.launchAngleDeg !== null
              ? ` (~${finalized.summary.launchAngleDeg}° çıkış)`
              : "";
          notice = hoop.visible
            ? `Şut tamamlandı${angleTxt} — isabet doğrulanamadı.`
            : `Şut tamamlandı${angleTxt} — pota görünmediği için sonuç doğrulanamadı.`;
        }
      }

      return {
        ...prev,
        status: "searching",
        label: "Aranıyor",
        occlusionState: "none",
        confidence: 0,
        confidenceLevel: "Düşük",
        position: null,
        velocity: { vx: 0, vy: 0 },
        trajectory:
          prev.status === "in_flight" && gapMs < 1400 ? prev.trajectory : [],
        predictedArc: [],
        lastInHandMs: prev.status === "in_flight" ? 0 : prev.lastInHandMs,
        lastCountedShotMs: prev.lastCountedShotMs,
        flightFramesCount: 0,
        flightConfirmed: false,
        missedFrames: prev.missedFrames + 1,
        jumpStreak: 0,
        shotPhase:
          nextLastShot && prev.status === "in_flight" && prev.flightConfirmed
            ? "completed"
            : "idle",
        prepStartPoint: null,
        activeReleasePoint: null,
        activePeakPoint: null,
        activeLaunchAngleDeg: null,
        shotCount: prev.shotCount,
        verifiedMadeCount: nextMade,
        verifiedMissedCount: nextMissed,
        unverifiedCount: nextUnverified,
        lastShot: nextLastShot,
        hoop,
        cameraMotionLevel,
        statusNotice: notice,
      };
    }

    return {
      ...prev,
      missedFrames: prev.missedFrames + 1,
      hoop,
      cameraMotionLevel,
    };
  }

  // 2. Ani koordinat sıçrama filtresi (outlier rejection)
  const distToWrist = wrist
    ? Math.hypot(detection.x - wrist.x, detection.y - wrist.y)
    : 1;
  const distToOtherWrist = otherWrist
    ? Math.hypot(detection.x - otherWrist.x, detection.y - otherWrist.y)
    : 1;
  const nearestWristDist = Math.min(distToWrist, distToOtherWrist);
  const handThreshold =
    prev.status === "in_flight"
      ? 0.095
      : Math.max(0.11, Math.min(0.15, detection.radiusNorm * 2.8));
  const nearHand =
    nearestWristDist <= handThreshold &&
    (prev.status !== "in_flight" || timestampMs - prev.lastInHandMs > 600);

  if (prev.position && prev.lastSeenMs > 0) {
    const predictedX = prev.position.x + prev.velocity.vx * dtSec;
    const predictedY = prev.position.y + prev.velocity.vy * dtSec;
    const innovation = Math.hypot(
      detection.x - predictedX,
      detection.y - predictedY
    );
    const maxPlausibleJump = (nearHand ? 0.14 : 0.11) + 2.2 * dtSec;

    // Uçuşta ani geri sıçrama veya yüksek sapmalı sahte kümeyi ele (üst kadraj dönüşü hariç)
    const returningFromTop =
      prev.status === "in_flight" &&
      prev.occlusionState === "brief_lost" &&
      detection.y < 0.25 &&
      detection.x >= prev.position.x - 0.08;

    if (
      !returningFromTop &&
      innovation > maxPlausibleJump &&
      prev.jumpStreak < 1 &&
      detection.confidence < 0.9
    ) {
      return {
        ...prev,
        jumpStreak: prev.jumpStreak + 1,
        hoop,
        cameraMotionLevel,
        statusNotice: prev.statusNotice,
      };
    }
  }

  // 3. Alfa-beta kinematik yumuşatma (koordinat sıçramalarını yumuşat)
  const alpha = nearHand ? 0.72 : 0.78;
  const smoothX =
    prev.position !== null
      ? alpha * detection.x + (1 - alpha) * prev.position.x
      : detection.x;
  const smoothY =
    prev.position !== null
      ? alpha * detection.y + (1 - alpha) * prev.position.y
      : detection.y;

  const rawVx =
    prev.position !== null && prev.lastSeenMs > 0
      ? (smoothX - prev.position.x) / dtSec
      : 0;
  const rawVy =
    prev.position !== null && prev.lastSeenMs > 0
      ? (smoothY - prev.position.y) / dtSec
      : 0;
  const vx = clamp(0.65 * rawVx + 0.35 * prev.velocity.vx, -2.5, 2.5);
  const vy = clamp(0.65 * rawVy + 0.35 * prev.velocity.vy, -2.5, 2.5);

  const aboveReleaseBand = shoulder
    ? smoothY < shoulder.y + 0.08
    : true;
  const recentlyHeld =
    prev.lastInHandMs > 0 && timestampMs - prev.lastInHandMs <= 2200;
  const shotCooldownActive =
    (prev.lastShot !== null && timestampMs - prev.lastShot.endedAtMs < 1100) ||
    (prev.lastCountedShotMs > 0 && timestampMs - prev.lastCountedShotMs < 1400);

  // Şut öncesi hazırlık kontrolü (elde + dirsek bükülü veya atış cebinde)
  const elbowAngle =
    shoulder && elbow && wrist ? angle3PointsDeg(shoulder, elbow, wrist) : null;
  const inPrepPose =
    nearHand &&
    ((elbowAngle !== null && elbowAngle < 122) ||
      (shoulder ? smoothY <= shoulder.y + 0.22 : false));

  // Elde durumu
  if (nearHand) {
    // Önceden doğrulanmış bir uçuş varsa açık şutu sonlandır; tek karelik titreşimi sayma
    let nextMade = prev.verifiedMadeCount;
    let nextMissed = prev.verifiedMissedCount;
    let nextUnverified = prev.unverifiedCount;
    let nextLastShot = prev.lastShot;

    if (prev.status === "in_flight" && prev.flightConfirmed && prev.trajectory.length >= 2) {
      const finalized = finalizeShot(prev, timestampMs, hoop);
      nextLastShot = finalized.summary;
      if (finalized.outcome === "verified_made") nextMade += 1;
      else if (finalized.outcome === "verified_missed") nextMissed += 1;
      else nextUnverified += 1;
    }

    const pt: BallTrajectoryPoint = { x: smoothX, y: smoothY, tMs: timestampMs };
    const nextPhase: ShotPhase = inPrepPose ? "prep" : "idle";
    const prepStart =
      nextPhase === "prep" ? prev.prepStartPoint ?? pt : null;

    return {
      status: "in_hand",
      label: "Elde",
      occlusionState: "none",
      confidence: detection.confidence,
      confidenceLevel: toConfidenceLevel(detection.confidence),
      position: { x: smoothX, y: smoothY },
      velocity: { vx, vy },
      radiusNorm: detection.radiusNorm,
      trajectory: [pt],
      predictedArc: [],
      lastInHandMs: timestampMs,
      lastSeenMs: timestampMs,
      lastCountedShotMs: prev.lastCountedShotMs,
      flightFramesCount: 0,
      flightConfirmed: false,
      missedFrames: 0,
      jumpStreak: 0,
      shotPhase: nextPhase,
      prepStartPoint: prepStart,
      activeReleasePoint: null,
      activePeakPoint: null,
      activeLaunchAngleDeg: null,
      shotCount: prev.shotCount,
      verifiedMadeCount: nextMade,
      verifiedMissedCount: nextMissed,
      unverifiedCount: nextUnverified,
      lastShot: nextLastShot,
      hoop,
      cameraMotionLevel,
      statusNotice:
        nextPhase === "prep"
          ? "Şut hazırlığı algılandı — bırakış bekleniyor."
          : "Top oyuncunun elinde takip ediliyor.",
    };
  }

  // Uçuş durumu (elden ayrılma -> uçuş onayı -> uçuş rotası -> pota sonrası tamamlama)
  const stayInFlight =
    prev.status === "in_flight" ||
    (prev.status === "in_hand" && recentlyHeld && aboveReleaseBand && !shotCooldownActive);

  if (stayInFlight) {
    const pt: BallTrajectoryPoint = { x: smoothX, y: smoothY, tMs: timestampMs };
    const isNewRelease = prev.status !== "in_flight";
    const nextFlightFrames = isNewRelease ? 1 : prev.flightFramesCount + 1;
    const nextTraj = [
      ...prev.trajectory.filter((p) => timestampMs - p.tMs <= 2800),
      pt,
    ].slice(-64);

    const releasePoint = isNewRelease
      ? prev.trajectory[0] ?? pt
      : prev.activeReleasePoint ?? nextTraj[0] ?? pt;

    let peakPoint = prev.activePeakPoint ?? releasePoint;
    if (pt.y < peakPoint.y) peakPoint = pt;

    const launchAngleDeg =
      computeLaunchAngleFromTrajectory(nextTraj) ?? prev.activeLaunchAngleDeg;
    const predictedArc = buildPredictedArc(
      { x: smoothX, y: smoothY },
      { vx, vy },
      "in_flight"
    );

    const separatedEnough = nearestWristDist >= 0.095 || nextFlightFrames >= 3;
    const shouldConfirmShot =
      !prev.flightConfirmed &&
      nextFlightFrames >= 2 &&
      separatedEnough &&
      !shotCooldownActive;
    const flightConfirmed = prev.flightConfirmed || shouldConfirmShot;
    const shotCount = shouldConfirmShot ? prev.shotCount + 1 : prev.shotCount;
    const lastCountedShotMs = shouldConfirmShot
      ? timestampMs
      : prev.lastCountedShotMs;

    // Pota görünürken top pota hizasından aşağı indiğinde şutu tamamla ve isabeti kaydet
    const droppedBelowHoop =
      flightConfirmed &&
      hoop.visible &&
      hoop.rimCenter !== null &&
      nextTraj.length >= 4 &&
      smoothY > hoop.rimCenter.y + 0.14 &&
      vy > 0.1;

    if (droppedBelowHoop) {
      const tempState: BasketballTrackerState = {
        ...prev,
        trajectory: nextTraj,
        shotCount,
        flightConfirmed: true,
        activeReleasePoint: releasePoint,
        activePeakPoint: peakPoint,
        activeLaunchAngleDeg: launchAngleDeg,
      };
      const finalized = finalizeShot(tempState, timestampMs, hoop);
      const nextMade =
        prev.verifiedMadeCount + (finalized.outcome === "verified_made" ? 1 : 0);
      const nextMissed =
        prev.verifiedMissedCount +
        (finalized.outcome === "verified_missed" ? 1 : 0);
      const nextUnverified =
        prev.unverifiedCount + (finalized.outcome === "unverified" ? 1 : 0);
      const notice =
        finalized.outcome === "verified_made"
          ? "Şut tamamlandı: potada isabet doğrulandı."
          : finalized.outcome === "verified_missed"
          ? "Şut tamamlandı: potada isabet sağlanamadı."
          : "Şut tamamlandı — isabet doğrulanamadı.";

      return {
        ...prev,
        status: "searching",
        label: "Aranıyor",
        occlusionState: "none",
        confidence: detection.confidence,
        confidenceLevel: toConfidenceLevel(detection.confidence),
        position: { x: smoothX, y: smoothY },
        velocity: { vx, vy },
        radiusNorm: detection.radiusNorm,
        trajectory: nextTraj,
        predictedArc: [],
        lastInHandMs: 0,
        lastSeenMs: timestampMs,
        lastCountedShotMs,
        flightFramesCount: 0,
        flightConfirmed: false,
        missedFrames: 0,
        jumpStreak: 0,
        shotPhase: "completed",
        prepStartPoint: null,
        activeReleasePoint: null,
        activePeakPoint: null,
        activeLaunchAngleDeg: launchAngleDeg,
        shotCount,
        verifiedMadeCount: nextMade,
        verifiedMissedCount: nextMissed,
        unverifiedCount: nextUnverified,
        lastShot: finalized.summary,
        hoop,
        cameraMotionLevel,
        statusNotice: notice,
      };
    }

    // Pota görünürse ve top çembere/altına ulaştıysa canlı doğrulama kontrol et
    let nextNotice = isNewRelease
      ? "Top elden çıktı — uçuş yörüngesi kaydediliyor."
      : hoop.visible
      ? "Top uçuşta — pota bölgesinde yörünge izleniyor."
      : "Top uçuşta — pota görünmediği için isabet henüz doğrulanamıyor.";

    if (launchAngleDeg !== null && !isNewRelease) {
      nextNotice = hoop.visible
        ? `Top uçuşta (~${launchAngleDeg}° çıkış) — pota ile hizalama izleniyor.`
        : `Top uçuşta (~${launchAngleDeg}° çıkış) — pota kadraj dışı (doğrulanamadı).`;
    }

    return {
      status: "in_flight",
      label: "Uçuşta",
      occlusionState: "none",
      confidence: detection.confidence,
      confidenceLevel: toConfidenceLevel(detection.confidence),
      position: { x: smoothX, y: smoothY },
      velocity: { vx, vy },
      radiusNorm: detection.radiusNorm,
      trajectory: nextTraj,
      predictedArc,
      lastInHandMs: prev.lastInHandMs,
      lastSeenMs: timestampMs,
      lastCountedShotMs,
      flightFramesCount: nextFlightFrames,
      flightConfirmed,
      missedFrames: 0,
      jumpStreak: 0,
      shotPhase: isNewRelease ? "release" : "flight",
      prepStartPoint: prev.prepStartPoint ?? releasePoint,
      activeReleasePoint: releasePoint,
      activePeakPoint: peakPoint,
      activeLaunchAngleDeg: launchAngleDeg,
      shotCount,
      verifiedMadeCount: prev.verifiedMadeCount,
      verifiedMissedCount: prev.verifiedMissedCount,
      unverifiedCount: prev.unverifiedCount,
      lastShot: prev.lastShot,
      hoop,
      cameraMotionLevel,
      statusNotice: nextNotice,
    };
  }

  // Aday var ama ne elde ne de doğrulanmış şut uçuşunda (şut sonrası düşen/bekleyen top)
  return {
    ...prev,
    status: "searching",
    label: "Aranıyor",
    occlusionState: "none",
    confidence: Number((detection.confidence * 0.65).toFixed(2)),
    confidenceLevel: toConfidenceLevel(detection.confidence * 0.65),
    position: { x: smoothX, y: smoothY },
    velocity: { vx, vy },
    radiusNorm: detection.radiusNorm,
    trajectory: [],
    predictedArc: [],
    lastSeenMs: timestampMs,
    lastCountedShotMs: prev.lastCountedShotMs,
    flightFramesCount: 0,
    flightConfirmed: false,
    missedFrames: 0,
    jumpStreak: 0,
    shotPhase: prev.lastShot ? "completed" : "idle",
    hoop,
    cameraMotionLevel,
    statusNotice: prev.lastShot
      ? prev.statusNotice
      : "Top algılandı — atış başlangıcı için el hizası bekleniyor.",
  };
}

/**
 * Basketbol top takip halkasını, uçuş rotasını, tahmini yörüngeyi ve
 * (yalnızca gerçekten görünürse) pota bölgesini 2B tuvale çizer.
 */
export function drawBasketballTrackerOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  tracker: BasketballTrackerState,
  mirror: boolean
): void {
  const mapX = (nx: number) => (mirror ? 1 - nx : nx) * width;
  const mapY = (ny: number) => ny * height;

  // Görünür pota çerçevesi (asla uydurma pota çizilmez)
  if (tracker.hoop.visible && tracker.hoop.box) {
    const bx = mirror
      ? (1 - (tracker.hoop.box.x + tracker.hoop.box.w)) * width
      : tracker.hoop.box.x * width;
    const by = tracker.hoop.box.y * height;
    const bw = tracker.hoop.box.w * width;
    const bh = tracker.hoop.box.h * height;

    ctx.save();
    ctx.strokeStyle = "rgba(16, 185, 129, 0.85)";
    ctx.lineWidth = 2;
    ctx.strokeRect(bx, by, bw, bh);
    if (tracker.hoop.rimCenter) {
      ctx.fillStyle = "#10B981";
      ctx.beginPath();
      ctx.arc(
        mapX(tracker.hoop.rimCenter.x),
        mapY(tracker.hoop.rimCenter.y),
        4,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    ctx.restore();
  }

  // Kaydedilen şut uçuş rotası
  if (tracker.trajectory.length >= 2 && tracker.status === "in_flight") {
    ctx.save();
    ctx.strokeStyle = "rgba(249, 115, 22, 0.9)";
    ctx.lineWidth = Math.max(2.2, width * 0.0042);
    ctx.beginPath();
    tracker.trajectory.forEach((pt, idx) => {
      const px = mapX(pt.x);
      const py = mapY(pt.y);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();

    // Tahmini parabol uzantısı (kesikli çizgi)
    if (tracker.predictedArc.length >= 2) {
      const lastPt = tracker.trajectory[tracker.trajectory.length - 1];
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = "rgba(251, 146, 60, 0.6)";
      ctx.lineWidth = Math.max(1.6, width * 0.003);
      ctx.beginPath();
      ctx.moveTo(mapX(lastPt.x), mapY(lastPt.y));
      tracker.predictedArc.forEach((pt) => {
        ctx.lineTo(mapX(pt.x), mapY(pt.y));
      });
      ctx.stroke();
    }

    // Başlangıç / Bırakış noktası işareti
    if (tracker.activeReleasePoint) {
      ctx.setLineDash([]);
      ctx.fillStyle = "#3B82F6";
      ctx.beginPath();
      ctx.arc(
        mapX(tracker.activeReleasePoint.x),
        mapY(tracker.activeReleasePoint.y),
        4.5,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    ctx.restore();
  }

  // Aktif top takip halkası
  if (tracker.position && tracker.status !== "searching") {
    const cx = mapX(tracker.position.x);
    const cy = mapY(tracker.position.y);
    const radiusPx = Math.max(12, tracker.radiusNorm * Math.min(width, height));
    const isOccluded = tracker.occlusionState !== "none";

    ctx.save();
    ctx.strokeStyle = tracker.status === "in_flight" ? "#F97316" : "#F59E0B";
    ctx.fillStyle = isOccluded
      ? "rgba(245, 158, 11, 0.08)"
      : "rgba(249, 115, 22, 0.16)";
    ctx.lineWidth = 2.5;
    if (isOccluded) ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(cx, cy, radiusPx, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Merkez nişangah noktası
    ctx.setLineDash([]);
    ctx.fillStyle = "#F97316";
    ctx.beginPath();
    ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Güven oranı etiketi (top yanında küçük sade etiket)
    const pct = Math.round(tracker.confidence * 100);
    ctx.font = "600 10px ui-monospace, SFMono-Regular, Menlo, monospace";
    const labelText = isOccluded ? `Tahmini %${pct}` : `Top %${pct}`;
    ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
    const textW = ctx.measureText(labelText).width;
    const tagX = clamp(cx - textW / 2 - 4, 4, Math.max(4, width - textW - 12));
    const tagY = Math.max(18, cy - radiusPx - 8);
    ctx.fillRect(tagX, tagY - 12, textW + 8, 15);
    ctx.fillStyle = "#F8FAFC";
    ctx.fillText(labelText, tagX + 4, tagY - 1);

    ctx.restore();
  }
}
