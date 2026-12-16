"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Printer,
  Trash2,
  TrendingUp,
  Users,
} from "lucide-react";
import { useMizanData } from "@/hooks/useMizanData";
import { useWorkspaceAuth } from "@/hooks/useWorkspaceAuth";
import { EXERCISE_LIST } from "@/lib/exercises";
import { downloadSessionsCsv, downloadSessionsJson } from "@/lib/exportData";
import { downloadProgressPdf, downloadWorkoutPdf } from "@/lib/pdfReport";
import type { ExerciseId, RosterAthlete } from "@/lib/types";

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
  const { sessions, profile, clearSessions } = useMizanData();
  const { authenticated, user, organization } = useWorkspaceAuth();

  const [filterExercise, setFilterExercise] = useState<ExerciseId | "all">("all");
  const [dateWindow, setDateWindow] = useState<DateWindow>("all");
  const [athleteFilter, setAthleteFilter] = useState<string>("all");
  const [athletes, setAthletes] = useState<RosterAthlete[]>([]);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [compareAId, setCompareAId] = useState<string>("");
  const [compareBId, setCompareBId] = useState<string>("");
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
    const avgScore =
      count > 0
        ? Math.round(orderedAsc.reduce((a, s) => a + s.formScore, 0) / count)
        : null;
    return { count, totalReps, totalDuration, avgScore };
  }, [orderedAsc]);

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
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-[#18181B]">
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
            className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-orange-600 disabled:opacity-50 dark:bg-cyan-500 dark:text-zinc-950 dark:hover:bg-cyan-400"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>İlerleme Raporu PDF</span>
          </button>

          <button
            type="button"
            disabled={orderedDesc.length === 0}
            onClick={() => downloadSessionsCsv(orderedDesc)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-700 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>CSV İndir</span>
          </button>

          <button
            type="button"
            disabled={orderedDesc.length === 0}
            onClick={() => downloadSessionsJson(orderedDesc)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-700 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
          >
            <FileJson className="h-3.5 w-3.5" />
            <span>JSON İndir</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Yazdır</span>
          </button>

          {canClearAll && sessions.length > 0 && (
            <button
              type="button"
              onClick={clearSessions}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Temizle</span>
            </button>
          )}
        </div>
      </div>

      {/* Çok Boyutlu Filtre Çubuğu (Branş + Sporcu + Tarih Aralığı) */}
      <div className="no-print flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white p-3.5 dark:border-zinc-800 dark:bg-[#18181B]">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFilterExercise("all")}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                filterExercise === "all"
                  ? "bg-orange-500 text-white dark:bg-cyan-500 dark:text-zinc-950"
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
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                  filterExercise === ex.id
                    ? "bg-orange-500 text-white dark:bg-cyan-500 dark:text-zinc-950"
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
                  className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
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

            <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-zinc-700 dark:bg-zinc-900">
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
                      ? "bg-blue-700 text-white dark:bg-cyan-500 dark:text-zinc-950"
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

      {/* Özet Metrik Kartları */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-[#18181B]">
          <span className="text-xs text-slate-500 dark:text-zinc-400">
            Kayıtlı Oturum
          </span>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 dark:text-zinc-50">
            {summary.count}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-[#18181B]">
          <span className="text-xs text-slate-500 dark:text-zinc-400">
            Ortalama Form Puanı
          </span>
          <p className="mt-1.5 font-mono text-2xl font-bold text-orange-600 dark:text-cyan-400">
            {summary.avgScore !== null ? `${summary.avgScore} / 100` : "--"}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-[#18181B]">
          <span className="text-xs text-slate-500 dark:text-zinc-400">
            Toplam Tekrar / Set
          </span>
          <p className="mt-1.5 font-mono text-2xl font-bold text-blue-700 dark:text-amber-400">
            {summary.totalReps}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-[#18181B]">
          <span className="text-xs text-slate-500 dark:text-zinc-400">
            Toplam Çalışma Süresi
          </span>
          <p className="mt-1.5 font-mono text-xl font-bold text-slate-900 dark:text-zinc-50">
            {formatDurationMin(summary.totalDuration)}
          </p>
        </div>
      </div>

      {/* Grafikler: Form Eğilimi & Branş Karşılaştırması */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-[#18181B]">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-orange-500 dark:text-cyan-400" />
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
                    className="stroke-orange-500 dark:stroke-cyan-400"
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
                      className="fill-white stroke-orange-500 dark:fill-zinc-950 dark:stroke-cyan-400"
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
                <div className="mt-2 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-[#121216]">
                  <span className="font-medium text-slate-800 dark:text-zinc-200">
                    {linePoints[hoveredIdx].session.exerciseLabel} •{" "}
                    {formatShortDate(linePoints[hoveredIdx].session.dateIso)}
                  </span>
                  <span className="font-mono font-bold text-orange-600 dark:text-cyan-400">
                    {linePoints[hoveredIdx].session.formScore} puan
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-[#18181B]">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-blue-700 dark:text-amber-400" />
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
                    <span className="font-bold text-blue-700 dark:text-amber-400">
                      {item.count > 0 ? `${item.avgScore} p` : "--"}
                    </span>
                  </div>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
                  <div
                    className="h-full rounded-full bg-blue-700 transition-all duration-300 dark:bg-amber-400"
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
        <div className="space-y-4 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs xl:col-span-7 dark:border-zinc-800 dark:bg-[#18181B]">
          <div className="flex items-center gap-2">
            <ArrowLeftRight className="h-4 w-4 text-orange-500 dark:text-cyan-400" />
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
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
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
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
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
                      <td className="py-2 text-right font-bold text-orange-600 dark:text-cyan-400">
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
        <div className="space-y-4 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs xl:col-span-5 dark:border-zinc-800 dark:bg-[#18181B]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-50">
              En Sık Tespit Edilen Hareket Hataları
            </h2>
          </div>

          {errorPareto.length === 0 ? (
            <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-4 text-xs leading-relaxed text-slate-500 dark:border-zinc-800 dark:bg-[#121216] dark:text-zinc-400">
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
                    <span className="shrink-0 font-mono text-[11px] font-bold text-amber-700 dark:text-amber-400">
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
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs dark:border-zinc-800 dark:bg-[#18181B]">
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
                      {row.exerciseLabel}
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
                      <span className="inline-flex rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-0.5 font-mono text-xs font-bold text-orange-700 dark:border-cyan-500/40 dark:bg-cyan-500/10 dark:text-cyan-300">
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
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-cyan-500 dark:text-zinc-950 dark:hover:bg-cyan-400"
                      >
                        <Download className="h-3 w-3" />
                        <span>PDF İndir</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
