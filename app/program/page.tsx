"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Circle,
  Clock,
  Layers,
} from "lucide-react";
import { useMizanData } from "@/hooks/useMizanData";
import { WEEKLY_PROGRAM_BY_LEVEL } from "@/lib/exercises";
import type { AthleteLevel } from "@/lib/types";

const LEVELS: AthleteLevel[] = ["Başlangıç", "Orta Seviye", "İleri Seviye"];

export default function ProgramPage() {
  const { profile, completedPlanIds, togglePlanCompleted } = useMizanData();
  const [selectedLevel, setSelectedLevel] = useState<AthleteLevel | null>(null);

  const activeLevel = selectedLevel ?? profile.level;
  const planItems = WEEKLY_PROGRAM_BY_LEVEL[activeLevel];
  const completedCount = planItems.filter((item) =>
    completedPlanIds.includes(item.id)
  ).length;
  const progressPct =
    planItems.length > 0
      ? Math.round((completedCount / planItems.length) * 100)
      : 0;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      {/* Üst Seviye Seçici ve İlerleme */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-[#18181B]">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-700 dark:border-cyan-500/30 dark:bg-cyan-500/10 dark:text-cyan-300">
            <CalendarDays className="h-3.5 w-3.5" />
            <span>Haftalık Kişisel Antrenman Planı</span>
          </div>
          <h1 className="mt-3 text-xl sm:text-2xl font-bold text-slate-900 dark:text-zinc-50">
            {activeLevel} Haftalık Program
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-zinc-400">
            Profilinizdeki seviye temel alınır; isterseniz diğer seviyeleri de
            önizleyebilirsiniz.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-zinc-800 dark:bg-zinc-900">
          {LEVELS.map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setSelectedLevel(lvl)}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                activeLevel === lvl
                  ? "bg-orange-500 text-white dark:bg-cyan-500 dark:text-zinc-950"
                  : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>
      </div>

      {/* İlerleme Çubuğu */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-[#18181B]">
        <div className="flex items-center justify-between text-xs font-semibold">
          <span className="text-slate-700 dark:text-zinc-300">
            Haftalık Program Tamamlama
          </span>
          <span className="font-mono text-blue-700 dark:text-cyan-400">
            {completedCount} / {planItems.length} gün (%{progressPct})
          </span>
        </div>
        <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
          <div
            className="h-full rounded-full bg-orange-500 transition-all duration-300 dark:bg-cyan-400"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Günlük Program Kartları */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {planItems.map((item) => {
          const done = completedPlanIds.includes(item.id);
          return (
            <article
              key={item.id}
              className={`flex flex-col justify-between rounded-2xl border p-5 shadow-xs transition-colors ${
                done
                  ? "border-blue-200 bg-blue-50/40 dark:border-cyan-500/40 dark:bg-cyan-500/5"
                  : "border-slate-200/90 bg-white dark:border-zinc-800 dark:bg-[#18181B]"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="inline-block rounded-md bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:bg-zinc-800 dark:text-amber-400">
                      {item.dayName}
                    </span>
                    <h2 className="mt-2 text-base font-bold text-slate-900 dark:text-zinc-50">
                      {item.name}
                    </h2>
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-zinc-400">
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <Layers className="h-3.5 w-3.5 text-orange-500 dark:text-cyan-400" />
                        {item.sets} set × {item.repsOrDuration}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        Dinlenme: {item.restSeconds} sn
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => togglePlanCompleted(item.id)}
                    aria-label={`${item.dayName} - ${item.name} tamamlandı olarak işaretle`}
                    className={`rounded-lg p-1.5 transition-colors ${
                      done
                        ? "text-blue-700 dark:text-cyan-400"
                        : "text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                    }`}
                  >
                    {done ? (
                      <CheckCircle2 className="h-6 w-6" />
                    ) : (
                      <Circle className="h-6 w-6" />
                    )}
                  </button>
                </div>

                <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-2.5 text-xs leading-relaxed text-slate-700 dark:border-zinc-800 dark:bg-[#121216] dark:text-zinc-300">
                  <strong className="font-semibold text-slate-900 dark:text-zinc-100">
                    Biyomekanik Odak:
                  </strong>{" "}
                  {item.focus}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3.5 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => togglePlanCompleted(item.id)}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                >
                  {done ? "Tamamlandı ✓" : "Tamamlandı İşaretle"}
                </button>

                <Link
                  href={`/analiz?brans=${item.exerciseId}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-orange-600 dark:bg-cyan-500 dark:text-zinc-950 dark:hover:bg-cyan-400"
                >
                  <span>Stüdyoda Uygula</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </article>
          );
        })}
      </div>

      {/* Hafta Sonu Dinlenme Notu */}
      <div className="rounded-2xl border border-slate-200/90 bg-white px-5 py-4 text-xs text-slate-600 dark:border-zinc-800 dark:bg-[#18181B] dark:text-zinc-400">
        <strong className="font-semibold text-slate-900 dark:text-zinc-100">
          Cumartesi ve Pazar (Aktif Toparlanma):
        </strong>{" "}
        Eklem hareket açıklığını korumak için hafif esneme ve omuz/kalça mobilite
        çalışmaları önerilir.
      </div>
    </div>
  );
}
