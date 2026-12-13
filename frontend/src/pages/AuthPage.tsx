import { useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { Lock, Mail, User as UserIcon } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { ALL_SPORT_KEYS } from "../lib/sports";

export function AuthPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const sportParam = searchParams.get("sport");
  const sportQuery = sportParam ? `?sport=${encodeURIComponent(sportParam)}` : "";

  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"coach" | "athlete">("coach");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === "login") {
        await login(email.trim(), password);
        navigate(`/analysis${sportQuery}`);
      } else {
        await register({
          email: email.trim(),
          full_name: fullName.trim(),
          password,
          role,
          interests: ALL_SPORT_KEYS,
        });
        navigate(`/onboarding${sportQuery}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "İşlem başarısız oldu.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-140px)] max-w-md items-center px-5 py-12">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full rounded-2xl border p-7"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
          boxShadow: "var(--shadow)",
        }}
      >
        <span className="font-mono-tech text-[11px] font-bold" style={{ color: "var(--emerald-dark)" }}>
          MİZAN HESAP ERİŞİMİ · BCRYPT + JWT
        </span>
        <h1 className="font-display mt-1 text-2xl font-extrabold">
          {mode === "login" ? "Hesabınıza Giriş Yapın" : "Yeni Hesap Oluşturun"}
        </h1>
        <p className="mt-1 text-xs" style={{ color: "var(--ink-2)" }}>
          {mode === "login"
            ? "Sporcu profilleriniz ve analiz raporlarınız hesabınıza özel olarak korunur."
            : "Kayıt sonrası ilgilendiğiniz branşları seçerek çalışma alanınızı kişiselleştirebilirsiniz."}
        </p>

        <div
          className="mt-5 grid grid-cols-2 gap-1.5 rounded-xl border p-1"
          style={{ backgroundColor: "var(--muted)", borderColor: "var(--border)" }}
        >
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
            }}
            className="rounded-lg py-2 text-xs font-semibold transition"
            style={{
              backgroundColor: mode === "login" ? "var(--surface)" : "transparent",
              color: mode === "login" ? "var(--ink)" : "var(--ink-2)",
            }}
          >
            Giriş Yap
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setError(null);
            }}
            className="rounded-lg py-2 text-xs font-semibold transition"
            style={{
              backgroundColor: mode === "register" ? "var(--surface)" : "transparent",
              color: mode === "register" ? "var(--ink)" : "var(--ink-2)",
            }}
          >
            Kayıt Ol
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode === "register" && (
            <>
              <div>
                <label className="font-mono-tech mb-1 block text-[11px] font-semibold" style={{ color: "var(--ink-3)" }}>
                  AD SOYAD
                </label>
                <div className="relative">
                  <UserIcon className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Örn: Efe Yılmaz"
                    className="w-full rounded-lg border py-2 pl-9 pr-3 text-sm outline-none focus:border-emerald-500"
                    style={{
                      backgroundColor: "var(--elevated)",
                      borderColor: "var(--border-2)",
                      color: "var(--ink)",
                    }}
                  />
                </div>
              </div>

              <div>
                <label className="font-mono-tech mb-1 block text-[11px] font-semibold" style={{ color: "var(--ink-3)" }}>
                  HESAP TÜRÜ
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as "coach" | "athlete")}
                  className="w-full rounded-lg border px-3 py-2 text-sm outline-none focus:border-emerald-500"
                  style={{
                    backgroundColor: "var(--elevated)",
                    borderColor: "var(--border-2)",
                    color: "var(--ink)",
                  }}
                >
                  <option value="coach">Antrenör / Kulüp</option>
                  <option value="athlete">Bireysel Sporcu</option>
                </select>
              </div>
            </>
          )}

          <div>
            <label className="font-mono-tech mb-1 block text-[11px] font-semibold" style={{ color: "var(--ink-3)" }}>
              E-POSTA ADRESİ
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ornek@mizan.ai"
                className="w-full rounded-lg border py-2 pl-9 pr-3 text-sm outline-none focus:border-emerald-500"
                style={{
                  backgroundColor: "var(--elevated)",
                  borderColor: "var(--border-2)",
                  color: "var(--ink)",
                }}
              />
            </div>
          </div>

          <div>
            <label className="font-mono-tech mb-1 block text-[11px] font-semibold" style={{ color: "var(--ink-3)" }}>
              ŞİFRE
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="En az 6 karakter"
                className="w-full rounded-lg border py-2 pl-9 pr-3 text-sm outline-none focus:border-emerald-500"
                style={{
                  backgroundColor: "var(--elevated)",
                  borderColor: "var(--border-2)",
                  color: "var(--ink)",
                }}
              />
            </div>
          </div>

          {error && (
            <div
              className="rounded-lg border px-3 py-2 text-xs font-semibold"
              style={{
                backgroundColor: "var(--red-soft)",
                borderColor: "var(--red)",
                color: "var(--red)",
              }}
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl py-2.5 text-sm font-semibold text-white transition hover:opacity-95 disabled:opacity-50"
            style={{ backgroundColor: "var(--emerald)" }}
          >
            {submitting
              ? "İşleniyor..."
              : mode === "login"
                ? "Giriş Yap"
                : "Kayıt Ol ve İlgi Alanlarını Seç"}
          </button>
        </form>
      </motion.div>
    </div>
  );
}
