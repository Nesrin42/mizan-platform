"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  FlaskConical,
  HeartPulse,
  Shield,
  Users,
} from "lucide-react";

interface SolutionItem {
  id: string;
  label: string;
  badge: string;
  headline: string;
  description: string;
  workflowTitle: string;
  bullets: string[];
  recommendedModules: { id: string; label: string }[];
  icon: typeof Users;
}

const SOLUTIONS: SolutionItem[] = [
  {
    id: "clubs",
    label: "Spor Kulüpleri & Akademiler",
    badge: "Altyapı ve A Takım Performansı",
    headline: "Saha kenarında ek sensör olmadan teknik form ve temel kuvvet taraması.",
    description:
      "Antrenörler standart bir dizüstü veya tablet kamerasıyla şınav, mekik, plank ve branşa özel atış/servis mekaniklerini anında ölçerek sporcu gelişimini standartlaştırır.",
    workflowTitle: "Kulüp İçi Uygulama Akışı",
    bullets: [
      "Basketbol serbest atış ve tenis servisinde tekrarlanabilir dirsek, omuz ve diz açısı ölçümü",
      "Şınav ve mekikte tam tekrar ile yarım tekrarların otomatik ayrıştırılması",
      "Seans sonunda antrenör ve sporcu paylaşımı için anında Türkçe PDF rapor çıktısı",
    ],
    recommendedModules: [
      { id: "basketball_ft", label: "Basketbol Serbest Atış" },
      { id: "tennis_serve", label: "Tenis Servis" },
      { id: "pushup", label: "Şınav" },
    ],
    icon: Shield,
  },
  {
    id: "clinics",
    label: "Fizyoterapi & Rehabilitasyon",
    badge: "Klinik Egzersiz ve Form Takibi",
    headline: "Egzersiz formunu, omurga hizasını ve doğru duruş süresini nesnel veriye dönüştürün.",
    description:
      "Rehabilitasyon ve koruyucu egzersiz süreçlerinde eklem açılarının hedeflenen aralıkta kalıp kalmadığını 2B/3B iskelet üzerinde eşzamanlı izleyin.",
    workflowTitle: "Klinik Değerlendirme Akışı",
    bullets: [
      "Plank modülünde omuz-kalça-ayak bileği hizasına göre yalnızca doğru form süresini sayma",
      "Türkçe sesli geri bildirim ile danışanın ekrana bakmadan postürünü düzeltebilmesi",
      "Kamera akışının cihaz dışına aktarılmadığı KVKK dostu tarayıcı içi analiz",
    ],
    recommendedModules: [
      { id: "plank", label: "Statik Duruş (Plank)" },
      { id: "situp", label: "Mekik" },
      { id: "pushup", label: "Şınav" },
    ],
    icon: HeartPulse,
  },
  {
    id: "studios",
    label: "Performans Stüdyoları",
    badge: "Üye Ölçüm İstasyonları",
    headline: "Üyelerinize ilk değerlendirmeden itibaren görsel 3B iskelet ve PDF ilerleme raporu sunun.",
    description:
      "Özel antrenman stüdyoları ve fitness kulüpleri, mevcut çalışma alanlarına pahalı donanım yatırımı yapmadan yüksek katma değerli biyomekanik tarama istasyonu kurar.",
    workflowTitle: "Stüdyo Deneyimi",
    bullets: [
      "Canlı kamera yanında eşzamanlı çalışan etkileşimli 3B iskelet görselleştirmesi",
      "Doğru/hatalı tekrar sayıları ve tespit edilen form hatalarının otomatik kaydı",
      "Üyelere seans sonrası verilebilir profesyonel PDF değerlendirme belgesi",
    ],
    recommendedModules: [
      { id: "pushup", label: "Şınav" },
      { id: "plank", label: "Statik Duruş (Plank)" },
      { id: "dart_throw", label: "Dart Atışı" },
    ],
    icon: Building2,
  },
  {
    id: "labs",
    label: "Üniversite & Spor Bilimleri",
    badge: "Eğitim ve Biyomekanik Laboratuvarı",
    headline: "Taşınabilir, tarayıcı tabanlı kinematik açı gözlemi ve öğrenci uygulama ortamı.",
    description:
      "Öğretim üyeleri ve araştırmacılar; laboratuvar dışı ortamlarda dahi eklem açısı aralıklarını, faz geçişlerini ve oturum özetlerini hızlıca inceleyebilir.",
    workflowTitle: "Akademik Kullanım",
    bullets: [
      "33 nokta MediaPipe iskelet koordinatlarından türetilen anlık açı göstergeleri",
      "Min, ortalama ve maksimum eklem açısı özetlerinin oturum geçmişinde saklanması",
      "Farklı branşların açı eşiklerini incelemek için etkileşimli Branş Kütüphanesi",
    ],
    recommendedModules: [
      { id: "tennis_serve", label: "Tenis Servis" },
      { id: "basketball_ft", label: "Basketbol Serbest Atış" },
      { id: "dart_throw", label: "Dart Atışı" },
    ],
    icon: FlaskConical,
  },
];

