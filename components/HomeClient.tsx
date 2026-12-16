"use client";

import Link from "next/link";
import { useMemo } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Box,
  Building2,
  CalendarDays,
  Camera,
  ChevronRight,
  CircleDot,
  Clock,
  Compass,
  Cpu,
  Crosshair,
  Dumbbell,
  FileText,
  Gauge,
  Info,
  Play,
  ShieldCheck,
  Target,
  Timer,
  TrendingUp,
  Upload,
  Volume2,
} from "lucide-react";
import { B2BSolutionsSection } from "@/components/B2BSolutionsSection";
import { ExerciseIllustration } from "@/components/ExerciseIllustration";
import { FaqSection } from "@/components/FaqSection";
import { PricingSection } from "@/components/PricingSection";
import { useMizanData } from "@/hooks/useMizanData";
import { useWorkspaceAuth } from "@/hooks/useWorkspaceAuth";
import { EXERCISE_LIST } from "@/lib/exercises";
import { INITIAL_SESSIONS } from "@/lib/storage";
import type { ExerciseId } from "@/lib/types";

const DEMO_SEED_IDS = new Set(INITIAL_SESSIONS.map((s) => s.id));

const DEMO_SAMPLE_SESSION = {
  exerciseLabel: "Şınav (Örnek Oturum)",
  totalReps: 16,
  correctReps: 13,
  incorrectReps: 3,
  formScore: 81,
  avgAngleLabel: "88° (Dirsek)",
  durationSeconds: 185,
  errorBreakdown: [
    { label: "Yarım iniş (95° dip eşiğine ulaşılmadı)", count: 2 },
    { label: "Gövde hizası düşüşü (<158°)", count: 1 },
  ],
};

function formatDurationTr(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m === 0 ? `${s} sn` : `${m} dk ${s.toString().padStart(2, "0")} sn`;
}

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
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="flex h-full flex-col items-center justify-between rounded-lg border border-slate-200 bg-white p-3 text-center dark:border-zinc-800 dark:bg-[#121216]">
      <div className="relative flex h-16 w-16 items-center justify-center sm:h-[72px] sm:w-[72px]">
        <svg
          className="h-16 w-16 -rotate-90 sm:h-[72px] sm:w-[72px]"
          viewBox="0 0 84 84"
        >
          <circle
            cx="42"
            cy="42"
            r={radius}
            fill="none"
            strokeWidth="6"
            className="stroke-slate-100 dark:stroke-zinc-800"
          />
          <circle
            cx="42"
            cy="42"
            r={radius}
            fill="none"
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className={
              tone === "primary"
                ? "stroke-blue-700 transition-all duration-500 dark:stroke-blue-500"
                : "stroke-slate-700 transition-all duration-500 dark:stroke-zinc-400"
            }
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono text-xs font-bold tabular-nums text-slate-900 sm:text-sm dark:text-zinc-50">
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

