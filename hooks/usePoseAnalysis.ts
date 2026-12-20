"use client";

import type { PoseLandmarker } from "@mediapipe/tasks-vision";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  assessCameraAngleQuality,
  computeTorsoTiltFromVerticalDeg,
  createInitialPoseContext,
  drawSkeletonOverlay,
  evaluateBranchValidationGate,
  evaluatePoseFrame,
  POSE_INDEX,
  type BranchValidationSample,
  type CameraAngleGuide,
  type PoseStateContext,
} from "@/lib/biomechanics";
import { hasValidTorsoLandmarksForRecording } from "@/lib/biomechanicsGuards";
import {
  buildDetectorHintsFromLandmarks,
  createInitialBasketballTrackerState,
  drawBasketballTrackerOverlay,
  updateBasketballTracker,
  type BasketballTrackerState,
} from "@/lib/basketballBallTracker";
import {
  AdaptivePerformanceController,
  type PerformanceTelemetry,
} from "@/lib/adaptivePerformance";
import { BallDetectorWorkerClient } from "@/lib/ballDetectorWorkerClient";
import {
  BasketballShotReportAccumulator,
  type BasketballWorkoutSummaryReport,
  type ShotBiomechanicsReport,
} from "@/lib/dualModeBasketballPipeline";
import { createFrameSource, type FrameSource } from "@/lib/frameSource";
import type { LiveSkeleton3DPayload } from "@/components/Skeleton3DViewer";
import {
  compareSessionFramesWithCalibration,
  resolveCalibratedMetricConfigs,
} from "@/lib/calibration";
import {
  compareFramesWithReferenceDtw,
  type DtwReferenceComparison,
} from "@/lib/dtwComparison";
import { EXERCISES } from "@/lib/exercises";
import {
  alignSkeletonFramesToActiveWindow,
  segmentActiveVideoFrames,
  type ActiveVideoWindowSummary,
  type VideoFrameTelemetry,
} from "@/lib/shotSegmentation";
import type {
  AnalysisSourceMode,
  CalibrationProfileRecord,
  CameraFacingMode,
  CameraStatus,
  CoachingLogEntry,
  ExerciseId,
  JointMetricReading,
  PoseModelComplexity,
  RecordedSkeletonFrame,
  SessionMetricSummary,
  ShotOutcome,
  ThemeMode,
  WorkoutSession,
} from "@/lib/types";
import {
  detectPoseForVideo,
  getPoseLandmarker,
} from "@/services/poseLandmarkerService";

interface UsePoseAnalysisOptions {
  exerciseId: ExerciseId;
  mirrorCamera: boolean;
  theme: ThemeMode;
  targetGoal?: number;
  calibrationProfile?: CalibrationProfileRecord | null;
  shotOutcome?: ShotOutcome;
  onVoiceCue?: (message: string, force?: boolean) => void;
  onSessionComplete?: (session: WorkoutSession) => void;
}

const MAX_RECORDED_SKELETON_FRAMES = 450;
const SKELETON_SAMPLE_INTERVAL_MS = 100;

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function isVideoAtEnd(video: HTMLVideoElement): boolean {
  return (
    video.ended ||
    (Number.isFinite(video.duration) &&
      video.duration > 0 &&
      video.currentTime >= video.duration - 0.05)
  );
}

function isVideoMidPaused(video: HTMLVideoElement | null): boolean {
  if (!video) return false;
  return video.paused && !isVideoAtEnd(video) && video.currentTime > 0;
}

interface SessionTelemetryAccumulator {
  metricStats: Record<
    string,
    { sum: number; count: number; min: number; max: number }
  >;
  errorCounts: Record<string, number>;
  validFormSeconds: number;
  lastPoseFrameMs: number | null;
  incompleteReps: number;
}

function createEmptyTelemetry(): SessionTelemetryAccumulator {
  return {
    metricStats: {},
    errorCounts: {},
    validFormSeconds: 0,
    lastPoseFrameMs: null,
    incompleteReps: 0,
  };
}

