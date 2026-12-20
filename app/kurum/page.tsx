"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useEffect as useKurumMlEffect } from "react";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Lock,
  ShieldCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { useWorkspaceAuth } from "@/hooks/useWorkspaceAuth";
import {
  BASKETBALL_FT_ML_MODEL_KEY,
  checkMlArtifactCompatibility,
} from "@/lib/ml/biomechanicsModel";
import type {
  AuditLogEntry,
  DemoRequestRecord,
  MemberStatus,
  MemberUser,
  MlModelArtifactRecord,
  Organization,
  PlanTier,
  Team,
  UserRole,
} from "@/lib/types";

interface OrgOverviewPayload {
  organization: Organization | null;
  teams: Team[];
  athletesCount: number;
  sessionsCount: number;
  members: MemberUser[];
  auditLogs: AuditLogEntry[];
}

const PLAN_LABELS: Record<PlanTier, string> = {
  studio: "Stüdyo",
  club: "Kulüp",
  enterprise: "Kurumsal",
};

export default function KurumPage() {
  const {
    authenticated,
    loading: authLoading,
    user,
    organization,
    demoAccounts,
    isPlatformAdmin,
    switchDemoAccount,
    refresh: refreshAuth,
  } = useWorkspaceAuth();

  const [overview, setOverview] = useState<OrgOverviewPayload | null>(null);
  const [demoRequests, setDemoRequests] = useState<DemoRequestRecord[]>([]);
  const [canViewDemoRequests, setCanViewDemoRequests] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [mlArtifact, setMlArtifact] = useState<MlModelArtifactRecord | null>(null);
  const [mlLoaded, setMlLoaded] = useState(false);
  const [mlTraining, setMlTraining] = useState(false);
  const [mlMessage, setMlMessage] = useState<string | null>(null);
  const [mlError, setMlError] = useState<string | null>(null);

  // Kurum ayar formu state'i
  const [orgName, setOrgName] = useState("");
  const [sector, setSector] = useState<"clubs" | "clinics" | "studios" | "labs">("clubs");
  const [planTier, setPlanTier] = useState<PlanTier>("club");
  const [whiteLabelTitle, setWhiteLabelTitle] = useState("");
  const [kvkkNote, setKvkkNote] = useState("");
  const [retentionDays, setRetentionDays] = useState(365);

  // Üye davet formu
  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<UserRole>("COACH");
  const [inviteTitle, setInviteTitle] = useState("");

  const userRole = user?.role;
  const userId = user?.id;
  const orgId = organization?.id;

  const loadOrgData = useCallback(async () => {
    if (!authenticated) return;
    try {
      const res = await fetch("/api/org", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as OrgOverviewPayload;
      setOverview(json);
      if (json.organization) {
        setOrgName(json.organization.name);
        setSector(json.organization.sector);
        setPlanTier(json.organization.planTier);
        setWhiteLabelTitle(json.organization.whiteLabelTitle ?? "");
        setKvkkNote(json.organization.kvkkVideoPolicyNote);
        setRetentionDays(json.organization.dataRetentionDays);
      }

      if (userRole === "ORG_ADMIN" && isPlatformAdmin) {
        const demoRes = await fetch("/api/demo", { cache: "no-store" });
        if (demoRes.ok) {
          const demoJson = (await demoRes.json()) as {
            requests?: DemoRequestRecord[];
          };
          setDemoRequests(demoJson.requests ?? []);
          setCanViewDemoRequests(true);
        } else {
          setDemoRequests([]);
          setCanViewDemoRequests(false);
        }
      } else {
        setDemoRequests([]);
        setCanViewDemoRequests(false);
      }
    } catch {
      // Ağ hatasında sessizce kal
    }
  }, [authenticated, isPlatformAdmin, userRole]);

  useEffect(() => {
    if (!authenticated || !orgId || !userId) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (!cancelled) {
        void loadOrgData();
      }
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [authenticated, loadOrgData, orgId, userId]);

  const handleSaveOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);

    const res = await fetch("/api/org", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: orgName,
        sector,
        planTier,
        whiteLabelTitle,
        kvkkVideoPolicyNote: kvkkNote,
        dataRetentionDays: retentionDays,
      }),
    });

    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      setErrorMsg(json.error || "Kurum ayarları güncellenemedi.");
      return;
    }

    setStatusMsg("Kurum bilgileri ve PDF / KVKK ayarları kaydedildi.");
    await refreshAuth();
    await loadOrgData();
  };

  const handleInviteMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);

    const res = await fetch("/api/org/members", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: inviteName,
        email: inviteEmail,
        role: inviteRole,
        title: inviteTitle,
      }),
    });

    const json = (await res.json()) as {
      error?: string;
      emailStatus?: string;
      message?: string;
    };
    if (!res.ok || json.emailStatus !== "sent") {
      setErrorMsg(
        json.error ||
          "Davet e-postası gönderilemedi. E-posta sunucu yapılandırmasını kontrol edin."
      );
      return;
    }

    setInviteName("");
    setInviteEmail("");
    setInviteTitle("");
    setStatusMsg(
      json.message || "Ekip üyesine tek kullanımlık davet e-postası gönderildi."
    );
    await loadOrgData();
  };

  const handleUpdateMember = async (
    memberId: string,
    updates: { role?: UserRole; status?: MemberStatus }
  ) => {
    setErrorMsg(null);
    setStatusMsg(null);
    const res = await fetch(`/api/org/members/${encodeURIComponent(memberId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updates),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      setErrorMsg(json.error || "Üye yetkisi güncellenemedi.");
      return;
    }
    setStatusMsg("Üye rolü/durumu güncellendi.");
    await loadOrgData();
  };

  const canManageMl =
    user?.role === "ORG_ADMIN" || user?.role === "COACH";

  useKurumMlEffect(() => {
    if (!canManageMl) return;
    let active = true;
    fetch(
      `/api/ml/artifacts?modelKey=${encodeURIComponent(BASKETBALL_FT_ML_MODEL_KEY)}`,
      { cache: "no-store" }
    )
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as { artifact?: MlModelArtifactRecord | null };
      })
      .then((data) => {
        if (!active) return;
        setMlArtifact(data?.artifact ?? null);
      })
      .catch(() => {
        if (!active) return;
      })
      .finally(() => {
        if (active) setMlLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [canManageMl]);

  const handleTrainBasketballMl = async () => {
    setMlTraining(true);
    setMlMessage(null);
    setMlError(null);
    try {
      const res = await fetch("/api/ml/train", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modelKey: BASKETBALL_FT_ML_MODEL_KEY,
          exerciseId: "basketball_ft",
          testRatio: 0.25,
          l2Lambda: 1.0,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        artifact?: MlModelArtifactRecord;
        split?: { train: number; test: number; total: number };
      };
      if (!res.ok || !data.artifact) {
        setMlError(data.error ?? "Model eğitimi tamamlanamadı.");
        return;
      }
      setMlArtifact(data.artifact);
      const splitInfo = data.split
        ? ` (Eğitim: ${data.split.train}, Test: ${data.split.test})`
        : "";
      setMlMessage(
        `Basketbol serbest atış ML modeli güncellendi: ${data.artifact.version}${splitInfo}.`
      );
      await loadOrgData();
    } catch {
      setMlError("Model eğitimi sırasında bağlantı hatası oluştu.");
    } finally {
      setMlTraining(false);
    }
  };

  if (authLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-slate-500 dark:text-zinc-400">
        Kurumsal çalışma alanı doğrulanıyor...
      </div>
    );
  }

  if (!authenticated || !user || !organization) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-12 sm:px-6 lg:px-8">
        <div className="rounded-lg border border-slate-200/90 bg-white p-8 dark:border-zinc-800 dark:bg-[#18181B]">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-400">
            <Lock className="h-5 w-5" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-slate-900 dark:text-zinc-50">
            Kurumsal Çalışma Alanı Oturumu Gerekli
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-zinc-400">
            {demoAccounts.length > 0
              ? "Kurum ayarları, ekip rolleri ve denetim kayıtlarını görüntülemek için giriş yapın veya aşağıdaki örnek hesaplardan biriyle tek tıkla oturum açın."
              : "Kurum ayarları, ekip rolleri ve denetim kayıtlarını görüntülemek için mevcut kurumsal hesabınızla giriş yapın veya yeni kurum kaydı oluşturun."}
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/giris"
              className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500"
            >
              <span>Giriş / Yeni Kurum Sayfasına Git</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {demoAccounts.length > 0 && (
            <div className="mt-6 border-t border-slate-100 pt-5 dark:border-zinc-800">
              <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Hızlı Demo Oturumu Başlat
              </p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {demoAccounts.map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => void switchDemoAccount(acc.id)}
                    className="rounded-md border border-slate-200 bg-slate-50 p-3 text-left text-xs transition-colors hover:border-blue-600 dark:border-zinc-800 dark:bg-[#121216] dark:hover:border-blue-500"
                  >
                    <span className="font-bold text-slate-900 dark:text-zinc-100">
                      {acc.name}
                    </span>{" "}
                    <span className="font-mono text-[10px] text-blue-700 dark:text-blue-400">
                      ({acc.role})
                    </span>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
                      {acc.organizationName}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  const isAdmin = user.role === "ORG_ADMIN";
  const isStaff = user.role === "ORG_ADMIN" || user.role === "COACH";

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      {/* Üst Başlık ve Aktif Rol */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-6 dark:border-zinc-800">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400">
            {organization.name}
          </p>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-zinc-50">
            Kurum Yönetimi ve Yetki Merkezi
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-zinc-400">
            Aktif kullanıcı:{" "}
            <strong className="text-slate-900 dark:text-zinc-100">
              {user.name}
            </strong>{" "}
            • Rol:{" "}
            <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">
              {user.role}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/giris"
            className="rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:border-blue-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
          >
            Rol / Kurum Değiştir
          </Link>
          <Link
            href="/analiz"
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500"
          >
            <Activity className="h-3.5 w-3.5" />
            <span>Canlı Analizi Başlat</span>
          </Link>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300"
        >
          {errorMsg}
        </div>
      )}

      {statusMsg && (
        <div className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Özet Metrik Kartları */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded border border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#18181B]">
          <span className="text-[11px] font-semibold uppercase text-slate-500 dark:text-zinc-400">
            Lisans Paketi
          </span>
          <p className="mt-1 truncate font-mono text-base font-bold text-slate-900 sm:text-lg dark:text-zinc-50">
            {PLAN_LABELS[organization.planTier]}
          </p>
        </div>
        <div className="rounded border border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#18181B]">
          <span className="text-[11px] font-semibold uppercase text-slate-500 dark:text-zinc-400">
            Takım / Grup
          </span>
          <p className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-zinc-50">
            {overview?.teams.length ?? 0}
          </p>
        </div>
        <div className="rounded border border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#18181B]">
          <span className="text-[11px] font-semibold uppercase text-slate-500 dark:text-zinc-400">
            Aktif Sporcu / Danışan
          </span>
          <p className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-zinc-50">
            {overview?.athletesCount ?? 0}
          </p>
        </div>
        <div className="rounded border border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#18181B]">
          <span className="text-[11px] font-semibold uppercase text-slate-500 dark:text-zinc-400">
            Kurum Analiz Oturumu
          </span>
          <p className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-zinc-50">
            {overview?.sessionsCount ?? 0}
          </p>
        </div>
      </div>

      {!isStaff ? (
        <div className="rounded-lg border border-slate-200/90 bg-white p-6 dark:border-zinc-800 dark:bg-[#18181B]">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-zinc-50">
            <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span>Sporcu / Danışan Hesabı Yetki Sınırı</span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
            Sporcu rolü yalnızca kendi antrenman oturumlarına, analiz
            stüdyosuna ve kişisel PDF raporlarına erişebilir. Diğer ekip
            üyelerinin bilgileri ve kurum ayarları gizlilik gereği kapalıdır.
          </p>
          <p className="mt-3 rounded-md bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 dark:bg-[#121216] dark:text-zinc-300">
            <strong>Kurum KVKK Politikası:</strong>{" "}
            {organization.kvkkVideoPolicyNote}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Sol: Kurum & KVKK Ayarları */}
          <div className="space-y-6 lg:col-span-5">
            <form
              onSubmit={handleSaveOrg}
              className="space-y-4 rounded-lg border border-slate-200/90 bg-white p-6 dark:border-zinc-800 dark:bg-[#18181B]"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 dark:text-zinc-50">
                  Kurum ve KVKK Ayarları
                </h2>
                {!isAdmin && (
                  <span className="rounded-md bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-zinc-800 dark:text-zinc-400">
                    Salt Okunur ({user.role})
                  </span>
                )}
              </div>

              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-slate-700 dark:text-zinc-300">
                  Kurum Adı
                </span>
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  className="w-full rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-zinc-300">
                    Sektör
                  </span>
                  <select
                    disabled={!isAdmin}
                    value={sector}
                    onChange={(e) =>
                      setSector(
                        e.target.value as "clubs" | "clinics" | "studios" | "labs"
                      )
                    }
                    className="w-full rounded-md border border-slate-200 bg-slate-50/70 px-2.5 py-2 text-xs text-slate-900 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  >
                    <option value="clubs">Kulüp / Akademi</option>
                    <option value="clinics">Fizyoterapi Kliniği</option>
                    <option value="studios">Performans Stüdyosu</option>
                    <option value="labs">Üniversite / Lab</option>
                  </select>
                </label>

                <label className="block space-y-1 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-zinc-300">
                    Saklama (Gün)
                  </span>
                  <input
                    type="number"
                    disabled={!isAdmin}
                    min={30}
                    max={3650}
                    value={retentionDays}
                    onChange={(e) => setRetentionDays(Number(e.target.value))}
                    className="w-full rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-mono text-slate-900 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </label>
              </div>

              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-slate-700 dark:text-zinc-300">
                  Kurumsal PDF Başlığı
                </span>
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={whiteLabelTitle}
                  onChange={(e) => setWhiteLabelTitle(e.target.value)}
                  className="w-full rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </label>

              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-slate-700 dark:text-zinc-300">
                  KVKK Video İşleme Politikası Metni
                </span>
                <textarea
                  rows={2}
                  disabled={!isAdmin}
                  value={kvkkNote}
                  onChange={(e) => setKvkkNote(e.target.value)}
                  className="w-full rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </label>

              {isAdmin ? (
                <button
                  type="submit"
                  className="w-full rounded-md bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500"
                >
                  Kurum Ayarlarını Kaydet
                </button>
              ) : (
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Bu ayarları yalnızca Kurum Yöneticisi (ORG_ADMIN) güncelleyebilir.
                </p>
              )}
            </form>

            {/* Denetim Günlüğü (Yalnızca ORG_ADMIN) */}
            {isAdmin && overview && (
              <div className="rounded-lg border border-slate-200/90 bg-white p-6 dark:border-zinc-800 dark:bg-[#18181B]">
                <div className="flex items-center gap-2">
                  <ClipboardList className="h-4 w-4 text-blue-700 dark:text-blue-400" />
                  <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-50">
                    Son Denetim Kayıtları
                  </h2>
                </div>
                <div className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
                  {overview.auditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-md border border-slate-100 bg-slate-50/80 px-3 py-2 text-[11px] dark:border-zinc-800 dark:bg-[#121216]"
                    >
                      <p className="font-semibold text-slate-800 dark:text-zinc-200">
                        {log.summary}
                      </p>
                      <p className="mt-0.5 font-mono text-[10px] text-slate-500 dark:text-zinc-400">
                        {log.actorName} ({log.actorRole}) •{" "}
                        {new Date(log.createdAtIso).toLocaleString("tr-TR")}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Sağ: Ekip & Rol Yönetimi + Demo Talepleri */}
          <div className="space-y-6 lg:col-span-7">
            <div className="rounded-lg border border-slate-200/90 bg-white p-6 dark:border-zinc-800 dark:bg-[#18181B]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-blue-700 dark:text-blue-400" />
                  <h2 className="text-base font-bold text-slate-900 dark:text-zinc-50">
                    Kurum Ekibi ve Rol Yetkileri ({overview?.members.length ?? 0})
                  </h2>
                </div>
              </div>

              {isAdmin && (
                <form
                  onSubmit={handleInviteMember}
                  className="mt-4 grid grid-cols-1 gap-2.5 rounded-lg border border-slate-200/80 bg-slate-50/80 p-4 sm:grid-cols-12 dark:border-zinc-800 dark:bg-[#121216]"
                >
                  <input
                    type="text"
                    required
                    placeholder="Ad Soyad"
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 sm:col-span-3 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                  <input
                    type="email"
                    required
                    placeholder="ekip@kurum.com"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 sm:col-span-4 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as UserRole)}
                    className="rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 sm:col-span-2 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  >
                    <option value="COACH">Antrenör</option>
                    <option value="ORG_ADMIN">Yönetici</option>
                    <option value="ATHLETE">Sporcu</option>
                  </select>
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1.5 rounded-md bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 sm:col-span-3 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>Üye Ekle</span>
                  </button>
                </form>
              )}

              <div className="mt-4 space-y-2.5">
                {(overview?.members ?? []).map((member) => (
                  <div
                    key={member.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200/80 bg-slate-50/50 px-4 py-3 dark:border-zinc-800 dark:bg-[#121216]"
                  >
                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-zinc-100">
                        {member.name}{" "}
                        {member.id === user.id && (
                          <span className="ml-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                            Siz
                          </span>
                        )}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500 dark:text-zinc-400">
                        {member.email}
                        {member.title ? ` • ${member.title}` : ""}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {isAdmin && member.id !== user.id ? (
                        <>
                          <select
                            aria-label={`${member.name} rolü`}
                            value={member.role}
                            onChange={(e) =>
                              void handleUpdateMember(member.id, {
                                role: e.target.value as UserRole,
                              })
                            }
                            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                          >
                            <option value="ORG_ADMIN">ORG_ADMIN</option>
                            <option value="COACH">COACH</option>
                            <option value="ATHLETE">ATHLETE</option>
                          </select>
                          <select
                            aria-label={`${member.name} durumu`}
                            value={member.status}
                            onChange={(e) =>
                              void handleUpdateMember(member.id, {
                                status: e.target.value as MemberStatus,
                              })
                            }
                            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                          >
                            <option value="active">Aktif</option>
                            <option value="invited">Davetli</option>
                            <option value="disabled">Pasif</option>
                          </select>
                        </>
                      ) : (
                        <span className="rounded-md border border-slate-200 bg-white px-2.5 py-1 font-mono text-[10px] font-bold text-blue-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-blue-300">
                          {member.role} • {member.status}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {canManageMl && (
              <div className="rounded border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#18181B]">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-100">
                      Basketbol Serbest Atış ML Modeli (E-02)
                    </h2>
                    <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
                      Kuruma ait basketbol serbest atış oturumlarından Ridge &amp; Lojistik Regresyon ile eğitilen model metrikleri ve güvenlik eşiği durumu.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleTrainBasketballMl}
                    disabled={mlTraining}
                    className="inline-flex items-center gap-2 rounded bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <Activity className="h-3.5 w-3.5" />
                    {mlTraining ? "Eğitiliyor..." : "Modeli Eğit / Güncelle"}
                  </button>
                </div>

                {mlMessage && (
                  <p className="mt-3 rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
                    {mlMessage}
                  </p>
                )}
                {mlError && (
                  <p className="mt-3 rounded border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
                    {mlError}
                  </p>
                )}

                {!mlLoaded && !mlArtifact ? (
                  <p className="mt-4 text-xs text-slate-500 dark:text-zinc-400">
                    Kayıtlı model bilgileri yükleniyor...
                  </p>
                ) : mlArtifact ? (
                  (() => {
                    const compat = checkMlArtifactCompatibility(mlArtifact);
                    const effectiveTestMae =
                      mlArtifact.metrics.testMae ?? mlArtifact.metrics.mae;
                    const effectiveTestR2 =
                      mlArtifact.metrics.testR2 ?? mlArtifact.metrics.r2;
                    const effectiveTestAcc =
                      mlArtifact.metrics.testClassificationAccuracy ??
                      mlArtifact.metrics.classificationAccuracy;
                    const gatesPass =
                      compat.compatible &&
                      mlArtifact.sampleCount >= 8 &&
                      effectiveTestMae <= 18 &&
                      effectiveTestR2 >= 0.2;

                    return (
                      <div className="mt-4 space-y-3">
                        {!compat.compatible && compat.reasonTr && (
                          <div className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300">
                            {compat.reasonTr}
                          </div>
                        )}
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                          <div className="rounded border border-slate-200 bg-slate-50 p-3 dark:border-zinc-800 dark:bg-zinc-900/60">
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                              Sürüm &amp; Örnek
                            </div>
                            <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-zinc-100">
                              {mlArtifact.version}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                              Toplam {mlArtifact.sampleCount}
                              {mlArtifact.metrics.trainSampleCount != null &&
                              mlArtifact.metrics.testSampleCount != null
                                ? ` (${mlArtifact.metrics.trainSampleCount} eğitim / ${mlArtifact.metrics.testSampleCount} test)`
                                : ""}
                            </div>
                          </div>
                          <div className="rounded border border-slate-200 bg-slate-50 p-3 dark:border-zinc-800 dark:bg-zinc-900/60">
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                              Test MAE / RMSE
                            </div>
                            <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-zinc-100">
                              {effectiveTestMae.toFixed(2)} /{" "}
                              {(
                                mlArtifact.metrics.testRmse ??
                                mlArtifact.metrics.rmse
                              ).toFixed(2)}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                              Eşik: MAE ≤ 18.0
                            </div>
                          </div>
                          <div className="rounded border border-slate-200 bg-slate-50 p-3 dark:border-zinc-800 dark:bg-zinc-900/60">
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                              Test R²
                            </div>
                            <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-zinc-100">
                              {effectiveTestR2.toFixed(3)}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                              Eşik: R² ≥ 0.20
                            </div>
                          </div>
                          <div className="rounded border border-slate-200 bg-slate-50 p-3 dark:border-zinc-800 dark:bg-zinc-900/60">
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                              İsabet Sınıflandırma
                            </div>
                            <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-zinc-100">
                              %{Math.round(effectiveTestAcc * 100)}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                              {new Date(mlArtifact.createdAtIso).toLocaleDateString("tr-TR")}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 px-3 py-2 text-xs dark:border-zinc-800">
                          <span
                            className={
                              gatesPass
                                ? "font-medium text-emerald-700 dark:text-emerald-300"
                                : "font-medium text-amber-700 dark:text-amber-300"
                            }
                          >
                            {!compat.compatible
                              ? "Model sürümü güncel özellik tanımıyla uyumsuz — yeniden eğitim beklenene kadar kural motoru kullanılır."
                              : gatesPass
                              ? "Güvenlik eşikleri sağlandı — /analiz oturum özetinde kural skoruyla harmanlanıyor."
                              : "Güvenlik eşiği sağlanamadı (örnek < 8, MAE > 18 veya R² < 0.20) — /analiz ekranında yalnız kural motoru kullanılır."}
                          </span>
                          {!mlArtifact.weights.hasFieldGroundTruth && (
                            <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                              Saha yer-gerçeği (gonyometre/IMU) etiketi henüz yok
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  <p className="mt-4 text-xs text-slate-500 dark:text-zinc-400">
                    Henüz bu kurum için eğitilmiş bir basketbol serbest atış ML modeli bulunmuyor. En az 8 anlamlı oturum kaydedildikten sonra &quot;Modeli Eğit / Güncelle&quot; düğmesiyle başlatabilirsiniz.
                  </p>
                )}
              </div>
            )}

            {isAdmin && canViewDemoRequests && (
              <div className="rounded border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#18181B]">
                <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-50">
                  Sunucuda Kayıtlı Kurumsal Demo Talepleri ({demoRequests.length})
                </h2>
                {demoRequests.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500 dark:text-zinc-400">
                    Henüz sunucuya gönderilmiş demo talebi yok.{" "}
                    <Link
                      href="/demo"
                      className="font-semibold text-blue-700 hover:underline dark:text-blue-400"
                    >
                      /demo
                    </Link>{" "}
                    üzerinden gönderilen talepler burada listelenir.
                  </p>
                ) : (
                  <div className="mt-3 space-y-2">
                    {demoRequests.slice(0, 5).map((req) => (
                      <div
                        key={req.id}
                        className="rounded-md border border-slate-100 bg-slate-50/80 px-3.5 py-2.5 text-xs dark:border-zinc-800 dark:bg-[#121216]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900 dark:text-zinc-100">
                            {req.organization}
                          </span>
                          <span className="font-mono text-[10px] uppercase text-blue-700 dark:text-blue-400">
                            {req.plan} • {req.sector}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-600 dark:text-zinc-400">
                          {req.fullName} ({req.email}) • {req.athleteScale}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
