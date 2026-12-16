import type { Metadata } from "next";
import { Suspense } from "react";
import { DemoClient } from "@/components/DemoClient";

export const metadata: Metadata = {
  title: "Kurumsal Demo ve Pilot Kurulum Talebi",
  description:
    "Spor kulübünüz, fizyoterapi kliniğiniz veya performans merkeziniz için canlı MİZAN biyomekanik analiz demosu ve pilot kurulum planlayın.",
  alternates: {
    canonical: "/demo",
  },
  openGraph: {
    title: "Kurumsal Demo ve Pilot Kurulum Talebi | MİZAN",
    description:
      "Kurumunuzun branşlarına ve sporcu ölçeğine göre canlı ürün tanıtımı talep edin.",
    url: "/demo",
    type: "website",
    locale: "tr_TR",
  },
};

export default function DemoPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-slate-500 dark:text-zinc-400">
          Demo talep formu yükleniyor...
        </div>
      }
    >
      <DemoClient />
    </Suspense>
  );
}
