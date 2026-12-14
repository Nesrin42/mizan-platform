"use client";

import type { PoseLandmarker } from "@mediapipe/tasks-vision";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  createInitialPoseContext,
  drawSkeletonOverlay,
  evaluatePoseFrame,
  type PoseStateContext,
} from "@/lib/biomechanics";
import type { LiveSkeleton3DPayload } from "@/components/Skeleton3DViewer";
import { EXERCISES } from "@/lib/exercises";
import type {
  CameraStatus,
  CoachingLogEntry,
  ExerciseId,
  JointMetricReading,
  SessionMetricSummary,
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
  onVoiceCue?: (message: string) => void;
  onSessionComplete?: (session: WorkoutSession) => void;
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

function buildIdleMetrics(exerciseId: ExerciseId): JointMetricReading[] {
  return EXERCISES[exerciseId].metrics.map((m) => ({
    ...m,
    angle: null,
    status: "idle",
  }));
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

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isModelLoading, setIsModelLoading] = useState(false);
  const [poseDetected, setPoseDetected] = useState(false);
  const [activeSide, setActiveSide] = useState<"left" | "right">("right");
  const [metrics, setMetrics] = useState<JointMetricReading[]>(() =>
    buildIdleMetrics(exerciseId)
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
        "Stüdyo beklemede. Canlı kamera ve MediaPipe iskelet analizini başlatabilirsiniz.",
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
  const lastLogTimeRef = useRef<number>(0);
  const frameCountRef = useRef<number>(0);
  const fpsWindowStartRef = useRef<number>(0);
  const hasValidPoseRef = useRef<boolean>(false);
  const lastPoseDetectedAtRef = useRef<number>(0);
  const sessionTelemetryRef = useRef<SessionTelemetryAccumulator>(
    createEmptyTelemetry()
  );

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
      setRepCount(0);
      setValidHoldSeconds(0);
      setFormScore(null);
      setElapsedSeconds(0);
      setPoseDetected(false);
      emitLivePose(null);
      setMetrics(buildIdleMetrics(nextExerciseId));
      pushLog(
        `${EXERCISES[nextExerciseId].label} seçildi. ${EXERCISES[nextExerciseId].cameraPlacement}.`,
        "info"
      );
    },
    [emitLivePose, pushLog]
  );

  const stopMediaTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
  }, []);

  const stopAnalysis = useCallback(
    (saveIfMeaningful = true) => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      stopMediaTracks();

      const durationSec = startTimeRef.current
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

      if (
        saveIfMeaningful &&
        hasMeaningfulSession &&
        scoreAccumulatorRef.current.length > 0 &&
        onSessionComplete
      ) {
        const avgScore = Math.round(
          scoreAccumulatorRef.current.reduce((a, b) => a + b, 0) /
            scoreAccumulatorRef.current.length
        );
        const avgPrimary =
          primaryAngleAccumulatorRef.current.length > 0
            ? Math.round(
                primaryAngleAccumulatorRef.current.reduce((a, b) => a + b, 0) /
                  primaryAngleAccumulatorRef.current.length
              )
            : null;

        const metricsSummary: SessionMetricSummary[] = EXERCISES[
          exerciseId
        ].metrics.map((m) => {
          const stat = telemetry.metricStats[m.id];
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
        });

        const detectedErrors = Object.entries(telemetry.errorCounts).map(
          ([msg, count]) => (count > 1 ? `${msg} (${count} kez)` : msg)
        );

        const validHoldSec = Math.round(
          isPlankHold
            ? poseContextRef.current.holdValidSeconds
            : telemetry.validFormSeconds
        );
        const correctReps = isPlankHold ? recordedReps : repCountRef.current;

        const summaryText = isPlankHold
          ? `${EXERCISES[exerciseId].label} oturumunda ${durationSec} sn toplam sürede ${validHoldSec} sn geçerli duruş korundu; ortalama form puanı ${avgScore}/100.`
          : `${EXERCISES[exerciseId].label} oturumunda ${correctReps} doğru tekrar${
              incompleteReps > 0 ? ` ve ${incompleteReps} eksik/hatalı tekrar` : ""
            } ölçüldü; doğru formda kalma süresi ${validHoldSec} sn, ortalama form puanı ${avgScore}/100.`;

        onSessionComplete({
          id: `sess-${Date.now()}`,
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
        });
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
        pushLog("Canlı analiz durduruldu.", "info");
      }

      hasValidPoseRef.current = false;
      lastPoseDetectedAtRef.current = 0;
      sessionTelemetryRef.current = createEmptyTelemetry();
      setIsAnalyzing(false);
      setIsModelLoading(false);
      setPoseDetected(false);
      emitLivePose(null);
      setFps(null);
      setRuntimeCameraStatus((prev) =>
        prev === "denied" || prev === "unsupported" ? prev : null
      );
    },
    [emitLivePose, exerciseId, isAnalyzing, onSessionComplete, pushLog, stopMediaTracks]
  );

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      stopMediaTracks();
    };
  }, [stopMediaTracks]);

  const startAnalysis = useCallback(async () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    stopMediaTracks();
    setErrorMessage(null);
    poseContextRef.current = createInitialPoseContext();
    repCountRef.current = 0;
    scoreAccumulatorRef.current = [];
    primaryAngleAccumulatorRef.current = [];
    lastVideoTimeRef.current = -1;
    hasValidPoseRef.current = false;
    lastPoseDetectedAtRef.current = 0;
    sessionTelemetryRef.current = createEmptyTelemetry();
    setRepCount(0);
    setValidHoldSeconds(0);
    setFormScore(null);
    setElapsedSeconds(0);
    setPoseDetected(false);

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
          facingMode: "user",
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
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
      "MediaPipe PoseLandmarker yapay zeka modeli yükleniyor...",
      "info"
    );

    try {
      landmarkerRef.current = await getPoseLandmarker();
    } catch {
      stopMediaTracks();
      setIsModelLoading(false);
      setRuntimeCameraStatus("ready");
      setErrorMessage(
        "MediaPipe PoseLandmarker modeli yüklenemedi. İnternet bağlantınızı kontrol edip tekrar deneyin."
      );
      pushLog("PoseLandmarker modeli yüklenemedi.", "warning");
      return;
    }

    setIsModelLoading(false);
    setIsAnalyzing(true);
    pushLog(
      `${EXERCISES[exerciseId].label} için canlı iskelet takibi başlatıldı.`,
      "success"
    );
    onVoiceCueRef.current?.(
      `${EXERCISES[exerciseId].label} analizi başlatıldı. Kadraja yerleşebilirsiniz.`
    );

    startTimeRef.current = performance.now();
    lastUiSyncRef.current = 0;
    fpsWindowStartRef.current = performance.now();
    frameCountRef.current = 0;

    const loop = (now: number) => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const landmarker = landmarkerRef.current;

      if (!video || !canvas || !landmarker) {
        rafRef.current = requestAnimationFrame(loop);
        return;
      }

      if (
        video.readyState >= 2 &&
        video.videoWidth > 0 &&
        video.videoHeight > 0 &&
        video.currentTime !== lastVideoTimeRef.current
      ) {
        lastVideoTimeRef.current = video.currentTime;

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

          const result = detectPoseForVideo(landmarker, video, now);
          const landmarks = result.landmarks?.[0];

          if (landmarks && landmarks.length > 0) {
            const evalResult = evaluatePoseFrame(
              exerciseId,
              landmarks,
              poseContextRef.current,
              now
            );
            poseContextRef.current = evalResult.nextContext;

            if (evalResult.repIncremented) {
              repCountRef.current += 1;
              setRepCount(repCountRef.current);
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
                      Math.min(0.25, (now - telemetry.lastPoseFrameMs) / 1000)
                    )
                  : 0;
              const noMetricWarning = evalResult.metrics.every(
                (m) => m.status !== "warning"
              );
              if (evalResult.instantScore >= 75 && noMetricWarning) {
                telemetry.validFormSeconds += dtSec;
              }
            }
            telemetry.lastPoseFrameMs = now;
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

            drawSkeletonOverlay(
              ctx,
              canvas.width,
              canvas.height,
              landmarks,
              evalResult.metrics,
              evalResult.activeSide,
              mirrorRef.current,
              themeRef.current
            );

            const livePayload = live3DPayloadRef.current;
            livePayload.landmarks = landmarks;
            livePayload.worldLandmarks = result.worldLandmarks?.[0];
            livePayload.mirror = mirrorRef.current;
            livePayload.activeSide = evalResult.activeSide;
            livePayload.hasWarning = evalResult.metrics.some(
              (m) => m.status === "warning"
            );
            emitLivePose(livePayload);

            if (
              evalResult.cue &&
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
              setActiveSide(evalResult.activeSide);
              setMetrics(evalResult.metrics);
              setValidHoldSeconds(
                Math.floor(evalResult.nextContext.holdValidSeconds)
              );
              setElapsedSeconds(Math.floor((now - startTimeRef.current) / 1000));
              if (scoreAccumulatorRef.current.length > 0) {
                const avg = Math.round(
                  scoreAccumulatorRef.current.reduce((a, b) => a + b, 0) /
                    scoreAccumulatorRef.current.length
                );
                setFormScore(avg);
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
              }
              setElapsedSeconds(Math.floor((now - startTimeRef.current) / 1000));
            }
          }
        }

        frameCountRef.current += 1;
        if (now - fpsWindowStartRef.current >= 1000) {
          setFps(frameCountRef.current);
          frameCountRef.current = 0;
          fpsWindowStartRef.current = now;
        }
      }

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
  }, [emitLivePose, exerciseId, pushLog, stopMediaTracks]);

  const resetSession = useCallback(() => {
    poseContextRef.current = createInitialPoseContext();
    repCountRef.current = 0;
    scoreAccumulatorRef.current = [];
    primaryAngleAccumulatorRef.current = [];
    hasValidPoseRef.current = false;
    lastPoseDetectedAtRef.current = 0;
    sessionTelemetryRef.current = createEmptyTelemetry();
    setRepCount(0);
    setValidHoldSeconds(0);
    setFormScore(null);
    setElapsedSeconds(0);
    emitLivePose(null);
    setMetrics(buildIdleMetrics(exerciseId));
    pushLog("Sayaç ve oturum metrikleri sıfırlandı.", "info");
  }, [emitLivePose, exerciseId, pushLog]);

  return {
    videoRef,
    canvasRef,
    cameraStatus,
    isAnalyzing,
    isModelLoading,
    poseDetected,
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
  };
}
