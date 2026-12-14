"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Building2, Camera, Compass, Target } from "lucide-react";
import { ExerciseIllustration } from "@/components/ExerciseIllustration";
import { EXERCISE_LIST } from "@/lib/exercises";
import type { ExerciseId } from "@/lib/types";

type BranchFilter = "all" | "strength" | "sport";

const B2B_USE_CASE: Record<ExerciseId, string> = {
  pushup: "Akademi atletik tarama ve üst gövde kuvvet değerlendirmesi",
  situp: "Merkez bölge dayanıklılık ve tekrar kalitesi kontrolü",
  plank: "Rehabilitasyon postür hizası ve doğru formda kalma süresi takibi",
  basketball_ft: "Kulüp şut mekaniği ve dirsek/diz açısı tutarlılığı",
  tennis_serve: "Servis uzanma, gövde rotasyonu ve kol açısı incelemesi",
  dart_throw: "İnce motor kol stabilitesi ve tekrarlanabilir atış mekaniği",
};

const STRENGTH_IDS = new Set<ExerciseId>(["pushup", "situp", "plank"]);

export default function BranslarPage() {
  const [filter, setFilter] = useState<BranchFilter>("all");

  const filteredList = EXERCISE_LIST.filter((ex) => {
    if (filter === "strength") return STRENGTH_IDS.has(ex.id);
    if (filter === "sport") return !STRENGTH_IDS.has(ex.id);
    return true;
  });

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      {/* Üst Başlık */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200/90 pb-6 dark:border-zinc-800">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 dark:border-cyan-500/30 dark:bg-cyan-500/10 dark:text-cyan-300">
            <Compass className="h-3.5 w-3.5" />
            <span>Biyomekanik Hareket Kütüphanesi</span>
          </div>
          <h1 className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-zinc-50">
            Branşlar ve İdeal Eklem Açısı Rehberleri
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-600 dark:text-zinc-400">
            Her hareket için kameranın ideal yerleşimini, hedef eklem açılarını
            ve odak kas gruplarını inceleyip doğrudan analiz stüdyosunu
            başlatabilirsiniz.
          </p>
        </div>

        <Link
          href="/analiz"
          className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-xs transition-colors hover:bg-orange-600 dark:bg-cyan-500 dark:text-zinc-950 dark:hover:bg-cyan-400"
        >
          <span>Analiz Stüdyosuna Git</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {/* Kategori Filtresi */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200/90 bg-white p-1.5 shadow-2xs dark:border-zinc-800 dark:bg-[#18181B]">
          {[
            { id: "all" as const, label: `Tümü (${EXERCISE_LIST.length})` },
            { id: "strength" as const, label: "Kuvvet & Core (3)" },
            { id: "sport" as const, label: "Branş Teknikleri (3)" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                filter === tab.id
                  ? "bg-orange-500 text-white dark:bg-cyan-500 dark:text-zinc-950"
                  : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <Link
          href="/demo"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline dark:text-cyan-400"
        >
          <Building2 className="h-3.5 w-3.5" />
          <span>Kurumsal pilot talebi oluştur</span>
        </Link>
      </div>

      {/* Branş / Hareket Kartları */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
        {filteredList.map((ex) => (
          <article
            key={ex.id}
            className="flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs transition-all hover:border-orange-300 hover:shadow-md dark:border-zinc-800 dark:bg-[#18181B] dark:hover:border-cyan-500/50"
          >
            <div className="flex flex-1 flex-col">
              {/* Görsel Diyagram Alanı */}
              <div className="border-b border-slate-100 bg-slate-50/90 p-5 dark:border-zinc-800 dark:bg-[#121216]">
                <div className="mb-2 flex items-center justify-between text-[11px] font-semibold">
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-slate-700 shadow-2xs dark:bg-zinc-900 dark:text-zinc-300">
                    {ex.category}
                  </span>
                  <span className="text-blue-700 dark:text-amber-400">
                    {ex.difficulty}
                  </span>
                </div>
                <ExerciseIllustration exerciseId={ex.id} className="h-32 w-full" />
              </div>

              {/* İçerik ve Açı Rehberi */}
              <div className="flex flex-1 flex-col justify-between gap-4 p-5">
                <div className="space-y-4">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-zinc-50">
                      {ex.label}
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
                      {ex.shortDesc}
                    </p>
                  </div>

                  <div className="space-y-2 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-zinc-800 dark:bg-[#121216]">
                    <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                      <Target className="h-3.5 w-3.5 text-orange-500 dark:text-cyan-400" />
                      İdeal Eklem Açıları
                    </p>
                    <div className="space-y-2">
                      {ex.metrics.map((m) => (
                        <div
                          key={m.id}
                          className="flex items-start justify-between gap-2 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-slate-800 dark:text-zinc-200">
                              {m.label}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                              {m.description}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-blue-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-cyan-400">
                            {m.targetMin}°–{m.targetMax}°
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5 text-xs text-slate-600 dark:text-zinc-400">
                  <p className="flex items-start gap-1.5 rounded-xl border border-slate-100 bg-slate-50/80 px-2.5 py-2 text-[11px] dark:border-zinc-800 dark:bg-[#121216]">
                    <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orange-500 dark:text-cyan-400" />
                    <span>
                      <strong className="font-semibold text-slate-800 dark:text-zinc-200">
                        Kurumsal Kullanım:
                      </strong>{" "}
                      {B2B_USE_CASE[ex.id]}
                    </span>
                  </p>
                  <p className="flex items-center gap-1.5 pt-0.5">
                    <Camera className="h-3.5 w-3.5 shrink-0 text-blue-700 dark:text-amber-400" />
                    <span>{ex.cameraPlacement}</span>
                  </p>
                  <p>
                    <strong className="font-semibold text-slate-800 dark:text-zinc-200">
                      Odak Kaslar:
                    </strong>{" "}
                    {ex.focusMuscles}
                  </p>
                </div>
              </div>
            </div>

            <div className="border-t border-slate-100 p-4 dark:border-zinc-800">
              <Link
                href={`/analiz?brans=${ex.id}`}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-orange-600 dark:bg-cyan-500 dark:text-zinc-950 dark:hover:bg-cyan-400"
              >
                <span>Bu Hareketle Analizi Başlat</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
