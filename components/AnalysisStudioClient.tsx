"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Building2,
  Camera,
  CheckCircle2,
  FileVideo,
  Info,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Square,
  Upload,
  Users,
  Video,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Skeleton3DViewer } from "@/components/Skeleton3DViewer";
import { useTheme } from "@/components/ThemeProvider";
import { WorkoutHistoryPanel } from "@/components/WorkoutHistoryPanel";
import { useMizanData, type CompletedAssignmentNotice } from "@/hooks/useMizanData";
import { usePoseAnalysis } from "@/hooks/usePoseAnalysis";
import { useScreenWakeLock } from "@/hooks/useScreenWakeLock";
import { useSpeechFeedback } from "@/hooks/useSpeechFeedback";
import { useWorkspaceAuth } from "@/hooks/useWorkspaceAuth";
import { EXERCISE_LIST, EXERCISES, isValidExerciseId } from "@/lib/exercises";
import { BASKETBALL_FT_ML_MODEL_KEY } from "@/lib/ml/biomechanicsModel";
import {
  evaluateBasketballSessionDual,
  type ProfessionalReferenceProfile,
} from "@/lib/ml/basketballDualEvaluation";
import { isShootingExerciseId } from "@/lib/sessionContextLabels";
import { isStrengthExerciseId } from "@/lib/strengthMovementEngine";
import { blendRuleAndLearnedScore } from "@/lib/xaiScore";
import type {
  CalibrationProfileRecord,
  ExerciseId,
  MlModelArtifactRecord,
  RosterAthlete,
  ShotOutcome,
  StressProtocol,
  WorkoutSession,
} from "@/lib/types";

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60)
    .toString()
    .padStart(2, "0");
  const s = (sec % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

export function AnalysisStudioClient() {
  const searchParams = useSearchParams();
  const queryBrans = searchParams.get("brans");
  const queryAthleteId = searchParams.get("athleteId") || "";
  const queryAssignmentId = searchParams.get("assignmentId") || "";
  const initialExercise: ExerciseId = isValidExerciseId(queryBrans)
    ? queryBrans
    : "pushup";

  const [selectedExercise, setSelectedExercise] =
    useState<ExerciseId>(initialExercise);
  const [targetGoal, setTargetGoal] = useState<number>(
    EXERCISES[initialExercise].isStaticHold ? 30 : 12
  );
  const { authenticated, user, organization } = useWorkspaceAuth();
  const [rosterAthletes, setRosterAthletes] = useState<RosterAthlete[]>([]);
  const [selectedAthleteId, setSelectedAthleteId] = useState<string>(queryAthleteId);
  const [sessionTag, setSessionTag] = useState("");
  const [shotOutcome, setShotOutcome] = useState<ShotOutcome>("belirtilmedi");
  const [stressProtocol, setStressProtocol] = useState<StressProtocol>("normal");
  const [showCameraTip, setShowCameraTip] = useState(false);
  const [calibrationProfile, setCalibrationProfile] =
    useState<CalibrationProfileRecord | null>(null);
  const [calibrationBusy, setCalibrationBusy] = useState(false);
  const [calibrationFeedback, setCalibrationFeedback] = useState<string | null>(
    null
  );
  const [completedAssignmentNotice, setCompletedAssignmentNotice] =
    useState<CompletedAssignmentNotice | null>(null);
  const [mlArtifact, setMlArtifact] = useState<MlModelArtifactRecord | null>(
    null
  );

  useEffect(() => {
    if (!authenticated || selectedExercise !== "basketball_ft") {
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/ml/artifacts?modelKey=${encodeURIComponent(
            BASKETBALL_FT_ML_MODEL_KEY
          )}`,
          { cache: "no-store" }
        );
        if (!res.ok) {
          if (!cancelled) setMlArtifact(null);
          return;
        }
        const json = (await res.json()) as {
          artifact?: MlModelArtifactRecord | null;
        };
        if (!cancelled) {
          setMlArtifact(json.artifact ?? null);
        }
      } catch {
        if (!cancelled) setMlArtifact(null);
      }
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [authenticated, organization?.id, selectedExercise]);

  useEffect(() => {
    if (!authenticated || !selectedAthleteId) {
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/athletes/${encodeURIComponent(
            selectedAthleteId
          )}/calibration?exerciseKey=${encodeURIComponent(selectedExercise)}`,
          { cache: "no-store" }
        );
        if (!res.ok) {
          if (!cancelled) setCalibrationProfile(null);
          return;
        }
        const json = (await res.json()) as {
          profiles?: CalibrationProfileRecord[];
        };
        if (!cancelled) {
          setCalibrationProfile(json.profiles?.[0] ?? null);
          setCalibrationFeedback(null);
        }
      } catch {
        if (!cancelled) setCalibrationProfile(null);
      }
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [authenticated, organization?.id, selectedAthleteId, selectedExercise]);

  const activeCalibrationProfile =
    authenticated &&
    selectedAthleteId &&
    calibrationProfile &&
    calibrationProfile.athleteId === selectedAthleteId &&
    calibrationProfile.exerciseKey === selectedExercise
      ? calibrationProfile
      : null;

  const handleRunCalibration = useCallback(async () => {
    if (!authenticated || !selectedAthleteId || calibrationBusy) return;
    setCalibrationBusy(true);
    setCalibrationFeedback(null);
    try {
      const res = await fetch(
        `/api/athletes/${encodeURIComponent(selectedAthleteId)}/calibration`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            exerciseKey: selectedExercise,
            mode: "from_sessions",
          }),
        }
      );
      const json = (await res.json()) as {
        error?: string;
        profile?: CalibrationProfileRecord;
      };
      if (!res.ok || !json.profile) {
        setCalibrationFeedback(
          json.error || "Kalibrasyon oluşturulamadı."
        );
      } else {
        setCalibrationProfile(json.profile);
        setCalibrationFeedback(
          `Kişisel koridor ${json.profile.sampleCount} oturumdan güncellendi.`
        );
      }
    } catch {
      setCalibrationFeedback("Kalibrasyon sırasında ağ hatası oluştu.");
    } finally {
      setCalibrationBusy(false);
    }
  }, [authenticated, calibrationBusy, selectedAthleteId, selectedExercise]);

  useEffect(() => {
    if (!authenticated) {
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch("/api/athletes", { cache: "no-store" });
        if (res.ok) {
          const json = (await res.json()) as { athletes?: RosterAthlete[] };
          const active = (json.athletes ?? []).filter((a) => a.status === "active");
          setRosterAthletes(active);
          if (active.length > 0) {
            setSelectedAthleteId((prev) =>
              prev && active.some((a) => a.id === prev) ? prev : active[0].id
            );
          }
        }
      } catch {
        // Ağ hatasında stüdyo yerel modda çalışmaya devam eder
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [authenticated, organization?.id, user?.id]);

  const { theme } = useTheme();
  const {
    profile,
    preferredBranches,
    needsBranchOnboarding,
    addSession,
    completeBranchOnboarding,
  } = useMizanData();
  const [onboardingDraft, setOnboardingDraft] = useState<ExerciseId[]>(
    () => preferredBranches
  );
  const [showOnboardingEditor, setShowOnboardingEditor] = useState(false);

  const visibleExercises = useMemo(() => {
    const allowed = new Set<ExerciseId>(preferredBranches);
    if (isValidExerciseId(queryBrans)) {
      allowed.add(queryBrans);
    }
    const list = EXERCISE_LIST.filter((item) => allowed.has(item.id));
    return list.length > 0 ? list : EXERCISE_LIST;
  }, [preferredBranches, queryBrans]);
  const { voiceEnabled, toggleVoice, announce } = useSpeechFeedback(
    true,
    profile.speechRate
  );

  const handleSessionComplete = useCallback(
    (session: WorkoutSession) => {
      setCompletedAssignmentNotice(null);
      const isShooting = isShootingExerciseId(session.exerciseId);
      const enriched: WorkoutSession = {
        ...session,
        shotOutcome:
          isShooting && shotOutcome !== "belirtilmedi" ? shotOutcome : undefined,
        stressProtocol: isShooting ? stressProtocol : undefined,
        assignmentId: queryAssignmentId || undefined,
      };
      const payload: WorkoutSession =
        authenticated && selectedAthleteId
          ? {
              ...enriched,
              athleteId: selectedAthleteId,
              coachNotes: sessionTag.trim() || undefined,
            }
          : enriched;

      void addSession(payload).then((res) => {
        if (res?.completedAssignment) {
          setCompletedAssignmentNotice(res.completedAssignment);
        }
      });
    },
    [
      addSession,
      authenticated,
      queryAssignmentId,
      selectedAthleteId,
      sessionTag,
      shotOutcome,
      stressProtocol,
    ]
  );

  const {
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
  } = usePoseAnalysis({
    exerciseId: selectedExercise,
    mirrorCamera: profile.mirrorCamera,
    theme,
    targetGoal,
    calibrationProfile: activeCalibrationProfile,
    shotOutcome,
    onVoiceCue: (msg, force) => announce(msg, force),
    onSessionComplete: handleSessionComplete,
  });

  useEffect(() => {
    if (isAnalyzing || isModelLoading) return;
    if (!visibleExercises.some((item) => item.id === selectedExercise)) {
      const next = visibleExercises[0]?.id ?? "pushup";
      const t = window.setTimeout(() => {
        setSelectedExercise(next);
        setTargetGoal(EXERCISES[next].isStaticHold ? 30 : 12);
        resetForExercise(next);
      }, 0);
      return () => window.clearTimeout(t);
    }
  }, [isAnalyzing, isModelLoading, resetForExercise, selectedExercise, visibleExercises]);

  const isMadeShotCalmMode =
    isShootingExerciseId(selectedExercise) && shotOutcome === "isabet";

  const activeMlArtifact =
    authenticated &&
    selectedExercise === "basketball_ft" &&
    mlArtifact?.modelKey === BASKETBALL_FT_ML_MODEL_KEY
      ? mlArtifact
      : null;

  const lastSummaryMlEvaluation = useMemo(() => {
    if (!lastSummary || lastSummary.exerciseId !== "basketball_ft" || !activeMlArtifact) {
      return null;
    }
    const approvedReferenceProfile: ProfessionalReferenceProfile | null = null;
    const dualReport = evaluateBasketballSessionDual({
      artifact: activeMlArtifact,
      session: lastSummary,
      referenceProfile: approvedReferenceProfile,
    });
    if (!dualReport) return null;

    if (!dualReport.personal.available || !dualReport.personal.prediction) {
      return {
        artifact: activeMlArtifact,
        prediction: null,
        blended: null,
        dualReport,
      };
    }

    const prediction = dualReport.personal.prediction;
    const blended = blendRuleAndLearnedScore({
      ruleScore: lastSummary.formScore,
      learnedScore: prediction.predictedScore,
      sampleCount: activeMlArtifact.sampleCount,
      testMae: activeMlArtifact.metrics.testMae,
      testR2: activeMlArtifact.metrics.testR2,
      enforceGuardrails: true,
    });
    return {
      artifact: activeMlArtifact,
      prediction,
      blended,
      dualReport,
    };
  }, [activeMlArtifact, lastSummary]);

  const [fieldNoteText, setFieldNoteText] = useState("");
  const [fieldNoteSaving, setFieldNoteSaving] = useState(false);
  const [fieldNoteFeedback, setFieldNoteFeedback] = useState<string | null>(null);

  const handleFieldValidationQuickSave = useCallback(
    async (tag: "Doğru Saydı" | "Yanlış Saydı" | "Top Kaçtı") => {
      const measuredCount =
        selectedExercise === "basketball_ft"
          ? ballTracker.shotCount
          : repCount;
      const clampedMeasured = Math.max(-360, Math.min(360, measuredCount));
      const inferredRef =
        tag === "Doğru Saydı"
          ? clampedMeasured
          : tag === "Yanlış Saydı"
          ? Math.max(0, clampedMeasured - 1)
          : Math.min(360, clampedMeasured + 1);
      const trimmedNote = fieldNoteText.trim();
      const label = `[Saha Testi] ${tag}${
        trimmedNote ? `: ${trimmedNote}` : ""
      } (${EXERCISES[selectedExercise].label})`.slice(0, 120);

      setFieldNoteSaving(true);
      setFieldNoteFeedback(null);

      try {
        const res = await fetch("/api/validation", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            replace: false,
            items: [
              {
                label,
                reference: inferredRef,
                camera: clampedMeasured,
                exerciseKey: selectedExercise,
                sourceMethod: "manual",
              },
            ],
          }),
        });
        if (res.ok) {
          setFieldNoteText("");
          setFieldNoteFeedback(`"${tag}" /api/validation kaydına eklendi.`);
        } else {
          if (typeof window !== "undefined") {
            const key = "mizan_field_validation_notes_v1";
            const prev = JSON.parse(window.localStorage.getItem(key) || "[]");
            const next = [
              {
                label,
                tag,
                exerciseKey: selectedExercise,
                camera: clampedMeasured,
                reference: inferredRef,
                createdAt: new Date().toISOString(),
              },
              ...(Array.isArray(prev) ? prev : []),
            ].slice(0, 50);
            window.localStorage.setItem(key, JSON.stringify(next));
          }
          setFieldNoteText("");
          setFieldNoteFeedback(
            `"${tag}" yerel olarak kaydedildi (sunucu için oturum gerekir).`
          );
        }
      } catch {
        setFieldNoteFeedback(
          `"${tag}" işlendi; bağlantı kurulamadığı için sunucuya yazılmadı.`
        );
      } finally {
        setFieldNoteSaving(false);
      }
    },
    [ballTracker.shotCount, fieldNoteText, repCount, selectedExercise]
  );

  const { isActive: wakeLockActive } = useScreenWakeLock(isAnalyzing);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleVideoFileInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0] ?? null;
      e.target.value = "";
      if (file) {
        selectVideoFile(file);
      }
    },
    [selectVideoFile]
  );

  const handleSelectExercise = useCallback(
    (nextId: ExerciseId) => {
      if (isAnalyzing || isModelLoading) return;
      setSelectedExercise(nextId);
      setTargetGoal(EXERCISES[nextId].isStaticHold ? 30 : 12);
      resetForExercise(nextId);
    },
    [isAnalyzing, isModelLoading, resetForExercise]
  );

  const exerciseDef = EXERCISES[selectedExercise];
  const isBusy = isAnalyzing || isModelLoading;
  const hasPlayableVideo =
    sourceMode === "video" && Boolean(videoObjectUrl) && !errorMessage;
  const isMidVideoPaused =
    hasPlayableVideo &&
    !isVideoPlaying &&
    (isVideoPaused ||
      (videoCurrentTime > 0 &&
        (videoDuration <= 0 || videoCurrentTime < videoDuration - 0.05)));
  const canRestartVideo =
    hasPlayableVideo && !isVideoPlaying && videoCurrentTime > 0;
  const showStageMedia =
    (sourceMode === "camera" && isBusy) || hasPlayableVideo;
  const showStandbyOverlay =
    !isModelLoading &&
    (sourceMode === "camera" ? !isBusy : !hasPlayableVideo);

  const statusDotClass = isModelLoading
    ? "bg-blue-700 dark:bg-blue-400"
    : sourceMode === "video"
    ? isAnalyzing
      ? isVideoPlaying
        ? "bg-emerald-600 dark:bg-emerald-400"
        : "bg-blue-700 dark:bg-blue-400"
      : videoObjectUrl && !errorMessage
      ? "bg-blue-700 dark:bg-blue-400"
      : "bg-slate-400"
    : cameraStatus === "active"
    ? "bg-emerald-600 dark:bg-emerald-400"
    : cameraStatus === "ready"
    ? "bg-blue-700 dark:bg-blue-400"
    : "bg-slate-400";

  const statusLabel = isModelLoading
    ? "Model Yükleniyor..."
    : sourceMode === "video"
    ? errorMessage
      ? "Video Hatası"
      : isAnalyzing
      ? isVideoPaused
        ? "Video Duraklatıldı"
        : poseDetected
        ? `İskelet Takibi Aktif (${activeSide === "left" ? "Sol" : "Sağ"} Taraf)`
        : isVideoPlaying
        ? "Video Oynatılıyor • Kişi Bekleniyor"
        : "Video Duraklatıldı"
      : isVideoPaused
      ? "Video Duraklatıldı"
      : videoObjectUrl
      ? "Video Hazır"
      : "Video Bekleniyor"
    : cameraStatus === "active"
    ? poseDetected
      ? `İskelet Takibi Aktif (${activeSide === "left" ? "Sol" : "Sağ"} Taraf)`
      : "Kamera Açık • Kişi Bekleniyor"
    : cameraStatus === "ready"
    ? "Kamera Hazır"
    : cameraStatus === "denied"
    ? "İzin Bekliyor"
    : "Beklemede";

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6 sm:px-6 lg:px-8">
      {/* Kurumsal Stüdyo Bağlam Çubuğu & Kamera Yerleşim İpucu */}
      {authenticated && organization && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-2.5 dark:border-zinc-800 dark:bg-[#18181B]">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-800 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300">
              <Building2 className="h-3.5 w-3.5" />
              <span>{organization.name}</span>
            </span>

            {rosterAthletes.length > 0 && (
              <label className="inline-flex items-center gap-1.5 text-xs">
                <Users className="h-3.5 w-3.5 text-slate-500 dark:text-zinc-400" />
                <span className="font-semibold text-slate-600 dark:text-zinc-300">
                  Sporcu:
                </span>
                <select
                  aria-label="Analiz sporcusu seçimi"
                  disabled={isBusy}
                  value={selectedAthleteId}
                  onChange={(e) => setSelectedAthleteId(e.target.value)}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-900 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                >
                  {rosterAthletes.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.fullName}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <input
              type="text"
              disabled={isBusy}
              value={sessionTag}
              onChange={(e) => setSessionTag(e.target.value)}
              placeholder="Seans etiketi / antrenör notu (opsiyonel)"
              className="w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-900 disabled:opacity-60 sm:w-56 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />

            {queryAssignmentId && (
              <span className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                Görev Bağlı
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {selectedAthleteId && (
              <div className="flex items-center gap-1.5">
                <span
                  title={
                    activeCalibrationProfile?.isActive
                      ? `Kişisel hareket koridoru aktif (${activeCalibrationProfile.sampleCount} oturum ortalaması ± standart sapma)`
                      : "Kişisel kalibrasyon yoksa merkezi biyomekanik eşikler uygulanır."
                  }
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold ${
                    activeCalibrationProfile?.isActive
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                      : "border-slate-200 bg-slate-50 text-slate-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                  }`}
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  <span>
                    {activeCalibrationProfile?.isActive
                      ? `Kişisel Koridor (${activeCalibrationProfile.sampleCount} oturum)`
                      : "Standart Eşik"}
                  </span>
                </span>
                <button
                  type="button"
                  disabled={isBusy || calibrationBusy}
                  onClick={() => void handleRunCalibration()}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-blue-600 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                >
                  {calibrationBusy
                    ? "Hesaplanıyor..."
                    : activeCalibrationProfile
                    ? "Koridoru Yenile"
                    : "Kalibre Et"}
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowCameraTip((p) => !p)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-blue-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
            >
              <Camera className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
              <span>Kamera Açısı Rehberi</span>
            </button>
          </div>
        </div>
      )}

      {calibrationFeedback && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
          {calibrationFeedback}
        </div>
      )}

      {completedAssignmentNotice && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              İlgili program görevi otomatik tamamlandı:{" "}
              <strong>{completedAssignmentNotice.title}</strong> (
              {completedAssignmentNotice.exerciseLabel}).
            </span>
          </div>
          <button
            type="button"
            onClick={() => setCompletedAssignmentNotice(null)}
            className="text-[11px] font-semibold underline hover:opacity-80"
          >
            Gizle
          </button>
        </div>
      )}

      {showCameraTip && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-blue-900 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-200">
          <strong>{exerciseDef.label} İdeal Kurulum:</strong>{" "}
          {exerciseDef.cameraPlacement} — {exerciseDef.shortDesc}
        </div>
      )}

      {/* Üst Kaynak & Branş Seçici Şerit */}
      <div className="flex flex-col gap-2.5 rounded-lg border border-slate-200 bg-white p-3 dark:border-zinc-800 dark:bg-[#18181B]">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 pb-2.5 dark:border-zinc-800">
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5 dark:border-zinc-700 dark:bg-zinc-900"
              role="tablist"
              aria-label="Analiz kaynağı seçici"
            >
              <button
                type="button"
                role="tab"
                aria-selected={sourceMode === "camera"}
                disabled={isModelLoading}
                onClick={() => switchSourceMode("camera")}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  sourceMode === "camera"
                    ? "bg-white text-slate-900 border border-slate-200 dark:bg-zinc-800 dark:text-zinc-50 dark:border-zinc-700"
                    : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                } ${isModelLoading ? "opacity-50 cursor-not-allowed" : ""}`}
              >
                <Camera className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
                <span>Canlı Kamera</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={sourceMode === "video"}
                disabled={isModelLoading}
                onClick={() => switchSourceMode("video")}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  sourceMode === "video"
                    ? "bg-white text-slate-900 border border-slate-200 dark:bg-zinc-800 dark:text-zinc-50 dark:border-zinc-700"
                    : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                } ${isModelLoading ? "opacity-50 cursor-not-allowed" : ""}`}
              >
                <Upload className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
                <span>Video Yükle</span>
              </button>
            </div>

            {sourceMode === "camera" && (
              <button
                type="button"
                disabled={isModelLoading}
                onClick={() => void switchCamera()}
                title="Ön veya arka kameraya geç"
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <RefreshCw className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
                <span>{facingMode === "user" ? "Ön Kamera" : "Arka Kamera"}</span>
              </button>
            )}

            <div
              className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 p-0.5 dark:border-zinc-700 dark:bg-zinc-900"
              role="group"
              aria-label="Poz modeli hassasiyeti"
            >
              {(["lite", "full"] as const).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  disabled={isBusy}
                  onClick={() => setModelComplexity(tier)}
                  className={`rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                    modelComplexity === tier
                      ? "bg-blue-700 text-white dark:bg-blue-600"
                      : "text-slate-600 hover:text-slate-900 dark:text-zinc-400"
                  } ${isBusy ? "opacity-50 cursor-not-allowed" : ""}`}
                >
                  {tier === "lite" ? "Hızlı (Lite)" : "Hassas (Full)"}
                </button>
              ))}
            </div>

            {isStrengthExerciseId(selectedExercise) && (
              <div className="inline-flex flex-wrap items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
                <span>Hedef:</span>
                {(exerciseDef.isStaticHold ? [30, 45, 60] : [10, 15, 20]).map(
                  (preset) => {
                    const activePreset = targetGoal === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        disabled={isBusy}
                        onClick={() => setTargetGoal(preset)}
                        className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-bold transition-colors ${
                          activePreset
                            ? "bg-blue-700 text-white dark:bg-blue-600"
                            : "bg-white text-slate-700 border border-slate-200 hover:border-blue-600 dark:bg-zinc-800 dark:text-zinc-200 dark:border-zinc-700"
                        } ${isBusy ? "opacity-50 cursor-not-allowed" : ""}`}
                      >
                        {preset}
                      </button>
                    );
                  }
                )}
                <input
                  type="number"
                  aria-label="Antrenman hedef tekrar veya süre"
                  min={3}
                  max={300}
                  disabled={isBusy}
                  value={targetGoal}
                  onChange={(e) => {
                    const val = Math.max(
                      3,
                      Math.min(300, Number(e.target.value) || 3)
                    );
                    setTargetGoal(val);
                  }}
                  className="w-12 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-center font-mono text-[11px] font-bold text-slate-900 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                />
                <span className="text-slate-500 dark:text-zinc-400">
                  {exerciseDef.isStaticHold ? "sn" : "tekrar"}
                </span>
              </div>
            )}

            {sourceMode === "video" && videoFileName && (
              <div className="inline-flex max-w-[260px] items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                <FileVideo className="h-3.5 w-3.5 shrink-0 text-blue-700 dark:text-blue-400" />
                <span className="truncate font-medium" title={videoFileName}>
                  {videoFileName}
                </span>
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2 px-1.5 text-xs font-medium whitespace-nowrap">
            {wakeLockActive && (
              <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                Ekran Uyanık
              </span>
            )}
            {fatigueDetected && (
              <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-300">
                Yorgunluk Algılandı
              </span>
            )}
            <span className={`h-2 w-2 shrink-0 rounded-full ${statusDotClass}`} />
            <span className="text-slate-600 dark:text-zinc-300">
              {statusLabel}
            </span>
          </div>
        </div>

        {(needsBranchOnboarding || showOnboardingEditor) && (
          <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-3.5 dark:border-blue-800 dark:bg-blue-950/30">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-zinc-100">
                  İlgi Alanlarınız (Odaklandığınız Branşları Seçin)
                </p>
                <p className="text-[11px] text-slate-600 dark:text-zinc-300">
                  Arayüzü sadeleştirmek için aktif branşlarınızı seçin (en az 1 branş). Ayarı istediğiniz zaman Profil sayfasından güncelleyebilirsiniz.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {showOnboardingEditor && (
                  <button
                    type="button"
                    onClick={() => setShowOnboardingEditor(false)}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                  >
                    Vazgeç
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    completeBranchOnboarding(onboardingDraft);
                    setShowOnboardingEditor(false);
                  }}
                  className="rounded-md bg-blue-700 px-3 py-1 text-[11px] font-semibold text-white hover:bg-blue-800 dark:bg-blue-600"
                >
                  Tercihleri Uygula
                </button>
              </div>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {EXERCISE_LIST.map((item) => {
                const active = onboardingDraft.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setOnboardingDraft((prev) => {
                        if (prev.includes(item.id)) {
                          return prev.length <= 1
                            ? prev
                            : prev.filter((id) => id !== item.id);
                        }
                        return [...prev, item.id];
                      });
                    }}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      active
                        ? "border-blue-700 bg-blue-700 text-white dark:border-blue-500 dark:bg-blue-600"
                        : "border-slate-200 bg-white text-slate-600 hover:border-blue-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="tablist"
            aria-label="Branş seçici"
          >
            {visibleExercises.map((item) => {
              const active = item.id === selectedExercise;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  disabled={isBusy}
                  onClick={() => handleSelectExercise(item.id)}
                  className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? "bg-blue-700 text-white dark:bg-blue-600"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                  } ${isBusy && !active ? "opacity-45 cursor-not-allowed" : ""}`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-[11px]">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                setOnboardingDraft(preferredBranches);
                setShowOnboardingEditor((v) => !v);
              }}
              className="font-semibold text-blue-700 hover:underline disabled:opacity-50 dark:text-blue-400"
            >
              İlgi Alanlarınız ({visibleExercises.length}/{EXERCISE_LIST.length})
            </button>
            {authenticated && (
              <Link
                href="/profil"
                className="text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200"
              >
                Profil
              </Link>
            )}
          </div>
        </div>

        {isShootingExerciseId(selectedExercise) && (
          <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-2.5 text-xs dark:border-zinc-800">
            <label className="inline-flex items-center gap-1.5">
              <span className="font-semibold text-slate-600 dark:text-zinc-300">
                Atış Sonucu:
              </span>
              <select
                aria-label="Atış sonucu"
                disabled={isBusy}
                value={shotOutcome}
                onChange={(e) => setShotOutcome(e.target.value as ShotOutcome)}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-900 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              >
                <option value="belirtilmedi">Belirtilmedi</option>
                <option value="isabet">İsabet</option>
                <option value="kisa">Kısa</option>
                <option value="uzun">Uzun</option>
                <option value="sag_sapma">Sağ Sapma</option>
                <option value="sol_sapma">Sol Sapma</option>
              </select>
            </label>

            <label className="inline-flex items-center gap-1.5">
              <span className="font-semibold text-slate-600 dark:text-zinc-300">
                Çalışma Koşulu:
              </span>
              <select
                aria-label="Çalışma koşulu"
                disabled={isBusy}
                value={stressProtocol}
                onChange={(e) =>
                  setStressProtocol(e.target.value as StressProtocol)
                }
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-900 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              >
                <option value="normal">Normal Antrenman</option>
                <option value="baski_alti">
                  Baskı Altı (Süre veya Seyirci Baskısı)
                </option>
              </select>
            </label>
          </div>
        )}
      </div>

      {/* Ana İki Sütunlu Stüdyo Düzeni: Sol Kamera + Kontrol, Sağ Telemetri Paneli */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
        {/* Sol Sütun: Kamera / Video Sahnesi ve Alt Kontrol Çubuğu */}
        <section className="overflow-hidden rounded-lg border border-slate-200 bg-white lg:col-span-8 dark:border-zinc-800 dark:bg-[#18181B]">
          <input
            ref={fileInputRef}
            type="file"
            accept="video/mp4,video/webm,video/quicktime"
            className="hidden"
            onChange={handleVideoFileInputChange}
          />

          <div
            className={`relative w-full overflow-hidden transition-colors ${
              showStageMedia || isModelLoading
                ? "aspect-video bg-zinc-950"
                : "min-h-[340px] sm:aspect-video bg-slate-100 dark:bg-[#121216]"
            }`}
          >
            {/* Kamera veya Yerel Video ve Birebir Çözünürlüklü İskelet Tuvali */}
            <video
              ref={videoRef}
              playsInline
              muted
              onLoadedMetadata={handleVideoLoadedMetadata}
              onTimeUpdate={handleVideoTimeUpdate}
              onPlay={handleVideoPlay}
              onPause={handleVideoPause}
              onEnded={handleVideoEnded}
              onError={handleVideoError}
              className={`absolute inset-0 h-full w-full ${
                sourceMode === "video" ? "object-contain" : "object-cover"
              } ${
                sourceMode === "camera" && facingMode === "user" && profile.mirrorCamera
                  ? "-scale-x-100"
                  : ""
              } ${showStageMedia ? "opacity-100" : "opacity-0 pointer-events-none"}`}
            />

            <canvas
              ref={canvasRef}
              className={`pointer-events-none absolute inset-0 h-full w-full ${
                sourceMode === "video" ? "object-contain" : "object-cover"
              } ${isAnalyzing ? "opacity-100" : "opacity-0"}`}
            />

            {/* Üst Yüzen Durum Etiketleri */}
            <div className="pointer-events-none absolute top-2.5 right-2.5 left-2.5 z-10 flex flex-wrap items-center justify-between gap-1.5">
              <div className="inline-flex max-w-full sm:max-w-[56%] items-center gap-1.5 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] sm:text-xs dark:border-zinc-700 dark:bg-zinc-900">
                <span className="shrink-0 font-bold text-slate-900 dark:text-zinc-100">
                  {exerciseDef.label}
                </span>
                <span className="text-slate-300 dark:text-zinc-600">•</span>
                <span className="truncate text-slate-600 dark:text-zinc-300">
                  {sourceMode === "video"
                    ? videoFileName
                      ? `Yerel Video: ${videoFileName}`
                      : "Tarayıcı İçi Video Analizi"
                    : exerciseDef.cameraPlacement}
                </span>
              </div>

              <div className="inline-flex max-w-full flex-wrap items-center gap-1.5 rounded border border-slate-200 bg-white px-2.5 py-1 font-mono text-[11px] sm:text-xs text-slate-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
                {isAnalyzing && poseDetected && cameraAngleGuide && (
                  <>
                    <span
                      className={`rounded px-1.5 py-0.5 font-sans text-[10px] font-bold whitespace-nowrap ${
                        cameraAngleGuide.status === "good"
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                          : cameraAngleGuide.status === "caution"
                          ? "bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                          : "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
                      }`}
                    >
                      Açı: {cameraAngleGuide.badgeLabel}
                    </span>
                    <span className="text-slate-300 dark:text-zinc-600">|</span>
                  </>
                )}
                {isAnalyzing && selectedExercise === "basketball_ft" && (
                  <>
                    <span
                      className={`rounded px-1.5 py-0.5 font-sans text-[10px] font-bold whitespace-nowrap ${
                        ballTracker.status === "in_flight"
                          ? "bg-orange-50 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300"
                          : ballTracker.status === "in_hand"
                          ? "bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                          : "bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300"
                      }`}
                    >
                      Top: {ballTracker.label}
                      {ballTracker.position
                        ? ` (%${Math.round(ballTracker.confidence * 100)})`
                        : ""}
                    </span>
                    <span className="text-slate-300 dark:text-zinc-600">|</span>
                  </>
                )}
                <span className="whitespace-nowrap">Süre: {formatDuration(elapsedSeconds)}</span>
                <span className="text-slate-300 dark:text-zinc-600">|</span>
                <span className="whitespace-nowrap">{fps !== null ? `${fps} ks` : "-- ks"}</span>
              </div>
            </div>

            {isAnalyzing &&
              !outOfFrameWarning &&
              poseDetected &&
              cameraAngleGuide?.guidanceText && (
                <div className="pointer-events-none absolute right-2.5 bottom-2.5 left-2.5 z-10 flex items-center justify-center">
                  <div className="inline-flex items-center gap-2 rounded border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 dark:border-amber-500/40 dark:bg-zinc-900 dark:text-amber-200">
                    <Camera className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>{cameraAngleGuide.guidanceText}</span>
                  </div>
                </div>
              )}

            {isAnalyzing && outOfFrameWarning && (
              <div className="pointer-events-none absolute right-2.5 bottom-2.5 left-2.5 z-10 flex items-center justify-center">
                <div className="inline-flex items-center gap-2 rounded border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 dark:border-amber-500/40 dark:bg-zinc-900 dark:text-amber-200">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>
                    Kişi kamera kadrajından çıktı — vücudunuz tam görünecek şekilde konumlanın.
                  </span>
                </div>
              </div>
            )}

            {/* Model Yükleniyor Katmanı */}
            {isModelLoading && (
              <div className="relative z-10 flex h-full min-h-[340px] flex-col items-center justify-center p-6 text-center">
                <div className="flex items-center gap-3 rounded-lg border border-zinc-700 bg-zinc-900 px-5 py-4 text-sm font-semibold text-white">
                  <Loader2 className="h-5 w-5 animate-spin text-blue-400" />
                  <span>MediaPipe PoseLandmarker modeli başlatılıyor...</span>
                </div>
              </div>
            )}

            {/* Bekleme Modu Merkez İçeriği */}
            {showStandbyOverlay && (
              <div className="relative z-10 flex h-full min-h-[340px] flex-col items-center justify-center px-6 pt-24 pb-8 text-center sm:pt-16">
                <div className="flex h-14 w-14 items-center justify-center rounded-lg border border-slate-200 bg-white text-blue-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-blue-400">
                  {sourceMode === "video" ? (
                    <FileVideo className="h-7 w-7" />
                  ) : (
                    <Video className="h-7 w-7" />
                  )}
                </div>

                <h1 className="mt-4 text-xl sm:text-2xl font-bold text-slate-900 dark:text-zinc-50">
                  {sourceMode === "video"
                    ? `${exerciseDef.label} Video Analizi`
                    : `${exerciseDef.label} Canlı Analizi`}
                </h1>
                <p className="mt-2 max-w-md text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
                  {sourceMode === "video"
                    ? "MP4, WebM veya MOV antrenman videonuzu seçin. Video sunucuya yüklenmez; yalnızca tarayıcınızda kare kare işlenerek 12 ana eklemli iskelet ve tekrar analizi üretilir."
                    : `${exerciseDef.shortDesc} Vücudunuzun tam kadraj içinde kalması için kamerayı ${exerciseDef.cameraPlacement.toLowerCase()} konumlandırın.`}
                </p>

                {errorMessage && (
                  <div className="mt-4 flex max-w-md items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-4 py-2.5 text-left text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/60 dark:text-amber-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  {sourceMode === "video" ? (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                    >
                      <Upload className="h-4 w-4" />
                      <span>Video Dosyası Seç</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={startAnalysis}
                      className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                    >
                      <Camera className="h-4 w-4" />
                      <span>Kamerayı Aç ve Analizi Başlat</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Video Oynatma Kontrolleri (Yalnızca Video Yükle Modunda Geçerli Video Varken) */}
          {hasPlayableVideo && (
            <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 bg-white px-4 py-2.5 dark:border-zinc-800 dark:bg-[#16161B]">
              <button
                type="button"
                disabled={isModelLoading}
                onClick={toggleVideoPlayPause}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
              >
                {isVideoPlaying ? (
                  <>
                    <Pause className="h-3.5 w-3.5" />
                    <span>Duraklat</span>
                  </>
                ) : isMidVideoPaused ? (
                  <>
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>Oynat / Devam Et</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>Oynat</span>
                  </>
                )}
              </button>

              {canRestartVideo && (
                <button
                  type="button"
                  disabled={isModelLoading}
                  onClick={() => void restartVideoAnalysis()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Yeniden Başlat</span>
                </button>
              )}

              <div className="flex min-w-[160px] flex-1 items-center gap-2.5">
                <input
                  type="range"
                  aria-label="Video ilerleme çubuğu"
                  min={0}
                  max={videoDuration > 0 ? videoDuration : 1}
                  step={0.05}
                  value={
                    videoDuration > 0
                      ? Math.min(videoCurrentTime, videoDuration)
                      : 0
                  }
                  disabled={videoDuration <= 0}
                  onChange={(e) => seekVideo(Number(e.target.value))}
                  className="h-1.5 w-full cursor-pointer accent-blue-700 dark:accent-blue-500"
                />
                <span className="shrink-0 font-mono text-[11px] tabular-nums text-slate-600 dark:text-zinc-300">
                  {formatDuration(Math.floor(videoCurrentTime))} /{" "}
                  {formatDuration(Math.floor(videoDuration))}
                </span>
              </div>

              <div
                className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 p-0.5 dark:border-zinc-700 dark:bg-zinc-900"
                role="group"
                aria-label="Oynatma hızı"
              >
                {([0.5, 1] as const).map((rate) => {
                  const activeRate = playbackRate === rate;
                  return (
                    <button
                      key={rate}
                      type="button"
                      aria-pressed={activeRate}
                      onClick={() => setVideoPlaybackRate(rate)}
                      className={`rounded-md px-2 py-1 font-mono text-[11px] font-semibold transition-colors ${
                        activeRate
                          ? "bg-blue-700 text-white dark:bg-blue-600"
                          : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                      }`}
                    >
                      {rate}x
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={isModelLoading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Başka Video</span>
              </button>
            </div>
          )}

          {/* Alt Kontrol Çubuğu (Kamera/Video Alanının Hemen Altında) */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200 bg-slate-50 px-4 py-3 dark:border-zinc-800 dark:bg-[#121216]">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isMidVideoPaused ? isModelLoading : isBusy}
                onClick={() => {
                  if (sourceMode === "video" && !videoObjectUrl) {
                    fileInputRef.current?.click();
                    return;
                  }
                  if (isMidVideoPaused) {
                    void toggleVideoPlayPause();
                    return;
                  }
                  void startAnalysis();
                }}
                className={`inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold transition-colors ${
                  (isMidVideoPaused ? isModelLoading : isBusy)
                    ? "bg-slate-200 text-slate-500 cursor-not-allowed dark:bg-zinc-800 dark:text-zinc-500"
                    : "bg-blue-700 text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                }`}
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>
                  {isMidVideoPaused ? "Oynat / Devam Et" : "Analizi Başlat"}
                </span>
              </button>

              {canRestartVideo && (
                <button
                  type="button"
                  disabled={isModelLoading}
                  onClick={() => void restartVideoAnalysis()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Yeniden Başlat</span>
                </button>
              )}

              <button
                type="button"
                disabled={!isBusy}
                onClick={() => stopAnalysis(true)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-4 py-2 text-xs font-semibold transition-colors ${
                  isBusy
                    ? "border-slate-300 bg-white text-slate-900 hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
                    : "border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-600"
                }`}
              >
                <Square className="h-3.5 w-3.5" />
                <span>Durdur ve Kaydet</span>
              </button>

              <button
                type="button"
                onClick={resetSession}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Sıfırla</span>
              </button>
            </div>

            <button
              type="button"
              onClick={toggleVoice}
              className={`inline-flex items-center gap-2 rounded-md border px-3.5 py-2 text-xs font-semibold transition-colors ${
                voiceEnabled
                  ? "border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300"
                  : "border-slate-200 bg-white text-slate-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
              }`}
            >
              {voiceEnabled ? (
                <Volume2 className="h-4 w-4 text-blue-700 dark:text-blue-400" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
              <span>Sesli Koçluk: {voiceEnabled ? "Açık" : "Kapalı"}</span>
            </button>
          </div>

          {/* Analiz Durdurulduğunda Korunan Son Hareket Özeti */}
          {!isAnalyzing && !isModelLoading && lastSummary && (
            <div className="border-t border-slate-200 bg-blue-50/40 px-4 py-3 dark:border-zinc-800 dark:bg-blue-950/20">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-blue-700 dark:text-blue-400" />
                  <span className="text-xs font-bold text-slate-900 dark:text-zinc-100">
                    Son Analiz Özeti Korunuyor ({lastSummary.exerciseLabel})
                  </span>
                </div>
                <span className="font-mono text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                  {lastSummary.formScore} / 100 Puan
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-zinc-300">
                {lastSummary.summaryText}
              </p>
              {activeWindowInfo && activeWindowInfo.activeFrameCount > 0 && (
                <p className="mt-1.5 text-[11px] font-medium text-blue-800 dark:text-blue-300">
                  Aktif pencere: {activeWindowInfo.startSec.toFixed(1)} sn –{" "}
                  {activeWindowInfo.endSec.toFixed(1)} sn
                  {activeWindowInfo.trimmed
                    ? ` (toplam ${activeWindowInfo.totalDurationSec.toFixed(1)} sn videoda boş/bekleme kareleri hariç tutuldu)`
                    : " (tüm kareler aktif)"}
                </p>
              )}
              {lastSummaryMlEvaluation && (
                <div className="mt-2.5 space-y-2 rounded-md border border-slate-200 bg-white/80 p-3 text-xs dark:border-zinc-700 dark:bg-zinc-900/70">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-zinc-100">
                        Kişisel Gelişim Modeli ({lastSummaryMlEvaluation.artifact.version})
                      </span>
                      {lastSummaryMlEvaluation.prediction &&
                      lastSummaryMlEvaluation.blended ? (
                        <span className="font-mono text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                          Harmanlanmış: {lastSummaryMlEvaluation.blended.blendedScore} / 100 • ML:{" "}
                          {lastSummaryMlEvaluation.prediction.predictedScore} • Risk: %
                          {Math.round(
                            lastSummaryMlEvaluation.prediction.faultRiskProb * 100
                          )}
                        </span>
                      ) : (
                        <span className="font-mono text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                          {lastSummaryMlEvaluation.dualReport.personal.requiresRetraining
                            ? "Yeniden Eğitim Gerekli"
                            : "Eksik Veri — Devre Dışı"}
                        </span>
                      )}
                    </div>
                    {lastSummaryMlEvaluation.prediction &&
                    lastSummaryMlEvaluation.blended ? (
                      <p className="mt-1 text-[11px] text-slate-600 dark:text-zinc-300">
                        {lastSummaryMlEvaluation.blended.mlApplied
                          ? `Kural (%${Math.round(
                              lastSummaryMlEvaluation.blended.syntheticPriorWeight * 100
                            )}) + ML (%${Math.round(
                              lastSummaryMlEvaluation.blended.empiricalWeight * 100
                            )}) aktif.`
                          : lastSummaryMlEvaluation.blended.fallbackReason}{" "}
                        {lastSummaryMlEvaluation.prediction.explanationTr}
                      </p>
                    ) : (
                      <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">
                        {lastSummaryMlEvaluation.dualReport.personal.reasonTr}
                      </p>
                    )}
                  </div>

                  <div className="border-t border-slate-200/80 pt-2 dark:border-zinc-700/80">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800 dark:text-zinc-200">
                        Profesyonel Referans Karşılaştırması
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-zinc-400">
                        {lastSummaryMlEvaluation.dualReport.professionalReference.available &&
                        lastSummaryMlEvaluation.dualReport.professionalReference.evaluation
                          ? `Uyum: ${lastSummaryMlEvaluation.dualReport.professionalReference.evaluation.score} / 100`
                          : "Pasif"}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-zinc-400">
                      {lastSummaryMlEvaluation.dualReport.professionalReference.reasonTr}
                    </p>
                    {lastSummaryMlEvaluation.dualReport.combined && (
                      <p className="mt-1 text-[11px] font-medium text-slate-600 dark:text-zinc-300">
                        Birleşik Özet ({lastSummaryMlEvaluation.dualReport.combined.method}):{" "}
                        {lastSummaryMlEvaluation.dualReport.combined.score} / 100 —{" "}
                        {lastSummaryMlEvaluation.dualReport.combined.note}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Sağ Sütun: Biyomekanik Göstergeler ve Türkçe Sesli Koçluk Akışı */}
        <aside className="flex flex-col gap-3 lg:col-span-4">
          {/* Tekrar / Geçerli Duruş Süresi & Form Puanı */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#18181B]">
              <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                {exerciseDef.isStaticHold ? "Geçerli Duruş" : "Tekrar / Atış"}
              </span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="font-mono text-2xl font-bold text-slate-900 dark:text-zinc-50 tabular-nums">
                  {exerciseDef.isStaticHold
                    ? formatDuration(validHoldSeconds)
                    : repCount}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                  {exerciseDef.isStaticHold ? "süre" : "adet"}
                </span>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#18181B]">
              <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                Form Puanı
              </span>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="font-mono text-2xl font-bold text-blue-700 dark:text-blue-400 tabular-nums">
                  {formScore !== null ? formScore : "--"}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                  / 100
                </span>
              </div>
            </div>
          </div>

          {/* Basketbol Top Takibi ve Şut Doğrulama Özeti (Yalnızca Basketbol Modunda) */}
          {selectedExercise === "basketball_ft" &&
            (isAnalyzing || ballTracker.shotCount > 0) && (
              <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#18181B]">
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2 dark:border-zinc-800">
                  <span className="text-xs font-bold text-slate-900 dark:text-zinc-100">
                    Top Takibi & Şut Analizi
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Güven: {ballTracker.confidenceLevel} (%
                    {Math.round(ballTracker.confidence * 100)})
                  </span>
                </div>

                <div className="mt-2.5 grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-zinc-800 dark:bg-[#121216]">
                    <span className="block text-[10px] text-slate-500 dark:text-zinc-400">
                      Algılanan Şut
                    </span>
                    <span className="font-mono text-sm font-bold text-slate-900 dark:text-zinc-100">
                      {ballTracker.shotCount}
                    </span>
                  </div>
                  <div className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-zinc-800 dark:bg-[#121216]">
                    <span className="block text-[10px] text-slate-500 dark:text-zinc-400">
                      Son Çıkış Açısı
                    </span>
                    <span className="font-mono text-sm font-bold text-slate-900 dark:text-zinc-100">
                      {ballTracker.activeLaunchAngleDeg ??
                      ballTracker.lastShot?.launchAngleDeg
                        ? `~${
                            ballTracker.activeLaunchAngleDeg ??
                            ballTracker.lastShot?.launchAngleDeg
                          }°`
                        : "--"}
                    </span>
                  </div>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
                  <span className="rounded bg-emerald-50 px-2 py-0.5 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                    İsabet: {ballTracker.verifiedMadeCount}
                  </span>
                  <span className="rounded bg-rose-50 px-2 py-0.5 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                    İsabet Yok: {ballTracker.verifiedMissedCount}
                  </span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300">
                    Doğrulanamadı: {ballTracker.unverifiedCount}
                  </span>
                  <span className="ml-auto text-[10px] font-medium text-slate-500 dark:text-zinc-400">
                    {ballTracker.hoop.visible ? "Pota Görünür" : "Pota Yok"}
                  </span>
                </div>

                <p className="mt-2 text-[11px] leading-snug text-slate-600 dark:text-zinc-300">
                  {ballTracker.statusNotice}
                </p>

                <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-slate-200 pt-2 font-mono text-[10px] text-slate-500 dark:border-zinc-800 dark:text-zinc-400">
                  <span>Hedef {perfTelemetry.targetFps} FPS</span>
                  <span>•</span>
                  <span>{perfTelemetry.avgProcessMs} ms/kare</span>
                  <span>•</span>
                  <span>
                    {perfTelemetry.workerEnabled ? "Web Worker" : "Ana İş Parçacığı"}
                  </span>
                  <span>•</span>
                  <span>Kayıp: {perfTelemetry.trackingLossEvents}</span>
                </div>

                {shotReports.length > 0 && (
                  <div className="mt-2.5 space-y-1.5 border-t border-slate-200 pt-2.5 dark:border-zinc-800">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                      Şut Bazlı Biyomekanik Rapor ({shotReports.length})
                    </p>
                    <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                      {shotReports.map((s) => (
                        <div
                          key={s.shotId}
                          className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[10px] dark:border-zinc-800 dark:bg-[#121216]"
                        >
                          <div className="flex items-center justify-between gap-2 font-semibold text-slate-900 dark:text-zinc-100">
                            <span>
                              Şut #{s.shotId} ({s.mode === "camera" ? "Canlı" : "Video"})
                            </span>
                            <span>
                              {s.outcomeLabel}
                              {s.isPredictedOnly ? " (Doğrulanmadı)" : ""}
                            </span>
                          </div>
                          <p className="mt-0.5 font-mono text-[10px] text-slate-600 dark:text-zinc-300">
                            Dirsek: {s.elbowAngleAtReleaseDeg ?? "--"}° • Diz:{" "}
                            {s.kneeAngleAtReleaseDeg ?? "--"}° • Gövde:{" "}
                            {s.torsoTiltDeg ?? "--"}° • Rota: {s.trajectory.length}{" "}
                            nokta • Güven: %{Math.round(s.avgConfidence * 100)}
                          </p>
                          <p className="mt-0.5 text-[10px] text-slate-600 dark:text-zinc-400">
                            {s.coordinationNote}
                          </p>
                          {s.angleReliabilityWarning && (
                            <p className="mt-0.5 text-[10px] text-amber-700 dark:text-amber-300">
                              {s.angleReliabilityWarning}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {workoutReport && (
                  <p className="mt-2 border-t border-slate-200 pt-2 text-[10px] text-slate-500 dark:border-zinc-800 dark:text-zinc-400">
                    {workoutReport.angleReliabilityNote}
                  </p>
                )}
              </div>
            )}

          {/* DTW Referans Hareket Karşılaştırması (Basketbol ve Tüm Egzersizler) */}
          {(isAnalyzing || lastSummary !== null) && dtwComparison && (
            <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#18181B]">
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2 dark:border-zinc-800">
                <span className="text-xs font-bold text-slate-900 dark:text-zinc-100">
                  Referans Karşılaştırma (DTW)
                </span>
                <span className="font-mono text-xs font-bold text-blue-700 dark:text-blue-400">
                  %{dtwComparison.similarityScore}
                </span>
              </div>

              <div className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-zinc-800 dark:bg-[#121216]">
                  <span className="block text-[10px] text-slate-500 dark:text-zinc-400">
                    Ort. Açı Farkı
                  </span>
                  <span className="font-mono text-xs font-bold text-slate-900 dark:text-zinc-100">
                    {dtwComparison.meanAbsErrorDeg}°
                  </span>
                </div>
                <div className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-zinc-800 dark:bg-[#121216]">
                  <span className="block text-[10px] text-slate-500 dark:text-zinc-400">
                    Zamanlama Kayması
                  </span>
                  <span className="font-mono text-xs font-bold text-slate-900 dark:text-zinc-100">
                    {dtwComparison.timingOffsetFrames === 0
                      ? "Senkron (0)"
                      : dtwComparison.timingOffsetFrames > 0
                      ? `+${dtwComparison.timingOffsetFrames} kare geç`
                      : `${dtwComparison.timingOffsetFrames} kare erken`}
                  </span>
                </div>
              </div>

              <p className="mt-2 text-[11px] leading-snug text-slate-600 dark:text-zinc-300">
                {dtwComparison.summaryTr}
              </p>
            </div>
          )}

          {/* Saha Testi Hızlı Doğrulama Notu (Oturum / Video Sonrası) */}
          {(lastSummary !== null ||
            ballTracker.shotCount > 0 ||
            repCount > 0 ||
            validHoldSeconds > 0 ||
            (!isVideoPlaying && videoCurrentTime > 0)) && (
            <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#18181B]">
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2 dark:border-zinc-800">
                <span className="text-xs font-bold text-slate-900 dark:text-zinc-100">
                  Saha Testi Hızlı Doğrulama Notu
                </span>
                <span className="text-[10px] text-slate-500 dark:text-zinc-400">
                  /api/validation
                </span>
              </div>

              <input
                type="text"
                maxLength={60}
                value={fieldNoteText}
                onChange={(e) => setFieldNoteText(e.target.value)}
                placeholder="İsteğe bağlı kısa saha notu..."
                className="mt-2.5 w-full rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              />

              <div className="mt-2 flex flex-wrap gap-1.5">
                {(["Doğru Saydı", "Yanlış Saydı", "Top Kaçtı"] as const).map(
                  (tag) => (
                    <button
                      key={tag}
                      type="button"
                      disabled={fieldNoteSaving}
                      onClick={() => void handleFieldValidationQuickSave(tag)}
                      className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-blue-700 dark:hover:bg-blue-950/40 dark:hover:text-blue-300"
                    >
                      {tag}
                    </button>
                  )
                )}
              </div>

              {fieldNoteFeedback && (
                <p className="mt-2 text-[11px] font-medium text-blue-700 dark:text-blue-300">
                  {fieldNoteFeedback}
                </p>
              )}
            </div>
          )}

          {/* Anlık Eklem Açıları */}
          <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#18181B]">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5 dark:border-zinc-800">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-blue-700 dark:text-blue-400" />
                <span className="text-xs font-bold text-slate-900 dark:text-zinc-100">
                  Eklem Açıları
                </span>
              </div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                {poseDetected
                  ? `${activeSide === "left" ? "Sol" : "Sağ"} Taraf`
                  : "Bekleniyor"}
              </span>
            </div>

            <div className="mt-3 space-y-3.5">
              {metrics.map((metric) => {
                const pct =
                  metric.angle !== null
                    ? Math.min(100, Math.max(4, (metric.angle / 180) * 100))
                    : 0;
                const targetLeft = Math.min(100, (metric.targetMin / 180) * 100);
                const targetWidth = Math.max(
                  6,
                  ((metric.targetMax - metric.targetMin) / 180) * 100
                );

                return (
                  <div key={metric.id} className="space-y-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                          {metric.label}
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-zinc-400">
                          Hedef: {metric.targetMin}° – {metric.targetMax}°
                        </p>
                      </div>
                      <span
                        className={`font-mono text-base font-bold tabular-nums ${
                          metric.status === "warning"
                            ? "text-amber-600 dark:text-amber-400"
                            : metric.status === "optimal"
                            ? "text-blue-700 dark:text-blue-400"
                            : "text-slate-400 dark:text-zinc-500"
                        }`}
                      >
                        {metric.angle !== null
                          ? `${metric.angle}${metric.unit}`
                          : `--${metric.unit}`}
                      </span>
                    </div>

                    <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-zinc-800">
                      <div
                        className="absolute inset-y-0 bg-blue-200 dark:bg-blue-500/25"
                        style={{
                          left: `${targetLeft}%`,
                          width: `${targetWidth}%`,
                        }}
                      />
                      {metric.angle !== null && (
                        <div
                          className={`relative h-full rounded-full transition-all duration-100 ${
                            metric.status === "warning"
                              ? "bg-amber-500 dark:bg-amber-400"
                              : "bg-blue-700 dark:bg-blue-500"
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Canlı Türkçe Sesli Koçluk Akışı */}
          <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#18181B]">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Türkçe Sesli Koçluk Akışı
              </p>
              {isMadeShotCalmMode && (
                <span className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-300">
                  İsabet: Geliştirme Notu Modu
                </span>
              )}
            </div>
            <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
              {coachingLogs.slice(0, 6).map((entry) => {
                const Icon =
                  entry.severity === "success"
                    ? CheckCircle2
                    : entry.severity === "warning"
                    ? AlertTriangle
                    : Info;
                const isCalmWarning =
                  entry.severity === "warning" && isMadeShotCalmMode;
                return (
                  <div
                    key={entry.id}
                    className={`flex items-start gap-2 rounded-md border px-2.5 py-2 text-[11px] ${
                      isCalmWarning
                        ? "border-amber-200/80 bg-amber-50/70 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/20 dark:text-amber-200"
                        : "border-slate-200 bg-slate-50 text-slate-700 dark:border-zinc-800 dark:bg-[#121216] dark:text-zinc-300"
                    }`}
                  >
                    <Icon
                      className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                        entry.severity === "success"
                          ? "text-blue-700 dark:text-blue-400"
                          : entry.severity === "warning"
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-slate-400 dark:text-zinc-500"
                      }`}
                    />
                    <span className="leading-snug">
                      {isCalmWarning ? (
                        <>
                          <strong className="font-semibold">Geliştirme Notu: </strong>
                          {entry.message}
                        </>
                      ) : (
                        entry.message
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </aside>
      </div>

      {/* Ayrı Bölüm: Three.js 33 Noktalı Canlı 3B İskelet Modeli */}
      <Skeleton3DViewer
        exerciseId={selectedExercise}
        theme={theme}
        isAnalyzing={isAnalyzing}
        poseDetected={poseDetected}
        subscribeLivePose={subscribeLivePose}
      />

      {/* Ayrı Bölüm: Antrenman Geçmişi ve PDF Raporlama */}
      <WorkoutHistoryPanel />
    </div>
  );
}
