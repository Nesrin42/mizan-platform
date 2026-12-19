"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  KeyRound,
  LogOut,
  UserCheck,
} from "lucide-react";
import { useWorkspaceAuth } from "@/hooks/useWorkspaceAuth";
import type { PlanTier, UserRole } from "@/lib/types";

const ROLE_LABELS: Record<UserRole, string> = {
  ORG_ADMIN: "Kurum Yöneticisi",
  COACH: "Antrenör / Uzman",
  ATHLETE: "Sporcu / Danışan",
};

function GirisContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const inviteToken = searchParams.get("invite") || "";
  const resetToken = searchParams.get("reset") || "";

  const {
    authenticated,
    user,
    organization,
    login,
    registerOrg,
    logout,
    refresh,
  } = useWorkspaceAuth();

  const [mode, setMode] = useState<
    "login" | "register" | "invite" | "forgot" | "reset"
  >(resetToken ? "reset" : inviteToken ? "invite" : "login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [forgotEmail, setForgotEmail] = useState("");
  const [resetPassword, setResetPassword] = useState("");
  const [resetPasswordConfirm, setResetPasswordConfirm] = useState("");
  const [invitePassword, setInvitePassword] = useState("");
  const [invitePasswordConfirm, setInvitePasswordConfirm] = useState("");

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

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      {/* Üst Başlık */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200/90 pb-6 dark:border-zinc-800">
        <div>
          <div className="inline-flex items-center gap-2 rounded-md border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300">
            <KeyRound className="h-3.5 w-3.5" />
            <span>Çok Kiracılı B2B Oturum & Rol Yönetimi</span>
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-zinc-50">
            Kurumsal Çalışma Alanına Giriş
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-600 dark:text-zinc-400">
            Kurumunuzla oturum açın veya yeni bir kulüp/klinik hesabı
            oluşturun.
          </p>
        </div>

        {authenticated && user && organization && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/90 px-4 py-2.5 text-xs dark:border-emerald-500/30 dark:bg-emerald-500/10">
            <UserCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span className="font-semibold text-slate-900 dark:text-zinc-100">
              {user.name} ({ROLE_LABELS[user.role]}) — {organization.name}
            </span>
            <Link
              href="/kurum"
              className="ml-1 font-bold text-blue-700 hover:underline dark:text-blue-400"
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

      <div className="mx-auto max-w-2xl">
        {/* Giriş / Yeni Kurum Sekmeleri */}
        <div>
          <div className="rounded-lg border border-slate-200/90 bg-white p-6 sm:p-8 dark:border-zinc-800 dark:bg-[#18181B]">
            <div className="mb-6 inline-flex flex-wrap rounded-md border border-slate-200 bg-slate-50 p-1 dark:border-zinc-800 dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setErrorMsg(null);
                }}
                className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                  mode === "login"
                    ? "bg-white text-blue-700 dark:bg-zinc-800 dark:text-blue-400"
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
                    ? "bg-white text-blue-700 dark:bg-zinc-800 dark:text-blue-400"
                    : "text-slate-600 dark:text-zinc-400"
                }`}
              >
                Yeni Kurum Kaydı
              </button>
              {inviteToken && (
                <button
                  type="button"
                  onClick={() => {
                    setMode("invite");
                    setErrorMsg(null);
                  }}
                  className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                    mode === "invite"
                      ? "bg-white text-blue-700 dark:bg-zinc-800 dark:text-blue-400"
                      : "text-slate-600 dark:text-zinc-400"
                  }`}
                >
                  Davet Şifresi Belirle
                </button>
              )}
              {resetToken && (
                <button
                  type="button"
                  onClick={() => {
                    setMode("reset");
                    setErrorMsg(null);
                  }}
                  className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                    mode === "reset"
                      ? "bg-white text-blue-700 dark:bg-zinc-800 dark:text-blue-400"
                      : "text-slate-600 dark:text-zinc-400"
                  }`}
                >
                  Yeni Şifre Belirle
                </button>
              )}
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="mb-4 rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300"
              >
                {errorMsg}
              </div>
            )}

            {successMsg && (
              <div className="mb-4 flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            {mode === "reset" && resetToken ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setErrorMsg(null);
                  setSuccessMsg(null);
                  if (resetPassword.trim().length < 8) {
                    setErrorMsg("Yeni şifre en az 8 karakter olmalıdır.");
                    return;
                  }
                  if (resetPassword !== resetPasswordConfirm) {
                    setErrorMsg("Girilen şifreler eşleşmiyor.");
                    return;
                  }
                  setSubmitting(true);
                  try {
                    const res = await fetch("/api/auth/reset-password", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        token: resetToken,
                        password: resetPassword,
                      }),
                    });
                    const json = (await res.json()) as {
                      error?: string;
                      message?: string;
                    };
                    if (!res.ok) {
                      setErrorMsg(json.error || "Şifre sıfırlama başarısız.");
                      return;
                    }
                    setResetPassword("");
                    setResetPasswordConfirm("");
                    setSuccessMsg(
                      json.message ||
                        "Şifreniz güncellendi. Yeni şifrenizle giriş yapabilirsiniz."
                    );
                    setMode("login");
                  } catch {
                    setErrorMsg("Şifre güncellenirken ağ hatası oluştu.");
                  } finally {
                    setSubmitting(false);
                  }
                }}
                className="space-y-4"
              >
                <div className="rounded-md border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-900 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-200">
                  Şifre sıfırlama bağlantınız doğrulandı. Hesabınız için en az 8 karakterli yeni bir şifre belirleyin.
                </div>
                <label className="block space-y-1.5 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-zinc-200">
                    Yeni Şifre (min. 8 karakter)
                  </span>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={resetPassword}
                    onChange={(e) => setResetPassword(e.target.value)}
                    className="w-full rounded-md border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-blue-500"
                  />
                </label>
                <label className="block space-y-1.5 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-zinc-200">
                    Yeni Şifre Tekrar
                  </span>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={resetPasswordConfirm}
                    onChange={(e) => setResetPasswordConfirm(e.target.value)}
                    className="w-full rounded-md border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-blue-500"
                  />
                </label>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>
                    {submitting ? "Güncelleniyor..." : "Yeni Şifreyi Kaydet"}
                  </span>
                </button>
              </form>
            ) : mode === "forgot" ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setErrorMsg(null);
                  setSuccessMsg(null);
                  setSubmitting(true);
                  try {
                    const res = await fetch("/api/auth/forgot-password", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ email: forgotEmail }),
                    });
                    const json = (await res.json()) as {
                      error?: string;
                      message?: string;
                    };
                    if (!res.ok) {
                      setErrorMsg(
                        json.error || "Şifre sıfırlama talebi gönderilemedi."
                      );
                      return;
                    }
                    setSuccessMsg(
                      json.message ||
                        "Eğer bu e-posta adresine kayıtlı aktif bir hesap varsa, şifre sıfırlama bağlantısı gönderildi."
                    );
                  } catch {
                    setErrorMsg("İstek gönderilirken ağ hatası oluştu.");
                  } finally {
                    setSubmitting(false);
                  }
                }}
                className="space-y-4"
              >
                <p className="text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
                  Kayıtlı kurumsal e-posta adresinizi girin. Hesabınız varsa tek kullanımlık ve 30 dakika geçerli şifre sıfırlama bağlantısı gönderilir.
                </p>
                <label className="block space-y-1.5 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-zinc-200">
                    Kurumsal E-posta
                  </span>
                  <input
                    type="email"
                    required
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="ornek@kurum.com"
                    className="w-full rounded-md border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-blue-500"
                  />
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500"
                  >
                    <span>
                      {submitting ? "Gönderiliyor..." : "Sıfırlama Bağlantısı Gönder"}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode("login");
                      setErrorMsg(null);
                      setSuccessMsg(null);
                    }}
                    className="text-xs font-semibold text-slate-600 hover:text-blue-700 dark:text-zinc-400 dark:hover:text-blue-400"
                  >
                    Giriş Ekranına Dön
                  </button>
                </div>
              </form>
            ) : mode === "invite" && inviteToken ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setErrorMsg(null);
                  setSuccessMsg(null);
                  if (invitePassword.trim().length < 8) {
                    setErrorMsg("Şifre en az 8 karakter olmalıdır.");
                    return;
                  }
                  if (invitePassword !== invitePasswordConfirm) {
                    setErrorMsg("Girilen şifreler eşleşmiyor.");
                    return;
                  }
                  setSubmitting(true);
                  const res = await fetch("/api/auth/accept-invite", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      token: inviteToken,
                      password: invitePassword,
                    }),
                  });
                  const json = (await res.json()) as { error?: string };
                  setSubmitting(false);
                  if (!res.ok) {
                    setErrorMsg(json.error || "Davet doğrulanamadı.");
                    return;
                  }
                  await refresh();
                  window.dispatchEvent(new Event("mizan-data-change"));
                  setSuccessMsg(
                    "Şifreniz tanımlandı ve oturumunuz açıldı. Yönlendiriliyorsunuz..."
                  );
                  router.push("/kurum");
                }}
                className="space-y-4"
              >
                <div className="rounded-md border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-900 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-200">
                  Kurumsal davet bağlantısı algılandı. Tek kullanımlık davetinizi tamamlamak için yeni şifrenizi belirleyin.
                </div>
                <label className="block space-y-1.5 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-zinc-200">
                    Yeni Şifre (min. 8 karakter)
                  </span>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={invitePassword}
                    onChange={(e) => setInvitePassword(e.target.value)}
                    className="w-full rounded-md border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-blue-500"
                  />
                </label>
                <label className="block space-y-1.5 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-zinc-200">
                    Yeni Şifre Tekrar
                  </span>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={invitePasswordConfirm}
                    onChange={(e) => setInvitePasswordConfirm(e.target.value)}
                    className="w-full rounded-md border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-blue-500"
                  />
                </label>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>
                    {submitting
                      ? "Etkinleştiriliyor..."
                      : "Şifreyi Kaydet ve Giriş Yap"}
                  </span>
                </button>
              </form>
            ) : mode === "login" ? (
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
                    className="w-full rounded-md border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-blue-500"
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
                    className="w-full rounded-md border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-blue-500"
                  />
                </label>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500"
                  >
                    <span>{submitting ? "Doğrulanıyor..." : "Giriş Yap"}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotEmail(email);
                      setMode("forgot");
                      setErrorMsg(null);
                      setSuccessMsg(null);
                    }}
                    className="text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
                  >
                    Şifremi Unuttum
                  </button>
                </div>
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
                      className="w-full rounded-md border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-blue-500"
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
                      className="w-full rounded-md border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-blue-500"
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
                      className="w-full rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs font-medium text-slate-900 outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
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
                      className="w-full rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs font-medium text-slate-900 outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                    >
                      <option value="studio">Stüdyo & Uzman</option>
                      <option value="club">Kulüp & Klinik</option>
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
                      className="w-full rounded-md border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-blue-500"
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
                      className="w-full rounded-md border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-blue-500"
                    />
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500"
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

      </div>
    </div>
  );
}

export default function GirisPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-2xl px-4 py-12 text-xs text-slate-500 dark:text-zinc-400">
          Giriş ekranı yükleniyor...
        </div>
      }
    >
      <GirisContent />
    </Suspense>
  );
}
