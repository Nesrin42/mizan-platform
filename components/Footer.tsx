import Link from "next/link";
import { ShieldCheck, Lock } from "lucide-react";

const FOOTER_MODULES = [
  { href: "/analiz?brans=pushup", label: "Şınav Analizi" },
  { href: "/analiz?brans=situp", label: "Mekik Analizi" },
  { href: "/analiz?brans=plank", label: "Plank Duruş Takibi" },
  { href: "/analiz?brans=basketball_ft", label: "Basketbol Serbest Atış" },
  { href: "/analiz?brans=tennis_serve", label: "Tenis Servis Analizi" },
  { href: "/analiz?brans=dart_throw", label: "Dart Atış Mekaniği" },
] as const;

export function Footer() {
  return (
    <footer className="no-print border-t border-slate-200 bg-white text-slate-600 transition-colors dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-400">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
          {/* Marka ve Kurumsal Özet */}
          <div className="space-y-3 md:col-span-5">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-blue-700 bg-blue-50 text-xs font-extrabold text-blue-700 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-400">
                M
              </span>
              <div>
                <p className="text-sm font-bold tracking-[0.14em] text-slate-900 dark:text-zinc-50">
                  MİZAN
                </p>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                  Spor Teknolojisi ve Biyomekanik
                </p>
              </div>
            </div>

            <p className="max-w-md text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
              MİZAN; kulüpler, akademiler, fizyoterapi klinikleri ve bireysel
              sporcular için kamera ve video tabanlı, ek sensör gerektirmeden
              12 ana eklem noktası takibi ve PDF raporlama sunan hareket analizi
              platformudur.
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                <Lock className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                Cihaz İçi (Edge) İşleme
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                <ShieldCheck className="h-3 w-3 text-blue-700 dark:text-blue-400" />
                KVKK Uyumlu Mimari
              </span>
            </div>
          </div>

          {/* Modüller */}
          <div className="space-y-3 md:col-span-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-zinc-100">
              Modüller
            </h3>
            <ul className="space-y-2 text-xs">
              {FOOTER_MODULES.map((mod) => (
                <li key={mod.href}>
                  <Link
                    href={mod.href}
                    className="transition-colors hover:text-blue-700 dark:hover:text-blue-400"
                  >
                    {mod.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Platform Sayfaları */}
          <div className="space-y-3 md:col-span-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-zinc-100">
              Platform
            </h3>
            <ul className="space-y-2 text-xs">
              <li>
                <Link
                  href="/analiz"
                  className="transition-colors hover:text-blue-700 dark:hover:text-blue-400"
                >
                  Canlı Analiz Stüdyosu
                </Link>
              </li>
              <li>
                <Link
                  href="/sporcular"
                  className="transition-colors hover:text-blue-700 dark:hover:text-blue-400"
                >
                  Sporcu Kadrosu
                </Link>
              </li>
              <li>
                <Link
                  href="/branslar"
                  className="transition-colors hover:text-blue-700 dark:hover:text-blue-400"
                >
                  Branş ve Açı Kütüphanesi
                </Link>
              </li>
              <li>
                <Link
                  href="/gelisim"
                  className="transition-colors hover:text-blue-700 dark:hover:text-blue-400"
                >
                  Gelişim ve PDF Raporlar
                </Link>
              </li>
              <li>
                <Link
                  href="/program"
                  className="transition-colors hover:text-blue-700 dark:hover:text-blue-400"
                >
                  Antrenman Programları
                </Link>
              </li>
              <li>
                <Link
                  href="/dogrulama"
                  className="transition-colors hover:text-blue-700 dark:hover:text-blue-400"
                >
                  Doğrulama Laboratuvarı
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
                  className="transition-colors hover:text-blue-700 dark:hover:text-blue-400"
                >
                  Kurumsal Giriş & Kayıt
                </Link>
              </li>
              <li>
                <Link
                  href="/kurum"
                  className="transition-colors hover:text-blue-700 dark:hover:text-blue-400"
                >
                  Kurum Yönetimi
                </Link>
              </li>
              <li>
                <Link
                  href="/profil"
                  className="transition-colors hover:text-blue-700 dark:hover:text-blue-400"
                >
                  Profil & Hedefler
                </Link>
              </li>
              <li>
                <Link
                  href="/demo"
                  className="transition-colors hover:text-blue-700 dark:hover:text-blue-400"
                >
                  Kurumsal Demo Talebi
                </Link>
              </li>
              <li>
                <Link
                  href="/gizlilik"
                  className="transition-colors hover:text-blue-700 dark:hover:text-blue-400"
                >
                  KVKK ve Veri Güvenliği
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-6 text-[11px] text-slate-500 dark:border-zinc-800 dark:text-zinc-500">
          <p>© 2026 MİZAN Biyomekanik Platformu. Tüm hakları saklıdır.</p>
          <div className="flex items-center gap-4">
            <Link
              href="/gizlilik"
              className="hover:text-slate-900 dark:hover:text-zinc-200"
            >
              Gizlilik ve KVKK
            </Link>
            <Link
              href="/demo"
              className="hover:text-slate-900 dark:hover:text-zinc-200"
            >
              İletişim & Pilot Kurulum
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