const CORE_FEATURES = [
  {
    title: "Sensör Gerektirmeyen Kamera Tabanlı Analiz",
    desc: "Ek giyilebilir sensör veya özel laboratuvar kamerası olmadan standart web kamerası ve yerel video dosyaları üzerinden çalışır.",
    icon: Camera,
  },
  {
    title: "33 Eklem Noktası ile Hareket Takibi",
    desc: "MediaPipe Pose Landmarker ile omuz, dirsek, bilek, kalça, diz ve ayak bileği koordinatlarını gerçek zamanlı takip eder.",
    icon: Activity,
  },
  {
    title: "2D/3D İskelet Görselleştirme",
    desc: "Video akışı üzerinde 2B eklem açısı çizimiyle eşzamanlı olarak döndürülebilir 3B canlı iskelet modeli sunar.",
    icon: Box,
  },
  {
    title: "Türkçe Sesli Geri Bildirim",
    desc: "Hareket sırasında tekrar onaylarını ve form düzeltme uyarılarını tarayıcı üzerinden Türkçe sesli koçlukla aktarır.",
    icon: Volume2,
  },
  {
    title: "Tekrar ve Form Süresi Ölçümü",
    desc: "Şınav ve mekikte tam ve eksik tekrarları birbirinden ayırır; plank modülünde yalnızca doğru hizada kalınan süreyi sayar.",
    icon: Gauge,
  },
  {
    title: "PDF Performans Raporlama",
    desc: "Ölçülen tekrar sayılarını, doğru form süresini, eklem açısı istatistiklerini ve form hatalarını Türkçe PDF olarak indirir.",
    icon: FileText,
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    step: "01",
    title: "Kameranı aç veya video yükle.",
    desc: "Analiz stüdyosunda canlı kameranızı başlatın ya da cihazınızdaki MP4, WebM veya MOV antrenman videosunu seçin.",
    icon: Upload,
  },
  {
    step: "02",
    title: "Hareketini analiz et ve geri bildirim al.",
    desc: "Sistem 33 eklem noktasını ve açıları kare kare hesaplar; 2B/3B iskelet üzerinde izlerken Türkçe sesli geri bildirim verir.",
    icon: Cpu,
  },
  {
    step: "03",
    title: "Sonuçlarını incele ve raporunu oluştur.",
    desc: "Oturumu kaydedip Gelişim ekranında ilerleme grafiklerinizi inceleyin ve ölçülen verilerden oluşan PDF raporunu indirin.",
    icon: BarChart3,
  },
];

const MODULE_TECHNICAL_META: Record<
  ExerciseId,
  {
    shortTitle: string;
    focusBadge: string;
    accentPill: string;
    phaseAngles: string;
    jointLogic: string;
    icon: typeof Dumbbell;
  }
> = {
  pushup: {
    shortTitle: "Şınav",
    focusBadge: "Tam / Eksik Tekrar",
    accentPill:
      "border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300",
    phaseAngles: "Başlangıç ≥148° • Dip ≤95° • Gövde 158°–180°",
    jointLogic:
      "Omuz–Dirsek–Bilek açısı (≤95° tam iniş, 96°–127° eksik tekrar) ve Omuz–Kalça–Ayak Bileği düz hat hizası ölçülür.",
    icon: Dumbbell,
  },
  situp: {
    shortTitle: "Mekik",
    focusBadge: "Gövde-Kalça Açısı",
    accentPill:
      "border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300",
    phaseAngles: "Başlangıç ≥102° • Kalkış ≤72° • Diz 60°–130°",
    jointLogic:
      "Omuz–Kalça–Diz kapanış açısı (≤72° tam kalkış, 73°–91° eksik tekrar) ve Kalça–Diz–Ayak Bileği sabitliği ölçülür.",
    icon: Activity,
  },
  plank: {
    shortTitle: "Plank",
    focusBadge: "Doğru Form Süresi",
    accentPill:
      "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
    phaseAngles: "Geçerli Hiza 152°–180° • Dirsek 78°–105°",
    jointLogic:
      "Omuz–Kalça–Ayak Bileği doğrusal hizası (152°–180° aralığında süre artar; 350 ms sapmada duraklar) ve dirsek desteği ölçülür.",
    icon: Timer,
  },
  basketball_ft: {
    shortTitle: "Basketbol",
    focusBadge: "Serbest Atış Mekaniği",
    accentPill:
      "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300",
    phaseAngles: "Yükleme Dirsek 70°–105° / Diz 100°–135° • Bırakış >155°",
    jointLogic:
      "Hazırlıkta diz+dirsek yüklemesi sonrası dirsek >155°, diz >142° ve bileğin omuz/burun üstüne çıkışıyla atış sayılır.",
    icon: CircleDot,
  },
  tennis_serve: {
    shortTitle: "Tenis",
    focusBadge: "Servis & Uzanım",
    accentPill:
      "border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-800 dark:bg-violet-950/60 dark:text-violet-300",
    phaseAngles: "Temas Tepesi >160° • Takip İnişi <145°",
    jointLogic:
      "El bileği burun üstündeyken dirsek >160° temas uzanımı ve ardından bilek omuz altına inerken <145° takip fazı izlenir.",
    icon: Target,
  },
  dart_throw: {
    shortTitle: "Dart",
    focusBadge: "Omuz Sabitliği",
    accentPill:
      "border-slate-300 bg-slate-100 text-slate-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200",
    phaseAngles: "Kurulum 65°–95° • Bırakış >145° • Omuz Δy <0.045",
    jointLogic:
      "Omuz–Dirsek–Bilek kurulumundan >145° öne açılımı ile dikey omuz stabilitesi ve Omuz–Kalça–Ayak Bileği dengesi izlenir.",
    icon: Crosshair,
  },
};

