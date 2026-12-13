"use client";

import Link from "next/link";
import { useMemo } from "react";
import {
  Activity,
  ArrowRight,
  CalendarDays,
  ChevronRight,
  Clock,
  Compass,
  Play,
  Target,
  TrendingUp,
} from "lucide-react";
import { ExerciseIllustration } from "@/components/ExerciseIllustration";
import { useMizanData } from "@/hooks/useMizanData";
import { EXERCISE_LIST } from "@/lib/exercises";

interface GoalRingProps {
  label: string;
  valueText: string;
  subText: string;
  percent: number;
  tone: "primary" | "secondary";
}

function GoalRing({
  label,
  valueText,
  subText,
  percent,
  tone,
}: GoalRingProps) {
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="flex h-full flex-col items-center justify-between rounded-2xl border border-slate-200/90 bg-white p-2.5 text-center shadow-xs sm:p-4 dark:border-zinc-800 dark:bg-[#18181B]">
      <div className="relative flex h-16 w-16 items-center justify-center sm:h-24 sm:w-24">
        <svg className="h-16 w-16 -rotate-90 sm:h-24 sm:w-24" viewBox="0 0 88 88">
          <circle
            cx="44"
            cy="44"
            r={radius}
            fill="none"
            strokeWidth="7"
            className="stroke-slate-100 dark:stroke-zinc-800"
          />
          <circle
            cx="44"
            cy="44"
            r={radius}
            fill="none"
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className={
              tone === "primary"
                ? "stroke-orange-500 dark:stroke-cyan-400 transition-all duration-500"
                : "stroke-blue-700 dark:stroke-amber-400 transition-all duration-500"
            }
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono text-xs font-bold text-slate-900 sm:text-base dark:text-zinc-50">
            {valueText}
          </span>
        </div>
      </div>
      <div className="mt-2">
        <p className="text-[11px] font-semibold text-slate-900 sm:text-xs dark:text-zinc-100">
          {label}
        </p>
        <p className="mt-0.5 text-[10px] leading-tight text-slate-500 sm:text-[11px] dark:text-zinc-400">
          {subText}
        </p>
      </div>
    </div>
  );
}

