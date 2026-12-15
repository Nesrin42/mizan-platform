import Link from "next/link";
import { ShieldCheck, Sparkles, Lock, FileText } from "lucide-react";

export function Footer() {
  return (
    <footer className="no-print border-t border-slate-200/90 bg-white/90 text-slate-600 transition-colors dark:border-zinc-800/90 dark:bg-[#09090B] dark:text-zinc-400">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
          {/* Marka ve Kurumsal Özet */}
          <div className="space-y-3 md:col-span-5">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-orange-500/70 bg-orange-50 text-xs font-extrabold text-orange-600 dark:border-cyan-400/60 dark:bg-cyan-500/10 dark:text-cyan-300">
                M
              </span>
              <div>
                <p className="text-sm font-bold tracking-[0.14em] text-slate-900 dark:text-zinc-50">
                  MİZAN
                </p>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-blue-700 dark:text-cyan-400">
                  Kurumsal Biyomekanik Platformu
                </p>
              </div>
            </div>

            <p className="max-w-md text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
              Spor kulüpleri, akademiler, fizyoterapi klinikleri ve performans
              merkezleri için standart kameradan çalışan, 33 eklem noktalı 2B/3B
              hareket analizi ve Türkçe raporlama altyapısı.
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                <Lock className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                Cihaz İçi (Edge) İşleme
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                <ShieldCheck className="h-3 w-3 text-blue-700 dark:text-cyan-400" />
                KVKK Uyumlu Mimari
              </span>
            </div>
          </div>

          {/* Platform Rotaları */}
          <div className="space-y-3 md:col-span-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-zinc-100">
              Platform
            </h3>
            <ul className="space-y-2 text-xs">
              <li>
                <Link
                  href="/analiz"
                  className="transition-colors hover:text-orange-600 dark:hover:text-cyan-400"
                >
                  Canlı Analiz Stüdyosu
                </Link>
              </li>
              <li>
                <Link
                  href="/sporcular"
                  className="transition-colors hover:text-orange-600 dark:hover:text-cyan-400"
                >
                  Sporcu Kadrosu
                </Link>
              </li>
              <li>
                <Link
                  href="/branslar"
                  className="transition-colors hover:text-orange-600 dark:hover:text-cyan-400"
                >
                  Branş ve Açı Kütüphanesi
                </Link>
              </li>
              <li>
                <Link
                  href="/gelisim"
                  className="transition-colors hover:text-orange-600 dark:hover:text-cyan-400"
                >
                  Gelişim ve PDF Raporlar
                </Link>
              </li>
              <li>
                <Link
                  href="/program"
                  className="transition-colors hover:text-orange-600 dark:hover:text-cyan-400"
                >
                  Antrenman Programları
                </Link>
              </li>
            </ul>
          </div>

          {/* Kurumsal & Yasal */}
          <div className="space-y-3 md:col-span-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-zinc-100">
              Kurumsal
            </h3>
            <ul className="space-y-2 text-xs">
              <li>
                <Link
                  href="/giris"
                  className="transition-colors hover:text-orange-600 dark:hover:text-cyan-400"
                >
                  Kurumsal Giriş & Kayıt
                </Link>
              </li>
              <li>
                <Link
                  href="/kurum"
                  className="transition-colors hover:text-orange-600 dark:hover:text-cyan-400"
                >
                  Kurum Yönetimi
                </Link>
              </li>
              <li>
                <Link
                  href="/demo"
                  className="transition-colors hover:text-orange-600 dark:hover:text-cyan-400"
                >
                  Kurumsal Demo Talebi
                </Link>
              </li>
              <li>
                <Link
                  href="/gizlilik"
                  className="transition-colors hover:text-orange-600 dark:hover:text-cyan-400"
                >
                  KVKK ve Veri Güvenliği
                </Link>
              </li>
            </ul>
          </div>

          {/* Teknik Güvence */}
          <div className="space-y-3 md:col-span-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-zinc-100">
              Güvenlik & Mimari
            </h3>
            <div className="space-y-2 rounded-2xl border border-slate-200/90 bg-slate-50/80 p-3.5 text-[11px] leading-relaxed dark:border-zinc-800 dark:bg-[#121216]">
              <p className="flex items-start gap-2">
                <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orange-500 dark:text-cyan-400" />
                <span>
                  Kamera görüntüleri yalnızca tarayıcı belleğinde işlenir;
                  harici sunuculara video kaydı aktarılmaz.
                </span>
              </p>
              <p className="flex items-start gap-2">
                <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-700 dark:text-amber-400" />
                <span>
                  PDF raporları yalnızca ölçülen oturum telemetrilerini içerir.
                </span>
              </p>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-6 text-[11px] text-slate-500 dark:border-zinc-800/80 dark:text-zinc-500">
          <p>© 2026 MİZAN Biyomekanik Platformu. Tüm hakları saklıdır.</p>
          <div className="flex items-center gap-4">
            <Link href="/gizlilik" className="hover:text-slate-900 dark:hover:text-zinc-200">
              Gizlilik ve KVKK
            </Link>
            <Link href="/demo" className="hover:text-slate-900 dark:hover:text-zinc-200">
              İletişim & Pilot Kurulum
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
