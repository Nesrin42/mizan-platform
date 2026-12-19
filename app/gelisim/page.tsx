"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Info,
  Printer,
  Trash2,
  TrendingUp,
  Users,
} from "lucide-react";
import { Replay3DViewer } from "@/components/Replay3DViewer";
import { useMizanData } from "@/hooks/useMizanData";
import { useWorkspaceAuth } from "@/hooks/useWorkspaceAuth";
import { EXERCISE_LIST } from "@/lib/exercises";
import { downloadSessionsCsv, downloadSessionsJson } from "@/lib/exportData";
import {
  downloadProgressPdf,
  downloadWorkoutPdf,
  printWorkoutPdf,
} from "@/lib/pdfReport";
import {
  computePressureComparison,
  formatShotOutcomeLabel,
  formatStressProtocolLabel,
  isPressureProtocol,
} from "@/lib/sessionContextLabels";
import { INITIAL_SESSIONS } from "@/lib/storage";
import type {
  CalibrationProfileRecord,
  ExerciseId,
  RosterAthlete,
  WorkoutSession,
} from "@/lib/types";

const DEMO_SEED_IDS = new Set(INITIAL_SESSIONS.map((s) => s.id));

type DateWindow = "all" | "30d" | "7d";

function formatShortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("tr-TR", {
    day: "2-digit",
    month: "short",
  });
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("tr-TR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDurationMin(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m === 0 ? `${s} sn` : `${m} dk ${s.toString().padStart(2, "0")} sn`;
}

function formatDelta(diff: number, unit: string = ""): string {
  if (diff === 0) return `0${unit}`;
  return diff > 0 ? `+${diff}${unit}` : `${diff}${unit}`;
}