export function HomeClient() {
  const { profile, sessions } = useMizanData();
  const { authenticated } = useWorkspaceAuth();

  const summary = useMemo(() => {
    const hasRealUserData = authenticated
      ? sessions.length > 0
      : sessions.some((s) => !DEMO_SEED_IDS.has(s.id));

    const sourceSessions = hasRealUserData
      ? authenticated
        ? sessions
        : sessions.filter((s) => !DEMO_SEED_IDS.has(s.id))
      : INITIAL_SESSIONS;

    const count = sourceSessions.length;
    const totalReps = sourceSessions.reduce((acc, s) => acc + s.reps, 0);
    const avgScore =
      count > 0
        ? Math.round(
            sourceSessions.reduce((acc, s) => acc + s.formScore, 0) / count
          )
        : 0;
    const latest =
      count > 0
        ? [...sourceSessions].sort(
            (a, b) =>
              new Date(b.dateIso).getTime() - new Date(a.dateIso).getTime()
          )[0]
        : null;

    const sessionPct = Math.round(
      (count / Math.max(1, profile.weeklySessionGoal)) * 100
    );
    const repsPct = Math.round(
      (totalReps / Math.max(1, profile.weeklyRepsGoal)) * 100
    );

    return {
      isDemo: !hasRealUserData,
      count,
      totalReps,
      avgScore,
      latest,
      sessionPct,
      repsPct,
    };
  }, [
    authenticated,
    profile.weeklyRepsGoal,
    profile.weeklySessionGoal,
    sessions,
  ]);

  return (
    <div className="mx-auto max-w-7xl space-y-12 px-4 py-8 sm:px-6 lg:px-8">
      {/* 1. HERO ALANI & PERFORMANS PANELİ */}
      <section className="rounded-lg border border-slate-200 bg-white p-6 sm:p-8 lg:p-10 dark:border-zinc-800 dark:bg-[#18181B]">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
          {/* Sol: Başlık, Açıklama, CTA Butonları */}
          <div className="space-y-5 lg:col-span-7">
            <div className="inline-flex flex-wrap items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
              <Activity className="h-3.5 w-3.5 shrink-0 text-blue-700 dark:text-blue-400" />
              <span>Spor Teknolojisi ve Biyomekanik Analiz Platformu</span>
            </div>

            <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl lg:text-[2.75rem] lg:leading-[1.12] dark:text-zinc-50">
              Hareketinizi Ölçün.{" "}
              <span className="text-blue-700 dark:text-blue-400">
                Performansınızı Geliştirin.
              </span>
            </h1>

            <p className="max-w-2xl text-sm sm:text-base leading-relaxed text-slate-600 dark:text-zinc-400">
              MİZAN; yapay zekâ destekli hareket analizi ve kamera tabanlı
              çalışma sistemiyle ek sensör gerektirmeden gerçek zamanlı
              biyomekanik ölçüm sunar. 33 eklem noktasını takip ederek eklem
              açılarını, tekrar kalitesini ve form süresini ölçer; Türkçe sesli
              geri bildirim ve PDF performans raporu üretir.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/analiz"
                className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Canlı Analize Başla</span>
              </Link>

              <a
                href="#ozellikler"
                className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:border-blue-600 hover:text-blue-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:border-blue-500 dark:hover:text-blue-400"
              >
                <Compass className="h-4 w-4" />
                <span>MİZAN&apos;ı Keşfet</span>
              </a>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-200 pt-4 text-[11px] font-medium text-slate-600 dark:border-zinc-800 dark:text-zinc-400">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                Tarayıcı İçi İşleme (Görüntü Sunucuya Yüklenmez)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Box className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
                Eşzamanlı 2B + 3B İskelet
              </span>
              <span className="inline-flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
                Ölçülen Veriye Dayalı PDF Rapor
              </span>
            </div>
          </div>

          {/* Sağ: Modern Performans Paneli (Gerçek Veri veya Açık DEMO Etiketi) */}
          <div className="space-y-4 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:p-5 lg:col-span-5 dark:border-zinc-800 dark:bg-[#121216]">
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-3 dark:border-zinc-800">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-zinc-200">
                    <Target className="h-3.5 w-3.5 shrink-0 text-blue-700 dark:text-blue-400" />
                    Performans Paneli
                  </span>
                  {summary.isDemo ? (
                    <span className="rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/50 dark:text-amber-300">
                      DEMO
                    </span>
                  ) : (
                    <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-blue-800 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300">
                      Kayıtlı Veri
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-zinc-400">
                  {summary.isDemo
                    ? "Örnek önizleme • Gerçek ölçüm henüz kaydedilmedi"
                    : `${profile.name} • Haftalık hedef takibi`}
                </p>
              </div>
              <Link
                href="/profil"
                className="shrink-0 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-blue-700 transition-colors hover:border-blue-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-blue-400"
              >
                Hedefler
              </Link>
            </div>

            <div className="grid grid-cols-3 items-stretch gap-2 sm:gap-2.5">
              <GoalRing
                label="Oturum"
                valueText={`${summary.count}/${profile.weeklySessionGoal}`}
                subText={
                  summary.isDemo
                    ? "DEMO örnek"
                    : `%${Math.min(100, summary.sessionPct)} tamamlandı`
                }
                percent={summary.sessionPct}
                tone="primary"
              />
              <GoalRing
                label="Tekrar"
                valueText={`${summary.totalReps}`}
                subText={
                  summary.isDemo
                    ? "DEMO örnek"
                    : `Hedef: ${profile.weeklyRepsGoal}`
                }
                percent={summary.repsPct}
                tone="secondary"
              />
              <GoalRing
                label="Form Puanı"
                valueText={summary.count > 0 ? `${summary.avgScore}` : "--"}
                subText={summary.isDemo ? "DEMO / 100" : "100 üzerinden"}
                percent={summary.avgScore}
                tone="primary"
              />
            </div>

            {summary.isDemo ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200">
                <span>
                  <strong>DEMO Notu:</strong> Gösterilen sayılar örnek veridir.
                  Canlı Analiz ile kendi ölçümlerinizi oluşturabilirsiniz.
                </span>
                <Link
                  href="/analiz"
                  className="font-semibold text-blue-700 hover:underline dark:text-blue-400"
                >
                  Analizi Aç →
                </Link>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-3.5 py-2.5 text-[11px] dark:border-zinc-800 dark:bg-[#18181B]">
                <span className="font-semibold text-slate-700 dark:text-zinc-200">
                  Son Ölçüm:{" "}
                  {summary.latest ? summary.latest.exerciseLabel : "--"}
                </span>
                <Link
                  href="/gelisim"
                  className="font-semibold text-blue-700 hover:underline dark:text-blue-400"
                >
                  Gelişim ve PDF →
                </Link>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 2. ÖZELLİKLER BÖLÜMÜ (6 Temel Yetenek) */}
      <section id="ozellikler" className="scroll-mt-24 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
              <Cpu className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
              Platform Özellikleri
            </span>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-zinc-50">
              Spor bilimleri ve biyomekanik ölçüm altyapısı
            </h2>
          </div>
          <Link
            href="/gizlilik"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>KVKK ve cihaz içi güvenlik mimarisi</span>
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {CORE_FEATURES.map((feat) => {
            const Icon = feat.icon;
            return (
              <article
                key={feat.title}
                className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-5 transition-colors hover:border-blue-600 dark:border-zinc-800 dark:bg-[#18181B] dark:hover:border-blue-500"
              >
                <div>
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-blue-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-blue-400">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-3.5 text-sm font-bold text-slate-900 sm:text-base dark:text-zinc-50">
                    {feat.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
                    {feat.desc}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 3. SPOR VE EGZERSİZ MODÜLLERİ (6 Ayrı Modül Kartı + Tutarlı Faz Eşikleri) */}
      <section id="moduller" className="scroll-mt-24 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
              <Dumbbell className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
              Spor ve Egzersiz Modülleri
            </span>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-zinc-50">
              Aktif analiz modülleri ve faz açıları
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400">
              Aşağıdaki eşikler analiz motorunun hareket aşamalarını ayırmak
              için kullandığı gerçek yazılım kalibrasyon aralıklarıdır.
            </p>
          </div>
          <Link
            href="/branslar"
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
          >
            <span>Tüm açı rehberlerini incele</span>
            <ChevronRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {EXERCISE_LIST.map((ex) => {
            const meta = MODULE_TECHNICAL_META[ex.id];
            const ModIcon = meta.icon;
            return (
              <Link
                key={ex.id}
                href={`/analiz?brans=${ex.id}`}
                className="group flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-5 transition-colors hover:border-blue-600 dark:border-zinc-800 dark:bg-[#18181B] dark:hover:border-blue-500"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-[11px] font-semibold ${meta.accentPill}`}
                    >
                      <ModIcon className="h-3 w-3" />
                      <span>{ex.category}</span>
                    </span>
                    <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                      {meta.focusBadge}
                    </span>
                  </div>

                  <div className="rounded-md border border-slate-100 bg-slate-50 p-2.5 dark:border-zinc-800 dark:bg-[#121216]">
                    <ExerciseIllustration
                      exerciseId={ex.id}
                      className="h-28 w-full"
                    />
                  </div>

                  <div>
                    <h3 className="text-base font-bold text-slate-900 group-hover:text-blue-700 dark:text-zinc-50 dark:group-hover:text-blue-400">
                      {meta.shortTitle}
                    </h3>
                    <p className="mt-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-[10.5px] font-semibold text-slate-700 dark:border-zinc-800 dark:bg-[#121216] dark:text-zinc-200">
                      {meta.phaseAngles}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
                      {meta.jointLogic}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs font-semibold text-blue-700 dark:border-zinc-800 dark:text-blue-400">
                  <span>Modülü Başlat</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </div>
              </Link>
            );
          })}
        </div>

        <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-600 dark:border-zinc-800 dark:bg-[#121216] dark:text-zinc-400">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-700 dark:text-blue-400" />
          <p>
            <strong className="font-semibold text-slate-900 dark:text-zinc-200">
              Ölçüm Mantığı:
            </strong>{" "}
            Her karede görünürlük puanı yüksek olan tarafın (sağ veya sol) 3
            komşu eklem noktası (A–B–C) üzerinden 2B düzlemde kosinüs bağıntısı
            ile tepe açısı hesaplanır. Gösterilen açı aralıkları yazılımın
            hareket algılama durum makinesindeki kalibrasyon değerleridir;
            bireysel anatomiye ve kamera açısına göre değişebileceğinden tıbbi
            tanı ölçütü olarak sunulmaz.
          </p>
        </div>
      </section>

      {/* 4. NASIL ÇALIŞIR BÖLÜMÜ (3 Aşama) */}
      <section id="nasil-calisir" className="scroll-mt-24 space-y-5">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
            <Clock className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
            Nasıl Çalışır?
          </span>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-zinc-50">
            Üç adımda ölçülebilir teknik analiz
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {HOW_IT_WORKS_STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#18181B]"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="rounded-md border border-blue-200 bg-blue-50 px-2.5 py-0.5 font-mono text-xs font-bold text-blue-800 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                      ADIM {item.step}
                    </span>
                    <Icon className="h-5 w-5 text-blue-700 dark:text-blue-400" />
                  </div>
                  <h3 className="mt-3.5 text-base font-bold text-slate-900 dark:text-zinc-50">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
                    {item.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. ÖRNEK SEANS ÖZETİ (DEMO) / SON GERÇEK OTURUM & HAFTALIK PLAN */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-7 dark:border-zinc-800 dark:bg-[#18181B]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5 dark:border-zinc-800">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-blue-700 dark:text-blue-400" />
              <h2 className="text-base font-bold text-slate-900 dark:text-zinc-50">
                {summary.isDemo ? "Örnek Seans Özeti" : "Son Antrenman Özeti"}
              </h2>
              {summary.isDemo ? (
                <span className="rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/50 dark:text-amber-300">
                  DEMO
                </span>
              ) : (
                <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-blue-800 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300">
                  Kayıtlı Veri
                </span>
              )}
            </div>
            <Link
              href="/gelisim"
              className="text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
            >
              Tüm Geçmiş ve PDF
            </Link>
          </div>

          {summary.isDemo ? (
            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-zinc-50">
                    {DEMO_SAMPLE_SESSION.exerciseLabel}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Gerçek ölçümünüz bulunmadığı için örnek DEMO seans raporu
                    gösterilmektedir.
                  </p>
                </div>
                <span className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 font-mono text-xs font-bold text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-300">
                  DEMO Önizleme
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-zinc-800 dark:bg-[#121216]">
                  <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Toplam Tekrar
                  </span>
                  <p className="mt-1 font-mono text-base font-bold text-slate-900 dark:text-zinc-100">
                    {DEMO_SAMPLE_SESSION.totalReps} adet
                  </p>
                </div>
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-zinc-800 dark:bg-[#121216]">
                  <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Doğru Tekrar
                  </span>
                  <p className="mt-1 font-mono text-base font-bold text-emerald-700 dark:text-emerald-400">
                    {DEMO_SAMPLE_SESSION.correctReps} adet
                  </p>
                </div>
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-zinc-800 dark:bg-[#121216]">
                  <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Eksik / Yanlış Tekrar
                  </span>
                  <p className="mt-1 font-mono text-base font-bold text-amber-700 dark:text-amber-400">
                    {DEMO_SAMPLE_SESSION.incorrectReps} adet
                  </p>
                </div>
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-zinc-800 dark:bg-[#121216]">
                  <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Form Başarı Oranı
                  </span>
                  <p className="mt-1 font-mono text-base font-bold text-blue-700 dark:text-blue-400">
                    %{DEMO_SAMPLE_SESSION.formScore} ({DEMO_SAMPLE_SESSION.formScore}
                    /100)
                  </p>
                </div>
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-zinc-800 dark:bg-[#121216]">
                  <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Ortalama Eklem Açısı
                  </span>
                  <p className="mt-1 font-mono text-base font-bold text-slate-900 dark:text-zinc-100">
                    {DEMO_SAMPLE_SESSION.avgAngleLabel}
                  </p>
                </div>
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-zinc-800 dark:bg-[#121216]">
                  <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Antrenman Süresi
                  </span>
                  <p className="mt-1 font-mono text-base font-bold text-slate-900 dark:text-zinc-100">
                    {formatDurationTr(DEMO_SAMPLE_SESSION.durationSeconds)}
                  </p>
                </div>
              </div>

              <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 dark:border-zinc-800 dark:bg-[#121216]">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-zinc-300">
                  Teknik Hata Dağılımı (DEMO)
                </p>
                <ul className="mt-2 space-y-1.5 text-xs text-slate-700 dark:text-zinc-300">
                  {DEMO_SAMPLE_SESSION.errorBreakdown.map((err) => (
                    <li
                      key={err.label}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                        <span>{err.label}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                        {err.count} kez
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : summary.latest ? (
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

                <span className="rounded-md border border-blue-200 bg-blue-50 px-3 py-1.5 font-mono text-sm font-bold text-blue-800 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300">
                  {summary.latest.formScore} / 100 Puan
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-zinc-800 dark:bg-[#121216]">
                  <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Toplam Tekrar
                  </span>
                  <p className="mt-1 font-mono text-base font-bold text-slate-900 dark:text-zinc-100">
                    {summary.latest.reps} adet
                  </p>
                </div>
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-zinc-800 dark:bg-[#121216]">
                  <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Doğru Tekrar
                  </span>
                  <p className="mt-1 font-mono text-base font-bold text-emerald-700 dark:text-emerald-400">
                    {typeof summary.latest.correctReps === "number"
                      ? `${summary.latest.correctReps} adet`
                      : "Ölçülmedi"}
                  </p>
                </div>
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-zinc-800 dark:bg-[#121216]">
                  <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Eksik / Yanlış Tekrar
                  </span>
                  <p className="mt-1 font-mono text-base font-bold text-amber-700 dark:text-amber-400">
                    {typeof summary.latest.incorrectReps === "number"
                      ? `${summary.latest.incorrectReps} adet`
                      : "Ölçülmedi"}
                  </p>
                </div>
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-zinc-800 dark:bg-[#121216]">
                  <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Form Başarı Oranı
                  </span>
                  <p className="mt-1 font-mono text-base font-bold text-blue-700 dark:text-blue-400">
                    %{summary.latest.formScore} ({summary.latest.formScore}/100)
                  </p>
                </div>
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-zinc-800 dark:bg-[#121216]">
                  <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Ortalama Eklem Açısı
                  </span>
                  <p className="mt-1 font-mono text-base font-bold text-slate-900 dark:text-zinc-100">
                    {summary.latest.avgPrimaryAngle !== null
                      ? `${summary.latest.avgPrimaryAngle}°`
                      : "Ölçülmedi"}
                  </p>
                </div>
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-zinc-800 dark:bg-[#121216]">
                  <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Antrenman Süresi
                  </span>
                  <p className="mt-1 font-mono text-base font-bold text-slate-900 dark:text-zinc-100">
                    {formatDurationTr(summary.latest.durationSeconds)}
                  </p>
                </div>
              </div>

              <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 dark:border-zinc-800 dark:bg-[#121216]">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-zinc-300">
                  Teknik Hata Dağılımı
                </p>
                {summary.latest.detectedErrors &&
                summary.latest.detectedErrors.length > 0 ? (
                  <ul className="mt-2 space-y-1 text-xs text-slate-700 dark:text-zinc-300">
                    {summary.latest.detectedErrors.map((err, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                        <span>{err}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1.5 text-xs text-slate-500 dark:text-zinc-400">
                    Bu oturumda sistem tarafından teknik hata kaydedilmedi.
                  </p>
                )}
              </div>
            </div>
          ) : (
            <p className="mt-6 text-sm text-slate-500 dark:text-zinc-400">
              Henüz kayıtlı oturum yok. Canlı Analiz Stüdyosu&apos;nda ilk
              kaydınızı oluşturabilirsiniz.
            </p>
          )}
        </div>

        <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-5 dark:border-zinc-800 dark:bg-[#18181B]">
          <div>
            <div className="flex items-center gap-2 text-blue-700 dark:text-blue-400">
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
            <div className="flex items-center justify-between rounded-md bg-slate-50 px-3.5 py-2.5 text-xs dark:bg-[#121216]">
              <span className="inline-flex items-center gap-2 text-slate-700 dark:text-zinc-300">
                <Clock className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
                Günlük ortalama çalışma süresi
              </span>
              <span className="font-mono font-semibold text-slate-900 dark:text-zinc-100">
                20 - 30 dk
              </span>
            </div>

            <Link
              href="/program"
              className="flex w-full items-center justify-center gap-2 rounded-md bg-blue-700 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <span>Haftalık Programı Aç</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* 6. Sektörel B2B Çözümler, Paketler ve SSS */}
      <B2BSolutionsSection />
      <PricingSection />
      <FaqSection />

      {/* 7. Kapanış Kurumsal Demo CTA */}
      <section className="rounded-lg border border-slate-200 bg-slate-50 p-6 sm:p-8 dark:border-zinc-800 dark:bg-[#121216]">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
              Pilot Kurulum & Kurumsal Demo
            </p>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-zinc-50">
              Kulübünüzde veya kliniğinizde MİZAN&apos;ı test etmeye hazır mısınız?
            </h2>
            <p className="text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
              Kurumunuzun branşlarına ve sporcu ölçeğine göre canlı ürün
              tanıtımı ve pilot değerlendirme planlayalım.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              href="/demo"
              className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <Building2 className="h-4 w-4" />
              <span>Demo Talebi Oluştur</span>
            </Link>
            <Link
              href="/analiz"
              className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:border-blue-600 hover:text-blue-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:border-blue-500 dark:hover:text-blue-400"
            >
              <span>Canlı Analize Başla</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