export default function HomePage() {
  const { profile, sessions } = useMizanData();

  const summary = useMemo(() => {
    const count = sessions.length;
    const totalReps = sessions.reduce((acc, s) => acc + s.reps, 0);
    const avgScore =
      count > 0
        ? Math.round(sessions.reduce((acc, s) => acc + s.formScore, 0) / count)
        : 0;
    const latest =
      count > 0
        ? [...sessions].sort(
            (a, b) => new Date(b.dateIso).getTime() - new Date(a.dateIso).getTime()
          )[0]
        : null;

    const sessionPct = Math.round(
      (count / Math.max(1, profile.weeklySessionGoal)) * 100
    );
    const repsPct = Math.round(
      (totalReps / Math.max(1, profile.weeklyRepsGoal)) * 100
    );

    return {
      count,
      totalReps,
      avgScore,
      latest,
      sessionPct,
      repsPct,
    };
  }, [profile.weeklyRepsGoal, profile.weeklySessionGoal, sessions]);

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-8 sm:px-6 lg:px-8">
      {/* Karşılama Alanı (Hero) ve Haftalık Hedef Halkaları */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-10 shadow-sm dark:border-zinc-800 dark:bg-[#18181B]">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-orange-50 px-3.5 py-1 text-xs font-semibold text-orange-700 dark:border-cyan-500/30 dark:bg-cyan-500/10 dark:text-cyan-300">
              <Activity className="h-3.5 w-3.5" />
              <span>Sensörsüz Biyomekanik Hareket Analizi</span>
            </div>

            <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl lg:text-[2.65rem] lg:leading-[1.15] dark:text-zinc-50">
              Her tekrarda{" "}
              <span className="text-orange-500 dark:text-cyan-400">
                doğru açı
              </span>
              , her antrenmanda ölçülebilir gelişim.
            </h1>

            <p className="max-w-2xl text-sm sm:text-base leading-relaxed text-slate-600 dark:text-zinc-400">
              Hoş geldin,{" "}
              <strong className="font-semibold text-slate-900 dark:text-zinc-100">
                {profile.name}
              </strong>
              . Yalnızca cihaz kameranı kullanarak eklem açılarını gerçek zamanlı
              ölç, anlık Türkçe sesli koçlukla formunu düzelt ve gelişimini takip
              et.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/analiz"
                className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-orange-600 dark:bg-cyan-500 dark:text-zinc-950 dark:hover:bg-cyan-400"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Canlı Analizi Başlat</span>
              </Link>

              <Link
                href="/branslar"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-5 py-3 text-sm font-semibold text-slate-800 transition-colors hover:border-blue-300 hover:text-blue-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-amber-500/50 dark:hover:text-amber-400"
              >
                <Compass className="h-4 w-4" />
                <span>Branş Kütüphanesi</span>
              </Link>
            </div>
          </div>

          {/* Sağ: Haftalık Hedef Halkaları */}
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                <Target className="h-3.5 w-3.5 shrink-0 text-orange-500 dark:text-cyan-400" />
                Haftalık Hedef Halkaları
              </span>
              <Link
                href="/profil"
                className="shrink-0 whitespace-nowrap text-xs font-medium text-blue-700 hover:underline dark:text-amber-400"
              >
                Hedefleri Düzenle
              </Link>
            </div>

            <div className="grid grid-cols-3 items-stretch gap-2 sm:gap-3">
              <GoalRing
                label="Oturum"
                valueText={`${summary.count}/${profile.weeklySessionGoal}`}
                subText={`%${Math.min(100, summary.sessionPct)} tamamlandı`}
                percent={summary.sessionPct}
                tone="primary"
              />
              <GoalRing
                label="Toplam Tekrar"
                valueText={`${summary.totalReps}`}
                subText={`Hedef: ${profile.weeklyRepsGoal}`}
                percent={summary.repsPct}
                tone="secondary"
              />
              <GoalRing
                label="Ort. Form"
                valueText={summary.count > 0 ? `${summary.avgScore}` : "--"}
                subText="100 üzerinden"
                percent={summary.avgScore}
                tone="primary"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Hızlı Branş Başlatıcı Kartlar */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-zinc-50">
              Hızlı Branş Başlatıcılar
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400">
              Doğrudan seçtiğiniz hareketin açı profiliyle analiz stüdyosunu açın.
            </p>
          </div>
          <Link
            href="/branslar"
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline dark:text-cyan-400"
          >
            <span>Tüm açı rehberlerini gör</span>
            <ChevronRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {EXERCISE_LIST.map((ex) => (
            <Link
              key={ex.id}
              href={`/analiz?brans=${ex.id}`}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition-all hover:-translate-y-0.5 hover:border-orange-300 hover:shadow-md dark:border-zinc-800 dark:bg-[#18181B] dark:hover:border-cyan-500/60"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-zinc-800 dark:text-zinc-300">
                    {ex.category}
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-blue-700 dark:text-amber-400">
                    {ex.metrics[0].targetMin}°–{ex.metrics[0].targetMax}°
                  </span>
                </div>

                <div className="my-3 rounded-xl bg-slate-50/90 p-2 dark:bg-[#121216]">
                  <ExerciseIllustration exerciseId={ex.id} className="h-28 w-full" />
                </div>

                <h3 className="text-base font-bold text-slate-900 group-hover:text-orange-600 dark:text-zinc-50 dark:group-hover:text-cyan-400">
                  {ex.label}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
                  {ex.shortDesc}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs font-semibold text-orange-600 dark:border-zinc-800 dark:text-cyan-400">
                <span>Stüdyoda Başlat</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Son Antrenman Özeti & Haftalık Program Geçişi */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs lg:col-span-7 dark:border-zinc-800 dark:bg-[#18181B]">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3.5 dark:border-zinc-800">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-orange-500 dark:text-cyan-400" />
              <h2 className="text-base font-bold text-slate-900 dark:text-zinc-50">
                Son Antrenman Özeti
              </h2>
            </div>
            <Link
              href="/gelisim"
              className="text-xs font-semibold text-blue-700 hover:underline dark:text-cyan-400"
            >
              Tüm Geçmiş
            </Link>
          </div>

          {summary.latest ? (
            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-zinc-50">
                    {summary.latest.exerciseLabel}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    {new Date(summary.latest.dateIso).toLocaleString("tr-TR", {
                      day: "2-digit",
                      month: "long",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                </div>

                <span className="rounded-xl border border-orange-200 bg-orange-50 px-3 py-1.5 font-mono text-sm font-bold text-orange-700 dark:border-cyan-500/40 dark:bg-cyan-500/10 dark:text-cyan-300">
                  {summary.latest.formScore} / 100 Puan
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-[#121216]">
                  <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Tekrar / Set
                  </span>
                  <p className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-zinc-100">
                    {summary.latest.reps}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-[#121216]">
                  <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Ortalama Açı
                  </span>
                  <p className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-zinc-100">
                    {summary.latest.avgPrimaryAngle !== null
                      ? `${summary.latest.avgPrimaryAngle}°`
                      : "--"}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-[#121216]">
                  <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Süre
                  </span>
                  <p className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-zinc-100">
                    {Math.floor(summary.latest.durationSeconds / 60)} dk{" "}
                    {(summary.latest.durationSeconds % 60)
                      .toString()
                      .padStart(2, "0")}{" "}
                    sn
                  </p>
                </div>
              </div>

              <p className="rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs text-slate-600 dark:border-zinc-800 dark:bg-[#121216] dark:text-zinc-300">
                {summary.latest.notes}
              </p>
            </div>
          ) : (
            <p className="mt-6 text-sm text-slate-500 dark:text-zinc-400">
              Henüz kayıtlı oturum yok. Canlı Analiz Stüdyosu&apos;nda ilk
              kaydınızı oluşturabilirsiniz.
            </p>
          )}
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs lg:col-span-5 dark:border-zinc-800 dark:bg-[#18181B]">
          <div>
            <div className="flex items-center gap-2 text-blue-700 dark:text-amber-400">
              <CalendarDays className="h-4 w-4" />
              <span className="text-xs font-semibold uppercase tracking-wider">
                Haftalık Plan • {profile.level}
              </span>
            </div>
            <h2 className="mt-2 text-lg font-bold text-slate-900 dark:text-zinc-50">
              Kişiselleştirilmiş Antrenman Akışı
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
              Seviyenize ve öncelikli branşınıza göre düzenlenmiş beş günlük
              programla set, dinlenme ve açı hedeflerinizi takip edin.
            </p>
          </div>

          <div className="mt-5 space-y-3">
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs dark:bg-[#121216]">
              <span className="inline-flex items-center gap-2 text-slate-700 dark:text-zinc-300">
                <Clock className="h-3.5 w-3.5 text-orange-500 dark:text-cyan-400" />
                Günlük ortalama çalışma süresi
              </span>
              <span className="font-mono font-semibold text-slate-900 dark:text-zinc-100">
                20 - 30 dk
              </span>
            </div>

            <Link
              href="/program"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-amber-500 dark:text-zinc-950 dark:hover:bg-amber-400"
            >
              <span>Haftalık Programı Aç</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
