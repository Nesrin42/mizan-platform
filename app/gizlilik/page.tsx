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
    title: "1. Cihaz İçi (Edge) Görüntü İşleme",
    desc: "Canlı analiz sırasında kamera görüntünüz yalnızca tarayıcınızın yerel belleğinde MediaPipe ile işlenir. Video akışı hiçbir harici sunucuya veya bulut depolamaya yüklenmez.",
    icon: CameraOff,
  },
  {
    title: "2. Yerel Oturum Saklama (Şeffaf Depolama)",
    desc: "Kaydettiğiniz antrenman özetleri (tarih, tekrar, form skoru, ölçülen eklem açıları ve tespit edilen hatalar) tarayıcınızın yerel depolama alanında (localStorage) tutulur ve istediğiniz an tek tek veya topluca silinebilir.",
    icon: HardDrive,
  },
  {
    title: "3. İstemci Tarafında PDF Raporlama",
    desc: "Antrenman geçmişinden indirilen PDF belgeleri doğrudan tarayıcınız içinde üretilir; rapor üretimi için üçüncü taraf bir sunucuya kişisel veri gönderilmez.",
    icon: FileCheck2,
  },
  {
    title: "4. Uydurulmamış Ölçüm ve Veri Bütünlüğü",
    desc: "Sistem yalnızca seans sırasında gerçekten ölçtüğü eklem açılarını, süreleri ve hataları kaydeder. Ölçülmeyen alanlar raporlarda varsayımsal değerlerle doldurulmaz.",
    icon: Lock,
  },
];

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <div className="space-y-3 border-b border-slate-200/90 pb-6 dark:border-zinc-800">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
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
              className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-[#18181B]"
            >
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-orange-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-cyan-400">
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

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200/90 bg-slate-50/90 p-6 dark:border-zinc-800 dark:bg-[#121216]">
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
          className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-orange-600 dark:bg-cyan-500 dark:text-zinc-950 dark:hover:bg-cyan-400"
        >
          <span>Kurumsal Demo Talep Et</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
