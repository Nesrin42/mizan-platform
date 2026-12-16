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
    audience: "Bireysel performans koçları ve tek istasyonlu stüdyolar",
    monthlyLabel: "Teklif Usulü • Aylık",
    annualLabel: "Teklif Usulü • Yıllık",
    summary:
      "Tek çalışma istasyonunda canlı kamera ve yerel video analizi, 2B/3B iskelet izleme ve Türkçe PDF rapor üretimi.",
    features: [
      "Aktif 6 modül: Şınav, Mekik, Plank, Basketbol, Tenis, Dart",
      "Canlı kamera veya yerel MP4/WebM/MOV video dosyası analizi",
      "Eşzamanlı 2B eklem açısı çizimi ve 3B iskelet görüntüleyici",
      "Türkçe sesli geri bildirim ve tam/eksik tekrar ayrımı",
      "Seans geçmişi filtreleme ve tek tıkla Türkçe PDF raporu",
      "Görüntülerin sunucuya gönderilmediği cihaz içi (edge) işleme",
    ],
    ctaText: "Teklif Al (Stüdyo)",
  },
  {
    id: "club",
    name: "Kulüp & Klinik",
    audience: "Spor kulüpleri, akademiler ve fizyoterapi klinikleri",
    badge: "Kurumsal Paket",
    monthlyLabel: "Teklif Usulü • Aylık",
    annualLabel: "Teklif Usulü • Yıllık",
    summary:
      "Çoklu antrenör veya klinisyen ekibiyle sporcu kadrosu yönetimi, branş programlama ve kurumsal oturum arşivi.",
    highlighted: true,
    features: [
      "Stüdyo & Uzman paketindeki tüm analiz ve raporlama özellikleri",
      "Çoklu kullanıcı ve rol tabanlı (Yönetici, Antrenör, Sporcu) erişim",
      "Sporcu kadrosu, takım atamaları ve haftalık program takibi",
      "PDF rapor başlığında kurum adı / özel unvan tanımlama",
      "Gelişim grafikleri, iki oturum karşılaştırma ve CSV/JSON dışa aktarım",
    ],
    ctaText: "Kurumsal Demo ve Teklif Al",
  },
  {
    id: "enterprise",
    name: "Kurumsal & Çok Şubeli",
    audience: "Federasyonlar, zincir merkezler ve üniversite birimleri",
    monthlyLabel: "Özel Teklif • Kuruma Özel",
    annualLabel: "Özel Teklif • Yıllık Sözleşme",
    summary:
      "Yüksek sporcu ölçeğine uygun çalışma alanı kurgusu; özel entegrasyon ve kurumsal güvenlik beklentileri için pilot planlama.",
    features: [
      "Kulüp & Klinik paketindeki tüm mevcut özellikler",
      "PostgreSQL destekli çok kiracılı (multi-tenant) kurum izolasyonu",
      "Özel logo yükleme ve tam marka özelleştirmesi (talep üzerine planlanır)",
      "Harici LMS / kulüp yazılımı API entegrasyonu (talep üzerine geliştirilir)",
      "Kuruma özel SLA ve güvenlik inceleme süreci (görüşme ile belirlenir)",
    ],
    ctaText: "Kurumsal Görüşme Planla",
  },
];

export function PricingSection() {
  const [billing, setBilling] = useState<BillingCycle>("annual");

  return (
    <section id="paketler" className="scroll-mt-24 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
            <Layers className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
            Kurumsal Paketler
          </span>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-zinc-50">
            Kurum ölçeğine göre teklif usulü lisans yapısı
          </h2>
          <p className="max-w-2xl text-xs sm:text-sm text-slate-600 dark:text-zinc-400">
            Sabit bir paket fiyatı yerine aktif sporcu, antrenör ve tesis
            ihtiyacına göre teklif hazırlanır. Ek sensör donanımı gerekmez.
          </p>
        </div>

        {/* Dönem Seçici */}
        <div
          role="group"
          aria-label="Lisans dönemi"
          className="inline-flex items-center rounded-md border border-slate-200 bg-white p-1 dark:border-zinc-800 dark:bg-[#18181B]"
        >
          <button
            type="button"
            onClick={() => setBilling("monthly")}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              billing === "monthly"
                ? "bg-blue-700 text-white dark:bg-blue-600"
                : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            }`}
          >
            Aylık Plan
          </button>
          <button
            type="button"
            onClick={() => setBilling("annual")}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              billing === "annual"
                ? "bg-blue-700 text-white dark:bg-blue-600"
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
            className={`flex flex-col justify-between rounded-lg border p-6 transition-colors ${
              tier.highlighted
                ? "border-blue-600 bg-white dark:border-blue-500 dark:bg-[#18181B]"
                : "border-slate-200 bg-white dark:border-zinc-800 dark:bg-[#18181B]"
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
                  <span className="shrink-0 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-blue-800 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                    {tier.badge}
                  </span>
                )}
              </div>

              <div className="rounded-md border border-slate-200 bg-slate-50 px-4 py-3 dark:border-zinc-800 dark:bg-[#121216]">
                <p className="font-mono text-sm font-bold text-slate-900 dark:text-zinc-100">
                  {billing === "annual" ? tier.annualLabel : tier.monthlyLabel}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
                  Fiyatlandırma kurum kapsamına göre teklif ile belirlenir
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
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-blue-700 dark:text-blue-400" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-6 pt-2">
              <Link
                href={`/demo?plan=${tier.id}&donem=${billing}`}
                className={`flex w-full items-center justify-center gap-2 rounded-md px-4 py-2.5 text-xs font-semibold transition-colors ${
                  tier.highlighted
                    ? "bg-blue-700 text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                    : "border border-slate-200 bg-slate-50 text-slate-800 hover:border-blue-600 hover:text-blue-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:border-blue-500 dark:hover:text-blue-400"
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
