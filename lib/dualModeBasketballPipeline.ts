import {
  buildDetectorHintsFromLandmarks,
  createInitialBasketballTrackerState,
  detectBasketballFrame,
  updateBasketballTracker,
  type BallTrajectoryPoint,
  type BasketballTrackerState,
  type ShotVerificationOutcome,
} from "./basketballBallTracker";
import {
  defaultBasketballDetectorService,
  type BasketballDetectionFrameResult,
  type BasketballDetectorService,
} from "./basketballDetectorService";
import type { CameraAngleGuide } from "./biomechanicsGuards";
import type { FrameSourceMode } from "./frameSource";
import type { PerformanceTelemetry } from "./adaptivePerformance";
import type { JointMetricReading, PoseLandmark } from "./types";

export interface ShotBiomechanicsReport {
  shotId: number;
  mode: FrameSourceMode;
  startedAtSec: number;
  releaseAtSec: number;
  endedAtSec: number;
  elbowAngleAtPrepDeg: number | null;
  elbowAngleAtReleaseDeg: number | null;
  kneeAngleAtPrepDeg: number | null;
  kneeAngleAtReleaseDeg: number | null;
  shoulderAngleDeg: number | null;
  torsoTiltDeg: number | null;
  wristLiftDelta: number | null;
  coordinationStatus: "dengeli" | "erken_birakis" | "dusuk_bacak_katkisi" | "belirsiz";
  coordinationNote: string;
  launchAngleDeg: number | null;
  trajectory: BallTrajectoryPoint[];
  avgConfidence: number;
  hoopVisible: boolean;
  outcome: ShotVerificationOutcome;
  outcomeLabel: "İsabet" | "İsabet Yok" | "Doğrulanamadı";
  isPredictedOnly: boolean;
  measurementDimension: "3D_world" | "2D_tahmini";
  angleReliabilityWarning: string | null;
}

export interface BasketballWorkoutSummaryReport {
  mode: FrameSourceMode;
  totalShots: number;
  verifiedMadeCount: number;
  verifiedMissedCount: number;
  unverifiedCount: number;
  avgElbowReleaseDeg: number | null;
  avgKneeReleaseDeg: number | null;
  avgTorsoTiltDeg: number | null;
  avgConfidence: number;
  measurementDimension: "3D_world" | "2D_tahmini";
  angleReliabilityNote: string;
  trackingLossEvents: number;
  telemetry: PerformanceTelemetry | null;
  shots: ShotBiomechanicsReport[];
}

interface ActiveShotBiometricsSnapshot {
  prepElbowSamples: number[];
  prepKneeSamples: number[];
  prepTorsoSamples: number[];
  releaseElbowDeg: number | null;
  releaseKneeDeg: number | null;
  releaseShoulderDeg: number | null;
  releaseTorsoDeg: number | null;
  releaseWristLift: number | null;
  confidenceSamples: number[];
  has3DWorld: boolean;
  angleWarningCount: number;
  totalSamples: number;
}

function createEmptySnapshot(): ActiveShotBiometricsSnapshot {
  return {
    prepElbowSamples: [],
    prepKneeSamples: [],
    prepTorsoSamples: [],
    releaseElbowDeg: null,
    releaseKneeDeg: null,
    releaseShoulderDeg: null,
    releaseTorsoDeg: null,
    releaseWristLift: null,
    confidenceSamples: [],
    has3DWorld: false,
    angleWarningCount: 0,
    totalSamples: 0,
  };
}

function avgRounded(values: number[]): number | null {
  if (values.length === 0) return null;
  return Math.round(values.reduce((a, b) => a + b, 0) / values.length);
}

