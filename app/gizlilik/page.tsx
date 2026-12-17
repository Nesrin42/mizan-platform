import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  CameraOff,
  FileCheck2,
  HardDrive,
  Lock,
  ShieldCheck,
} from "lucide-react";

export const metadata: Metadata = {
  title: "KVKK ve Cihaz İçi Veri Güvenliği İlkeleri",
  description:
    "MİZAN kamera görüntülerinin tarayıcı belleğinde cihaz içi (edge) işlenmesi, sunucuya video yüklenmemesi ve KVKK veri güvenliği mimarisi.",
  alternates: {
    canonical: "/gizlilik",
  },
  openGraph: {
    title: "KVKK ve Cihaz İçi Veri Güvenliği İlkeleri | MİZAN",
    description:
      "Kamera akışı tarayıcı dışına çıkmadan biyomekanik analiz ve istemci tarafı PDF raporlama.",
    url: "/gizlilik",
    type: "website",
    locale: "tr_TR",
  },
};

const PRIVACY_PILLARS = [
  {
    title: "1. Cihaz İçi (Edge) Kamera ve Video İşleme",
    desc: "Canlı kamera görüntünüz veya seçtiğiniz yerel video dosyaları yalnızca tarayıcınızın yerel belleğinde MediaPipe ile işlenir. Ham video akışı veya görüntü kareleri hiçbir sunucuya yüklenmez.",
    icon: CameraOff,
  },
  {
    title: "2. Bireysel ve Kurumsal Veri Saklama Ayrımı",
    desc: "Bireysel modda antrenman özetleriniz (tarih, tekrar, doğru form süresi, eklem açıları ve tespit edilen hatalar) yalnızca tarayıcınızın yerel depolama alanında (localStorage) saklanır. Kurumsal çalışma alanında oturum özetleri kimlik doğrulamalı ve kiracıya (organizationId) izole edilmiş PostgreSQL veritabanında tutulur; kurumlar birbirinin verisine erişemez.",
    icon: HardDrive,
  },
  {
    title: "3. İstemci Tarafında PDF Raporlama ve Silme Hakkı",
    desc: "Antrenman geçmişi ve gelişim ekranından indirilen/yazdırılan PDF belgeleri doğrudan tarayıcınızda üretilir. Kullanıcılar kayıtlarını diledikleri an tek tek silebilir veya yerel geçmişi tamamen temizleyebilir.",
    icon: FileCheck2,
  },
  {
    title: "4. İzinsiz Paylaşım Yok & Uydurulmamış Ölçüm",
    desc: "Oturum özetleriniz üçüncü taraflarla paylaşılmaz. Sistem yalnızca gerçekte ölçtüğü eklem açılarını, süreleri ve hataları kaydeder; ölçülmeyen alanlar raporlarda 'Ölçülmedi' olarak belirtilir.",
    icon: Lock,
  },
];

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <div className="space-y-3 border-b border-slate-200/90 pb-6 dark:border-zinc-800">
        <div className="inline-flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>KVKK ve Kurumsal Veri Güvenliği</span>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-zinc-50">
          MİZAN Gizlilik ve Cihaz İçi İşleme İlkeleri
        </h1>
        <p className="max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
          Spor kulüpleri, akademiler ve fizyoterapi klinikleri için biyometrik
          ve kamera tabanlı analiz süreçlerinde veri gizliliği temel mimari
          gereksinimdir.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {PRIVACY_PILLARS.map((pillar) => {
          const Icon = pillar.icon;
          return (
            <article
              key={pillar.title}
              className="rounded-lg border border-slate-200/90 bg-white p-6 dark:border-zinc-800 dark:bg-[#18181B]"
            >
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-blue-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-blue-400">
                <Icon className="h-5 w-5" />
              </div>
              <h2 className="mt-4 text-base font-bold text-slate-900 dark:text-zinc-50">
                {pillar.title}
              </h2>
              <p className="mt-2 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
                {pillar.desc}
              </p>
            </article>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200/90 bg-slate-50/90 p-6 dark:border-zinc-800 dark:bg-[#121216]">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-zinc-50">
            Kurumunuz için güvenlik ve pilot değerlendirme mi planlıyorsunuz?
          </h2>
          <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400">
            Kurumsal kurulum ve yetkilendirme yol haritası için ekibimizle görüşün.
          </p>
        </div>
        <Link
          href="/demo"
          className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500"
        >
          <span>Kurumsal Demo Talep Et</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
