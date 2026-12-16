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

function MizanEmblem({ darkSurface = false }: { darkSurface?: boolean }) {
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
        rx="6"
        className={
          darkSurface
            ? "stroke-blue-400"
            : "stroke-blue-700 dark:stroke-blue-500"
        }
        strokeWidth="1.8"
      />
      <path
        d="M8 20L12.5 11L15 16L17.5 11L22 20"
        className={
          darkSurface
            ? "stroke-white"
            : "stroke-slate-800 dark:stroke-zinc-100"
        }
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx="15"
        cy="8"
        r="2"
        className={
          darkSurface
            ? "fill-blue-400"
            : "fill-blue-700 dark:fill-blue-400"
        }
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
  const isHome = pathname === "/";

  return (
    <header
      className={`no-print sticky top-0 z-40 border-b transition-colors ${
        isHome
          ? "border-white/10 bg-[#070B12]/90 text-white"
          : "border-slate-200 bg-white dark:border-zinc-800 dark:bg-[#09090B]"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Sol: Marka */}
        <Link
          href="/"
          className="flex items-center gap-3 group"
          onClick={() => setMobileOpen(false)}
        >
          <MizanEmblem darkSurface={isHome} />
          <div className="leading-none">
            <span
              className={`block text-base font-bold tracking-[0.16em] ${
                isHome ? "text-white" : "text-slate-900 dark:text-zinc-50"
              }`}
            >
              MİZAN
            </span>
            <span
              className={`mt-0.5 block text-[10px] font-semibold uppercase tracking-wider ${
                isHome ? "text-[#3B82F6]" : "text-blue-700 dark:text-blue-400"
              }`}
            >
              Hareket ve Biyomekanik
            </span>
          </div>
        </Link>

        {/* Orta: Masaüstü Navigasyon */}
        <nav
          className={`hidden lg:flex items-center gap-1 rounded-lg border p-1 ${
            isHome
              ? "border-white/15 bg-white/5"
              : "border-slate-200 bg-slate-100 dark:border-zinc-800 dark:bg-zinc-900"
          }`}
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
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 xl:px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  isHome
                    ? active
                      ? "border border-white/15 bg-white/15 text-white"
                      : "text-slate-300 hover:text-white"
                    : active
                    ? "bg-white text-blue-700 border border-slate-200 dark:bg-zinc-800 dark:text-blue-400 dark:border-zinc-700"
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
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              displayTheme === "dark" ? "Açık moda geç" : "Koyu moda geç"
            }
            className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
              isHome
                ? "border-white/20 bg-white/5 text-slate-100 hover:border-blue-400 hover:text-white"
                : "border-slate-200 bg-white text-slate-700 hover:border-blue-600 hover:text-blue-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-blue-500 dark:hover:text-blue-400"
            }`}
          >
            {displayTheme === "dark" ? (
              <>
                <Sun className="h-3.5 w-3.5 text-zinc-200" />
                <span className="hidden xl:inline">Açık Mod</span>
              </>
            ) : (
              <>
                <Moon
                  className={`h-3.5 w-3.5 ${
                    isHome ? "text-blue-400" : "text-blue-700"
                  }`}
                />
                <span className="hidden xl:inline">Koyu Mod</span>
              </>
            )}
          </button>

          <Link
            href="/profil"
            aria-label="Profil ve hedefler"
            className={`hidden shrink-0 items-center justify-center rounded-md border p-1.5 transition-colors sm:inline-flex ${
              isHome
                ? "border-white/20 bg-white/5 text-slate-100 hover:border-blue-400 hover:text-white"
                : "border-slate-200 bg-white text-slate-700 hover:border-blue-600 hover:text-blue-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-blue-500 dark:hover:text-blue-400"
            }`}
          >
            <User className="h-3.5 w-3.5" />
          </Link>

          <Link
            href={authenticated ? "/kurum" : "/giris"}
            className={`hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors sm:inline-flex ${
              isHome
                ? "border-white/20 bg-white/5 text-slate-100 hover:border-blue-400 hover:text-white"
                : "border-slate-200 bg-white text-slate-700 hover:border-blue-600 hover:text-blue-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-blue-500 dark:hover:text-blue-400"
            }`}
          >
            <KeyRound
              className={`h-3.5 w-3.5 ${
                isHome ? "text-blue-400" : "text-blue-700 dark:text-blue-400"
              }`}
            />
            <span>
              {authenticated && user ? user.name.split(" ")[0] : "Giriş"}
            </span>
          </Link>

          <Link
            href="/analiz"
            className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-500 sm:inline-flex"
          >
            <Dumbbell className="h-3.5 w-3.5" />
            <span>Analize Geç</span>
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className={`inline-flex items-center justify-center rounded-md border p-2 lg:hidden ${
              isHome
                ? "border-white/20 bg-white/5 text-white hover:bg-white/10"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
            }`}
            aria-label="Navigasyon menüsünü aç veya kapat"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobil Açılır Menü */}
      {mobileOpen && (
        <div
          className={`border-t px-4 py-3 lg:hidden ${
            isHome
              ? "border-white/10 bg-[#070B12]/95 text-white"
              : "border-slate-200 bg-white dark:border-zinc-800 dark:bg-[#09090B]"
          }`}
        >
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
                  className={`flex items-center gap-2.5 rounded-md border px-3.5 py-2.5 text-xs font-semibold transition-colors ${
                    isHome
                      ? active
                        ? "border-blue-400 bg-blue-600/20 text-white"
                        : "border-white/10 bg-white/5 text-slate-200"
                      : active
                      ? "border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-300"
                      : "border-slate-200 bg-slate-50 text-slate-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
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
              className={`flex items-center gap-2.5 rounded-md border px-3.5 py-2.5 text-xs font-semibold ${
                isHome
                  ? "border-white/10 bg-white/5 text-slate-200"
                  : "border-slate-200 bg-slate-50 text-slate-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
              }`}
            >
              <User className="h-4 w-4 shrink-0" />
              <span>Profil & Hedefler</span>
            </Link>
            <Link
              href="/giris"
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-2.5 rounded-md border px-3.5 py-2.5 text-xs font-semibold ${
                isHome
                  ? "border-white/10 bg-white/5 text-slate-200"
                  : "border-slate-200 bg-slate-50 text-slate-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
              }`}
            >
              <KeyRound className="h-4 w-4 shrink-0" />
              <span>{authenticated && user ? `${user.name}` : "Kurumsal Giriş"}</span>
            </Link>
            <Link
              href="/demo"
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-2.5 rounded-md border px-3.5 py-2.5 text-xs font-semibold ${
                isHome
                  ? "border-blue-400/50 bg-blue-600/20 text-blue-200"
                  : "border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300"
              }`}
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