function evaluateShotCoordination(input: {
  elbowRelease: number | null;
  kneeRelease: number | null;
  torsoTilt: number | null;
  isMadeShot?: boolean;
}): {
  status: ShotBiomechanicsReport["coordinationStatus"];
  note: string;
} {
  const { elbowRelease, kneeRelease, torsoTilt, isMadeShot } = input;
  if (elbowRelease === null && kneeRelease === null) {
    return {
      status: "belirsiz",
      note: "Eklem koordinasyonu için yeterli pose örneği alınamadı.",
    };
  }
  if (kneeRelease !== null && kneeRelease < 135 && elbowRelease !== null && elbowRelease > 150) {
    return {
      status: "dusuk_bacak_katkisi",
      note: isMadeShot
        ? "İsabetli şut; bir sonraki atışta diz açılımını üst vücut zamanlamasıyla daha eşzamanlı tamamlayabilirsiniz."
        : "Bırakış anında diz açılımı sınırlı kaldı; alt-üst vücut zamanlamasını senkronize edin.",
    };
  }
  if (elbowRelease !== null && elbowRelease < 142) {
    return {
      status: "erken_birakis",
      note: isMadeShot
        ? "İsabetli şut; bir sonraki atışta dirseği yukarı tam uzatarak bırakış istikrarını artırabilirsiniz."
        : "Dirsek tam uzanıma ulaşmadan erken bırakış tespit edildi.",
    };
  }
  if (torsoTilt !== null && torsoTilt > 24) {
    return {
      status: "erken_birakis",
      note: isMadeShot
        ? `İsabetli şut; bir sonraki atışta dikey gövde dengesini (${torsoTilt}°) biraz daha sabit tutmanız tutarlılığı artırır.`
        : `Gövde eğimi yüksek (${torsoTilt}°) — dikey dengeyi koruyun.`,
    };
  }
  return {
    status: "dengeli",
    note: isMadeShot
      ? "İsabetli şut; alt ve üst ekstremite bırakış koordinasyonu dengeli."
      : "Alt ve üst ekstremite bırakış koordinasyonu dengeli.",
  };
}

/**
 * Canlı kamera ve video yükleme modları için şut bazlı ve genel
 * basketbol biyomekanik performans raporunu biriktirir.
 */
export class BasketballShotReportAccumulator {
  private shots: ShotBiomechanicsReport[] = [];
  private activeSnap: ActiveShotBiometricsSnapshot = createEmptySnapshot();
  private recordedShotIds = new Set<number>();
  private trackingLossEvents = 0;
  private prevWasDetected = false;
  private any3DWorld = false;
  private angleWarningSeen = false;

  reset(): void {
    this.shots = [];
    this.activeSnap = createEmptySnapshot();
    this.recordedShotIds.clear();
    this.trackingLossEvents = 0;
    this.prevWasDetected = false;
    this.any3DWorld = false;
    this.angleWarningSeen = false;
  }

