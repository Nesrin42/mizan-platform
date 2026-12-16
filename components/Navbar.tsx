"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import {
  Activity,
  Building2,
  CalendarDays,
  Compass,
  Dumbbell,
  Home,
  KeyRound,
  Menu,
  Moon,
  Sun,
  TrendingUp,
  User,
  Users,
  X,
} from "lucide-react";
import { useWorkspaceAuth } from "@/hooks/useWorkspaceAuth";
import { useTheme } from "./ThemeProvider";

const NAV_LINKS = [
  { href: "/", label: "Ana Sayfa", mobileLabel: "Ana Sayfa", icon: Home },
  { href: "/analiz", label: "Canlı Analiz", mobileLabel: "Canlı Analiz", icon: Activity },
  { href: "/sporcular", label: "Sporcular", mobileLabel: "Sporcular", icon: Users },
  { href: "/branslar", label: "Branşlar", mobileLabel: "Branşlar", icon: Compass },
  { href: "/gelisim", label: "Gelişim", mobileLabel: "Gelişim", icon: TrendingUp },
  { href: "/program", label: "Program", mobileLabel: "Program", icon: CalendarDays },
  { href: "/kurum", label: "Kurum", mobileLabel: "Kurum Yönetimi", icon: Building2 },
] as const;

function MizanEmblem() {
  return (
    <svg
      width="30"
      height="30"
      viewBox="0 0 30 30"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x="1.5"
        y="1.5"
        width="27"
        height="27"
        rx="8"
        className="stroke-orange-500 dark:stroke-cyan-400"
        strokeWidth="1.8"
      />
      <path
        d="M8 20L12.5 11L15 16L17.5 11L22 20"
        className="stroke-blue-700 dark:stroke-sky-300"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx="15"
        cy="8"
        r="2"
        className="fill-orange-500 dark:fill-amber-400"
      />
    </svg>
  );
}

const emptySubscribe = () => () => {};

export function Navbar() {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const { authenticated, user } = useWorkspaceAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const displayTheme = mounted ? theme : "light";

  return (
    <header className="no-print sticky top-0 z-40 border-b border-slate-200/80 bg-white/80 backdrop-blur-xl transition-colors dark:border-zinc-800/90 dark:bg-[#09090B]/85">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Sol: Marka */}
        <Link
          href="/"
          className="flex items-center gap-3 group"
          onClick={() => setMobileOpen(false)}
        >
          <MizanEmblem />
          <div className="leading-none">
            <span className="block text-base font-bold tracking-[0.16em] text-slate-900 dark:text-zinc-50">
              MİZAN
            </span>
            <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-wider text-blue-700 dark:text-cyan-400">
              Kurumsal Biyomekanik
            </span>
          </div>
        </Link>

        {/* Orta: Masaüstü Navigasyon */}
        <nav
          className="hidden lg:flex items-center gap-1 rounded-full border border-slate-200/90 bg-slate-100/80 p-1 dark:border-zinc-800 dark:bg-zinc-900/80"
          aria-label="Ana menü"
        >
          {NAV_LINKS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 xl:px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-white text-orange-600 shadow-xs dark:bg-zinc-800 dark:text-cyan-400"
                    : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Sağ: Tema Değiştirici + Hızlı Başlat + Mobil Menü */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              displayTheme === "dark" ? "Açık moda geç" : "Koyu moda geç"
            }
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:border-orange-300 hover:text-orange-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-cyan-500/50 dark:hover:text-cyan-400"
          >
            {displayTheme === "dark" ? (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-400" />
                <span className="hidden xl:inline">Açık Mod</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-blue-700" />
                <span className="hidden xl:inline">Koyu Mod</span>
              </>
            )}
          </button>

          <Link
            href="/profil"
            aria-label="Profil ve hedefler"
            className="hidden shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white p-1.5 text-slate-700 shadow-xs transition-colors hover:border-orange-300 hover:text-orange-600 sm:inline-flex dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-cyan-500/50 dark:hover:text-cyan-400"
          >
            <User className="h-3.5 w-3.5" />
          </Link>

          <Link
            href={authenticated ? "/kurum" : "/giris"}
            className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:border-blue-300 hover:text-blue-700 sm:inline-flex dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-cyan-500/50 dark:hover:text-cyan-300"
          >
            <KeyRound className="h-3.5 w-3.5 text-blue-700 dark:text-cyan-400" />
            <span>
              {authenticated && user ? user.name.split(" ")[0] : "Giriş"}
            </span>
          </Link>

          <Link
            href="/analiz"
            className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-orange-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-orange-600 sm:inline-flex dark:bg-cyan-500 dark:text-zinc-950 dark:hover:bg-cyan-400"
          >
            <Dumbbell className="h-3.5 w-3.5" />
            <span>Analize Geç</span>
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-50 lg:hidden dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
            aria-label="Navigasyon menüsünü aç veya kapat"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobil Açılır Menü */}
      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-xl lg:hidden dark:border-zinc-800 dark:bg-[#09090B]/95">
          <div className="grid grid-cols-2 gap-2">
            {NAV_LINKS.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition-colors ${
                    active
                      ? "border-orange-200 bg-orange-50 text-orange-700 dark:border-cyan-500/40 dark:bg-cyan-500/10 dark:text-cyan-300"
                      : "border-slate-200 bg-slate-50/60 text-slate-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.mobileLabel}</span>
                </Link>
              );
            })}
            <Link
              href="/profil"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
            >
              <User className="h-4 w-4 shrink-0" />
              <span>Profil & Hedefler</span>
            </Link>
            <Link
              href="/giris"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
            >
              <KeyRound className="h-4 w-4 shrink-0" />
              <span>{authenticated && user ? `${user.name}` : "Kurumsal Giriş"}</span>
            </Link>
            <Link
              href="/demo"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2.5 rounded-xl border border-orange-200 bg-orange-50/70 px-3.5 py-2.5 text-xs font-semibold text-orange-700 dark:border-cyan-500/40 dark:bg-cyan-500/10 dark:text-cyan-300"
            >
              <Building2 className="h-4 w-4 shrink-0" />
              <span>Demo Talebi</span>
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
