"use client";

import { useMemo, useState } from "react";
import {
  BarChart3,
  Download,
  Printer,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { useMizanData } from "@/hooks/useMizanData";
import { useWorkspaceAuth } from "@/hooks/useWorkspaceAuth";
import { EXERCISE_LIST } from "@/lib/exercises";
import { downloadWorkoutPdf } from "@/lib/pdfReport";
import type { ExerciseId } from "@/lib/types";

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

export default function GelisimPage() {
  const { sessions, profile, clearSessions } = useMizanData();
  const { authenticated, organization } = useWorkspaceAuth();
  const [filterExercise, setFilterExercise] = useState<ExerciseId | "all">(
    "all"
  );
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const orderedAsc = useMemo(() => {
    const sorted = [...sessions].sort(
      (a, b) => new Date(a.dateIso).getTime() - new Date(b.dateIso).getTime()
    );
    return filterExercise === "all"
      ? sorted
      : sorted.filter((s) => s.exerciseId === filterExercise);
  }, [filterExercise, sessions]);

  const orderedDesc = useMemo(() => [...orderedAsc].reverse(), [orderedAsc]);

  const branchComparisons = useMemo(() => {
    return EXERCISE_LIST.map((ex) => {
      const items = sessions.filter((s) => s.exerciseId === ex.id);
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
  }, [sessions]);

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

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8 print-full">
      {/* Üst Başlık ve Yazdır/Temizle */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-[#18181B]">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-zinc-50">
            Gelişim ve Performans Analitiği
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-zinc-400">
            {authenticated && organization ? organization.name : profile.name} •{" "}
            Kayıtlı oturumlardan üretilen form puanı ve branş karşılaştırmaları.
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-cyan-500 dark:text-zinc-950 dark:hover:bg-cyan-400"
          >
            <Printer className="h-4 w-4" />
            <span>PDF / Yazdır</span>
          </button>
          {sessions.length > 0 && (
            <button
              type="button"
              onClick={clearSessions}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <Trash2 className="h-4 w-4" />
              <span>Kayıtları Temizle</span>
            </button>
          )}
        </div>
      </div>

      {/* Branş Filtre Çubuğu */}
      <div className="no-print flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200/90 bg-white p-2.5 dark:border-zinc-800 dark:bg-[#18181B]">
        <button
          type="button"
          onClick={() => setFilterExercise("all")}
          className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors ${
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
            className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              filterExercise === ex.id
                ? "bg-orange-500 text-white dark:bg-cyan-500 dark:text-zinc-950"
                : "text-slate-600 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
            }`}
          >
            {ex.label}
          </button>
        ))}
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
        {/* Form Doğruluk Grafiği */}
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

        {/* Branş Bazlı Karşılaştırma */}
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

      {/* Geçmiş Antrenman Kayıtları Tablosu */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs dark:border-zinc-800 dark:bg-[#18181B]">
        <div className="border-b border-slate-200/80 px-5 py-3.5 dark:border-zinc-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-50">
            Geçmiş Antrenman Kayıtları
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
                      {row.notes}
                    </td>
                    <td className="no-print whitespace-nowrap px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void downloadWorkoutPdf(row, profile)}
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