  recordFrame(input: {
    mode: FrameSourceMode;
    tracker: BasketballTrackerState;
    metrics: JointMetricReading[];
    torsoTiltDeg: number | null;
    wristAboveShoulderDelta: number | null;
    hasWorldLandmarks: boolean;
    cameraAngleGuide: CameraAngleGuide | null;
  }): ShotBiomechanicsReport[] {
    const {
      mode,
      tracker,
      metrics,
      torsoTiltDeg,
      wristAboveShoulderDelta,
      hasWorldLandmarks,
      cameraAngleGuide,
    } = input;

    if (hasWorldLandmarks) this.any3DWorld = true;
    if (cameraAngleGuide?.status === "warning") this.angleWarningSeen = true;

    if (tracker.position && tracker.occlusionState === "none") {
      this.prevWasDetected = true;
    } else if (this.prevWasDetected && tracker.status !== "searching") {
      this.trackingLossEvents += 1;
      this.prevWasDetected = false;
    }

    const elbow = metrics.find((m) => m.id === "elbow")?.angle ?? null;
    const knee = metrics.find((m) => m.id === "knee")?.angle ?? null;
    const shoulder = metrics.find((m) => m.id === "shoulder")?.angle ?? null;

    if (tracker.status === "in_hand") {
      this.activeSnap.totalSamples += 1;
      if (hasWorldLandmarks) this.activeSnap.has3DWorld = true;
      if (cameraAngleGuide?.status === "warning") {
        this.activeSnap.angleWarningCount += 1;
      }
      if (elbow !== null) this.activeSnap.prepElbowSamples.push(elbow);
      if (knee !== null) this.activeSnap.prepKneeSamples.push(knee);
      if (torsoTiltDeg !== null) this.activeSnap.prepTorsoSamples.push(torsoTiltDeg);
      this.activeSnap.confidenceSamples.push(tracker.confidence);
    } else if (tracker.status === "in_flight") {
      this.activeSnap.totalSamples += 1;
      if (hasWorldLandmarks) this.activeSnap.has3DWorld = true;
      if (cameraAngleGuide?.status === "warning") {
        this.activeSnap.angleWarningCount += 1;
      }
      if (this.activeSnap.releaseElbowDeg === null && elbow !== null) {
        this.activeSnap.releaseElbowDeg = elbow;
      }
      if (this.activeSnap.releaseKneeDeg === null && knee !== null) {
        this.activeSnap.releaseKneeDeg = knee;
      }
      if (this.activeSnap.releaseShoulderDeg === null && shoulder !== null) {
        this.activeSnap.releaseShoulderDeg = shoulder;
      }
      if (this.activeSnap.releaseTorsoDeg === null && torsoTiltDeg !== null) {
        this.activeSnap.releaseTorsoDeg = torsoTiltDeg;
      }
      if (
        this.activeSnap.releaseWristLift === null &&
        wristAboveShoulderDelta !== null
      ) {
        this.activeSnap.releaseWristLift = Number(
          wristAboveShoulderDelta.toFixed(3)
        );
      }
      this.activeSnap.confidenceSamples.push(tracker.confidence);
    }

    const lastShot = tracker.lastShot;
    if (lastShot && lastShot.id > 0 && !this.recordedShotIds.has(lastShot.id)) {
      this.recordedShotIds.add(lastShot.id);

      const prepElbow = avgRounded(this.activeSnap.prepElbowSamples);
      const prepKnee = avgRounded(this.activeSnap.prepKneeSamples);
      const releaseElbow = this.activeSnap.releaseElbowDeg ?? elbow;
      const releaseKnee = this.activeSnap.releaseKneeDeg ?? knee;
      const torsoVal =
        this.activeSnap.releaseTorsoDeg ??
        avgRounded(this.activeSnap.prepTorsoSamples) ??
        torsoTiltDeg;

      const coord = evaluateShotCoordination({
        elbowRelease: releaseElbow,
        kneeRelease: releaseKnee,
        torsoTilt: torsoVal,
        isMadeShot: lastShot.outcome === "verified_made",
      });

      const poorAngle =
        this.activeSnap.totalSamples > 0 &&
        this.activeSnap.angleWarningCount / this.activeSnap.totalSamples > 0.5;
      const dim: ShotBiomechanicsReport["measurementDimension"] = this.activeSnap
        .has3DWorld
        ? "3D_world"
        : "2D_tahmini";

      let reliabilityWarning: string | null = null;
      if (poorAngle) {
        reliabilityWarning =
          "Kamera açısı yetersiz — açı ölçümleri tahmini doğruluktadır.";
      } else if (dim === "2D_tahmini") {
        reliabilityWarning =
          "2B görüntüden hesaplanan tahmini açılar (3B derinlik doğrulaması yok).";
      }

      const avgConf =
        this.activeSnap.confidenceSamples.length > 0
          ? Number(
              (
                this.activeSnap.confidenceSamples.reduce((a, b) => a + b, 0) /
                this.activeSnap.confidenceSamples.length
              ).toFixed(2)
            )
          : tracker.confidence;

      const originMs = lastShot.startedAtMs;
      const report: ShotBiomechanicsReport = {
        shotId: lastShot.id,
        mode,
        startedAtSec: Number(
          Math.max(0, (lastShot.startPoint.tMs - originMs) / 1000).toFixed(2)
        ),
        releaseAtSec: Number(
          Math.max(0, (lastShot.releasePoint.tMs - originMs) / 1000).toFixed(2)
        ),
        endedAtSec: Number(
          Math.max(0, (lastShot.endedAtMs - originMs) / 1000).toFixed(2)
        ),
        elbowAngleAtPrepDeg: prepElbow,
        elbowAngleAtReleaseDeg: releaseElbow,
        kneeAngleAtPrepDeg: prepKnee,
        kneeAngleAtReleaseDeg: releaseKnee,
        shoulderAngleDeg: this.activeSnap.releaseShoulderDeg ?? shoulder,
        torsoTiltDeg: torsoVal,
        wristLiftDelta: this.activeSnap.releaseWristLift,
        coordinationStatus: coord.status,
        coordinationNote: coord.note,
        launchAngleDeg: lastShot.launchAngleDeg,
        trajectory: lastShot.trajectory ?? [],
        avgConfidence: avgConf,
        hoopVisible: lastShot.hoopVisible,
        outcome: lastShot.outcome,
        outcomeLabel: lastShot.outcomeLabel,
        isPredictedOnly: lastShot.outcome === "unverified",
        measurementDimension: dim,
        angleReliabilityWarning: reliabilityWarning,
      };

      this.shots.push(report);
      this.activeSnap = createEmptySnapshot();
    }

    return this.shots;
  }

