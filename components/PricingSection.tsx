"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Check, Layers } from "lucide-react";

type BillingCycle = "monthly" | "annual";

interface PlanTier {
  id: "studio" | "club" | "enterprise";
  name: string;
  audience: string;
  badge?: string;
  monthlyLabel: string;
  annualLabel: string;
  summary: string;
  highlighted?: boolean;
  features: string[];
  ctaText: string;
}

const PLAN_TIERS: PlanTier[] = [
  {
    id: "studio",
    name: "Stüdyo & Uzman",
    audience: "Bireysel performans koçları ve küçük stüdyolar",
    monthlyLabel: "Tek İstasyon",
    annualLabel: "Yıllık Plan • 2 Ay Avantaj",
    summary:
      "Tek noktadan canlı 2B/3B hareket analizi, sesli geri bildirim ve anında PDF seans raporu üretimi.",
    features: [
      "Tüm 6 kuvvet ve branş analiz modülü",
      "Canlı 2B iskelet + etkileşimli 3B iskelet görüntüleyici",
      "Türkçe sesli koçluk ve tekrar kalitesi ayrımı",
      "Seans geçmişi filtreleme ve tek tıkla PDF raporu",
      "Cihaz içi KVKK uyumlu kamera işleme",
    ],
    ctaText: "Stüdyo Paketi İçin Teklif Al",
  },
  {
    id: "club",
    name: "Kulüp & Klinik Pro",
    audience: "Spor kulüpleri, akademiler ve fizyoterapi klinikleri",
    badge: "En Çok Tercih Edilen",
    monthlyLabel: "Çoklu Antrenör",
    annualLabel: "Yıllık Plan • Kurum İndirimi",
    summary:
      "Çoklu antrenör veya klinisyen ekibiyle standart değerlendirme, takım ölçeğinde raporlama ve pilot destek.",
    highlighted: true,
    features: [
      "Stüdyo & Uzman paketindeki tüm analiz özellikleri",
      "Çoklu antrenör / fizyoterapist çalışma alanı planlaması",
      "Sporcu ve branş bazlı gelişim & program kurgusu",
      "Kuruma özel başlangıç eğitimi ve kalibrasyon desteği",
      "Öncelikli teknik destek ve sürüm güncellemeleri",
    ],
    ctaText: "Kulüp / Klinik Demosu Planla",
  },
  {
    id: "enterprise",
    name: "Kurumsal & Çok Şubeli",
    audience: "Federasyonlar, zincir merkezler ve üniversite laboratuvarları",
    monthlyLabel: "Özel Ölçeklendirme",
    annualLabel: "Özel Yıllık Sözleşme",
    summary:
      "Çoklu şube/takım mimarisi, white-label kurumsal PDF rapor şablonu ve özel entegrasyon yol haritası.",
    features: [
      "Kulüp & Klinik Pro paketindeki tüm özellikler",
      "Kurum logosu ve unvanıyla white-label PDF çıktı desteği",
      "Çoklu tesis / şube yönetimi ve rol tabanlı erişim kurgusu",
      "Mevcut kulüp yazılımı veya LMS entegrasyon danışmanlığı",
      "Özel güvenlik incelemesi ve SLA seçenekleri",
    ],
    ctaText: "Kurumsal Ekip ile Görüş",
  },
];

export function PricingSection() {
  const [billing, setBilling] = useState<BillingCycle>("annual");

  return (
    <section id="paketler" className="scroll-mt-24 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-orange-700 dark:border-cyan-500/30 dark:bg-cyan-500/10 dark:text-cyan-300">
            <Layers className="h-3.5 w-3.5" />
            Kurumsal Paketler
          </span>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-zinc-50">
            Kurum ölçeğinize göre uyarlanan lisans yapısı
          </h2>
          <p className="max-w-2xl text-xs sm:text-sm text-slate-600 dark:text-zinc-400">
            Ek sensör veya özel kamera donanımı yatırımı gerektirmeden,
            aktif sporcu ve şube sayınıza göre ölçeklenen pilot ve yıllık kurumsal planlar.
          </p>
        </div>

        {/* Dönem Seçici */}
        <div
          role="group"
          aria-label="Lisans dönemi"
          className="inline-flex items-center rounded-full border border-slate-200 bg-white p-1 shadow-2xs dark:border-zinc-800 dark:bg-[#18181B]"
        >
          <button
            type="button"
            onClick={() => setBilling("monthly")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              billing === "monthly"
                ? "bg-slate-900 text-white dark:bg-cyan-500 dark:text-zinc-950"
                : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            }`}
          >
            Aylık Plan
          </button>
          <button
            type="button"
            onClick={() => setBilling("annual")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              billing === "annual"
                ? "bg-slate-900 text-white dark:bg-cyan-500 dark:text-zinc-950"
                : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            }`}
          >
            Yıllık Sözleşme
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {PLAN_TIERS.map((tier) => (
          <article
            key={tier.id}
            className={`flex flex-col justify-between rounded-3xl border p-6 transition-all ${
              tier.highlighted
                ? "border-orange-400 bg-white shadow-md ring-1 ring-orange-200/80 dark:border-cyan-500/70 dark:bg-[#18181B] dark:ring-cyan-500/20"
                : "border-slate-200/90 bg-white shadow-xs dark:border-zinc-800 dark:bg-[#18181B]"
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-zinc-50">
                    {tier.name}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
                    {tier.audience}
                  </p>
                </div>
                {tier.badge && (
                  <span className="shrink-0 rounded-full bg-orange-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-orange-700 dark:bg-cyan-500/15 dark:text-cyan-300">
                    {tier.badge}
                  </span>
                )}
              </div>

              <div className="rounded-2xl border border-slate-100 bg-slate-50/90 px-4 py-3 dark:border-zinc-800 dark:bg-[#121216]">
                <p className="font-mono text-sm font-bold text-slate-900 dark:text-zinc-100">
                  {billing === "annual" ? tier.annualLabel : tier.monthlyLabel}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
                  Kurum ihtiyaç analizine göre şeffaf tekliflendirme
                </p>
              </div>

              <p className="text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
                {tier.summary}
              </p>

              <ul className="space-y-2.5 border-t border-slate-100 pt-4 dark:border-zinc-800">
                {tier.features.map((feat) => (
                  <li
                    key={feat}
                    className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-zinc-300"
                  >
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-orange-500 dark:text-cyan-400" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-6 pt-2">
              <Link
                href={`/demo?plan=${tier.id}&donem=${billing}`}
                className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-semibold transition-colors ${
                  tier.highlighted
                    ? "bg-orange-500 text-white shadow-xs hover:bg-orange-600 dark:bg-cyan-500 dark:text-zinc-950 dark:hover:bg-cyan-400"
                    : "border border-slate-200 bg-slate-50 text-slate-800 hover:border-orange-300 hover:text-orange-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:border-cyan-500/60 dark:hover:text-cyan-300"
                }`}
              >
                <span>{tier.ctaText}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
