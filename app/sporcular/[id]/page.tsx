"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  CalendarPlus,
  CheckCircle2,
  Circle,
  Download,
  FileText,
  Play,
  RotateCcw,
  Save,
  SlidersHorizontal,
} from "lucide-react";
import { Replay3DViewer } from "@/components/Replay3DViewer";
import { useWorkspaceAuth } from "@/hooks/useWorkspaceAuth";
import {
  DEFAULT_CALIBRATION_MIN_FORM_SCORE,
  MIN_CALIBRATION_SAMPLES,
  resolveCalibratedThresholds,
} from "@/lib/calibration";
import { EXERCISE_LIST, EXERCISES } from "@/lib/exercises";
import { downloadProgressPdf, downloadWorkoutPdf } from "@/lib/pdfReport";
import {
  computePressureComparison,
  formatShotOutcomeLabel,
  formatStressProtocolLabel,
  isPressureProtocol,
} from "@/lib/sessionContextLabels";
import type {
  AthleteProfile,
  CalibrationProfileRecord,
  ExerciseId,
  ProgramAssignment,
  RosterAthlete,
  Team,
  WorkoutSession,
} from "@/lib/types";

function AthleteDetailContent() {
  const params = useParams<{ id: string }>();
  const athleteId = params?.id ?? "";
  const { authenticated, user, organization } = useWorkspaceAuth();

  const [athlete, setAthlete] = useState<RosterAthlete | null>(null);
  const [team, setTeam] = useState<Team | null>(null);
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [assignments, setAssignments] = useState<ProgramAssignment[]>([]);
  const [calibrations, setCalibrations] = useState<CalibrationProfileRecord[]>([]);
  const [calBranch, setCalBranch] = useState<ExerciseId>("pushup");
  const [calBusy, setCalBusy] = useState(false);
  const [calError, setCalError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Yeni görev formu
  const [asgExercise, setAsgExercise] = useState<ExerciseId>("pushup");
  const [asgTitle, setAsgTitle] = useState("");
  const [asgSets, setAsgSets] = useState(3);
  const [asgReps, setAsgReps] = useState("12 tekrar");

  // Seans antrenör notu ve 3B tekrar düzenleme
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [replaySessionId, setReplaySessionId] = useState<string | null>(null);
  const [selected3DSessionId, setSelected3DSessionId] = useState<string>("");

  const loadDetail = useCallback(async () => {
    if (!authenticated || !athleteId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const [res, calRes] = await Promise.all([
        fetch(`/api/athletes/${encodeURIComponent(athleteId)}`, {
          cache: "no-store",
        }),
        fetch(`/api/athletes/${encodeURIComponent(athleteId)}/calibration`, {
          cache: "no-store",
        }),
      ]);
      const json = (await res.json()) as {
        error?: string;
        athlete?: RosterAthlete;
        team?: Team | null;
        sessions?: WorkoutSession[];
        assignments?: ProgramAssignment[];
      };
      if (!res.ok || !json.athlete) {
        setErrorMsg(json.error || "Sporcu kaydı getirilemedi.");
      } else {
        setAthlete(json.athlete);
        setTeam(json.team ?? null);
        setSessions(json.sessions ?? []);
        setAssignments(json.assignments ?? []);
        setAsgExercise(json.athlete.primaryBranch);
        setCalBranch((prev) => prev || json.athlete!.primaryBranch);
      }
      if (calRes.ok) {
        const calJson = (await calRes.json()) as {
          profiles?: CalibrationProfileRecord[];
        };
        setCalibrations(calJson.profiles ?? []);
      }
    } catch {
      setErrorMsg("Sporcu verileri yüklenirken ağ hatası oluştu.");
    } finally {
      setLoading(false);
    }
  }, [athleteId, authenticated]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadDetail();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadDetail, organization?.id]);

  const stats = useMemo(() => {
    const count = sessions.length;
    const totalReps = sessions.reduce((acc, s) => acc + s.reps, 0);
    const avgScore =
      count > 0
        ? Math.round(sessions.reduce((acc, s) => acc + s.formScore, 0) / count)
        : null;
    return { count, totalReps, avgScore };
  }, [sessions]);

  const pressureStats = useMemo(
    () => computePressureComparison(sessions),
    [sessions]
  );

  const isStaff = user?.role === "ORG_ADMIN" || user?.role === "COACH";

  const handleAssignTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!athlete) return;
    setErrorMsg(null);
    setStatusMsg(null);
    const res = await fetch("/api/assignments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        athleteId: athlete.id,
        exerciseId: asgExercise,
        title: asgTitle,
        sets: asgSets,
        repsOrDuration: asgReps,
      }),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      setErrorMsg(json.error || "Görev atanamadı.");
      return;
    }
    setAsgTitle("");
    setStatusMsg("Antrenman görevi sporcuya atandı.");
    await loadDetail();
  };

  const handleToggleAssignment = async (item: ProgramAssignment) => {
    const nextStatus = item.status === "completed" ? "assigned" : "completed";
    const res = await fetch(`/api/assignments/${encodeURIComponent(item.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      await loadDetail();
    }
  };

  const handleSaveCoachNote = async (sessionId: string) => {
    const res = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ coachNotes: noteDraft, reviewStatus: "REVIEWED" }),
    });
    if (res.ok) {
      setEditingNoteId(null);
      setStatusMsg("Antrenör inceleme notu kaydedildi.");
      await loadDetail();
    }
  };

  const activeCalProfile = useMemo(
    () => calibrations.find((c) => c.exerciseKey === calBranch) ?? null,
    [calBranch, calibrations]
  );

  const qualifyingSessionsCount = useMemo(
    () =>
      sessions.filter(
        (s) =>
          s.exerciseId === calBranch &&
          s.formScore >= DEFAULT_CALIBRATION_MIN_FORM_SCORE &&
          (s.avgPrimaryAngle !== null ||
            Boolean(s.metricsSummary?.some((m) => m.avgAngle !== null)))
      ).length,
    [calBranch, sessions]
  );

  const calResolution = useMemo(
    () => resolveCalibratedThresholds(calBranch, activeCalProfile),
    [activeCalProfile, calBranch]
  );

  const handleComputeCalibration = async () => {
    if (!athlete || calBusy) return;
    setCalBusy(true);
    setCalError(null);
    setStatusMsg(null);
    try {
      const res = await fetch(
        `/api/athletes/${encodeURIComponent(athlete.id)}/calibration`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            exerciseKey: calBranch,
            mode: "from_sessions",
          }),
        }
      );
      const json = (await res.json()) as {
        error?: string;
        profile?: CalibrationProfileRecord;
      };
      if (!res.ok || !json.profile) {
        setCalError(json.error || "Kalibrasyon hesaplanamadı.");
      } else {
        setStatusMsg(
          `${EXERCISES[calBranch].label} kişisel hareket koridoru ${json.profile.sampleCount} oturumdan oluşturuldu.`
        );
        await loadDetail();
      }
    } catch {
      setCalError("Kalibrasyon kaydedilirken ağ hatası oluştu.");
    } finally {
      setCalBusy(false);
    }
  };

  const handleToggleCalibration = async () => {
    if (!athlete || !activeCalProfile || calBusy) return;
    setCalBusy(true);
    setCalError(null);
    try {
      const res = await fetch(
        `/api/athletes/${encodeURIComponent(athlete.id)}/calibration`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            exerciseKey: calBranch,
            isActive: !activeCalProfile.isActive,
          }),
        }
      );
      if (!res.ok) {
        const json = (await res.json()) as { error?: string };
        setCalError(json.error || "Kalibrasyon durumu güncellenemedi.");
      } else {
        await loadDetail();
      }
    } finally {
      setCalBusy(false);
    }
  };

  const handleResetCalibration = async () => {
    if (!athlete || !activeCalProfile || calBusy) return;
    setCalBusy(true);
    setCalError(null);
    try {
      const res = await fetch(
        `/api/athletes/${encodeURIComponent(
          athlete.id
        )}/calibration?exerciseKey=${encodeURIComponent(calBranch)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        setStatusMsg(
          `${EXERCISES[calBranch].label} kalibrasyonu sıfırlandı; varsayılan eşiklere dönüldü.`
        );
        await loadDetail();
      }
    } finally {
      setCalBusy(false);
    }
  };

  const sessionsWith3D = useMemo(
    () =>
      [...sessions]
        .filter((s) => (s.skeletonFrames?.length ?? 0) >= 2)
        .sort(
          (a, b) =>
            new Date(b.dateIso).getTime() - new Date(a.dateIso).getTime()
        ),
    [sessions]
  );

  const active3DSession = useMemo(
    () =>
      sessionsWith3D.find((s) => s.id === selected3DSessionId) ??
      sessionsWith3D[0] ??
      null,
    [selected3DSessionId, sessionsWith3D]
  );

  const active3DCalibration = useMemo(() => {
    if (!active3DSession) return null;
    return (
      calibrations.find(
        (c) => c.exerciseKey === active3DSession.exerciseId && c.isActive
      ) ?? null
    );
  }, [active3DSession, calibrations]);

  const active3DReferenceSession = useMemo(() => {
    if (!active3DSession) return null;
    return (
      [...sessions]
        .filter(
          (other) =>
            other.id !== active3DSession.id &&
            other.exerciseId === active3DSession.exerciseId &&
            (other.skeletonFrames?.length ?? 0) >= 2
        )
        .sort((a, b) => b.formScore - a.formScore)[0] ?? null
    );
  }, [active3DSession, sessions]);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-slate-500 dark:text-zinc-400">
        Sporcu detay dosyası yükleniyor...
      </div>
    );
  }

  if (errorMsg || !athlete) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-12">
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300">
          {errorMsg || "Sporcu bulunamadı veya görüntüleme yetkiniz yok."}
        </div>
        <Link
          href="/sporcular"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Sporcu Kadrosuna Dön</span>
        </Link>
      </div>
    );
  }

  const athleteAsProfile: AthleteProfile = {
    name: `${athlete.fullName}${organization ? ` (${organization.name})` : ""}`,
    age: Math.max(10, 2026 - athlete.birthYear),
    heightCm: athlete.heightCm,
    weightKg: athlete.weightKg,
    primaryBranch: athlete.primaryBranch,
    level: athlete.level,
    speechRate: 1,
    mirrorCamera: true,
    weeklySessionGoal: 6,
    weeklyRepsGoal: 90,
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link
          href="/sporcular"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-700 dark:text-zinc-400 dark:hover:text-blue-400"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Sporcu Kadrosuna Dön</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {sessions.length > 0 && (
            <button
              type="button"
              onClick={() =>
                void downloadProgressPdf(sessions, {
                  organizationName: organization?.name,
                  whiteLabelTitle: organization?.whiteLabelTitle,
                  athleteName: athlete.fullName,
                  kvkkNote: organization?.kvkkVideoPolicyNote,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
            >
              <Download className="h-3.5 w-3.5" />
              <span>İlerleme Raporu PDF</span>
            </button>
          )}
          <Link
            href={`/analiz?athleteId=${athlete.id}&brans=${athlete.primaryBranch}`}
            className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>Bu Sporcu İçin Analiz Başlat</span>
          </Link>
        </div>
      </div>

      {/* Sporcu Künyesi & KPI */}
      <div className="grid grid-cols-1 gap-5 rounded border border-slate-200 bg-white p-6 lg:grid-cols-12 dark:border-zinc-800 dark:bg-[#18181B]">
        <div className="space-y-2 lg:col-span-7">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-blue-50 px-3 py-0.5 text-xs font-semibold text-blue-800 dark:bg-blue-950/50 dark:text-blue-300">
              {EXERCISES[athlete.primaryBranch].label}
            </span>
            <span className="rounded-md bg-slate-100 px-3 py-0.5 text-xs font-semibold text-slate-700 dark:bg-zinc-800 dark:text-zinc-300">
              {team ? team.name : "Bireysel"} • {athlete.level}
            </span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-zinc-50">
            {athlete.fullName}
          </h1>
          <p className="font-mono text-xs text-slate-500 dark:text-zinc-400">
            Doğum Yılı: {athlete.birthYear} • Boy: {athlete.heightCm} cm • Kilo:{" "}
            {athlete.weightKg} kg
          </p>
          {athlete.injuryNotes && (
            <p className="mt-2 rounded border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
              <strong>Klinik / Sakatlık Notu:</strong> {athlete.injuryNotes}
            </p>
          )}
        </div>

        <div className="grid grid-cols-3 gap-3 lg:col-span-5">
          <div className="rounded bg-slate-50 p-4 dark:bg-[#121216]">
            <span className="text-[11px] text-slate-500 dark:text-zinc-400">
              Toplam Seans
            </span>
            <p className="mt-1 font-mono text-xl font-bold text-slate-900 dark:text-zinc-50">
              {stats.count}
            </p>
          </div>
          <div className="rounded bg-slate-50 p-4 dark:bg-[#121216]">
            <span className="text-[11px] text-slate-500 dark:text-zinc-400">
              Ort. Form Puanı
            </span>
            <p className="mt-1 font-mono text-xl font-bold text-blue-700 dark:text-blue-400">
              {stats.avgScore !== null ? `${stats.avgScore}` : "--"}
            </p>
          </div>
          <div className="rounded bg-slate-50 p-4 dark:bg-[#121216]">
            <span className="text-[11px] text-slate-500 dark:text-zinc-400">
              Toplam Tekrar
            </span>
            <p className="mt-1 font-mono text-xl font-bold text-slate-900 dark:text-zinc-50">
              {stats.totalReps}
            </p>
          </div>
        </div>
      </div>

      {statusMsg && (
        <div className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Kişisel Referans Kalibrasyon Koridoru */}
      <div className="space-y-4 rounded-lg border border-slate-200/90 bg-white p-6 dark:border-zinc-800 dark:bg-[#18181B]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-blue-700 dark:text-blue-400" />
              <h2 className="text-base font-bold text-slate-900 dark:text-zinc-50">
                Kişisel Biyomekanik Kalibrasyon Koridoru
              </h2>
              <span
                className={`rounded-md px-2.5 py-0.5 text-[11px] font-semibold ${
                  calResolution.isCalibrated
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                    : activeCalProfile
                    ? "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                    : "bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300"
                }`}
              >
                {calResolution.isCalibrated
                  ? `Aktif (${activeCalProfile?.sampleCount ?? 0} oturum)`
                  : activeCalProfile
                  ? "Pasif (Varsayılan Eşik Aktif)"
                  : "Varsayılan Eşik"}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Sporcunun seçili branştaki son 3–5 başarılı oturumundan (≥
              {DEFAULT_CALIBRATION_MIN_FORM_SCORE} puan) ortalama ± standart sapma koridoru çıkarır;
              kalibrasyon yoksa merkezi eşiklere geri döner.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Kalibrasyon branşı"
              value={calBranch}
              onChange={(e) => {
                setCalBranch(e.target.value as ExerciseId);
                setCalError(null);
              }}
              className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            >
              {EXERCISE_LIST.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={calBusy || qualifyingSessionsCount < MIN_CALIBRATION_SAMPLES}
              onClick={() => void handleComputeCalibration()}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>
                {calBusy
                  ? "Hesaplanıyor..."
                  : activeCalProfile
                  ? "3–5 Oturumdan Güncelle"
                  : "3–5 Oturumdan Kalibre Et"}
              </span>
            </button>

            {activeCalProfile && (
              <>
                <button
                  type="button"
                  disabled={calBusy}
                  onClick={() => void handleToggleCalibration()}
                  className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-blue-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                >
                  {activeCalProfile.isActive ? "Pasife Al" : "Aktifleştir"}
                </button>
                <button
                  type="button"
                  disabled={calBusy}
                  onClick={() => void handleResetCalibration()}
                  aria-label="Kalibrasyonu sıfırla"
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 hover:border-rose-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-rose-400"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Sıfırla</span>
                </button>
              </>
            )}
          </div>
        </div>

        {calError && (
          <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300">
            {calError}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {EXERCISES[calBranch].metrics.map((metricDef) => {
            const corridor = calResolution.corridors[metricDef.id];
            return (
              <div
                key={metricDef.id}
                className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-zinc-800 dark:bg-[#121216]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                    {metricDef.label}
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-blue-700 dark:text-blue-400">
                    {corridor.targetMin}°–{corridor.targetMax}°
                  </span>
                </div>
                <p className="mt-1 font-mono text-[11px] text-slate-500 dark:text-zinc-400">
                  {typeof corridor.mean === "number" && typeof corridor.std === "number"
                    ? `Kişisel Ort: ${corridor.mean}° (±${corridor.std}°)`
                    : `Varsayılan: ${metricDef.targetMin}°–${metricDef.targetMax}°`}
                </p>
              </div>
            );
          })}
        </div>

        <p className="font-mono text-[11px] text-slate-500 dark:text-zinc-400">
          Uygun oturum sayısı ({EXERCISES[calBranch].label}): {qualifyingSessionsCount} /{" "}
          {MIN_CALIBRATION_SAMPLES} minimum
          {activeCalProfile?.referenceCurve?.length
            ? ` • DTW referans eğrisi hazır (${activeCalProfile.referenceCurve.length} nokta)`
            : ""}
          {activeCalProfile?.updatedAtIso
            ? ` • Son güncelleme: ${new Date(activeCalProfile.updatedAtIso).toLocaleString("tr-TR")}`
            : ""}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Sol: Program Atamaları */}
        <div className="space-y-4 rounded-lg border border-slate-200/90 bg-white p-6 lg:col-span-5 dark:border-zinc-800 dark:bg-[#18181B]">
          <h2 className="text-base font-bold text-slate-900 dark:text-zinc-50">
            Atanan Antrenman Görevleri ({assignments.length})
          </h2>

          {isStaff && (
            <form
              onSubmit={handleAssignTask}
              className="space-y-2.5 rounded-lg border border-slate-200/80 bg-slate-50/80 p-3.5 dark:border-zinc-800 dark:bg-[#121216]"
            >
              <input
                type="text"
                required
                value={asgTitle}
                onChange={(e) => setAsgTitle(e.target.value)}
                placeholder="Görev başlığı (Örn. Haftalık Şınav Değerlendirmesi)"
                className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              />
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={asgExercise}
                  onChange={(e) => setAsgExercise(e.target.value as ExerciseId)}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                >
                  {EXERCISE_LIST.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.label}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={asgSets}
                  onChange={(e) => setAsgSets(Number(e.target.value))}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs font-mono text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                />
                <input
                  type="text"
                  required
                  value={asgReps}
                  onChange={(e) => setAsgReps(e.target.value)}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </div>
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 dark:text-white"
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                <span>Sporcuya Görev Ata</span>
              </button>
            </form>
          )}

          <div className="space-y-2.5">
            {assignments.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Bu sporcu için henüz atanmış görev yok.
              </p>
            ) : (
              assignments.map((asg) => (
                <div
                  key={asg.id}
                  className="flex items-start justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-zinc-800 dark:bg-[#121216]"
                >
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-zinc-100">
                      {asg.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
                      {asg.exerciseLabel} • {asg.sets} set × {asg.repsOrDuration}
                    </p>
                    <Link
                      href={`/analiz?athleteId=${athlete.id}&brans=${asg.exerciseId}&assignmentId=${encodeURIComponent(asg.id)}`}
                      className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline dark:text-blue-400"
                    >
                      Stüdyoda Uygula →
                    </Link>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleToggleAssignment(asg)}
                    aria-label={`${asg.title} durumunu değiştir`}
                    className="shrink-0 text-slate-500 hover:text-emerald-600 dark:text-zinc-400 dark:hover:text-blue-400"
                  >
                    {asg.status === "completed" ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Circle className="h-5 w-5" />
                    )}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Sağ: 3B Hareket Tekrarı, Oturumlar, Antrenör Notları & PDF */}
        <div className="space-y-4 lg:col-span-7">
          <div className="space-y-3 rounded-lg border border-slate-200/90 bg-white p-6 dark:border-zinc-800 dark:bg-[#18181B]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-zinc-50">
                  3B Hareket Tekrarı & Karşılaştırma ({sessionsWith3D.length})
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  0.25x / 0.5x / 1x hız kontrolü ve referans iskelet bindirmesiyle oturum tekrarı.
                </p>
              </div>
              {sessionsWith3D.length > 0 && active3DSession && (
                <select
                  aria-label="3B tekrar oturumu seçimi"
                  value={active3DSession.id}
                  onChange={(e) => setSelected3DSessionId(e.target.value)}
                  className="rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                >
                  {sessionsWith3D.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.exerciseLabel} •{" "}
                      {new Date(s.dateIso).toLocaleDateString("tr-TR")} ({s.formScore} p)
                    </option>
                  ))}
                </select>
              )}
            </div>

            {active3DSession ? (
              <Replay3DViewer
                session={active3DSession}
                calibrationProfile={active3DCalibration}
                referenceSession={active3DReferenceSession}
              />
            ) : (
              <p className="rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-zinc-800 dark:bg-[#121216] dark:text-zinc-400">
                Bu sporcu için henüz 3B iskelet kaydı içeren bir oturum bulunmuyor. Canlı kamera veya yerel video analizi kaydedildiğinde 3B tekrar oynatıcı burada görüntülenir.
              </p>
            )}
          </div>

          <div className="space-y-4 rounded-lg border border-slate-200/90 bg-white p-6 dark:border-zinc-800 dark:bg-[#18181B]">
            <h2 className="text-base font-bold text-slate-900 dark:text-zinc-50">
              Sporcu Analiz Oturumları & Antrenör Değerlendirmeleri ({sessions.length})
            </h2>

          {(pressureStats.normalCount > 0 || pressureStats.pressureCount > 0) && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs dark:border-zinc-800 dark:bg-[#121216]">
              <span className="font-semibold text-slate-700 dark:text-zinc-200">
                Normal vs. Baskı Altı Ort.:
              </span>
              <div className="flex flex-wrap items-center gap-2.5 font-mono text-[11px]">
                <span className="text-slate-600 dark:text-zinc-300">
                  Normal:{" "}
                  {pressureStats.normalAvgScore !== null
                    ? `${pressureStats.normalAvgScore} p (${pressureStats.normalCount})`
                    : "--"}
                </span>
                <span className="text-slate-600 dark:text-zinc-300">
                  Baskı Altı:{" "}
                  {pressureStats.pressureAvgScore !== null
                    ? `${pressureStats.pressureAvgScore} p (${pressureStats.pressureCount})`
                    : "--"}
                </span>
                {pressureStats.scoreDelta !== null && (
                  <span
                    className={`rounded border px-1.5 py-0.5 font-bold ${
                      pressureStats.scoreDelta >= 0
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                        : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                    }`}
                  >
                    {pressureStats.scoreDelta >= 0
                      ? `+${pressureStats.scoreDelta}`
                      : pressureStats.scoreDelta}{" "}
                    p
                  </span>
                )}
              </div>
            </div>
          )}

          {sessions.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Bu sporcu için henüz kaydedilmiş oturum bulunmuyor.
            </p>
          ) : (
            <div className="space-y-3">
              {[...sessions]
                .sort(
                  (a, b) =>
                    new Date(b.dateIso).getTime() - new Date(a.dateIso).getTime()
                )
                .map((s) => (
                  <div
                    key={s.id}
                    className="space-y-2.5 rounded-lg border border-slate-200/80 bg-slate-50/70 p-4 dark:border-zinc-800 dark:bg-[#121216]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                            {s.exerciseLabel}
                          </p>
                          {formatShotOutcomeLabel(s.shotOutcome) && (
                            <span className="rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300">
                              {formatShotOutcomeLabel(s.shotOutcome)}
                            </span>
                          )}
                          {formatStressProtocolLabel(s.stressProtocol) && (
                            <span
                              className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                                isPressureProtocol(s.stressProtocol)
                                  ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                                  : "border-slate-200 bg-white text-slate-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                              }`}
                            >
                              {isPressureProtocol(s.stressProtocol)
                                ? "Baskı Altı"
                                : "Normal"}
                            </span>
                          )}
                        </div>
                        <p className="font-mono text-[11px] text-slate-500 dark:text-zinc-400">
                          {new Date(s.dateIso).toLocaleString("tr-TR")} • {s.reps}{" "}
                          tekrar • {s.durationSeconds} sn
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 font-mono text-xs font-bold text-blue-800 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300">
                          {s.formScore} p
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setReplaySessionId((prev) =>
                              prev === s.id ? null : s.id
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                        >
                          <Play className="h-3 w-3" />
                          <span>
                            {replaySessionId === s.id ? "3B Kapat" : "3B Tekrar"}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void downloadWorkoutPdf(s, athleteAsProfile, {
                              organizationName: organization?.name,
                              whiteLabelTitle: organization?.whiteLabelTitle,
                              athleteName: athlete.fullName,
                              coachNotes: s.coachNotes,
                              kvkkNote: organization?.kvkkVideoPolicyNote,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                        >
                          <Download className="h-3 w-3" />
                          <span>PDF İndir</span>
                        </button>
                      </div>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-zinc-400">
                      {s.summaryText || s.notes}
                    </p>

                    {replaySessionId === s.id && (
                      <Replay3DViewer
                        session={s}
                        calibrationProfile={
                          calibrations.find(
                            (c) => c.exerciseKey === s.exerciseId && c.isActive
                          ) ?? null
                        }
                        referenceSession={
                          [...sessions]
                            .filter(
                              (other) =>
                                other.id !== s.id &&
                                other.exerciseId === s.exerciseId &&
                                (other.skeletonFrames?.length ?? 0) >= 2
                            )
                            .sort((a, b) => b.formScore - a.formScore)[0] ?? null
                        }
                      />
                    )}

                    {s.coachNotes && editingNoteId !== s.id && (
                      <p className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-200">
                        <FileText className="mr-1.5 inline h-3.5 w-3.5" />
                        <strong>Antrenör Notu:</strong> {s.coachNotes}
                      </p>
                    )}

                    {isStaff &&
                      (editingNoteId === s.id ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={noteDraft}
                            onChange={(e) => setNoteDraft(e.target.value)}
                            placeholder="Teknik veya klinik inceleme notu ekleyin..."
                            className="min-w-[200px] flex-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSaveCoachNote(s.id)}
                            className="inline-flex items-center gap-1 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white dark:bg-blue-600 dark:text-white"
                          >
                            <Save className="h-3 w-3" />
                            <span>Kaydet</span>
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNoteId(s.id);
                            setNoteDraft(s.coachNotes ?? "");
                          }}
                          className="text-[11px] font-semibold text-blue-700 hover:underline dark:text-blue-400"
                        >
                          {s.coachNotes ? "Antrenör Notunu Düzenle" : "+ Antrenör Notu Ekle"}
                        </button>
                      ))}
                  </div>
                ))}
            </div>
          )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AthleteDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-slate-500 dark:text-zinc-400">
          Sporcu detay dosyası yükleniyor...
        </div>
      }
    >
      <AthleteDetailContent />
    </Suspense>
  );
}
