"use client";

import Link from "next/link";
import { useMemo } from "react";
import {
  Activity,
  ArrowRight,
  Box,
  Building2,
  CalendarDays,
  Camera,
  ChevronRight,
  Clock,
  Compass,
  Cpu,
  FileText,
  Lock,
  Play,
  ShieldCheck,
  Target,
  TrendingUp,
  Volume2,
} from "lucide-react";
import { B2BSolutionsSection } from "@/components/B2BSolutionsSection";
import { ExerciseIllustration } from "@/components/ExerciseIllustration";
import { FaqSection } from "@/components/FaqSection";
import { PricingSection } from "@/components/PricingSection";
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
    <div className="flex h-full flex-col items-center justify-between rounded-2xl border border-slate-200/90 bg-white p-2.5 text-center shadow-xs sm:p-3.5 dark:border-zinc-800 dark:bg-[#121216]">
      <div className="relative flex h-16 w-16 items-center justify-center sm:h-20 sm:w-20">
        <svg className="h-16 w-16 -rotate-90 sm:h-20 sm:w-20" viewBox="0 0 88 88">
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
                ? "stroke-orange-500 transition-all duration-500 dark:stroke-cyan-400"
                : "stroke-blue-700 transition-all duration-500 dark:stroke-amber-400"
            }
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono text-xs font-bold text-slate-900 sm:text-sm dark:text-zinc-50">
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

const ADVANTAGE_CARDS = [
  {
    title: "Ek Sensör Gerektirmez",
    desc: "Standart web kamerası veya tablet ile saha ve stüdyoda anında biyomekanik tarama.",
    icon: Camera,
  },
  {
    title: "Cihaz İçi KVKK Gizliliği",
    desc: "Video akışı tarayıcı dışına aktarılmaz; tüm poz tespiti istemci belleğinde işlenir.",
    icon: Lock,
  },
  {
    title: "Tam / Yarım Tekrar Motoru",
    desc: "Şınav, mekik ve plankta tekrar kalitesini, eklem açılarını ve doğru form süresini ayırır.",
    icon: Cpu,
  },
  {
    title: "Türkçe Ses ve PDF Rapor",
    desc: "Anlık sesli yönlendirme ve yalnızca ölçülen verilerden oluşan kurumsal PDF çıktısı.",
    icon: FileText,
  },
];