  getTrackingLossEvents(): number {
    return this.trackingLossEvents;
  }

  getShots(): ShotBiomechanicsReport[] {
    return this.shots;
  }

  buildSummaryReport(
    mode: FrameSourceMode,
    tracker: BasketballTrackerState,
    telemetry: PerformanceTelemetry | null
  ): BasketballWorkoutSummaryReport {
    const elbowList = this.shots
      .map((s) => s.elbowAngleAtReleaseDeg)
      .filter((v): v is number => v !== null);
    const kneeList = this.shots
      .map((s) => s.kneeAngleAtReleaseDeg)
      .filter((v): v is number => v !== null);
    const torsoList = this.shots
      .map((s) => s.torsoTiltDeg)
      .filter((v): v is number => v !== null);
    const confList = this.shots.map((s) => s.avgConfidence);

    const dim: BasketballWorkoutSummaryReport["measurementDimension"] = this
      .any3DWorld
      ? "3D_world"
      : "2D_tahmini";
    const angleNote = this.angleWarningSeen
      ? "Oturumda kamera açısı zaman zaman yan/çapraz kaldı; eklem açıları bu karelerde sınırlı güvenilirliktedir."
      : dim === "3D_world"
      ? "MediaPipe 3B worldLandmarks ile açı ölçümü desteklendi."
      : "2B projeksiyondan tahmini açı ölçümü (kesin 3B derinlik sonucu değildir).";

    return {
      mode,
      totalShots: Math.max(tracker.shotCount, this.shots.length),
      verifiedMadeCount: tracker.verifiedMadeCount,
      verifiedMissedCount: tracker.verifiedMissedCount,
      unverifiedCount: tracker.unverifiedCount,
      avgElbowReleaseDeg: avgRounded(elbowList),
      avgKneeReleaseDeg: avgRounded(kneeList),
      avgTorsoTiltDeg: avgRounded(torsoList),
      avgConfidence:
        confList.length > 0
          ? Number(
              (confList.reduce((a, b) => a + b, 0) / confList.length).toFixed(2)
            )
          : tracker.confidence,
      measurementDimension: dim,
      angleReliabilityNote: angleNote,
      trackingLossEvents: this.trackingLossEvents,
      telemetry,
      shots: this.shots,
    };
  }
}

/**
 * Hem LiveCameraSource hem UploadedVideoSource kareleri için aynı 7 adımlı
 * basketbol algılama + takip akışını çalıştıran saf motor yardımcı fonksiyonu.
 */
export function runSharedBasketballFrameStep(input: {
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  prevLuma: Uint8ClampedArray | null;
  currentLumaOut?: Uint8ClampedArray;
  dtMs: number;
  timestampMs: number;
  tracker: BasketballTrackerState;
  landmarks?: PoseLandmark[];
  activeSide: "left" | "right";
  detector?: BasketballDetectorService;
}): {
  detection: BasketballDetectionFrameResult;
  nextTracker: BasketballTrackerState;
} {
  const detection = detectBasketballFrame(
    {
      rgba: input.rgba,
      width: input.width,
      height: input.height,
      prevLuma: input.prevLuma,
      currentLumaOut: input.currentLumaOut,
      dtMs: input.dtMs,
      tracker: input.tracker,
      landmarks: input.landmarks,
      activeSide: input.activeSide,
    },
    input.detector ?? defaultBasketballDetectorService
  );

  const nextTracker = updateBasketballTracker(
    input.tracker,
    detection.ball,
    input.landmarks,
    input.activeSide,
    input.timestampMs,
    {
      hoop: detection.hoop,
      cameraMotionLevel: detection.cameraMotionLevel,
    }
  );

  return { detection, nextTracker };
}

export { buildDetectorHintsFromLandmarks, createInitialBasketballTrackerState };