export function B2BSolutionsSection() {
  const [activeId, setActiveId] = useState<string>(SOLUTIONS[0].id);
  const current = SOLUTIONS.find((item) => item.id === activeId) ?? SOLUTIONS[0];
  const ActiveIcon = current.icon;

  return (
    <section id="cozumler" className="scroll-mt-24 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-blue-700 dark:border-cyan-500/30 dark:bg-cyan-500/10 dark:text-cyan-300">
            <Users className="h-3.5 w-3.5" />
            Kurumsal Kullanım Senaryoları
          </span>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-zinc-50">
            Her kurum tipi için standartlaştırılmış analiz akışı
          </h2>
        </div>

        <Link
          href="/demo"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-600 hover:underline dark:text-cyan-400"
        >
          <span>Kurumunuz için pilot görüşme planlayın</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Sekme Butonları */}
      <div
        role="tablist"
        aria-label="Sektörel B2B Çözümler"
        className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4"
      >
        {SOLUTIONS.map((item) => {
          const Icon = item.icon;
          const isActive = item.id === current.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveId(item.id)}
              className={`flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-left text-xs font-semibold transition-all ${
                isActive
                  ? "border-orange-400 bg-orange-50/90 text-orange-700 shadow-xs dark:border-cyan-500/60 dark:bg-cyan-500/10 dark:text-cyan-300"
                  : "border-slate-200/90 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-zinc-800 dark:bg-[#18181B] dark:text-zinc-300 dark:hover:border-zinc-700"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Aktif Sekme Detay Paneli */}
      <div className="grid grid-cols-1 gap-6 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs lg:grid-cols-12 lg:p-8 dark:border-zinc-800 dark:bg-[#18181B]">
        <div className="space-y-4 lg:col-span-7">
          <div className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:bg-zinc-900 dark:text-zinc-300">
            <ActiveIcon className="h-3.5 w-3.5 text-orange-500 dark:text-cyan-400" />
            <span>{current.badge}</span>
          </div>

          <h3 className="text-xl font-bold leading-snug text-slate-900 sm:text-2xl dark:text-zinc-50">
            {current.headline}
          </h3>

          <p className="text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
            {current.description}
          </p>

          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <Link
              href={`/demo?sektor=${current.id}`}
              className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-orange-600 dark:bg-cyan-500 dark:text-zinc-950 dark:hover:bg-cyan-400"
            >
              <span>Bu Çözüm İçin Demo İste</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/branslar"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-cyan-500/50 dark:hover:text-cyan-300"
            >
              <span>Açı Rehberlerini İncele</span>
            </Link>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-5 lg:col-span-5 dark:border-zinc-800 dark:bg-[#121216]">
          <div className="space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              {current.workflowTitle}
            </p>
            <ul className="space-y-2.5">
              {current.bullets.map((bullet) => (
                <li
                  key={bullet}
                  className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-700 dark:text-zinc-300"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>{bullet}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="border-t border-slate-200/80 pt-3.5 dark:border-zinc-800">
            <p className="mb-2 text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
              Öne Çıkan Hazır Modüller
            </p>
            <div className="flex flex-wrap gap-1.5">
              {current.recommendedModules.map((mod) => (
                <Link
                  key={mod.id}
                  href={`/analiz?brans=${mod.id}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-orange-300 hover:text-orange-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-cyan-500/50 dark:hover:text-cyan-300"
                >
                  <span>{mod.label}</span>
                  <ArrowRight className="h-3 w-3" />
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
