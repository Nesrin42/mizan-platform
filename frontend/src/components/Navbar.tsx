import { Link, useLocation, useNavigate } from "react-router-dom";
import { Activity, FileText, LogOut, Settings } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";

export function Navbar() {
  const { user, logout, audioEnabled, setAudioEnabled } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  const isLanding = location.pathname === "/";

  const workspaceItems = [
    { to: "/analysis", label: "Canlı Analiz", icon: Activity },
    { to: "/reports", label: "Raporlar", icon: FileText },
    { to: "/settings", label: "Ayarlar", icon: Settings },
  ];

  const handleLogout = () => {
    logout();
    navigate("/");
  };

  return (
    <header
      className="sticky top-0 z-40 border-b backdrop-blur-md"
      style={{
        backgroundColor: "var(--header)",
        borderColor: "var(--border)",
      }}
    >
      <div className="mizan-container flex h-[70px] items-center justify-between gap-3.5">
        <Link
          to="/"
          className="flex cursor-pointer items-center gap-2.5 no-underline"
          style={{ color: "var(--ink)" }}
          title="Ana Sayfaya Dön"
        >
          <div
            className="grid h-[34px] w-[34px] place-items-center rounded-[9px]"
            style={{ backgroundColor: "var(--dark-btn)", color: "var(--dark-btn-ink)" }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="5" r="2.5" fill="currentColor" />
              <path
                d="M5 10L12 12.5L19 10M12 12.5V17.5M12 17.5L8.5 22M12 17.5L15.5 22"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <span className="brand-title text-[20px] font-extrabold">MİZAN</span>
          <span
            className="hidden border-l pl-2.5 text-[13px] lg:inline"
            style={{ color: "var(--ink-3)", borderColor: "var(--border-2)" }}
          >
            Biyomekanik Zeka
          </span>
        </Link>

        {isLanding ? (
          <nav className="hidden items-center gap-5 lg:flex">
            <a
              href="#nasil-calisir"
              className="text-[13.5px] font-medium no-underline transition hover:opacity-80"
              style={{ color: "var(--ink-2)" }}
            >
              Nasıl Çalışır?
            </a>
            <a
              href="#kimler-icin"
              className="text-[13.5px] font-medium no-underline transition hover:opacity-80"
              style={{ color: "var(--ink-2)" }}
            >
              Kimler İçin?
            </a>
            <a
              href="#brans-rehberi"
              className="text-[13.5px] font-medium no-underline transition hover:opacity-80"
              style={{ color: "var(--ink-2)" }}
            >
              Spor Dalları
            </a>
            <a
              href="#hakkimizda"
              className="text-[13.5px] font-medium no-underline transition hover:opacity-80"
              style={{ color: "var(--ink-2)" }}
            >
              Hakkımızda &amp; İletişim
            </a>
          </nav>
        ) : (
          user && (
            <nav className="hidden items-center gap-1.5 md:flex">
              {workspaceItems.map(({ to, label, icon: Icon }) => {
                const active = location.pathname === to;
                return (
                  <Link
                    key={to}
                    to={to}
                    className="inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-[13px] font-semibold no-underline transition"
                    style={{
                      backgroundColor: active ? "var(--dark-btn)" : "transparent",
                      color: active ? "var(--dark-btn-ink)" : "var(--ink-2)",
                    }}
                  >
                    <Icon className="h-4 w-4" />
                    {label}
                  </Link>
                );
              })}
            </nav>
          )
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            className="mizan-btn mizan-btn-ghost"
          >
            {theme === "dark" ? "☀ Açık Mod" : "☾ Koyu Mod"}
          </button>

          <button
            type="button"
            onClick={() => setAudioEnabled(!audioEnabled)}
            className="mizan-btn mizan-btn-ghost"
          >
            <span className={`mizan-dot ${audioEnabled ? "" : "muted"}`} />
            <span>{audioEnabled ? "Ses: Açık" : "Ses: Kapalı"}</span>
          </button>

          {isLanding ? (
            <Link
              to={user ? "/analysis" : "/auth?redirect=/analysis"}
              className="mizan-btn mizan-btn-emerald"
            >
              Analizi Başlat →
            </Link>
          ) : (
            <>
              <Link to="/" className="mizan-btn mizan-btn-outline hidden sm:inline-flex">
                ← Ana Sayfa
              </Link>
              {user && (
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Çıkış Yap"
                  className="mizan-btn mizan-btn-ghost"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Çıkış</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {!isLanding && user && (
        <div
          className="flex items-center justify-around border-t px-2 py-1.5 md:hidden"
          style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
        >
          {workspaceItems.map(({ to, label, icon: Icon }) => {
            const active = location.pathname === to;
            return (
              <Link
                key={to}
                to={to}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold no-underline"
                style={{
                  backgroundColor: active ? "var(--emerald-soft)" : "transparent",
                  color: active ? "var(--emerald-dark)" : "var(--ink-2)",
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </Link>
            );
          })}
        </div>
      )}
    </header>
  );
}