export function createUniqueSessionId(prefix = "sess"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function buildIdleMetrics(
  exerciseId: ExerciseId,
  calibrationProfile?: CalibrationProfileRecord | null
): JointMetricReading[] {
  return resolveCalibratedMetricConfigs(exerciseId, calibrationProfile).metrics.map(
    (m) => ({
      ...m,
      angle: null,
      status: "idle",
    })
  );
}

function formatNowTime(): string {
  return new Date().toLocaleTimeString("tr-TR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

const emptySubscribe = () => () => {};

function getHardwareCameraStatus(): CameraStatus {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    return "unsupported";
  }
  return "ready";
}

export function usePoseAnalysis({
  exerciseId,
  mirrorCamera,
  theme,
  targetGoal,
  calibrationProfile,
  shotOutcome,
  onVoiceCue,
  onSessionComplete,
}: UsePoseAnalysisOptions) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const landmarkerRef = useRef<PoseLandmarker | null>(null);

  const hardwareStatus = useSyncExternalStore(
    emptySubscribe,
    getHardwareCameraStatus,
    () => "standby" as CameraStatus
  );

  const [runtimeCameraStatus, setRuntimeCameraStatus] =
    useState<CameraStatus | null>(null);
  const cameraStatus = runtimeCameraStatus ?? hardwareStatus;

  const [sourceMode, setSourceMode] = useState<AnalysisSourceMode>("camera");
  const [facingMode, setFacingMode] = useState<CameraFacingMode>("user");
  const [modelComplexity, setModelComplexityState] =
    useState<PoseModelComplexity>("lite");
  const [fatigueDetected, setFatigueDetected] = useState(false);
  const [activeWindowInfo, setActiveWindowInfo] =
    useState<ActiveVideoWindowSummary | null>(null);
  const [videoObjectUrl, setVideoObjectUrl] = useState<string | null>(null);
  const [videoFileName, setVideoFileName] = useState<string | null>(null);
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  const [isVideoPaused, setIsVideoPaused] = useState(false);
  const [videoCurrentTime, setVideoCurrentTime] = useState(0);
  const [videoDuration, setVideoDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<0.5 | 1>(1);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const isAnalyzingRef = useRef(false);
  const setAnalyzingState = useCallback((next: boolean) => {
    isAnalyzingRef.current = next;
    setIsAnalyzing(next);
  }, []);
  const [isModelLoading, setIsModelLoading] = useState(false);
  const [poseDetected, setPoseDetected] = useState(false);
  const [outOfFrameWarning, setOutOfFrameWarning] = useState(false);
  const [cameraAngleGuide, setCameraAngleGuide] =
    useState<CameraAngleGuide | null>(null);
  const [ballTracker, setBallTracker] = useState<BasketballTrackerState>(
    createInitialBasketballTrackerState
  );
  const [lastSummary, setLastSummary] = useState<WorkoutSession | null>(null);
  const [dtwComparison, setDtwComparison] =
    useState<DtwReferenceComparison | null>(null);
  const [shotReports, setShotReports] = useState<ShotBiomechanicsReport[]>([]);
  const [workoutReport, setWorkoutReport] =
    useState<BasketballWorkoutSummaryReport | null>(null);
  const [perfTelemetry, setPerfTelemetry] = useState<PerformanceTelemetry>(() =>
    new AdaptivePerformanceController().getTelemetry()
  );
  const [activeSide, setActiveSide] = useState<"left" | "right">("right");
  const [metrics, setMetrics] = useState<JointMetricReading[]>(() =>
    buildIdleMetrics(exerciseId, calibrationProfile)
  );
  const [repCount, setRepCount] = useState(0);
  const [validHoldSeconds, setValidHoldSeconds] = useState(0);
  const [formScore, setFormScore] = useState<number | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [fps, setFps] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [coachingLogs, setCoachingLogs] = useState<CoachingLogEntry[]>([
    {
      id: "init-1",
      timestamp: "--:--:--",
      message:
        "Stüdyo beklemede. Canlı kamera veya video yükleme modundan MediaPipe iskelet analizini başlatabilirsiniz.",
      severity: "info",
    },
  ]);

  const poseContextRef = useRef<PoseStateContext>(createInitialPoseContext());
  const repCountRef = useRef(0);
  const scoreAccumulatorRef = useRef<number[]>([]);
  const primaryAngleAccumulatorRef = useRef<number[]>([]);
  const startTimeRef = useRef<number>(0);
  const lastVideoTimeRef = useRef<number>(-1);
  const lastUiSyncRef = useRef<number>(0);
  const lastDtwSyncRef = useRef<number>(0);
  const lastLogTimeRef = useRef<number>(0);
  const frameCountRef = useRef<number>(0);
  const fpsWindowStartRef = useRef<number>(0);
  const hasValidPoseRef = useRef<boolean>(false);
  const lastPoseDetectedAtRef = useRef<number>(0);
  const lastOutOfFrameCueAtRef = useRef<number>(0);
  const trackEndedCleanupRef = useRef<(() => void) | null>(null);
  const sessionTelemetryRef = useRef<SessionTelemetryAccumulator>(
    createEmptyTelemetry()
  );

  const sourceModeRef = useRef<AnalysisSourceMode>("camera");
  const facingModeRef = useRef<CameraFacingMode>("user");
  const modelComplexityRef = useRef<PoseModelComplexity>("lite");
  const targetGoalRef = useRef<number>(
    targetGoal ?? (EXERCISES[exerciseId].isStaticHold ? 30 : 12)
  );
  const calibrationProfileRef = useRef<CalibrationProfileRecord | null | undefined>(
    calibrationProfile
  );
  const shotOutcomeRef = useRef<ShotOutcome | undefined>(shotOutcome);
  const branchSamplesRef = useRef<BranchValidationSample[]>([]);
  const cameraYawRef = useRef<number | undefined>(undefined);
  const ballTrackerRef = useRef<BasketballTrackerState>(
    createInitialBasketballTrackerState()
  );
  const ballSampleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const ballWorkerClientRef = useRef<BallDetectorWorkerClient | null>(null);
  const frameSourceRef = useRef<FrameSource | null>(null);
  const perfControllerRef = useRef<AdaptivePerformanceController>(
    new AdaptivePerformanceController()
  );
  const shotAccumulatorRef = useRef<BasketballShotReportAccumulator>(
    new BasketballShotReportAccumulator()
  );
  const ballLastFrameMsRef = useRef<number>(0);
  const skeletonRecorderRef = useRef<{
    lastSampleMs: number;
    sampleStepMs: number;
    frames: RecordedSkeletonFrame[];
    filteredOutCount: number;
  }>({
    lastSampleMs: 0,
    sampleStepMs: SKELETON_SAMPLE_INTERVAL_MS,
    frames: [],
    filteredOutCount: 0,
  });
  const activeSessionIdRef = useRef<string>(createUniqueSessionId());
  const hasSavedSessionRef = useRef<boolean>(false);
  const videoObjectUrlRef = useRef<string | null>(null);
  const playbackRateRef = useRef<0.5 | 1>(1);
  const activeVideoDurationMsRef = useRef<number>(0);
  const evalClockMsRef = useRef<number>(1000);
  const videoFramesRef = useRef<VideoFrameTelemetry[]>([]);
  const prevVideoWristRef = useRef<{
    x: number;
    y: number;
    timeSec: number;
  } | null>(null);
  const videoLoadTokenRef = useRef<number>(0);

  const onVoiceCueRef = useRef(onVoiceCue);
  const themeRef = useRef(theme);
  const mirrorRef = useRef(mirrorCamera);
  const livePoseListenersRef = useRef<
    Set<(payload: LiveSkeleton3DPayload | null) => void>
  >(new Set());
  const live3DPayloadRef = useRef<LiveSkeleton3DPayload>({
    landmarks: [],
    worldLandmarks: undefined,
    mirror: mirrorCamera,
    activeSide: "right",
    hasWarning: false,
  });

  const emitLivePose = useCallback((payload: LiveSkeleton3DPayload | null) => {
    livePoseListenersRef.current.forEach((listener) => listener(payload));
  }, []);

  const subscribeLivePose = useCallback(
    (listener: (payload: LiveSkeleton3DPayload | null) => void) => {
      livePoseListenersRef.current.add(listener);
      return () => {
        livePoseListenersRef.current.delete(listener);
      };
    },
    []
  );

  useEffect(() => {
    onVoiceCueRef.current = onVoiceCue;
  }, [onVoiceCue]);

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    mirrorRef.current = mirrorCamera;
  }, [mirrorCamera]);

  useEffect(() => {
    targetGoalRef.current =
      targetGoal ?? (EXERCISES[exerciseId].isStaticHold ? 30 : 12);
  }, [exerciseId, targetGoal]);

  useEffect(() => {
    calibrationProfileRef.current = calibrationProfile;
  }, [calibrationProfile]);

  useEffect(() => {
    shotOutcomeRef.current = shotOutcome;
  }, [shotOutcome]);

  const setModelComplexity = useCallback((next: PoseModelComplexity) => {
    modelComplexityRef.current = next;
    setModelComplexityState(next);
  }, []);

  const pushLog = useCallback(
    (message: string, severity: CoachingLogEntry["severity"] = "info") => {
      const entry: CoachingLogEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: formatNowTime(),
        message,
        severity,
      };
      setCoachingLogs((prev) => [entry, ...prev].slice(0, 24));
    },
    []
  );

  const resetForExercise = useCallback(
    (nextExerciseId: ExerciseId) => {
      poseContextRef.current = createInitialPoseContext();
      repCountRef.current = 0;
      scoreAccumulatorRef.current = [];
      primaryAngleAccumulatorRef.current = [];
      hasValidPoseRef.current = false;
      lastPoseDetectedAtRef.current = 0;
      sessionTelemetryRef.current = createEmptyTelemetry();
      skeletonRecorderRef.current = {
        lastSampleMs: 0,
        sampleStepMs: SKELETON_SAMPLE_INTERVAL_MS,
        frames: [],
        filteredOutCount: 0,
      };
      activeSessionIdRef.current = createUniqueSessionId();
      hasSavedSessionRef.current = false;
      setRepCount(0);
      setValidHoldSeconds(0);
      setFormScore(null);
      setElapsedSeconds(0);
      setPoseDetected(false);
      setOutOfFrameWarning(false);
      setFatigueDetected(false);
      branchSamplesRef.current = [];
      cameraYawRef.current = undefined;
      setCameraAngleGuide(null);
      ballTrackerRef.current = createInitialBasketballTrackerState();
      ballWorkerClientRef.current?.resetHistory();
      shotAccumulatorRef.current.reset();
      perfControllerRef.current.reset();
      frameSourceRef.current?.resetClock();
      ballLastFrameMsRef.current = 0;
      setBallTracker(ballTrackerRef.current);
      setShotReports([]);
      setWorkoutReport(null);
      setPerfTelemetry(perfControllerRef.current.getTelemetry());
      setDtwComparison(null);
      setLastSummary(null);
      emitLivePose(null);
      setMetrics(buildIdleMetrics(nextExerciseId, calibrationProfileRef.current));
      pushLog(
        `${EXERCISES[nextExerciseId].label} seçildi. ${EXERCISES[nextExerciseId].cameraPlacement}.`,
        "info"
      );
    },
    [emitLivePose, pushLog]
  );

  const revokeVideoObjectUrl = useCallback(() => {
    if (videoObjectUrlRef.current) {
      URL.revokeObjectURL(videoObjectUrlRef.current);
      videoObjectUrlRef.current = null;
    }
    setVideoObjectUrl(null);
    setVideoFileName(null);
    setVideoCurrentTime(0);
    setVideoDuration(0);
    setIsVideoPlaying(false);
    setIsVideoPaused(false);
  }, []);

  const stopMediaTracks = useCallback((clearVideoSrc = false) => {
    if (trackEndedCleanupRef.current) {
      trackEndedCleanupRef.current();
      trackEndedCleanupRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.srcObject = null;
      if (clearVideoSrc) {
        videoRef.current.removeAttribute("src");
        videoRef.current.load();
      }
    }
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
  }, []);

  const stopAnalysis = useCallback(
    (saveIfMeaningful = true) => {
      videoLoadTokenRef.current += 1;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      stopMediaTracks(false);

      const durationSec =
        sourceModeRef.current === "video"
          ? Math.max(
              1,
              Math.round(activeVideoDurationMsRef.current / 1000) ||
                Math.round(videoRef.current?.currentTime || 0)
            )
          : startTimeRef.current
          ? Math.max(1, Math.round((performance.now() - startTimeRef.current) / 1000))
          : 0;

      const isPlankHold = EXERCISES[exerciseId].isStaticHold;
      const validPlankSec = Math.floor(poseContextRef.current.holdValidSeconds);
      const telemetry = sessionTelemetryRef.current;
      const incompleteReps = telemetry.incompleteReps;
      const recordedReps = isPlankHold
        ? validPlankSec >= 5
          ? Math.max(1, Math.round(validPlankSec / 15))
          : 0
        : repCountRef.current;

      const hasMeaningfulSession =
        recordedReps > 0 ||
        incompleteReps > 0 ||
        validPlankSec >= 1 ||
        scoreAccumulatorRef.current.length >= 10;

      const hadValidPose = hasValidPoseRef.current;

      const finalGate = evaluateBranchValidationGate({
        exerciseId,
        samples: branchSamplesRef.current,
        repCount: recordedReps,
        incompleteReps,
        isFinalCheck: true,
      });

      if (saveIfMeaningful && !finalGate.valid && finalGate.message) {
        setLastSummary(null);
        setErrorMessage(finalGate.message);
        pushLog(finalGate.message, "warning");
        onVoiceCueRef.current?.(finalGate.message, true);
      } else if (scoreAccumulatorRef.current.length > 0 || hadValidPose) {
        const isVideoSession =
          sourceModeRef.current === "video" &&
          videoFramesRef.current.length > 0;
        const segmentedVideo = isVideoSession
          ? segmentActiveVideoFrames(videoFramesRef.current)
          : null;

        const avgScore = segmentedVideo
          ? segmentedVideo.avgScore
          : scoreAccumulatorRef.current.length > 0
          ? Math.round(
              scoreAccumulatorRef.current.reduce((a, b) => a + b, 0) /
                scoreAccumulatorRef.current.length
            )
          : 0;
        const avgPrimary = segmentedVideo
          ? segmentedVideo.avgPrimary
          : primaryAngleAccumulatorRef.current.length > 0
          ? Math.round(
              primaryAngleAccumulatorRef.current.reduce((a, b) => a + b, 0) /
                primaryAngleAccumulatorRef.current.length
            )
          : null;

        const activeMetricStats = segmentedVideo
          ? segmentedVideo.metricStats
          : telemetry.metricStats;

        const calibratedConfig = resolveCalibratedMetricConfigs(
          exerciseId,
          calibrationProfileRef.current
        );
        const metricsSummary: SessionMetricSummary[] = calibratedConfig.metrics.map(
          (m) => {
            const stat = activeMetricStats[m.id];
            if (!stat || stat.count === 0) {
              return {
                id: m.id,
                label: m.label,
                unit: m.unit,
                targetMin: m.targetMin,
                targetMax: m.targetMax,
                avgAngle: null,
                minAngle: null,
                maxAngle: null,
              };
            }
            return {
              id: m.id,
              label: m.label,
              unit: m.unit,
              targetMin: m.targetMin,
              targetMax: m.targetMax,
              avgAngle: Math.round(stat.sum / stat.count),
              minAngle: Math.round(stat.min),
              maxAngle: Math.round(stat.max),
            };
          }
        );

        setActiveWindowInfo(segmentedVideo ? segmentedVideo.windowSummary : null);
        if (segmentedVideo?.windowSummary.trimmed) {
          pushLog(
            `Aktif pencere: ${segmentedVideo.windowSummary.startSec.toFixed(1)} sn – ${segmentedVideo.windowSummary.endSec.toFixed(1)} sn (bekleme kareleri hariç tutuldu).`,
            "info"
          );
        }

        const detectedErrors = Object.entries(telemetry.errorCounts).map(
          ([msg, count]) => (count > 1 ? `${msg} (${count} kez)` : msg)
        );

        const validHoldSec = Math.round(
          isPlankHold
            ? poseContextRef.current.holdValidSeconds
            : telemetry.validFormSeconds
        );
        const correctReps = isPlankHold ? recordedReps : repCountRef.current;

        const rawRecorderFrames = skeletonRecorderRef.current.frames;
        const filteredVisibilityCount = skeletonRecorderRef.current.filteredOutCount;
        const alignedWindowResult =
          isVideoSession && segmentedVideo
            ? alignSkeletonFramesToActiveWindow(
                rawRecorderFrames,
                segmentedVideo.windowSummary
              )
            : alignSkeletonFramesToActiveWindow(rawRecorderFrames, null);
        const recordedSkeleton = alignedWindowResult.alignedFrames;

        if (filteredVisibilityCount > 0) {
          pushLog(
            `İskelet kaydında düşük görünürlüklü/geçersiz ${filteredVisibilityCount} kare elendi (${recordedSkeleton.length} geçerli kare korundu).`,
            "info"
          );
        }
        if (alignedWindowResult.droppedOutsideWindowCount > 0) {
          pushLog(
            `Video aktif pencere hizalamasında pencere dışı ${alignedWindowResult.droppedOutsideWindowCount} iskelet karesi dışlandı.`,
            "info"
          );
        }

        setDtwComparison(
          compareFramesWithReferenceDtw(
            recordedSkeleton,
            exerciseId,
            calibrationProfileRef.current
          )
        );
        const dtwMatch = compareSessionFramesWithCalibration(
          recordedSkeleton,
          exerciseId,
          calibrationProfileRef.current
        );
        const dtwNote = dtwMatch
          ? ` Kişisel DTW eğri uyumu %${dtwMatch.similarityScore} (ort. sapma ${dtwMatch.normalizedMeanErrorDeg}°).`
          : "";

        const baseSummaryText = isPlankHold
          ? `${EXERCISES[exerciseId].label} oturumunda ${durationSec} sn toplam sürede ${validHoldSec} sn geçerli duruş korundu; ortalama form puanı ${avgScore}/100.`
          : `${EXERCISES[exerciseId].label} oturumunda ${correctReps} doğru tekrar${
              incompleteReps > 0 ? ` ve ${incompleteReps} eksik/hatalı tekrar` : ""
            } ölçüldü; doğru formda kalma süresi ${validHoldSec} sn, ortalama form puanı ${avgScore}/100.`;
        const summaryText = `${baseSummaryText}${dtwNote}`;

        const sessionId =
          activeSessionIdRef.current || createUniqueSessionId();

        const builtSession: WorkoutSession = {
          id: sessionId,
          dateIso: new Date().toISOString(),
          exerciseId,
          exerciseLabel: EXERCISES[exerciseId].label,
          reps: recordedReps,
          formScore: avgScore,
          durationSeconds: durationSec,
          avgPrimaryAngle: avgPrimary,
          notes: summaryText,
          correctReps,
          incorrectReps: incompleteReps,
          validHoldSeconds: validHoldSec,
          metricsSummary,
          detectedErrors,
          summaryText,
          activeSide: poseContextRef.current.activeSide,
          tracked3DJointCount: hadValidPose ? 33 : undefined,
          skeletonFrames:
            recordedSkeleton.length >= 2 ? recordedSkeleton : undefined,
        };

        setLastSummary(builtSession);

        if (
          saveIfMeaningful &&
          !hasSavedSessionRef.current &&
          hasMeaningfulSession &&
          scoreAccumulatorRef.current.length > 0 &&
          onSessionComplete
        ) {
          hasSavedSessionRef.current = true;
          onSessionComplete(builtSession);
          pushLog(
            `Oturum geçmişe kaydedildi: ${
              isPlankHold
                ? `${validHoldSec} sn geçerli duruş`
                : `${correctReps} doğru${
                    incompleteReps > 0 ? ` / ${incompleteReps} eksik` : ""
                  } tekrar`
            }, ortalama ${avgScore} puan.`,
            "success"
          );
        } else if (isAnalyzing) {
          pushLog(
            "Analiz durduruldu. Son 3B iskelet ve oturum özeti korunuyor.",
            "info"
          );
        }
      } else if (isAnalyzing) {
        pushLog("Canlı analiz durduruldu.", "info");
      }

      hasValidPoseRef.current = false;
      lastPoseDetectedAtRef.current = 0;
      sessionTelemetryRef.current = createEmptyTelemetry();
      skeletonRecorderRef.current = {
        lastSampleMs: 0,
        sampleStepMs: SKELETON_SAMPLE_INTERVAL_MS,
        frames: [],
        filteredOutCount: 0,
      };
      activeSessionIdRef.current = createUniqueSessionId();
      hasSavedSessionRef.current = false;
      activeVideoDurationMsRef.current = 0;
      videoFramesRef.current = [];
      prevVideoWristRef.current = null;
      setAnalyzingState(false);
      setIsModelLoading(false);
      setIsVideoPlaying(false);
      setIsVideoPaused(
        sourceModeRef.current === "video" && isVideoMidPaused(videoRef.current)
      );
      setPoseDetected(false);
      setOutOfFrameWarning(false);
      branchSamplesRef.current = [];
      cameraYawRef.current = undefined;
      setCameraAngleGuide(null);
      if (ballTrackerRef.current.status === "in_flight") {
        ballTrackerRef.current = updateBasketballTracker(
          ballTrackerRef.current,
          null,
          undefined,
          poseContextRef.current.activeSide,
          evalClockMsRef.current + 1200
        );
      } else {
        ballTrackerRef.current = {
          ...ballTrackerRef.current,
          status: "searching",
          label: "Aranıyor",
          occlusionState: "none",
          position: null,
          trajectory: [],
          predictedArc: [],
        };
      }
      ballWorkerClientRef.current?.resetHistory();
      ballLastFrameMsRef.current = 0;
      setBallTracker(ballTrackerRef.current);
      setShotReports([...shotAccumulatorRef.current.getShots()]);
      setWorkoutReport(
        shotAccumulatorRef.current.buildSummaryReport(
          sourceModeRef.current,
          ballTrackerRef.current,
          perfControllerRef.current.getTelemetry()
        )
      );
      ballWorkerClientRef.current?.dispose();
      ballWorkerClientRef.current = null;
      frameSourceRef.current?.release();
      frameSourceRef.current = null;
      if (!hadValidPose) {
        emitLivePose(null);
      }
      setFps(null);
      setRuntimeCameraStatus((prev) =>
        prev === "denied" || prev === "unsupported" ? prev : null
      );
    },
    [emitLivePose, exerciseId, isAnalyzing, onSessionComplete, pushLog, setAnalyzingState, stopMediaTracks]
  );

  useEffect(() => {
    return () => {
      videoLoadTokenRef.current += 1;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      stopMediaTracks(true);
      if (videoObjectUrlRef.current) {
        URL.revokeObjectURL(videoObjectUrlRef.current);
        videoObjectUrlRef.current = null;
      }
      ballSampleCanvasRef.current = null;
      ballWorkerClientRef.current?.dispose();
      ballWorkerClientRef.current = null;
      frameSourceRef.current?.release();
      frameSourceRef.current = null;
    };
  }, [stopMediaTracks]);

  const startPoseLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    startTimeRef.current = performance.now();
    lastUiSyncRef.current = 0;
    fpsWindowStartRef.current = performance.now();
    frameCountRef.current = 0;

    if (videoRef.current) {
      frameSourceRef.current?.release();
      frameSourceRef.current = createFrameSource(
        sourceModeRef.current,
        videoRef.current
      );
    }
    if (exerciseId === "basketball_ft" && !ballWorkerClientRef.current) {
      ballWorkerClientRef.current = new BallDetectorWorkerClient(true);
    }
    perfControllerRef.current.setWorkerEnabled(
      Boolean(ballWorkerClientRef.current?.isWorkerActive())
    );

    const loop = (now: number) => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const landmarker = landmarkerRef.current;

      if (!video || !canvas || !landmarker) {
        rafRef.current = requestAnimationFrame(loop);
        return;
      }

      const isVideoMode = sourceModeRef.current === "video";
      if (!frameSourceRef.current || frameSourceRef.current.mode !== sourceModeRef.current) {
        frameSourceRef.current?.release();
        frameSourceRef.current = createFrameSource(sourceModeRef.current, video);
      }

      const frameSample = frameSourceRef.current.pollFrame(now);
      const canProcessFrame =
        frameSample !== null &&
        perfControllerRef.current.shouldProcessFrame(now);

      if (canProcessFrame && frameSample) {
        const procStartMs = performance.now();
        lastVideoTimeRef.current = video.currentTime;
        const evalTimestampMs = frameSample.timestampMs;
        if (isVideoMode) {
          activeVideoDurationMsRef.current =
            frameSample.videoTimeSec > 0
              ? Math.round(frameSample.videoTimeSec * 1000)
              : activeVideoDurationMsRef.current;
        }

        // Canvas boyutunu gerçek video çözünürlüğüyle birebir eşitle
        if (
          canvas.width !== video.videoWidth ||
          canvas.height !== video.videoHeight
        ) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
        }

        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);

          let result;
          try {
            result = detectPoseForVideo(landmarker, video, now);
          } catch {
            if (rafRef.current !== null) {
              cancelAnimationFrame(rafRef.current);
              rafRef.current = null;
            }
            if (isVideoMode) {
              video.pause();
            }
            setAnalyzingState(false);
            setIsVideoPlaying(false);
            setIsVideoPaused(false);
            setErrorMessage(
              "Video karesi çözümlenemedi. Lütfen uyumlu bir MP4, WebM veya MOV dosyası deneyin."
            );
            pushLog("Video karesi MediaPipe ile işlenemedi.", "warning");
            return;
          }

          const landmarks = result.landmarks?.[0];
          const effectiveMirror = isVideoMode
            ? false
            : facingModeRef.current === "user" && mirrorRef.current;

          if (landmarks && landmarks.length > 0) {
            const evalResult = evaluatePoseFrame(
              exerciseId,
              landmarks,
              poseContextRef.current,
              evalTimestampMs,
              result.worldLandmarks?.[0],
              targetGoalRef.current,
              calibrationProfileRef.current,
              shotOutcomeRef.current
            );
            poseContextRef.current = evalResult.nextContext;

            // E-04: Yanlış branş / alakasız video doğrulama örneği topla ve canlı koruma kapısını kontrol et
            const torsoTiltDeg = computeTorsoTiltFromVerticalDeg(landmarks);
            const elbowMetric = evalResult.metrics.find((m) => m.id === "elbow");
            const activeShoulderLm =
              landmarks[
                evalResult.activeSide === "left"
                  ? POSE_INDEX.LEFT_SHOULDER
                  : POSE_INDEX.RIGHT_SHOULDER
              ];
            const activeWristLm =
              landmarks[
                evalResult.activeSide === "left"
                  ? POSE_INDEX.LEFT_WRIST
                  : POSE_INDEX.RIGHT_WRIST
              ];
            if (torsoTiltDeg !== null && branchSamplesRef.current.length < 600) {
              branchSamplesRef.current.push({
                torsoTiltDeg,
                elbowAngleDeg: elbowMetric?.angle ?? null,
                wristAboveShoulderDelta:
                  activeShoulderLm && activeWristLm
                    ? activeShoulderLm.y - activeWristLm.y
                    : null,
              });
            }

            const liveGate = evaluateBranchValidationGate({
              exerciseId,
              samples: branchSamplesRef.current,
              repCount: repCountRef.current,
              incompleteReps: sessionTelemetryRef.current.incompleteReps,
              isFinalCheck: false,
            });
            if (!liveGate.valid && liveGate.message) {
              if (rafRef.current !== null) {
                cancelAnimationFrame(rafRef.current);
                rafRef.current = null;
              }
              stopMediaTracks(false);
              hasValidPoseRef.current = false;
              branchSamplesRef.current = [];
              setLastSummary(null);
              setAnalyzingState(false);
              setIsVideoPlaying(false);
              setIsVideoPaused(false);
              setPoseDetected(false);
              setErrorMessage(liveGate.message);
              pushLog(liveGate.message, "warning");
              onVoiceCueRef.current?.(liveGate.message, true);
              return;
            }

            // E-06: Canlı kamera açısı kalitesi ve konumlandırma rehberi
            const nextAngleGuide = assessCameraAngleQuality(
              landmarks,
              exerciseId,
              cameraYawRef.current
            );
            if (nextAngleGuide) {
              cameraYawRef.current = nextAngleGuide.estimatedYawDeg;
            }

            // Basketbol serbest atışta çift modlu Web Worker + çok özellikli top algılama ve şut analizi
            if (exerciseId === "basketball_ft") {
              const perfSnapshot = perfControllerRef.current.getTelemetry();
              const sampleW = perfSnapshot.sampleWidth;
              const sampleH = perfSnapshot.sampleHeight;
              let sampleCanvas = ballSampleCanvasRef.current;
              if (!sampleCanvas && typeof document !== "undefined") {
                sampleCanvas = document.createElement("canvas");
                ballSampleCanvasRef.current = sampleCanvas;
              }
              if (sampleCanvas) {
                if (sampleCanvas.width !== sampleW || sampleCanvas.height !== sampleH) {
                  sampleCanvas.width = sampleW;
                  sampleCanvas.height = sampleH;
                }
              }
              if (!ballWorkerClientRef.current) {
                ballWorkerClientRef.current = new BallDetectorWorkerClient(true);
                perfControllerRef.current.setWorkerEnabled(
                  ballWorkerClientRef.current.isWorkerActive()
                );
              }

              let detectedBall = null;
              let frameMeta:
                | {
                    hoop: NonNullable<
                      ReturnType<
                        BallDetectorWorkerClient["submitOrDetectSync"]
                      >["result"]
                    >["hoop"];
                    cameraMotionLevel: number;
                  }
                | undefined;

              if (sampleCanvas) {
                const sctx = sampleCanvas.getContext("2d", {
                  willReadFrequently: true,
                });
                if (sctx) {
                  sctx.drawImage(video, 0, 0, sampleW, sampleH);
                  const imgData = sctx.getImageData(0, 0, sampleW, sampleH);
                  const dtMs =
                    ballLastFrameMsRef.current > 0
                      ? Math.max(8, evalTimestampMs - ballLastFrameMsRef.current)
                      : 33;
                  const hints = buildDetectorHintsFromLandmarks({
                    tracker: ballTrackerRef.current,
                    landmarks,
                    activeSide: evalResult.activeSide,
                    dtMs,
                  });
                  const workerRes = ballWorkerClientRef.current.submitOrDetectSync({
                    rgba: imgData.data,
                    width: sampleW,
                    height: sampleH,
                    dtMs,
                    hints,
                  });
                  if (workerRes.result) {
                    detectedBall = workerRes.result.ball;
                    frameMeta = {
                      hoop: workerRes.result.hoop,
                      cameraMotionLevel: workerRes.result.cameraMotionLevel,
                    };
                  }
                  ballLastFrameMsRef.current = evalTimestampMs;
                }
              }

              ballTrackerRef.current = updateBasketballTracker(
                ballTrackerRef.current,
                detectedBall,
                landmarks,
                evalResult.activeSide,
                evalTimestampMs,
                frameMeta
              );

              const hasWorld3D = Boolean(
                result.worldLandmarks?.[0]?.length === 33
              );
              const wristLiftDelta =
                activeShoulderLm && activeWristLm
                  ? activeShoulderLm.y - activeWristLm.y
                  : null;
              shotAccumulatorRef.current.recordFrame({
                mode: sourceModeRef.current,
                tracker: ballTrackerRef.current,
                metrics: evalResult.metrics,
                torsoTiltDeg,
                wristAboveShoulderDelta: wristLiftDelta,
                hasWorldLandmarks: hasWorld3D,
                cameraAngleGuide: nextAngleGuide,
              });
              perfControllerRef.current.setTrackingLossEvents(
                shotAccumulatorRef.current.getTrackingLossEvents()
              );
            }

            if (evalResult.repIncremented) {
              repCountRef.current += 1;
              setRepCount(repCountRef.current);
            }
            if (evalResult.fatigueDetected) {
              setFatigueDetected(true);
            }
            if (evalResult.spokenMilestone) {
              pushLog(`Hedef geri sayımı: ${evalResult.spokenMilestone}`, "info");
              onVoiceCueRef.current?.(evalResult.spokenMilestone, true);
            }

            // Oturum sonrası 3B tekrar için saniyede ~10 kare (en fazla 450 kare) örnekle;
            // gövde (11,12,23,24) görünürlük eşiği altında veya zaman damgası geçersiz kareleri ele.
            const recorder = skeletonRecorderRef.current;
            if (
              evalTimestampMs - recorder.lastSampleMs >=
              recorder.sampleStepMs
            ) {
              recorder.lastSampleMs = evalTimestampMs;
              const raw33 =
                result.worldLandmarks?.[0]?.length === 33
                  ? result.worldLandmarks[0]
                  : landmarks;
              if (raw33.length === 33) {
                const torsoCheck = hasValidTorsoLandmarksForRecording(
                  landmarks,
                  raw33
                );
                if (!torsoCheck.valid) {
                  recorder.filteredOutCount += 1;
                } else {
                  const frameVideoMs = Math.max(
                    0,
                    Math.round(
                      (frameSample.videoTimeSec > 0
                        ? frameSample.videoTimeSec
                        : video.currentTime || 0) * 1000
                    )
                  );
                  const originT = startTimeRef.current
                    ? Math.max(0, Math.round(now - startTimeRef.current))
                    : Math.round(activeVideoDurationMsRef.current);
                  const nextTMs = isVideoMode ? frameVideoMs : originT;

                  if (isVideoMode) {
                    const lastSaved =
                      recorder.frames[recorder.frames.length - 1];
                    if (lastSaved && nextTMs < lastSaved.tMs) {
                      recorder.frames = recorder.frames.filter(
                        (f) => f.tMs < nextTMs
                      );
                      videoFramesRef.current = videoFramesRef.current.filter(
                        (vf) => Math.round(vf.timeSec * 1000) < nextTMs
                      );
                    }
                  }

                  const prevAfterPrune =
                    recorder.frames[recorder.frames.length - 1];
                  if (!prevAfterPrune || nextTMs > prevAfterPrune.tMs) {
                    if (recorder.frames.length >= MAX_RECORDED_SKELETON_FRAMES) {
                      recorder.frames = recorder.frames.filter(
                        (_, i) => i % 2 === 0
                      );
                      recorder.sampleStepMs *= 2;
                    }
                    recorder.frames.push({
                      tMs: nextTMs,
                      joints: raw33.map((lm) => [
                        round3(lm.x),
                        round3(lm.y),
                        round3(lm.z ?? 0),
                      ]),
                      activeSide: evalResult.activeSide,
                      hasWarning: evalResult.metrics.some(
                        (m) => m.status === "warning"
                      ),
                      formScore: evalResult.instantScore,
                    });
                  }
                }
              }
            }

            const telemetry = sessionTelemetryRef.current;
            if (evalResult.incompleteRepDetected) {
              telemetry.incompleteReps += 1;
            }
            for (const m of evalResult.metrics) {
              if (m.angle === null) continue;
              const prev = telemetry.metricStats[m.id];
              if (!prev) {
                telemetry.metricStats[m.id] = {
                  sum: m.angle,
                  count: 1,
                  min: m.angle,
                  max: m.angle,
                };
              } else {
                prev.sum += m.angle;
                prev.count += 1;
                if (m.angle < prev.min) prev.min = m.angle;
                if (m.angle > prev.max) prev.max = m.angle;
              }
            }
            if (!EXERCISES[exerciseId].isStaticHold) {
              const dtSec =
                telemetry.lastPoseFrameMs !== null
                  ? Math.max(
                      0,
                      Math.min(
                        0.25,
                        (evalTimestampMs - telemetry.lastPoseFrameMs) / 1000
                      )
                    )
                  : 0;
              const noMetricWarning = evalResult.metrics.every(
                (m) => m.status !== "warning"
              );
              if (evalResult.instantScore >= 75 && noMetricWarning) {
                telemetry.validFormSeconds += dtSec;
              }
            }
            telemetry.lastPoseFrameMs = evalTimestampMs;
            hasValidPoseRef.current = true;
            lastPoseDetectedAtRef.current = now;

            if (evalResult.instantScore > 0) {
              scoreAccumulatorRef.current.push(evalResult.instantScore);
            }
            if (evalResult.metrics[0]?.angle !== null) {
              primaryAngleAccumulatorRef.current.push(
                evalResult.metrics[0].angle
              );
            }

            if (isVideoMode && landmarks.length >= 29) {
              const timeSec = Number.isFinite(video.currentTime)
                ? video.currentTime
                : activeVideoDurationMsRef.current / 1000;
              const wristIdx =
                evalResult.activeSide === "left"
                  ? POSE_INDEX.LEFT_WRIST
                  : POSE_INDEX.RIGHT_WRIST;
              const elbowIdx =
                evalResult.activeSide === "left"
                  ? POSE_INDEX.LEFT_ELBOW
                  : POSE_INDEX.RIGHT_ELBOW;
              const wLm = landmarks[wristIdx];
              const eLm = landmarks[elbowIdx];
              const trackX = wLm && eLm ? wLm.x * 0.7 + eLm.x * 0.3 : wLm?.x ?? 0;
              const trackY = wLm && eLm ? wLm.y * 0.7 + eLm.y * 0.3 : wLm?.y ?? 0;

              let wristSpeedNorm = 0;
              const prevW = prevVideoWristRef.current;
              if (prevW && timeSec > prevW.timeSec) {
                const dtW = Math.max(0.01, timeSec - prevW.timeSec);
                wristSpeedNorm =
                  Math.hypot(trackX - prevW.x, trackY - prevW.y) / dtW;
              }
              prevVideoWristRef.current = { x: trackX, y: trackY, timeSec };

              const metricAngles: Record<string, number> = {};
              for (const m of evalResult.metrics) {
                if (m.angle !== null) {
                  metricAngles[m.id] = m.angle;
                }
              }

              if (videoFramesRef.current.length >= 3600) {
                videoFramesRef.current = videoFramesRef.current.filter(
                  (_, idx) => idx % 2 === 0
                );
              }
              videoFramesRef.current.push({
                timeSec,
                primaryAngle: evalResult.metrics[0]?.angle ?? 0,
                wristSpeedNorm,
                score: evalResult.instantScore,
                metricAngles,
              });
            }

            drawSkeletonOverlay(
              ctx,
              canvas.width,
              canvas.height,
              landmarks,
              evalResult.metrics,
              evalResult.activeSide,
              effectiveMirror,
              themeRef.current
            );
            if (exerciseId === "basketball_ft") {
              drawBasketballTrackerOverlay(
                ctx,
                canvas.width,
                canvas.height,
                ballTrackerRef.current,
                effectiveMirror
              );
            }

            const livePayload = live3DPayloadRef.current;
            livePayload.landmarks = landmarks;
            livePayload.worldLandmarks = result.worldLandmarks?.[0];
            livePayload.mirror = effectiveMirror;
            livePayload.activeSide = evalResult.activeSide;
            livePayload.hasWarning = evalResult.metrics.some(
              (m) => m.status === "warning"
            );
            emitLivePose(livePayload);

            const suppressPositiveCueForMilestone =
              Boolean(evalResult.spokenMilestone) &&
              evalResult.cue?.severity !== "warning";

            if (
              evalResult.cue &&
              !suppressPositiveCueForMilestone &&
              (evalResult.repIncremented ||
                evalResult.incompleteRepDetected ||
                now - lastLogTimeRef.current > 2400)
            ) {
              lastLogTimeRef.current = now;
              pushLog(evalResult.cue.message, evalResult.cue.severity);
              onVoiceCueRef.current?.(evalResult.cue.message);
              if (evalResult.cue.severity === "warning") {
                sessionTelemetryRef.current.errorCounts[evalResult.cue.message] =
                  (sessionTelemetryRef.current.errorCounts[
                    evalResult.cue.message
                  ] ?? 0) + 1;
              }
            }

            if (now - lastUiSyncRef.current > 90) {
              lastUiSyncRef.current = now;
              setPoseDetected(true);
              setOutOfFrameWarning(false);
              setActiveSide(evalResult.activeSide);
              setMetrics(evalResult.metrics);
              if (nextAngleGuide) {
                setCameraAngleGuide(nextAngleGuide);
              }
              if (exerciseId === "basketball_ft") {
                setBallTracker(ballTrackerRef.current);
                setShotReports([...shotAccumulatorRef.current.getShots()]);
              }
              setPerfTelemetry(perfControllerRef.current.getTelemetry());
              setValidHoldSeconds(
                Math.floor(evalResult.nextContext.holdValidSeconds)
              );
              setElapsedSeconds(
                isVideoMode
                  ? Math.floor(activeVideoDurationMsRef.current / 1000)
                  : Math.floor((now - startTimeRef.current) / 1000)
              );
              if (isVideoMode && Number.isFinite(video.currentTime)) {
                setVideoCurrentTime(video.currentTime);
              }
                if (scoreAccumulatorRef.current.length > 0) {
                  const avg = Math.round(
                    scoreAccumulatorRef.current.reduce((a, b) => a + b, 0) /
                      scoreAccumulatorRef.current.length
                  );
                  setFormScore(avg);
                }
                if (
                  now - lastDtwSyncRef.current > 900 &&
                  skeletonRecorderRef.current.frames.length >= 6
                ) {
                  lastDtwSyncRef.current = now;
                  setDtwComparison(
                    compareFramesWithReferenceDtw(
                      skeletonRecorderRef.current.frames,
                      exerciseId,
                      calibrationProfileRef.current
                    )
                  );
                }
              }
          } else {
            // Son geçerli MediaPipe pozunu koru: kişi sabit durduğunda veya kısa süre algılanamadığında 3D iskeleti silme
            sessionTelemetryRef.current.lastPoseFrameMs = null;
            if (now - lastUiSyncRef.current > 200) {
              lastUiSyncRef.current = now;
              const missingMs =
                lastPoseDetectedAtRef.current > 0
                  ? now - lastPoseDetectedAtRef.current
                  : 9999;
              if (!hasValidPoseRef.current || missingMs >= 900) {
                setPoseDetected(false);
                if (hasValidPoseRef.current) {
                  setOutOfFrameWarning(true);
                  if (now - lastOutOfFrameCueAtRef.current > 8500) {
                    lastOutOfFrameCueAtRef.current = now;
                    pushLog(
                      "Kişi kamera kadrajından çıktı — son 3B poz korunuyor.",
                      "warning"
                    );
                    onVoiceCueRef.current?.(
                      "Kamera kadrajından çıktınız, görüş alanına yerleşin."
                    );
                  }
                }
              }
              setElapsedSeconds(
                isVideoMode
                  ? Math.floor(activeVideoDurationMsRef.current / 1000)
                  : Math.floor((now - startTimeRef.current) / 1000)
              );
              if (isVideoMode && Number.isFinite(video.currentTime)) {
                setVideoCurrentTime(video.currentTime);
              }
            }
          }
        }

        perfControllerRef.current.recordFrameProcessed(
          now,
          performance.now() - procStartMs
        );
        frameCountRef.current += 1;
        if (now - fpsWindowStartRef.current >= 1000) {
          const measuredFps = frameCountRef.current;
          setFps(measuredFps);
          perfControllerRef.current.setMeasuredFps(measuredFps);
          setPerfTelemetry(perfControllerRef.current.getTelemetry());
          frameCountRef.current = 0;
          fpsWindowStartRef.current = now;
        }
      }

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
  }, [emitLivePose, exerciseId, pushLog, setAnalyzingState, stopMediaTracks]);

  const resetSessionMetrics = useCallback(() => {
    poseContextRef.current = createInitialPoseContext();
    repCountRef.current = 0;
    scoreAccumulatorRef.current = [];
    primaryAngleAccumulatorRef.current = [];
    lastVideoTimeRef.current = -1;
    activeVideoDurationMsRef.current = 0;
    videoFramesRef.current = [];
    prevVideoWristRef.current = null;
    setActiveWindowInfo(null);
    hasValidPoseRef.current = false;
    lastPoseDetectedAtRef.current = 0;
    lastOutOfFrameCueAtRef.current = 0;
    sessionTelemetryRef.current = createEmptyTelemetry();
    skeletonRecorderRef.current = {
      lastSampleMs: 0,
      sampleStepMs: SKELETON_SAMPLE_INTERVAL_MS,
      frames: [],
      filteredOutCount: 0,
    };
    activeSessionIdRef.current = createUniqueSessionId();
    hasSavedSessionRef.current = false;
    setRepCount(0);
    setValidHoldSeconds(0);
    setFormScore(null);
    setElapsedSeconds(0);
    setPoseDetected(false);
    setOutOfFrameWarning(false);
    setFatigueDetected(false);
    branchSamplesRef.current = [];
    cameraYawRef.current = undefined;
    setCameraAngleGuide(null);
    ballTrackerRef.current = createInitialBasketballTrackerState();
    ballWorkerClientRef.current?.resetHistory();
    shotAccumulatorRef.current.reset();
    perfControllerRef.current.reset();
    frameSourceRef.current?.resetClock();
    ballLastFrameMsRef.current = 0;
    setBallTracker(ballTrackerRef.current);
    setShotReports([]);
    setWorkoutReport(null);
    setPerfTelemetry(perfControllerRef.current.getTelemetry());
    setDtwComparison(null);
    setLastSummary(null);
    emitLivePose(null);
    setMetrics(buildIdleMetrics(exerciseId));
  }, [emitLivePose, exerciseId]);

  const waitForVideoReady = useCallback(
    (video: HTMLVideoElement, token: number): Promise<void> => {
      if (video.error) {
        return Promise.reject(new Error("VIDEO_PLAYBACK_ERROR"));
      }
      if (video.readyState >= 2 && video.videoWidth > 0) {
        return Promise.resolve();
      }
      return new Promise<void>((resolve, reject) => {
        const cleanup = () => {
          video.removeEventListener("loadeddata", handleLoaded);
          video.removeEventListener("canplay", handleLoaded);
          video.removeEventListener("error", handleError);
        };
        const handleLoaded = () => {
          if (videoLoadTokenRef.current !== token) {
            cleanup();
            reject(new Error("VIDEO_LOAD_ABORTED"));
            return;
          }
          if (video.videoWidth > 0) {
            cleanup();
            resolve();
          }
        };
        const handleError = () => {
          cleanup();
          reject(new Error("VIDEO_PLAYBACK_ERROR"));
        };
        video.addEventListener("loadeddata", handleLoaded);
        video.addEventListener("canplay", handleLoaded);
        video.addEventListener("error", handleError);
      });
    },
    []
  );

  const startVideoAnalysis = useCallback(
    async (restartFromBeginning = true) => {
      const url = videoObjectUrlRef.current;
      const video = videoRef.current;
      if (!url || !video) {
        setErrorMessage("Lütfen önce analiz edilecek bir video dosyası seçin.");
        return;
      }

      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }

      const token = ++videoLoadTokenRef.current;
      setErrorMessage(null);
      resetSessionMetrics();

      const atEnd = isVideoAtEnd(video);
      if (video.src !== url) {
        video.srcObject = null;
        video.src = url;
        video.playbackRate = playbackRateRef.current;
        video.load();
        setIsVideoPaused(false);
      } else if (restartFromBeginning || atEnd) {
        video.pause();
        video.currentTime = 0;
        setVideoCurrentTime(0);
        setIsVideoPaused(false);
      }

      setIsModelLoading(true);
      pushLog(
        "MediaPipe PoseLandmarker modeli video analizi için hazırlanıyor...",
        "info"
      );

      try {
        await waitForVideoReady(video, token);
        const landmarker = await getPoseLandmarker(modelComplexityRef.current);
        if (videoLoadTokenRef.current !== token) {
          return;
        }
        landmarkerRef.current = landmarker;
      } catch (err) {
        if (videoLoadTokenRef.current !== token) {
          return;
        }
        setIsModelLoading(false);
        setAnalyzingState(false);
        setIsVideoPlaying(false);
        setIsVideoPaused(false);
        if (err instanceof Error && err.message === "VIDEO_PLAYBACK_ERROR") {
          setErrorMessage(
            "Video dosyası tarayıcıda oynatılamadı. Desteklenen bir biçim/kodek (MP4 H.264, WebM veya uyumlu MOV) seçin."
          );
          pushLog("Video dosyası oynatma veya kodek hatası.", "warning");
        } else {
          setErrorMessage(
            "MediaPipe PoseLandmarker modeli yüklenemedi. İnternet bağlantınızı kontrol edip tekrar deneyin."
          );
          pushLog("PoseLandmarker modeli yüklenemedi.", "warning");
        }
        return;
      }

      video.playbackRate = playbackRateRef.current;
      if (Number.isFinite(video.duration)) {
        setVideoDuration(video.duration);
      }

      setIsModelLoading(false);
      setAnalyzingState(true);
      pushLog(
        `${EXERCISES[exerciseId].label} için video iskelet analizi başlatıldı.`,
        "success"
      );
      onVoiceCueRef.current?.(
        `${EXERCISES[exerciseId].label} video analizi başlatıldı.`
      );

      startPoseLoop();

      try {
        await video.play();
        setIsVideoPlaying(true);
        setIsVideoPaused(false);
      } catch {
        setIsVideoPlaying(false);
        setIsVideoPaused(isVideoMidPaused(video));
        pushLog(
          "Video oynatma bekleniyor. Oynat düğmesiyle analize devam edebilirsiniz.",
          "info"
        );
      }
    },
    [exerciseId, pushLog, resetSessionMetrics, setAnalyzingState, startPoseLoop, waitForVideoReady]
  );

  const toggleVideoPlayPause = useCallback(async () => {
    const video = videoRef.current;
    if (sourceModeRef.current !== "video" || !video || !videoObjectUrlRef.current) {
      return;
    }
    if (!isAnalyzingRef.current) {
      await startVideoAnalysis(isVideoAtEnd(video) || video.currentTime <= 0);
      return;
    }
    if (video.paused || video.ended) {
      if (isVideoAtEnd(video)) {
        resetSessionMetrics();
        video.currentTime = 0;
        setVideoCurrentTime(0);
      }
      video.playbackRate = playbackRateRef.current;
      try {
        await video.play();
        setIsVideoPlaying(true);
        setIsVideoPaused(false);
      } catch {
        setErrorMessage(
          "Video oynatılamadı. Desteklenen bir biçim/kodek (MP4, WebM, MOV) seçtiğinizden emin olun."
        );
      }
    } else {
      video.pause();
      setIsVideoPlaying(false);
      setIsVideoPaused(!isVideoAtEnd(video) && video.currentTime > 0);
    }
  }, [resetSessionMetrics, startVideoAnalysis]);

  const restartVideoAnalysis = useCallback(async () => {
    if (sourceModeRef.current !== "video") return;
    await startVideoAnalysis(true);
  }, [startVideoAnalysis]);

  const startAnalysis = useCallback(async () => {
    if (sourceModeRef.current === "video") {
      const video = videoRef.current;
      if (isAnalyzingRef.current && video && isVideoMidPaused(video)) {
        await toggleVideoPlayPause();
        return;
      }
      const shouldRestartFromZero =
        !video || isVideoAtEnd(video) || video.currentTime <= 0;
      await startVideoAnalysis(shouldRestartFromZero);
      return;
    }

    videoLoadTokenRef.current += 1;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    stopMediaTracks(true);
    setErrorMessage(null);
    resetSessionMetrics();

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setRuntimeCameraStatus("unsupported");
      setErrorMessage(
        "Tarayıcınız kamera erişimini (getUserMedia) desteklemiyor."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: facingModeRef.current,
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        const handleTrackEnded = () => {
          stopAnalysis(true);
          setRuntimeCameraStatus("ready");
          setErrorMessage(
            "Kamera bağlantısı kesildi. Cihaz bağlantısını kontrol edip analizi yeniden başlatabilirsiniz."
          );
          pushLog("Kamera akışı kesildi.", "warning");
          onVoiceCueRef.current?.("Kamera bağlantısı kesildi.");
        };
        videoTrack.addEventListener("ended", handleTrackEnded, { once: true });
        trackEndedCleanupRef.current = () => {
          videoTrack.removeEventListener("ended", handleTrackEnded);
        };
      }
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setRuntimeCameraStatus("active");
    } catch {
      setRuntimeCameraStatus("denied");
      setErrorMessage(
        "Kamera izni verilmedi veya kullanılabilir bir kamera bulunamadı."
      );
      pushLog("Kamera erişimi alınamadı.", "warning");
      return;
    }

    setIsModelLoading(true);
    pushLog(
      "MediaPipe PoseLandmarker poz algılama modeli yükleniyor...",
      "info"
    );

    try {
      landmarkerRef.current = await getPoseLandmarker(modelComplexityRef.current);
    } catch {
      stopMediaTracks(true);
      setIsModelLoading(false);
      setRuntimeCameraStatus("ready");
      setErrorMessage(
        "MediaPipe PoseLandmarker modeli yüklenemedi. İnternet bağlantınızı kontrol edip tekrar deneyin."
      );
      pushLog("PoseLandmarker modeli yüklenemedi.", "warning");
      return;
    }

    setIsModelLoading(false);
    setAnalyzingState(true);
    pushLog(
      `${EXERCISES[exerciseId].label} için canlı iskelet takibi başlatıldı.`,
      "success"
    );
    onVoiceCueRef.current?.(
      `${EXERCISES[exerciseId].label} analizi başlatıldı. Kadraja yerleşebilirsiniz.`
    );

    startPoseLoop();
  }, [
    exerciseId,
    pushLog,
    resetSessionMetrics,
    setAnalyzingState,
    startPoseLoop,
    startVideoAnalysis,
    stopAnalysis,
    stopMediaTracks,
    toggleVideoPlayPause,
  ]);

  const switchSourceMode = useCallback(
    (nextMode: AnalysisSourceMode) => {
      if (sourceModeRef.current === nextMode) return;
      videoLoadTokenRef.current += 1;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      stopMediaTracks(true);
      revokeVideoObjectUrl();
      resetSessionMetrics();
      setAnalyzingState(false);
      setIsModelLoading(false);
      setIsVideoPaused(false);
      setFps(null);
      setErrorMessage(null);
      setRuntimeCameraStatus((prev) =>
        prev === "denied" || prev === "unsupported" ? prev : null
      );
      sourceModeRef.current = nextMode;
      setSourceMode(nextMode);
      pushLog(
        nextMode === "video"
          ? "Video yükleme modu seçildi. Yerel MP4, WebM veya MOV dosyası seçebilirsiniz."
          : "Canlı kamera moduna geçildi.",
        "info"
      );
    },
    [pushLog, resetSessionMetrics, revokeVideoObjectUrl, setAnalyzingState, stopMediaTracks]
  );

  const selectVideoFile = useCallback(
    (file: File | null) => {
      if (!file) return;
      videoLoadTokenRef.current += 1;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      stopMediaTracks(true);
      revokeVideoObjectUrl();
      resetSessionMetrics();
      setAnalyzingState(false);
      setIsModelLoading(false);
      setIsVideoPaused(false);
      setFps(null);
      setErrorMessage(null);

      sourceModeRef.current = "video";
      setSourceMode("video");

      const nextUrl = URL.createObjectURL(file);
      videoObjectUrlRef.current = nextUrl;
      setVideoObjectUrl(nextUrl);
      setVideoFileName(file.name);

      if (videoRef.current) {
        videoRef.current.srcObject = null;
        videoRef.current.src = nextUrl;
        videoRef.current.playbackRate = playbackRateRef.current;
        videoRef.current.load();
      }

      pushLog(`Video seçildi: ${file.name}`, "info");
      void startVideoAnalysis(true);
    },
    [pushLog, resetSessionMetrics, revokeVideoObjectUrl, setAnalyzingState, startVideoAnalysis, stopMediaTracks]
  );

  const seekVideo = useCallback((nextTimeSeconds: number) => {
    const video = videoRef.current;
    if (sourceModeRef.current !== "video" || !video || !videoObjectUrlRef.current) {
      return;
    }
    const maxDuration = Number.isFinite(video.duration) ? video.duration : 0;
    const clamped = Math.max(0, Math.min(nextTimeSeconds, maxDuration));
    video.currentTime = clamped;
    setVideoCurrentTime(clamped);
    if (video.paused) {
      setIsVideoPaused(
        clamped > 0 && (maxDuration <= 0 || clamped < maxDuration - 0.05)
      );
    }
  }, []);

  const setVideoPlaybackRate = useCallback((rate: 0.5 | 1) => {
    playbackRateRef.current = rate;
    setPlaybackRate(rate);
    if (videoRef.current) {
      videoRef.current.playbackRate = rate;
    }
  }, []);

  const handleVideoLoadedMetadata = useCallback(() => {
    const video = videoRef.current;
    if (!video || sourceModeRef.current !== "video") return;
    setVideoDuration(Number.isFinite(video.duration) ? video.duration : 0);
    video.playbackRate = playbackRateRef.current;
  }, []);

  const handleVideoTimeUpdate = useCallback(() => {
    const video = videoRef.current;
    if (!video || sourceModeRef.current !== "video") return;
    if (Number.isFinite(video.currentTime)) {
      setVideoCurrentTime(video.currentTime);
    }
    if (Number.isFinite(video.duration) && video.duration > 0) {
      setVideoDuration(video.duration);
    }
  }, []);

  const handleVideoPlay = useCallback(() => {
    if (sourceModeRef.current !== "video") return;
    setIsVideoPlaying(true);
    setIsVideoPaused(false);
  }, []);

  const handleVideoPause = useCallback(() => {
    if (sourceModeRef.current !== "video") return;
    setIsVideoPlaying(false);
    setIsVideoPaused(isVideoMidPaused(videoRef.current));
  }, []);

  const handleVideoEnded = useCallback(() => {
    if (sourceModeRef.current !== "video") return;
    setIsVideoPlaying(false);
    setIsVideoPaused(false);
    if (skeletonRecorderRef.current.frames.length >= 2) {
      setDtwComparison(
        compareFramesWithReferenceDtw(
          skeletonRecorderRef.current.frames,
          exerciseId,
          calibrationProfileRef.current
        )
      );
    }
    if (exerciseId === "basketball_ft") {
      setShotReports([...shotAccumulatorRef.current.getShots()]);
      setWorkoutReport(
        shotAccumulatorRef.current.buildSummaryReport(
          sourceModeRef.current,
          ballTrackerRef.current,
          perfControllerRef.current.getTelemetry()
        )
      );
    }
    pushLog(
      "Video tamamlandı. Tekrar oynatabilir veya 'Durdur ve Kaydet' ile raporu kaydedebilirsiniz.",
      "info"
    );
  }, [exerciseId, pushLog]);

  const handleVideoError = useCallback(() => {
    if (sourceModeRef.current !== "video" || !videoObjectUrlRef.current) return;
    videoLoadTokenRef.current += 1;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const code = videoRef.current?.error?.code;
    const message =
      code === 3
        ? "Video akışı çözümlenemedi. Dosya bozuk veya desteklenmeyen bir kodek içeriyor olabilir."
        : code === 4
        ? "Bu video biçimi veya kodeği tarayıcı tarafından desteklenmiyor (MP4 H.264, WebM veya uyumlu MOV deneyin)."
        : "Video dosyası oynatılamadı. Lütfen geçerli bir MP4, WebM veya MOV dosyası seçin.";
    setIsModelLoading(false);
    setAnalyzingState(false);
    setIsVideoPlaying(false);
    setIsVideoPaused(false);
    setErrorMessage(message);
    pushLog(message, "warning");
  }, [pushLog, setAnalyzingState]);

  const switchCamera = useCallback(async () => {
    const nextFacing: CameraFacingMode =
      facingModeRef.current === "user" ? "environment" : "user";
    facingModeRef.current = nextFacing;
    setFacingMode(nextFacing);

    if (
      sourceModeRef.current !== "camera" ||
      !isAnalyzing ||
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      pushLog(
        nextFacing === "environment"
          ? "Arka kamera seçildi."
          : "Ön kamera seçildi.",
        "info"
      );
      return;
    }

    try {
      if (trackEndedCleanupRef.current) {
        trackEndedCleanupRef.current();
        trackEndedCleanupRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }

      const openFacingStream = async (
        targetFacing: CameraFacingMode,
        strict: boolean
      ) => {
        const nextStream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: strict ? { exact: targetFacing } : targetFacing,
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        streamRef.current = nextStream;

        const videoTrack = nextStream.getVideoTracks()[0];
        if (videoTrack) {
          const handleTrackEnded = () => {
            stopAnalysis(true);
            setRuntimeCameraStatus("ready");
            setErrorMessage(
              "Kamera bağlantısı kesildi. Cihaz bağlantısını kontrol edip analizi yeniden başlatabilirsiniz."
            );
            pushLog("Kamera akışı kesildi.", "warning");
            onVoiceCueRef.current?.("Kamera bağlantısı kesildi.");
          };
          videoTrack.addEventListener("ended", handleTrackEnded, { once: true });
          trackEndedCleanupRef.current = () => {
            videoTrack.removeEventListener("ended", handleTrackEnded);
          };
        }

        if (videoRef.current) {
          videoRef.current.srcObject = nextStream;
          await videoRef.current.play();
        }
      };

      try {
        await openFacingStream(nextFacing, true);
        pushLog(
          nextFacing === "environment"
            ? "Arka kameraya geçildi."
            : "Ön kameraya geçildi.",
          "info"
        );
      } catch {
        const fallbackFacing: CameraFacingMode =
          nextFacing === "environment" ? "user" : "environment";
        facingModeRef.current = fallbackFacing;
        setFacingMode(fallbackFacing);
        await openFacingStream(fallbackFacing, false);
        pushLog(
          "Diğer kamera bulunamadı; önceki kamera ile devam ediliyor.",
          "warning"
        );
      }
    } catch {
      stopAnalysis(true);
      setErrorMessage(
        "Kamera değiştirilirken bağlantı kurulamadı. Lütfen kamerayı yeniden başlatın."
      );
      pushLog("Kamera değiştirme başarısız oldu.", "warning");
    }
  }, [isAnalyzing, pushLog, stopAnalysis]);

  const resetSession = useCallback(() => {
    resetSessionMetrics();
    if (sourceModeRef.current === "video" && videoRef.current && videoObjectUrlRef.current) {
      videoRef.current.currentTime = 0;
      setVideoCurrentTime(0);
      setIsVideoPaused(false);
    }
    pushLog("Sayaç ve oturum metrikleri sıfırlandı.", "info");
  }, [pushLog, resetSessionMetrics]);

  return {
    videoRef,
    canvasRef,
    sourceMode,
    facingMode,
    modelComplexity,
    fatigueDetected,
    activeWindowInfo,
    videoObjectUrl,
    videoFileName,
    isVideoPlaying,
    isVideoPaused,
    videoCurrentTime,
    videoDuration,
    playbackRate,
    cameraStatus,
    isAnalyzing,
    isModelLoading,
    poseDetected,
    outOfFrameWarning,
    cameraAngleGuide,
    ballTracker,
    shotReports,
    workoutReport,
    perfTelemetry,
    dtwComparison,
    lastSummary,
    activeSide,
    metrics,
    repCount,
    validHoldSeconds,
    formScore,
    elapsedSeconds,
    fps,
    errorMessage,
    coachingLogs,
    startAnalysis,
    stopAnalysis,
    resetSession,
    resetForExercise,
    subscribeLivePose,
    switchSourceMode,
    switchCamera,
    setModelComplexity,
    selectVideoFile,
    toggleVideoPlayPause,
    restartVideoAnalysis,
    seekVideo,
    setVideoPlaybackRate,
    handleVideoLoadedMetadata,
    handleVideoTimeUpdate,
    handleVideoPlay,
    handleVideoPause,
    handleVideoEnded,
    handleVideoError,
  };
}
