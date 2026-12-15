"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Building2,
  Camera,
  CheckCircle2,
  Info,
  Loader2,
  Play,
  RotateCcw,
  Square,
  Users,
  Video,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Skeleton3DViewer } from "@/components/Skeleton3DViewer";
import { useTheme } from "@/components/ThemeProvider";
import { WorkoutHistoryPanel } from "@/components/WorkoutHistoryPanel";
import { useMizanData } from "@/hooks/useMizanData";
import { usePoseAnalysis } from "@/hooks/usePoseAnalysis";
import { useSpeechFeedback } from "@/hooks/useSpeechFeedback";
import { useWorkspaceAuth } from "@/hooks/useWorkspaceAuth";
import { EXERCISE_LIST, EXERCISES, isValidExerciseId } from "@/lib/exercises";
import type { ExerciseId, RosterAthlete, WorkoutSession } from "@/lib/types";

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
  const initialExercise: ExerciseId = isValidExerciseId(queryBrans)
    ? queryBrans
    : "pushup";

  const [selectedExercise, setSelectedExercise] =
    useState<ExerciseId>(initialExercise);
  const { authenticated, user, organization } = useWorkspaceAuth();
  const [rosterAthletes, setRosterAthletes] = useState<RosterAthlete[]>([]);
  const [selectedAthleteId, setSelectedAthleteId] = useState<string>(queryAthleteId);
  const [sessionTag, setSessionTag] = useState("");
  const [showCameraTip, setShowCameraTip] = useState(false);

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
  const { profile, addSession } = useMizanData();
  const { voiceEnabled, toggleVoice, announce } = useSpeechFeedback(
    true,
    profile.speechRate
  );

  const handleSessionComplete = useCallback(
    (session: WorkoutSession) => {
      if (authenticated && selectedAthleteId) {
        addSession({
          ...session,
          athleteId: selectedAthleteId,
          coachNotes: sessionTag.trim() || undefined,
        });
        return;
      }
      addSession(session);
    },
    [addSession, authenticated, selectedAthleteId, sessionTag]
  );

  const {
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
  } = usePoseAnalysis({
    exerciseId: selectedExercise,
    mirrorCamera: profile.mirrorCamera,
    theme,
    onVoiceCue: (msg) => announce(msg),
    onSessionComplete: handleSessionComplete,
  });

  const handleSelectExercise = useCallback(
    (nextId: ExerciseId) => {
      if (isAnalyzing || isModelLoading) return;
      setSelectedExercise(nextId);
      resetForExercise(nextId);
    },
    [isAnalyzing, isModelLoading, resetForExercise]
  );

  const exerciseDef = EXERCISES[selectedExercise];
  const isBusy = isAnalyzing || isModelLoading;

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6 sm:px-6 lg:px-8">
      {/* Kurumsal Stüdyo Bağlam Çubuğu & Kamera Yerleşim İpucu */}
      {authenticated && organization && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white px-4 py-2.5 shadow-2xs dark:border-zinc-800 dark:bg-[#18181B]">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-orange-50 px-2.5 py-1 text-[11px] font-semibold text-orange-700 dark:bg-cyan-500/15 dark:text-cyan-300">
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
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-900 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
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
              className="w-56 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-900 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowCameraTip((p) => !p)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-blue-300 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
          >
            <Camera className="h-3.5 w-3.5 text-blue-700 dark:text-amber-400" />
            <span>Kamera Açısı Rehberi</span>
          </button>
        </div>
      )}

      {showCameraTip && (
        <div className="rounded-2xl border border-blue-200/80 bg-blue-50/70 px-4 py-2.5 text-xs text-blue-900 dark:border-cyan-500/30 dark:bg-cyan-500/10 dark:text-cyan-200">
          <strong>{exerciseDef.label} İdeal Kurulum:</strong>{" "}
          {exerciseDef.cameraPlacement} — {exerciseDef.shortDesc}
        </div>
      )}

      {/* Üst Branş Seçici Şerit */}
      <div className="flex flex-col gap-2.5 rounded-2xl border border-slate-200/90 bg-white p-3 shadow-xs xl:flex-row xl:items-center xl:justify-between dark:border-zinc-800 dark:bg-[#18181B]">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="tablist"
          aria-label="Branş seçici"
        >
          {EXERCISE_LIST.map((item) => {
            const active = item.id === selectedExercise;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                disabled={isBusy}
                onClick={() => handleSelectExercise(item.id)}
                className={`whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-orange-500 text-white shadow-xs dark:bg-cyan-500 dark:text-zinc-950"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                } ${isBusy && !active ? "opacity-45 cursor-not-allowed" : ""}`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-2 px-1.5 text-xs font-medium whitespace-nowrap">
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${
              cameraStatus === "active"
                ? "bg-orange-500 dark:bg-cyan-400 animate-pulse"
                : cameraStatus === "ready"
                ? "bg-blue-700 dark:bg-amber-400"
                : "bg-slate-400"
            }`}
          />
          <span className="text-slate-600 dark:text-zinc-300">
            {isModelLoading
              ? "Model Yükleniyor..."
              : cameraStatus === "active"
              ? poseDetected
                ? `İskelet Takibi Aktif (${activeSide === "left" ? "Sol" : "Sağ"} Taraf)`
                : "Kamera Açık • Kişi Bekleniyor"
              : cameraStatus === "ready"
              ? "Kamera Hazır"
              : cameraStatus === "denied"
              ? "İzin Bekliyor"
              : "Beklemede"}
          </span>
        </div>
      </div>

      {/* Ana İki Sütunlu Stüdyo Düzeni: Sol Kamera + Kontrol, Sağ Telemetri Paneli */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
        {/* Sol Sütun: Kamera Sahnesi ve Alt Kontrol Çubuğu */}
        <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs lg:col-span-8 dark:border-zinc-800 dark:bg-[#18181B]">
          <div
            className={`relative w-full overflow-hidden transition-colors ${
              isBusy
                ? "aspect-video bg-zinc-950"
                : "min-h-[340px] sm:aspect-video bg-slate-100 dark:bg-[#121216]"
            }`}
          >
            {/* Kamera ve Birebir Video Çözünürlüklü İskelet Tuvali */}
            <video
              ref={videoRef}
              playsInline
              muted
              className={`absolute inset-0 h-full w-full object-cover ${
                profile.mirrorCamera ? "-scale-x-100" : ""
              } ${isBusy ? "opacity-100" : "opacity-0 pointer-events-none"}`}
            />

            <canvas
              ref={canvasRef}
              className={`pointer-events-none absolute inset-0 h-full w-full object-cover ${
                isAnalyzing ? "opacity-100" : "opacity-0"
              }`}
            />

            {/* Üst Yüzen Durum Etiketleri */}
            <div className="pointer-events-none absolute top-3 right-3 left-3 z-10 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200/90 bg-white/95 px-3 py-1.5 text-xs shadow-xs dark:border-zinc-700/80 dark:bg-zinc-900/90">
                <span className="font-bold text-slate-900 dark:text-zinc-100">
                  {exerciseDef.label}
                </span>
                <span className="text-slate-300 dark:text-zinc-600">•</span>
                <span className="text-slate-600 dark:text-zinc-300">
                  {exerciseDef.cameraPlacement}
                </span>
              </div>

              <div className="inline-flex items-center gap-2.5 rounded-xl border border-slate-200/90 bg-white/95 px-3 py-1.5 font-mono text-xs text-slate-700 shadow-xs dark:border-zinc-700/80 dark:bg-zinc-900/90 dark:text-zinc-200">
                <span>Süre: {formatDuration(elapsedSeconds)}</span>
                <span className="text-slate-300 dark:text-zinc-600">|</span>
                <span>{fps !== null ? `${fps} ks` : "-- ks"}</span>
              </div>
            </div>

            {/* Model Yükleniyor Katmanı */}
            {isModelLoading && (
              <div className="relative z-10 flex h-full min-h-[340px] flex-col items-center justify-center p-6 text-center">
                <div className="flex items-center gap-3 rounded-2xl border border-zinc-700 bg-zinc-900/95 px-5 py-4 text-sm font-semibold text-white shadow-sm">
                  <Loader2 className="h-5 w-5 animate-spin text-orange-400 dark:text-cyan-400" />
                  <span>MediaPipe PoseLandmarker modeli başlatılıyor...</span>
                </div>
              </div>
            )}

            {/* Bekleme Modu Merkez İçeriği */}
            {!isBusy && (
              <div className="relative z-10 flex h-full min-h-[340px] flex-col items-center justify-center px-6 pt-24 pb-8 text-center sm:pt-16">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-orange-200 bg-white text-orange-500 shadow-xs dark:border-cyan-500/30 dark:bg-zinc-900 dark:text-cyan-400">
                  <Video className="h-7 w-7" />
                </div>

                <h1 className="mt-4 text-xl sm:text-2xl font-bold text-slate-900 dark:text-zinc-50">
                  {exerciseDef.label} Canlı Analiz Stüdyosu
                </h1>
                <p className="mt-2 max-w-md text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
                  {exerciseDef.shortDesc} Vücudunuzun tam kadraj içinde kalması için
                  kamerayı {exerciseDef.cameraPlacement.toLowerCase()} konumlandırın.
                </p>

                {errorMessage && (
                  <div className="mt-4 max-w-md rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/60 dark:text-amber-200">
                    {errorMessage}
                  </div>
                )}

                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={startAnalysis}
                    className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-xs transition-colors hover:bg-orange-600 dark:bg-cyan-500 dark:text-zinc-950 dark:hover:bg-cyan-400"
                  >
                    <Camera className="h-4 w-4" />
                    <span>Kamerayı Aç ve Analizi Başlat</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Alt Kontrol Çubuğu (Kamera Alanının Hemen Altında) */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200/80 bg-slate-50/80 px-4 py-3 dark:border-zinc-800 dark:bg-[#121216]">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={startAnalysis}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                  isBusy
                    ? "bg-slate-200 text-slate-500 cursor-not-allowed dark:bg-zinc-800 dark:text-zinc-500"
                    : "bg-orange-500 text-white hover:bg-orange-600 dark:bg-cyan-500 dark:text-zinc-950 dark:hover:bg-cyan-400"
                }`}
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Analizi Başlat</span>
              </button>

              <button
                type="button"
                disabled={!isBusy}
                onClick={() => stopAnalysis(true)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-semibold transition-colors ${
                  isBusy
                    ? "border-slate-300 bg-white text-slate-900 hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
                    : "border-slate-200 bg-white/60 text-slate-400 cursor-not-allowed dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-600"
                }`}
              >
                <Square className="h-3.5 w-3.5" />
                <span>Durdur ve Kaydet</span>
              </button>

              <button
                type="button"
                onClick={resetSession}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Sıfırla</span>
              </button>
            </div>

            <button
              type="button"
              onClick={toggleVoice}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                voiceEnabled
                  ? "border-blue-200 bg-blue-50 text-blue-800 dark:border-cyan-500/40 dark:bg-cyan-500/10 dark:text-cyan-300"
                  : "border-slate-200 bg-white text-slate-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
              }`}
            >
              {voiceEnabled ? (
                <Volume2 className="h-4 w-4 text-blue-700 dark:text-cyan-400" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
              <span>Sesli Koçluk: {voiceEnabled ? "Açık" : "Kapalı"}</span>
            </button>
          </div>
        </section>

        {/* Sağ Sütun: Biyomekanik Göstergeler ve Türkçe Sesli Koçluk Akışı */}
        <aside className="flex flex-col gap-3 lg:col-span-4">
          {/* Tekrar / Geçerli Duruş Süresi & Form Puanı */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-[#18181B]">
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

            <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-[#18181B]">
              <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                Form Puanı
              </span>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="font-mono text-2xl font-bold text-orange-600 dark:text-cyan-400 tabular-nums">
                  {formScore !== null ? formScore : "--"}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                  / 100
                </span>
              </div>
            </div>
          </div>

          {/* Anlık Eklem Açıları */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-[#18181B]">
            <div className="flex items-center justify-between border-b border-slate-200/80 pb-2.5 dark:border-zinc-800">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-orange-500 dark:text-cyan-400" />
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
                            ? "text-orange-600 dark:text-amber-400"
                            : metric.status === "optimal"
                            ? "text-blue-700 dark:text-cyan-400"
                            : "text-slate-400 dark:text-zinc-500"
                        }`}
                      >
                        {metric.angle !== null
                          ? `${metric.angle}${metric.unit}`
                          : `--${metric.unit}`}
                      </span>
                    </div>

                    <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-slate-200/90 dark:bg-zinc-800">
                      <div
                        className="absolute inset-y-0 bg-blue-200 dark:bg-cyan-500/25"
                        style={{
                          left: `${targetLeft}%`,
                          width: `${targetWidth}%`,
                        }}
                      />
                      {metric.angle !== null && (
                        <div
                          className={`relative h-full rounded-full transition-all duration-100 ${
                            metric.status === "warning"
                              ? "bg-orange-500 dark:bg-amber-400"
                              : "bg-blue-700 dark:bg-cyan-400"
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
          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-[#18181B]">
            <p className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              Türkçe Sesli Koçluk Akışı
            </p>
            <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
              {coachingLogs.slice(0, 6).map((entry) => {
                const Icon =
                  entry.severity === "success"
                    ? CheckCircle2
                    : entry.severity === "warning"
                    ? AlertTriangle
                    : Info;
                return (
                  <div
                    key={entry.id}
                    className="flex items-start gap-2 rounded-xl border border-slate-200/80 bg-slate-50/90 px-2.5 py-2 text-[11px] text-slate-700 dark:border-zinc-800 dark:bg-[#121216] dark:text-zinc-300"
                  >
                    <Icon
                      className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                        entry.severity === "success"
                          ? "text-blue-700 dark:text-cyan-400"
                          : entry.severity === "warning"
                          ? "text-orange-500 dark:text-amber-400"
                          : "text-slate-400 dark:text-zinc-500"
                      }`}
                    />
                    <span className="leading-snug">{entry.message}</span>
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