const PIPELINE_STEPS = [
  {
    step: "01",
    title: "Kamera Yakalama",
    desc: "Yan veya ön profilden standart RGB video akışı harici cihaz gerektirmeden alınır.",
    icon: Camera,
  },
  {
    step: "02",
    title: "33 Nokta & Açı Çıkarımı",
    desc: "MediaPipe iskelet koordinatları üzerinden dirsek, omuz, gövde, kalça ve diz açıları ölçülür.",
    icon: Activity,
  },
  {
    step: "03",
    title: "Hareket Motoru & Sesli Koçluk",
    desc: "Başlangıç-iniş-kalkış fazları takip edilir, hatalı formlar Türkçe sesli uyarıyla düzeltilir.",
    icon: Volume2,
  },
  {
    step: "04",
    title: "3B İskelet & PDF Arşivi",
    desc: "Eşzamanlı 3B iskelet izlenir, oturum geçmişe kaydedilir ve Türkçe PDF raporu indirilir.",
    icon: Box,
  },
];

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
    <div className="mx-auto max-w-7xl space-y-14 px-4 py-8 sm:px-6 lg:px-8">
      {/* 1. Kurumsal B2B Hero & Aktif Stüdyo Özeti */}
      <section className="bg-tech-grid relative overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm sm:p-10 dark:border-zinc-800 dark:bg-[#18181B]">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
          <div className="space-y-5 lg:col-span-7">
            <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-orange-200 bg-orange-50 px-3.5 py-1 text-xs font-semibold text-orange-700 dark:border-cyan-500/30 dark:bg-cyan-500/10 dark:text-cyan-300">
              <Building2 className="h-3.5 w-3.5 shrink-0" />
              <span>Kulüpler, Klinikler ve Performans Merkezleri İçin Biyomekanik AI</span>
            </div>

            <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl lg:text-[2.75rem] lg:leading-[1.12] dark:text-zinc-50">
              Standart kameradan{" "}
              <span className="text-orange-500 dark:text-cyan-400">
                kurumsal hareket zekası
              </span>{" "}
              ve ölçülebilir gelişim.
            </h1>

            <p className="max-w-2xl text-sm sm:text-base leading-relaxed text-slate-600 dark:text-zinc-400">
              MİZAN; giyilebilir sensör veya özel laboratuvar kamerası
              gerektirmeden 33 eklem noktasını gerçek zamanlı izler, 2B/3B
              iskelet modeli üzerinde eklem açılarını doğrular, Türkçe sesli
              koçluk sunar ve her seansı PDF rapora dönüştürür.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/demo"
                className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-orange-600 dark:bg-cyan-500 dark:text-zinc-950 dark:hover:bg-cyan-400"
              >
                <Building2 className="h-4 w-4" />
                <span>Kurumsal Demo Planla</span>
              </Link>

              <Link
                href="/analiz"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 shadow-2xs transition-colors hover:border-orange-300 hover:text-orange-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:border-cyan-500/60 dark:hover:text-cyan-300"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Canlı Stüdyoyu Dene</span>
              </Link>

              <Link
                href="/branslar"
                className="inline-flex items-center gap-1.5 px-2 py-2 text-xs font-semibold text-blue-700 hover:underline dark:text-amber-400"
              >
                <Compass className="h-4 w-4" />
                <span>6 Modülü İncele</span>
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-200/80 pt-4 text-[11px] font-medium text-slate-600 dark:border-zinc-800 dark:text-zinc-400">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                Tarayıcı İçi İşleme (Video Yüklenmez)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Box className="h-3.5 w-3.5 text-blue-700 dark:text-cyan-400" />
                Eşzamanlı 2B + 3B İskelet
              </span>
              <span className="inline-flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5 text-orange-500 dark:text-amber-400" />
                Türkçe PDF Rapor Çıktısı
              </span>
            </div>
          </div>

          {/* Sağ: Kurumsal Telemetri Önizleme ve Haftalık Hedef Halkaları */}
          <div className="space-y-4 rounded-2xl border border-slate-200/90 bg-slate-50/90 p-4 sm:p-5 lg:col-span-5 dark:border-zinc-800 dark:bg-[#121216]">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 pb-3 dark:border-zinc-800">
              <div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  <Target className="h-3.5 w-3.5 shrink-0 text-orange-500 dark:text-cyan-400" />
                  Aktif Çalışma Alanı • {profile.name}
                </span>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
                  Kayıtlı oturumlar ve haftalık hedefler
                </p>
              </div>
              <Link
                href="/profil"
                className="shrink-0 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:border-blue-300 dark:border-zinc-700 dark:bg-zinc-900 dark:text-amber-400"
              >
                Hedefleri Düzenle
              </Link>
            </div>

            <div className="grid grid-cols-3 items-stretch gap-2 sm:gap-2.5">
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

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-[11px] dark:border-zinc-800 dark:bg-[#18181B]">
              <span className="font-semibold text-slate-700 dark:text-zinc-200">
                Hazır Modül Kapsamı:
              </span>
              <span className="font-mono text-slate-600 dark:text-zinc-400">
                Şınav • Mekik • Plank • Basketbol • Tenis • Dart
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Kurumsal Mimari Avantajları */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {ADVANTAGE_CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.title}
              className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-[#18181B]"
            >
              <div className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-orange-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-cyan-400">
                <Icon className="h-4 w-4" />
              </div>
              <h2 className="mt-3 text-sm font-bold text-slate-900 dark:text-zinc-50">
                {card.title}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
                {card.desc}
              </p>
            </div>
          );
        })}
      </section>

      {/* 3. Teknik Çalışma Hattı */}
      <section id="teknoloji" className="scroll-mt-24 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-cyan-400">
              Biyomekanik İşlem Hattı
            </span>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-zinc-50">
              Kameradan kurumsal rapora 4 aşamalı doğrulama
            </h2>
          </div>
          <Link
            href="/gizlilik"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline dark:text-cyan-400"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>KVKK ve cihaz içi güvenlik mimarisi</span>
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {PIPELINE_STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="relative flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-[#18181B]"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-orange-600 dark:text-cyan-400">
                      ADIM {item.step}
                    </span>
                    <Icon className="h-4 w-4 text-slate-400 dark:text-zinc-500" />
                  </div>
                  <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-zinc-50">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
                    {item.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. Sektörel B2B Çözümler */}
      <B2BSolutionsSection />

      {/* 5. Hızlı Branş Başlatıcılar (Mevcut 6 Modül) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-zinc-50">
              Desteklenen Hareket ve Branş Modülleri
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400">
              Doğrudan seçtiğiniz hareketin kalibre edilmiş açı profiliyle analiz stüdyosunu açın.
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

      {/* 6. Son Antrenman Özeti & Haftalık Program Geçişi */}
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
              Tüm Geçmiş ve PDF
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
              Yapılandırılmış Antrenman Akışı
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

      {/* 7. Kurumsal Paketler */}
      <PricingSection />

      {/* 8. Sıkça Sorulan Sorular */}
      <FaqSection />

      {/* 9. Kapanış Kurumsal Demo CTA */}
      <section className="rounded-3xl border border-orange-200/90 bg-gradient-to-br from-orange-50 via-white to-blue-50/70 p-6 shadow-xs sm:p-10 dark:border-cyan-500/30 dark:from-[#121820] dark:via-[#18181B] dark:to-[#121216]">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-orange-600 dark:text-cyan-400">
              Pilot Kurulum & Kurumsal Demo
            </p>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-zinc-50">
              Kulübünüzde veya kliniğinizde MİZAN&apos;ı test etmeye hazır mısınız?
            </h2>
            <p className="text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
              Kurumunuzun branşlarına ve sporcu/danışan ölçeğine göre canlı ürün
              tanıtımı ve pilot değerlendirme planlayalım.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              href="/demo"
              className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-orange-600 dark:bg-cyan-500 dark:text-zinc-950 dark:hover:bg-cyan-400"
            >
              <Building2 className="h-4 w-4" />
              <span>Demo Talebi Oluştur</span>
            </Link>
            <Link
              href="/analiz"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 transition-colors hover:border-blue-300 hover:text-blue-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:border-cyan-500/50 dark:hover:text-cyan-300"
            >
              <span>Canlı Stüdyoyu Aç</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