export default function GelisimPage() {
  const { sessions, profile, clearSessions, deleteSession, setDemoMode } =
    useMizanData();
  const { authenticated, user, organization } = useWorkspaceAuth();

  const [filterExercise, setFilterExercise] = useState<ExerciseId | "all">("all");
  const [dateWindow, setDateWindow] = useState<DateWindow>("all");
  const [athleteFilter, setAthleteFilter] = useState<string>("all");
  const [athletes, setAthletes] = useState<RosterAthlete[]>([]);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [compareAId, setCompareAId] = useState<string>("");
  const [compareBId, setCompareBId] = useState<string>("");
  const [selectedDetailSession, setSelectedDetailSession] =
    useState<WorkoutSession | null>(null);
  const [detailCalibration, setDetailCalibration] =
    useState<CalibrationProfileRecord | null>(null);
  const [nowMs, setNowMs] = useState<number>(0);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setNowMs(Date.now());
    }, 0);
    return () => window.clearTimeout(t);
  }, [dateWindow]);

  const isStaff = user?.role === "ORG_ADMIN" || user?.role === "COACH";
  const canClearAll = !authenticated || user?.role === "ORG_ADMIN";

  useEffect(() => {
    if (!authenticated || !isStaff) {
      return;
    }
    const t = window.setTimeout(async () => {
      try {
        const res = await fetch("/api/athletes", { cache: "no-store" });
        if (res.ok) {
          const json = (await res.json()) as { athletes?: RosterAthlete[] };
          setAthletes(json.athletes ?? []);
        }
      } catch {
        // Ağ hatasında filtre gizli kalır
      }
    }, 0);
    return () => window.clearTimeout(t);
  }, [authenticated, isStaff, organization?.id]);

  useEffect(() => {
    const athId = selectedDetailSession?.athleteId;
    const exId = selectedDetailSession?.exerciseId;
    if (!authenticated || !athId || !exId) {
      return;
    }
    let cancelled = false;
    const t = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/athletes/${encodeURIComponent(
            athId
          )}/calibration?exerciseKey=${encodeURIComponent(exId)}`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const json = (await res.json()) as {
          profiles?: CalibrationProfileRecord[];
        };
        if (!cancelled) {
          setDetailCalibration(json.profiles?.[0] ?? null);
        }
      } catch {
        // Ağ hatasında yalnızca oturum 3B tekrarı oynatılır
      }
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [
    authenticated,
    selectedDetailSession?.athleteId,
    selectedDetailSession?.exerciseId,
  ]);

  const activeDetailCalibration =
    authenticated &&
    selectedDetailSession?.athleteId &&
    detailCalibration &&
    detailCalibration.athleteId === selectedDetailSession.athleteId &&
    detailCalibration.exerciseKey === selectedDetailSession.exerciseId &&
    detailCalibration.isActive
      ? detailCalibration
      : null;

  const detailReferenceSession = useMemo(() => {
    if (!selectedDetailSession) return null;
    const candidates = sessions.filter(
      (s) =>
        s.id !== selectedDetailSession.id &&
        s.exerciseId === selectedDetailSession.exerciseId &&
        (!selectedDetailSession.athleteId ||
          s.athleteId === selectedDetailSession.athleteId) &&
        (s.skeletonFrames?.length ?? 0) >= 2
    );
    if (candidates.length === 0) return null;
    return [...candidates].sort((a, b) => b.formScore - a.formScore)[0];
  }, [selectedDetailSession, sessions]);

  const orderedAsc = useMemo(() => {
    const cutoffMs =
      nowMs === 0
        ? 0
        : dateWindow === "7d"
        ? nowMs - 7 * 24 * 60 * 60 * 1000
        : dateWindow === "30d"
        ? nowMs - 30 * 24 * 60 * 60 * 1000
        : 0;

    return [...sessions]
      .filter((s) => {
        if (filterExercise !== "all" && s.exerciseId !== filterExercise) {
          return false;
        }
        if (athleteFilter !== "all" && s.athleteId !== athleteFilter) {
          return false;
        }
        if (cutoffMs > 0 && new Date(s.dateIso).getTime() < cutoffMs) {
          return false;
        }
        return true;
      })
      .sort(
        (a, b) => new Date(a.dateIso).getTime() - new Date(b.dateIso).getTime()
      );
  }, [athleteFilter, dateWindow, filterExercise, nowMs, sessions]);

  const orderedDesc = useMemo(() => [...orderedAsc].reverse(), [orderedAsc]);
  const pressureStats = useMemo(
    () => computePressureComparison(orderedDesc),
    [orderedDesc]
  );

  // Yan yana karşılaştırma için seçili oturumları güvenli şekilde çözümle
  const sessionA = useMemo(
    () =>
      orderedDesc.find((s) => s.id === compareAId) ??
      orderedDesc[1] ??
      orderedDesc[0] ??
      null,
    [compareAId, orderedDesc]
  );

  const sessionB = useMemo(
    () => orderedDesc.find((s) => s.id === compareBId) ?? orderedDesc[0] ?? null,
    [compareBId, orderedDesc]
  );

  const branchComparisons = useMemo(() => {
    return EXERCISE_LIST.map((ex) => {
      const items = orderedAsc.filter((s) => s.exerciseId === ex.id);
      const count = items.length;
      const totalReps = items.reduce((a, s) => a + s.reps, 0);
      const avgScore =
        count > 0
          ? Math.round(items.reduce((a, s) => a + s.formScore, 0) / count)
          : 0;
      return {
        id: ex.id,
        label: ex.label,
        count,
        totalReps,
        avgScore,
      };
    });
  }, [orderedAsc]);

  const errorPareto = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of orderedAsc) {
      if (!Array.isArray(s.detectedErrors)) continue;
      for (const err of s.detectedErrors) {
        counts.set(err, (counts.get(err) ?? 0) + 1);
      }
    }
    const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    const maxHits = sorted[0]?.[1] ?? 1;
    return sorted.slice(0, 5).map(([label, hits]) => ({
      label,
      hits,
      pct: Math.round((hits / maxHits) * 100),
    }));
  }, [orderedAsc]);

  const summary = useMemo(() => {
    const count = orderedAsc.length;
    const totalReps = orderedAsc.reduce((a, s) => a + s.reps, 0);
    const totalDuration = orderedAsc.reduce((a, s) => a + s.durationSeconds, 0);
    const totalValidHold = orderedAsc.reduce(
      (a, s) => a + (typeof s.validHoldSeconds === "number" ? s.validHoldSeconds : 0),
      0
    );
    const totalCorrect = orderedAsc.reduce(
      (a, s) => a + (typeof s.correctReps === "number" ? s.correctReps : s.reps),
      0
    );
    const totalIncorrect = orderedAsc.reduce(
      (a, s) => a + (typeof s.incorrectReps === "number" ? s.incorrectReps : 0),
      0
    );
    const accuracyRate =
      totalCorrect + totalIncorrect > 0
        ? Math.round((totalCorrect / (totalCorrect + totalIncorrect)) * 100)
        : null;
    const avgScore =
      count > 0
        ? Math.round(orderedAsc.reduce((a, s) => a + s.formScore, 0) / count)
        : null;
    return {
      count,
      totalReps,
      totalDuration,
      totalValidHold,
      totalCorrect,
      totalIncorrect,
      accuracyRate,
      avgScore,
    };
  }, [orderedAsc]);

  const isDemoDataset =
    !authenticated &&
    sessions.length > 0 &&
    sessions.every((s) => DEMO_SEED_IDS.has(s.id));

  const selectedAthleteObj =
    athleteFilter !== "all"
      ? athletes.find((a) => a.id === athleteFilter)
      : undefined;

  const brandOptions = {
    organizationName: organization?.name,
    whiteLabelTitle: organization?.whiteLabelTitle,
    athleteName: selectedAthleteObj?.fullName,
    kvkkNote: organization?.kvkkVideoPolicyNote,
  };

  // SVG Çizgi Grafik Ölçüleri
  const chartW = 620;
  const chartH = 220;
  const padL = 38;
  const padR = 20;
  const padT = 20;
  const padB = 34;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const linePoints = useMemo(() => {
    return orderedAsc.map((s, idx) => {
      const x =
        orderedAsc.length === 1
          ? padL + plotW / 2
          : padL + (idx / (orderedAsc.length - 1)) * plotW;
      const clamped = Math.max(0, Math.min(100, s.formScore));
      const y = padT + ((100 - clamped) / 100) * plotH;
      return { x, y, session: s };
    });
  }, [orderedAsc, plotH, plotW]);

  const polylinePoints = linePoints.map((p) => `${p.x},${p.y}`).join(" ");
  const hasAnyAthleteName =
    authenticated || orderedDesc.some((s) => Boolean(s.athleteName));

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8 print-full">
      {/* Üst Başlık ve Kurumsal Dışa Aktarım Araçları */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200/90 bg-white p-5 dark:border-zinc-800 dark:bg-[#18181B]">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-zinc-50">
            Gelişim ve Kurumsal Performans Analitiği
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-zinc-400">
            {authenticated && organization ? organization.name : profile.name} •{" "}
            {selectedAthleteObj ? `${selectedAthleteObj.fullName} • ` : ""}
            Ölçülen form trendleri, oturum karşılaştırması ve dışa aktarım.
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={orderedDesc.length === 0}
            onClick={() => void downloadProgressPdf(orderedDesc, brandOptions)}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>İlerleme Raporu PDF</span>
          </button>

          <button
            type="button"
            disabled={orderedDesc.length === 0}
            onClick={() => downloadSessionsCsv(orderedDesc)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-700 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>CSV İndir</span>
          </button>

          <button
            type="button"
            disabled={orderedDesc.length === 0}
            onClick={() => downloadSessionsJson(orderedDesc)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-700 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
          >
            <FileJson className="h-3.5 w-3.5" />
            <span>JSON İndir</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Yazdır</span>
          </button>

          {canClearAll && sessions.length > 0 && (
            <button
              type="button"
              onClick={clearSessions}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Temizle</span>
            </button>
          )}
        </div>
      </div>

      {/* Çok Boyutlu Filtre Çubuğu (Branş + Sporcu + Tarih Aralığı) */}
      <div className="no-print flex flex-col gap-3 rounded-lg border border-slate-200/90 bg-white p-3.5 dark:border-zinc-800 dark:bg-[#18181B]">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFilterExercise("all")}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                filterExercise === "all"
                  ? "bg-blue-700 text-white dark:bg-blue-600 dark:text-white"
                  : "text-slate-600 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              }`}
            >
              Tümü
            </button>
            {EXERCISE_LIST.map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => setFilterExercise(ex.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  filterExercise === ex.id
                    ? "bg-blue-700 text-white dark:bg-blue-600 dark:text-white"
                    : "text-slate-600 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                }`}
              >
                {ex.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isStaff && athletes.length > 0 && (
              <label className="inline-flex items-center gap-1.5 text-xs">
                <Users className="h-3.5 w-3.5 text-slate-500 dark:text-zinc-400" />
                <select
                  aria-label="Sporcu filtresi"
                  value={athleteFilter}
                  onChange={(e) => setAthleteFilter(e.target.value)}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                >
                  <option value="all">Tüm Sporcular ({athletes.length})</option>
                  {athletes.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.fullName}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 p-0.5 dark:border-zinc-700 dark:bg-zinc-900">
              {(
                [
                  ["all", "Tüm Tarihler"],
                  ["30d", "30 Gün"],
                  ["7d", "7 Gün"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setDateWindow(key)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    dateWindow === key
                      ? "bg-blue-700 text-white dark:bg-blue-600 dark:text-white"
                      : "text-slate-600 dark:text-zinc-400"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* DEMO Bilgilendirme Şeridi */}
      {isDemoDataset && (
        <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900 dark:border-blue-800 dark:bg-blue-950/30 dark:text-blue-200">
          <div className="flex items-start gap-2">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-700 dark:text-blue-400" />
            <span>
              <strong>DEMO Veri Görünümü:</strong> Şu anda açıkça seçilen örnek başlangıç kayıtları listeleniyor. Canlı Analiz Stüdyosu üzerinden kendi antrenmanınızı kaydettiğinizde gerçek ölçümleriniz bu ekrana yansır.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setDemoMode(false)}
              className="inline-flex items-center gap-1 rounded-md border border-blue-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-blue-800 hover:bg-blue-100 dark:border-blue-700 dark:bg-zinc-900 dark:text-blue-300"
            >
              Demo Veriyi Kapat
            </button>
            <Link
              href="/analiz"
              className="inline-flex items-center gap-1 rounded-md bg-blue-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-800 dark:bg-blue-600"
            >
              <span>Gerçek Analiz Başlat</span>
            </Link>
          </div>
        </div>
      )}

      {/* Boş Durum Ekranı (Hiç Kayıt Yoksa) */}
      {sessions.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white px-6 py-14 text-center dark:border-zinc-700 dark:bg-[#18181B]">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-blue-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-blue-400">
            <Activity className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-base font-bold text-slate-900 dark:text-zinc-50">
            Henüz kayıtlı antrenman verisi bulunmuyor
          </h2>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500 dark:text-zinc-400">
            Canlı kamera veya yerel video yükleme moduyla analiz oturumu tamamlayıp kaydettiğinizde performans grafikleri, tekrar doğruluk oranları ve PDF raporlar burada oluşur.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <Link
              href="/analiz"
              className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600"
            >
              <span>Canlı Analiz Stüdyosuna Git</span>
            </Link>
            {!authenticated && (
              <button
                type="button"
                onClick={() => setDemoMode(true)}
                className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
              >
                <span>Örnek Demo Verilerini Yükle</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
      {/* Özet Metrik Kartları */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-lg border border-slate-200/90 bg-white p-4 dark:border-zinc-800 dark:bg-[#18181B]">
          <span className="text-xs text-slate-500 dark:text-zinc-400">
            Kayıtlı Oturum
          </span>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 dark:text-zinc-50">
            {summary.count}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200/90 bg-white p-4 dark:border-zinc-800 dark:bg-[#18181B]">
          <span className="text-xs text-slate-500 dark:text-zinc-400">
            Ortalama Form Puanı
          </span>
          <p className="mt-1.5 font-mono text-2xl font-bold text-blue-700 dark:text-blue-400">
            {summary.avgScore !== null ? `${summary.avgScore} / 100` : "--"}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200/90 bg-white p-4 dark:border-zinc-800 dark:bg-[#18181B]">
          <span className="text-xs text-slate-500 dark:text-zinc-400">
            Doğru / Hatalı Oranı
          </span>
          <p className="mt-1.5 font-mono text-2xl font-bold text-blue-700 dark:text-blue-400">
            {summary.accuracyRate !== null ? `%${summary.accuracyRate}` : "--"}
          </p>
          <p className="mt-0.5 text-[10.5px] text-slate-500 dark:text-zinc-400">
            {summary.totalCorrect} doğru • {summary.totalIncorrect} hatalı
          </p>
        </div>
        <div className="rounded-lg border border-slate-200/90 bg-white p-4 dark:border-zinc-800 dark:bg-[#18181B]">
          <span className="text-xs text-slate-500 dark:text-zinc-400">
            Doğru Form Süresi
          </span>
          <p className="mt-1.5 font-mono text-xl font-bold text-slate-900 dark:text-zinc-50">
            {formatDurationMin(summary.totalValidHold)}
          </p>
        </div>
        <div className="col-span-2 rounded-lg border border-slate-200/90 bg-white p-4 lg:col-span-1 dark:border-zinc-800 dark:bg-[#18181B]">
          <span className="text-xs text-slate-500 dark:text-zinc-400">
            Toplam Çalışma Süresi
          </span>
          <p className="mt-1.5 font-mono text-xl font-bold text-slate-900 dark:text-zinc-50">
            {formatDurationMin(summary.totalDuration)}
          </p>
        </div>
      </div>

      {(pressureStats.normalCount > 0 || pressureStats.pressureCount > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs dark:border-zinc-800 dark:bg-[#18181B]">
          <span className="font-semibold text-slate-800 dark:text-zinc-100">
            Normal Antrenman vs. Baskı Altı Performans Özeti:
          </span>
          <div className="flex flex-wrap items-center gap-3 font-mono text-[11.5px]">
            <span className="text-slate-600 dark:text-zinc-300">
              Normal:{" "}
              {pressureStats.normalAvgScore !== null
                ? `${pressureStats.normalAvgScore} p (${pressureStats.normalCount} oturum)`
                : "Kayıt yok"}
            </span>
            <span className="text-slate-600 dark:text-zinc-300">
              Baskı Altı:{" "}
              {pressureStats.pressureAvgScore !== null
                ? `${pressureStats.pressureAvgScore} p (${pressureStats.pressureCount} oturum)`
                : "Kayıt yok"}
            </span>
            {pressureStats.scoreDelta !== null && (
              <span
                className={`rounded border px-2 py-0.5 font-bold ${
                  pressureStats.scoreDelta >= 0
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                    : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                }`}
              >
                Fark: {pressureStats.scoreDelta >= 0 ? `+${pressureStats.scoreDelta}` : pressureStats.scoreDelta} p
              </span>
            )}
          </div>
        </div>
      )}

      {/* Grafikler: Form Eğilimi & Branş Karşılaştırması */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <div className="rounded-lg border border-slate-200/90 bg-white p-5 dark:border-zinc-800 dark:bg-[#18181B]">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-blue-700 dark:text-blue-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-50">
                Form Doğruluk Puanı Trendi
              </h2>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-zinc-400">
              0 – 100 Ölçeği
            </span>
          </div>

          {orderedAsc.length === 0 ? (
            <div className="flex h-52 items-center justify-center text-xs text-slate-500 dark:text-zinc-400">
              Grafik için kayıtlı oturum bekleniyor.
            </div>
          ) : (
            <div>
              <svg
                viewBox={`0 0 ${chartW} ${chartH}`}
                className="w-full h-auto overflow-visible"
              >
                {[0, 25, 50, 75, 100].map((tick) => {
                  const y = padT + ((100 - tick) / 100) * plotH;
                  return (
                    <g key={tick}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={chartW - padR}
                        y2={y}
                        className="stroke-slate-200 dark:stroke-zinc-800"
                        strokeDasharray={tick === 0 ? undefined : "3 3"}
                      />
                      <text
                        x={padL - 8}
                        y={y + 4}
                        textAnchor="end"
                        className="fill-slate-400 dark:fill-zinc-500 text-[10px] font-mono"
                      >
                        {tick}
                      </text>
                    </g>
                  );
                })}

                {linePoints.length > 1 && (
                  <polyline
                    fill="none"
                    strokeWidth="2.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={polylinePoints}
                    className="stroke-blue-700 dark:stroke-blue-400"
                  />
                )}

                {linePoints.map((pt, idx) => (
                  <g
                    key={pt.session.id}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={hoveredIdx === idx ? 6.5 : 4.5}
                      strokeWidth="2.5"
                      className="fill-white stroke-blue-700 dark:fill-zinc-950 dark:stroke-blue-400"
                    />
                    <text
                      x={pt.x}
                      y={chartH - 10}
                      textAnchor="middle"
                      className="fill-slate-500 dark:fill-zinc-400 text-[10px]"
                    >
                      {formatShortDate(pt.session.dateIso)}
                    </text>
                  </g>
                ))}
              </svg>

              {hoveredIdx !== null && linePoints[hoveredIdx] && (
                <div className="mt-2 flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-[#121216]">
                  <span className="font-medium text-slate-800 dark:text-zinc-200">
                    {linePoints[hoveredIdx].session.exerciseLabel} •{" "}
                    {formatShortDate(linePoints[hoveredIdx].session.dateIso)}
                  </span>
                  <span className="font-mono font-bold text-blue-700 dark:text-blue-400">
                    {linePoints[hoveredIdx].session.formScore} puan
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="rounded-lg border border-slate-200/90 bg-white p-5 dark:border-zinc-800 dark:bg-[#18181B]">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-blue-700 dark:text-blue-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-50">
                Branş Bazlı Form Karşılaştırması
              </h2>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-zinc-400">
              Ortalama Puan
            </span>
          </div>

          <div className="space-y-3.5">
            {branchComparisons.map((item) => (
              <div key={item.id} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800 dark:text-zinc-200">
                    {item.label}
                  </span>
                  <div className="flex items-center gap-3 font-mono text-[11px]">
                    <span className="text-slate-500 dark:text-zinc-400">
                      {item.count} oturum • {item.totalReps} tekrar
                    </span>
                    <span className="font-bold text-blue-700 dark:text-blue-400">
                      {item.count > 0 ? `${item.avgScore} p` : "--"}
                    </span>
                  </div>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
                  <div
                    className="h-full rounded-full bg-blue-700 transition-all duration-300 dark:bg-blue-500"
                    style={{ width: `${item.avgScore}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* İki Oturum Kıyaslama & Hata Dağılımı */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Yan Yana Oturum Karşılaştırma */}
        <div className="space-y-4 rounded-lg border border-slate-200/90 bg-white p-5 xl:col-span-7 dark:border-zinc-800 dark:bg-[#18181B]">
          <div className="flex items-center gap-2">
            <ArrowLeftRight className="h-4 w-4 text-blue-700 dark:text-blue-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-50">
              İki Oturum Yan Yana Karşılaştırma (A vs B)
            </h2>
          </div>

          {orderedDesc.length < 2 || !sessionA || !sessionB ? (
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Karşılaştırma için seçili filtrede en az 2 oturum bulunmalıdır.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <label className="space-y-1 text-[11px]">
                  <span className="font-semibold text-slate-500 dark:text-zinc-400">
                    Oturum A (Baz)
                  </span>
                  <select
                    aria-label="Karşılaştırma oturum A"
                    value={sessionA.id}
                    onChange={(e) => setCompareAId(e.target.value)}
                    className="w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  >
                    {orderedDesc.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.exerciseLabel} • {formatShortDate(s.dateIso)} ({s.formScore}p)
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-[11px]">
                  <span className="font-semibold text-slate-500 dark:text-zinc-400">
                    Oturum B (Karşılaştırılan)
                  </span>
                  <select
                    aria-label="Karşılaştırma oturum B"
                    value={sessionB.id}
                    onChange={(e) => setCompareBId(e.target.value)}
                    className="w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  >
                    {orderedDesc.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.exerciseLabel} • {formatShortDate(s.dateIso)} ({s.formScore}p)
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500 dark:border-zinc-800 dark:text-zinc-400">
                      <th className="py-2 pr-3">Metrik</th>
                      <th className="py-2 pr-3">Oturum A</th>
                      <th className="py-2 pr-3">Oturum B</th>
                      <th className="py-2 text-right">Fark (B - A)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono dark:divide-zinc-800">
                    <tr>
                      <td className="py-2 pr-3 font-sans font-semibold text-slate-700 dark:text-zinc-300">
                        Form Puanı
                      </td>
                      <td className="py-2 pr-3">{sessionA.formScore}</td>
                      <td className="py-2 pr-3">{sessionB.formScore}</td>
                      <td className="py-2 text-right font-bold text-blue-700 dark:text-blue-400">
                        {formatDelta(sessionB.formScore - sessionA.formScore, " p")}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 pr-3 font-sans font-semibold text-slate-700 dark:text-zinc-300">
                        Tekrar / Blok
                      </td>
                      <td className="py-2 pr-3">{sessionA.reps}</td>
                      <td className="py-2 pr-3">{sessionB.reps}</td>
                      <td className="py-2 text-right font-bold text-slate-900 dark:text-zinc-100">
                        {formatDelta(sessionB.reps - sessionA.reps)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 pr-3 font-sans font-semibold text-slate-700 dark:text-zinc-300">
                        Ortalama Birincil Açı
                      </td>
                      <td className="py-2 pr-3">
                        {sessionA.avgPrimaryAngle !== null
                          ? `${sessionA.avgPrimaryAngle}°`
                          : "Ölçülmedi"}
                      </td>
                      <td className="py-2 pr-3">
                        {sessionB.avgPrimaryAngle !== null
                          ? `${sessionB.avgPrimaryAngle}°`
                          : "Ölçülmedi"}
                      </td>
                      <td className="py-2 text-right text-slate-600 dark:text-zinc-300">
                        {sessionA.avgPrimaryAngle !== null &&
                        sessionB.avgPrimaryAngle !== null
                          ? formatDelta(
                              sessionB.avgPrimaryAngle - sessionA.avgPrimaryAngle,
                              "°"
                            )
                          : "Ölçülmedi"}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 pr-3 font-sans font-semibold text-slate-700 dark:text-zinc-300">
                        Çalışma Süresi
                      </td>
                      <td className="py-2 pr-3">
                        {formatDurationMin(sessionA.durationSeconds)}
                      </td>
                      <td className="py-2 pr-3">
                        {formatDurationMin(sessionB.durationSeconds)}
                      </td>
                      <td className="py-2 text-right text-slate-600 dark:text-zinc-300">
                        {formatDelta(
                          sessionB.durationSeconds - sessionA.durationSeconds,
                          " sn"
                        )}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* En Sık Tespit Edilen Hatalar */}
        <div className="space-y-4 rounded-lg border border-slate-200/90 bg-white p-5 xl:col-span-5 dark:border-zinc-800 dark:bg-[#18181B]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-50">
              En Sık Tespit Edilen Hareket Hataları
            </h2>
          </div>

          {errorPareto.length === 0 ? (
            <div className="rounded-md border border-slate-100 bg-slate-50/80 p-4 text-xs leading-relaxed text-slate-500 dark:border-zinc-800 dark:bg-[#121216] dark:text-zinc-400">
              Seçili oturumlarda kaydedilmiş biyomekanik hata bulunmuyor. Canlı
              analiz sırasında sistemin tespit ettiği uyarılar burada otomatik
              sınıflandırılır.
            </div>
          ) : (
            <div className="space-y-3">
              {errorPareto.map((item) => (
                <div key={item.label} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-slate-800 dark:text-zinc-200">
                      {item.label}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] font-bold text-amber-700 dark:text-blue-400">
                      {item.hits} oturum
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-amber-500"
                      style={{ width: `${item.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Geçmiş Antrenman Kayıtları Tablosu */}
      <div className="overflow-hidden rounded-lg border border-slate-200/90 bg-white dark:border-zinc-800 dark:bg-[#18181B]">
        <div className="border-b border-slate-200/80 px-5 py-3.5 dark:border-zinc-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-50">
            Geçmiş Antrenman Kayıtları ({orderedDesc.length})
          </h2>
        </div>

        {orderedDesc.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-zinc-400">
            Gösterilecek kayıt bulunmuyor.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-zinc-800 dark:bg-[#121216] dark:text-zinc-400">
                  <th className="px-4 py-3">Tarih</th>
                  {hasAnyAthleteName && <th className="px-4 py-3">Sporcu</th>}
                  <th className="px-4 py-3">Branş / Hareket</th>
                  <th className="px-4 py-3">Tekrar / Set</th>
                  <th className="px-4 py-3">Ort. Açı</th>
                  <th className="px-4 py-3">Form Puanı</th>
                  <th className="px-4 py-3">Süre</th>
                  <th className="px-4 py-3">Not</th>
                  <th className="no-print px-4 py-3 text-right">Rapor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80">
                {orderedDesc.map((row) => (
                  <tr
                    key={row.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-zinc-900/50"
                  >
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-600 dark:text-zinc-400">
                      {formatDateTime(row.dateIso)}
                    </td>
                    {hasAnyAthleteName && (
                      <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-slate-700 dark:text-zinc-300">
                        {row.athleteName || profile.name}
                      </td>
                    )}
                    <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-900 dark:text-zinc-100">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedDetailSession(row)}
                          className="text-left hover:text-blue-700 hover:underline dark:hover:text-blue-400"
                        >
                          {row.exerciseLabel}
                        </button>
                        {DEMO_SEED_IDS.has(row.id) && (
                          <span className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-slate-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                            DEMO
                          </span>
                        )}
                        {formatShotOutcomeLabel(row.shotOutcome) && (
                          <span className="rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300">
                            {formatShotOutcomeLabel(row.shotOutcome)}
                          </span>
                        )}
                        {formatStressProtocolLabel(row.stressProtocol) && (
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                              isPressureProtocol(row.stressProtocol)
                                ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                                : "border-slate-200 bg-slate-50 text-slate-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                            }`}
                          >
                            {isPressureProtocol(row.stressProtocol)
                              ? "Baskı Altı"
                              : "Normal"}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-700 dark:text-zinc-300">
                      {row.reps}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-600 dark:text-zinc-400">
                      {row.avgPrimaryAngle !== null
                        ? `${row.avgPrimaryAngle}°`
                        : "--"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className="inline-flex rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-0.5 font-mono text-xs font-bold text-blue-800 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300">
                        {row.formScore}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-600 dark:text-zinc-400">
                      {formatDurationMin(row.durationSeconds)}
                    </td>
                    <td className="max-w-xs px-4 py-3 text-xs text-slate-600 dark:text-zinc-400">
                      {row.coachNotes || row.notes}
                    </td>
                    <td className="no-print whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedDetailSession(row)}
                          className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                        >
                          İncele
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void downloadWorkoutPdf(row, profile, {
                              organizationName: organization?.name,
                              whiteLabelTitle: organization?.whiteLabelTitle,
                              athleteName: row.athleteName,
                              coachNotes: row.coachNotes,
                              kvkkNote: organization?.kvkkVideoPolicyNote,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500"
                        >
                          <Download className="h-3 w-3" />
                          <span>PDF İndir</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void printWorkoutPdf(row, profile, {
                              organizationName: organization?.name,
                              whiteLabelTitle: organization?.whiteLabelTitle,
                              athleteName: row.athleteName,
                              coachNotes: row.coachNotes,
                              kvkkNote: organization?.kvkkVideoPolicyNote,
                            })
                          }
                          title="Yazdır"
                          className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                        >
                          <Printer className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (selectedDetailSession?.id === row.id) {
                              setSelectedDetailSession(null);
                            }
                            deleteSession(row.id);
                          }}
                          title="Kaydı Sil"
                          aria-label={`${row.exerciseLabel} kaydını sil`}
                          className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Seçili Oturum Ayrıntı İnceleme Kartı */}
      {selectedDetailSession && (
        <div className="no-print space-y-4 rounded-lg border border-blue-200 bg-white p-5 dark:border-blue-800 dark:bg-[#18181B]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-zinc-800">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-50">
                Oturum Ayrıntıları: {selectedDetailSession.exerciseLabel}
              </h3>
              {DEMO_SEED_IDS.has(selectedDetailSession.id) && (
                <span className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                  DEMO
                </span>
              )}
              <span className="font-mono text-xs text-slate-500 dark:text-zinc-400">
                • {formatDateTime(selectedDetailSession.dateIso)}
              </span>
              {formatShotOutcomeLabel(selectedDetailSession.shotOutcome) && (
                <span className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300">
                  Atış Sonucu: {formatShotOutcomeLabel(selectedDetailSession.shotOutcome)}
                </span>
              )}
              {formatStressProtocolLabel(selectedDetailSession.stressProtocol) && (
                <span
                  className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                    isPressureProtocol(selectedDetailSession.stressProtocol)
                      ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                      : "border-slate-200 bg-slate-50 text-slate-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                  }`}
                >
                  {formatStressProtocolLabel(selectedDetailSession.stressProtocol)}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSelectedDetailSession(null)}
              className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-zinc-700 dark:text-zinc-300"
            >
              Kapat
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-zinc-800 dark:bg-[#121216]">
              <span className="text-[11px] text-slate-500 dark:text-zinc-400">Doğru / Hatalı</span>
              <p className="mt-1 font-mono text-sm font-bold text-slate-900 dark:text-zinc-100">
                {typeof selectedDetailSession.correctReps === "number"
                  ? `${selectedDetailSession.correctReps}`
                  : `${selectedDetailSession.reps}`}{" "}
                /{" "}
                {typeof selectedDetailSession.incorrectReps === "number"
                  ? `${selectedDetailSession.incorrectReps}`
                  : "0"}
              </p>
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-zinc-800 dark:bg-[#121216]">
              <span className="text-[11px] text-slate-500 dark:text-zinc-400">Doğru Form Süresi</span>
              <p className="mt-1 font-mono text-sm font-bold text-blue-700 dark:text-blue-400">
                {typeof selectedDetailSession.validHoldSeconds === "number"
                  ? formatDurationMin(selectedDetailSession.validHoldSeconds)
                  : "Ölçülmedi"}
              </p>
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-zinc-800 dark:bg-[#121216]">
              <span className="text-[11px] text-slate-500 dark:text-zinc-400">Ortalama Açı</span>
              <p className="mt-1 font-mono text-sm font-bold text-slate-900 dark:text-zinc-100">
                {selectedDetailSession.avgPrimaryAngle !== null
                  ? `${selectedDetailSession.avgPrimaryAngle}°`
                  : "Ölçülmedi"}
              </p>
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-zinc-800 dark:bg-[#121216]">
              <span className="text-[11px] text-slate-500 dark:text-zinc-400">Form Puanı</span>
              <p className="mt-1 font-mono text-sm font-bold text-blue-700 dark:text-blue-400">
                {selectedDetailSession.formScore} / 100
              </p>
            </div>
          </div>

          {selectedDetailSession.metricsSummary && selectedDetailSession.metricsSummary.length > 0 && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {selectedDetailSession.metricsSummary.map((m) => (
                <div
                  key={m.id}
                  className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-[#121216]"
                >
                  <div className="flex justify-between font-semibold">
                    <span>{m.label}</span>
                    <span className="font-mono text-blue-700 dark:text-blue-400">
                      {m.avgAngle !== null ? `${m.avgAngle}${m.unit}` : "Ölçülmedi"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[10.5px] text-slate-500 dark:text-zinc-400">
                    Hedef: {m.targetMin}–{m.targetMax}{m.unit}
                    {m.minAngle !== null && m.maxAngle !== null
                      ? ` • Min/Maks: ${m.minAngle}–${m.maxAngle}${m.unit}`
                      : ""}
                  </p>
                </div>
              ))}
            </div>
          )}

          <p className="text-xs leading-relaxed text-slate-600 dark:text-zinc-300">
            {selectedDetailSession.summaryText || selectedDetailSession.notes}
          </p>

          <Replay3DViewer
            session={selectedDetailSession}
            calibrationProfile={activeDetailCalibration}
            referenceSession={detailReferenceSession}
          />
        </div>
      )}
        </>
      )}
    </div>
  );
}
