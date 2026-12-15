"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  KeyRound,
  LogOut,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";
import { useWorkspaceAuth } from "@/hooks/useWorkspaceAuth";
import type { PlanTier, UserRole } from "@/lib/types";

const ROLE_LABELS: Record<UserRole, string> = {
  ORG_ADMIN: "Kurum Yöneticisi",
  COACH: "Antrenör / Uzman",
  ATHLETE: "Sporcu / Danışan",
};

export default function GirisPage() {
  const router = useRouter();
  const {
    authenticated,
    loading,
    user,
    organization,
    demoAccounts,
    login,
    registerOrg,
    switchDemoAccount,
    logout,
  } = useWorkspaceAuth();

  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("yonetici@mizan-demo.tr");
  const [password, setPassword] = useState("MizanDemo2026!");

  const [orgName, setOrgName] = useState("");
  const [sector, setSector] = useState<"clubs" | "clinics" | "studios" | "labs">("clubs");
  const [planTier, setPlanTier] = useState<PlanTier>("club");
  const [adminName, setAdminName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    const res = await login(email, password);
    setSubmitting(false);
    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }
    setSuccessMsg("Kurumsal oturum açıldı. Kurum paneline yönlendiriliyorsunuz...");
    router.push("/kurum");
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    const res = await registerOrg({
      organizationName: orgName,
      sector,
      planTier,
      adminName,
      email: regEmail,
      password: regPassword,
    });
    setSubmitting(false);
    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }
    setSuccessMsg("Yeni kurum ve yönetici hesabı oluşturuldu.");
    router.push("/kurum");
  };

  const handleDemoSwitch = async (userId: string) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    const res = await switchDemoAccount(userId);
    setSubmitting(false);
    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }
    setSuccessMsg("Demo rol ve kurum oturumu güncellendi.");
  };

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      {/* Üst Başlık */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200/90 pb-6 dark:border-zinc-800">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 dark:border-cyan-500/30 dark:bg-cyan-500/10 dark:text-cyan-300">
            <KeyRound className="h-3.5 w-3.5" />
            <span>Çok Kiracılı B2B Oturum & Rol Yönetimi</span>
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-zinc-50">
            Kurumsal Çalışma Alanına Giriş
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-600 dark:text-zinc-400">
            Kurumunuzla oturum açın, yeni bir kulüp/klinik hesabı oluşturun
            veya sağdaki hazır demo rolleriyle farklı kurumları test edin.
          </p>
        </div>

        {authenticated && user && organization && (
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-2.5 text-xs dark:border-emerald-500/30 dark:bg-emerald-500/10">
            <UserCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span className="font-semibold text-slate-900 dark:text-zinc-100">
              {user.name} ({ROLE_LABELS[user.role]}) — {organization.name}
            </span>
            <Link
              href="/kurum"
              className="ml-1 font-bold text-orange-600 hover:underline dark:text-cyan-400"
            >
              Kurum Paneli →
            </Link>
            <button
              type="button"
              onClick={() => void logout()}
              className="ml-2 inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:text-rose-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
            >
              <LogOut className="h-3 w-3" />
              Çıkış
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Sol: Giriş / Yeni Kurum Sekmeleri */}
        <div className="lg:col-span-7">
          <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs sm:p-8 dark:border-zinc-800 dark:bg-[#18181B]">
            <div className="mb-6 inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-zinc-800 dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setErrorMsg(null);
                }}
                className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                  mode === "login"
                    ? "bg-white text-orange-600 shadow-2xs dark:bg-zinc-800 dark:text-cyan-400"
                    : "text-slate-600 dark:text-zinc-400"
                }`}
              >
                Mevcut Hesapla Giriş
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setErrorMsg(null);
                }}
                className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                  mode === "register"
                    ? "bg-white text-orange-600 shadow-2xs dark:bg-zinc-800 dark:text-cyan-400"
                    : "text-slate-600 dark:text-zinc-400"
                }`}
              >
                Yeni Kurum Kaydı
              </button>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300"
              >
                {errorMsg}
              </div>
            )}

            {successMsg && (
              <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            {mode === "login" ? (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <label className="block space-y-1.5 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-zinc-200">
                    Kurumsal E-posta
                  </span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-orange-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-cyan-400"
                  />
                </label>

                <label className="block space-y-1.5 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-zinc-200">
                    Şifre
                  </span>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-orange-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-cyan-400"
                  />
                </label>

                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Demo hesap şifresi:{" "}
                  <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-800 dark:bg-zinc-800 dark:text-zinc-200">
                    MizanDemo2026!
                  </code>
                </p>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-orange-600 disabled:opacity-60 dark:bg-cyan-500 dark:text-zinc-950 dark:hover:bg-cyan-400"
                >
                  <span>{submitting ? "Doğrulanıyor..." : "Giriş Yap"}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="block space-y-1.5 text-xs">
                    <span className="font-semibold text-slate-700 dark:text-zinc-200">
                      Kurum / Kulüp Adı *
                    </span>
                    <input
                      type="text"
                      required
                      value={orgName}
                      onChange={(e) => setOrgName(e.target.value)}
                      placeholder="Örn. Marmara Spor Akademisi"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-orange-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-cyan-400"
                    />
                  </label>

                  <label className="block space-y-1.5 text-xs">
                    <span className="font-semibold text-slate-700 dark:text-zinc-200">
                      Yönetici Ad Soyad *
                    </span>
                    <input
                      type="text"
                      required
                      value={adminName}
                      onChange={(e) => setAdminName(e.target.value)}
                      placeholder="Örn. Burak Çetin"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-orange-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-cyan-400"
                    />
                  </label>

                  <label className="block space-y-1.5 text-xs">
                    <span className="font-semibold text-slate-700 dark:text-zinc-200">
                      Kurum Türü
                    </span>
                    <select
                      value={sector}
                      onChange={(e) =>
                        setSector(
                          e.target.value as "clubs" | "clinics" | "studios" | "labs"
                        )
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs font-medium text-slate-900 outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                    >
                      <option value="clubs">Spor Kulübü / Akademi</option>
                      <option value="clinics">Fizyoterapi Kliniği</option>
                      <option value="studios">Performans Stüdyosu</option>
                      <option value="labs">Üniversite / Laboratuvar</option>
                    </select>
                  </label>

                  <label className="block space-y-1.5 text-xs">
                    <span className="font-semibold text-slate-700 dark:text-zinc-200">
                      Lisans Paketi
                    </span>
                    <select
                      value={planTier}
                      onChange={(e) => setPlanTier(e.target.value as PlanTier)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs font-medium text-slate-900 outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                    >
                      <option value="studio">Stüdyo & Uzman</option>
                      <option value="club">Kulüp & Klinik Pro</option>
                      <option value="enterprise">Kurumsal & Çok Şubeli</option>
                    </select>
                  </label>

                  <label className="block space-y-1.5 text-xs">
                    <span className="font-semibold text-slate-700 dark:text-zinc-200">
                      Yönetici E-posta *
                    </span>
                    <input
                      type="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="yonetici@kurum.com"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-orange-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-cyan-400"
                    />
                  </label>

                  <label className="block space-y-1.5 text-xs">
                    <span className="font-semibold text-slate-700 dark:text-zinc-200">
                      Şifre (min. 8 karakter) *
                    </span>
                    <input
                      type="password"
                      required
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-orange-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-cyan-400"
                    />
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-orange-600 disabled:opacity-60 dark:bg-cyan-500 dark:text-zinc-950 dark:hover:bg-cyan-400"
                >
                  <Building2 className="h-4 w-4" />
                  <span>
                    {submitting
                      ? "Kurum Oluşturuluyor..."
                      : "Kurum ve Yönetici Hesabı Oluştur"}
                  </span>
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Sağ: Demo Sandbox Tek Tıkla Rol & Tenant Geçişi */}
        <aside className="space-y-4 lg:col-span-5">
          <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-[#18181B]">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-orange-500 dark:text-cyan-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-50">
                Tek Tıkla B2B Rol ve Kurum Geçişi (Sandbox)
              </h2>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
              Yetki ayrımını ve kurum izolasyonunu görmek için aşağıdaki
              örnek kurumsal hesaplar arasında geçiş yapabilirsiniz.
            </p>

            <div className="mt-4 space-y-2.5">
              {loading && demoAccounts.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Demo hesapları yükleniyor...
                </p>
              ) : (
                demoAccounts.map((acc) => {
                  const isCurrent = user?.id === acc.id;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleDemoSwitch(acc.id)}
                      className={`w-full rounded-2xl border p-3.5 text-left transition-all ${
                        isCurrent
                          ? "border-orange-400 bg-orange-50/90 dark:border-cyan-500/60 dark:bg-cyan-500/10"
                          : "border-slate-200/90 bg-slate-50/70 hover:border-orange-300 dark:border-zinc-800 dark:bg-[#121216] dark:hover:border-cyan-500/40"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-zinc-100">
                          {acc.name}
                        </span>
                        <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-blue-700 shadow-2xs dark:bg-zinc-900 dark:text-cyan-300">
                          {acc.role}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                        {acc.organizationName}
                        {acc.title ? ` • ${acc.title}` : ""}
                      </p>
                      <p className="mt-1 font-mono text-[10px] text-slate-500 dark:text-zinc-500">
                        {acc.email}
                      </p>
                    </button>
                  );
                })
              )}
            </div>

            <div className="mt-4 flex items-center gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5 text-[11px] text-slate-600 dark:border-zinc-800 dark:bg-[#121216] dark:text-zinc-400">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>
                Her kurumun sporcu ve antrenman kayıtları sunucu tarafında{" "}
                <code className="font-mono">organizationId</code> ile izole
                edilir.
              </span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
