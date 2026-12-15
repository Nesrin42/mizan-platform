"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  FolderPlus,
  Lock,
  Play,
  Search,
  UserPlus,
  Users,
} from "lucide-react";
import { useMizanData } from "@/hooks/useMizanData";
import { useWorkspaceAuth } from "@/hooks/useWorkspaceAuth";
import { EXERCISE_LIST, EXERCISES } from "@/lib/exercises";
import type { AthleteLevel, ExerciseId, RosterAthlete, Team } from "@/lib/types";

export default function SporcularPage() {
  const {
    authenticated,
    loading: authLoading,
    user,
    organization,
    demoAccounts,
    switchDemoAccount,
  } = useWorkspaceAuth();
  const { sessions } = useMizanData();

  const [athletes, setAthletes] = useState<RosterAthlete[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [teamFilter, setTeamFilter] = useState<string>("all");
  const [branchFilter, setBranchFilter] = useState<ExerciseId | "all">("all");
  const [statusFilter, setStatusFilter] = useState<"active" | "archived" | "all">("active");

  const [showAddAthlete, setShowAddAthlete] = useState(false);
  const [showAddTeam, setShowAddTeam] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Yeni sporcu formu
  const [fullName, setFullName] = useState("");
  const [birthYear, setBirthYear] = useState(2003);
  const [heightCm, setHeightCm] = useState(176);
  const [weightKg, setWeightKg] = useState(70);
  const [primaryBranch, setPrimaryBranch] = useState<ExerciseId>("pushup");
  const [level, setLevel] = useState<AthleteLevel>("Orta Seviye");
  const [teamId, setTeamId] = useState("");
  const [injuryNotes, setInjuryNotes] = useState("");

  // Yeni takım formu
  const [teamName, setTeamName] = useState("");
  const [teamBranch, setTeamBranch] = useState<ExerciseId | "mixed">("mixed");
  const [teamSeason, setTeamSeason] = useState("2026-2027");

  const loadRoster = useCallback(async () => {
    if (!authenticated) return;
    setLoadingData(true);
    try {
      const [athRes, teamRes] = await Promise.all([
        fetch("/api/athletes", { cache: "no-store" }),
        fetch("/api/teams", { cache: "no-store" }),
      ]);
      if (athRes.ok) {
        const athJson = (await athRes.json()) as { athletes?: RosterAthlete[] };
        setAthletes(athJson.athletes ?? []);
      }
      if (teamRes.ok) {
        const teamJson = (await teamRes.json()) as { teams?: Team[] };
        setTeams(teamJson.teams ?? []);
      }
    } finally {
      setLoadingData(false);
    }
  }, [authenticated]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadRoster();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadRoster, organization?.id, user?.id]);

  const handleCreateAthlete = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    const res = await fetch("/api/athletes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName,
        birthYear,
        heightCm,
        weightKg,
        primaryBranch,
        level,
        teamId: teamId || undefined,
        injuryNotes: injuryNotes || undefined,
      }),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      setErrorMsg(json.error || "Sporcu eklenemedi.");
      return;
    }
    setFullName("");
    setInjuryNotes("");
    setShowAddAthlete(false);
    setStatusMsg("Sporcu / danışan kadroya eklendi.");
    await loadRoster();
  };

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    const res = await fetch("/api/teams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: teamName,
        branch: teamBranch,
        season: teamSeason,
      }),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      setErrorMsg(json.error || "Takım oluşturulamadı.");
      return;
    }
    setTeamName("");
    setShowAddTeam(false);
    setStatusMsg("Yeni takım / grup oluşturuldu.");
    await loadRoster();
  };

  const filteredAthletes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return athletes.filter((a) => {
      if (statusFilter !== "all" && a.status !== statusFilter) return false;
      if (teamFilter !== "all" && a.teamId !== teamFilter) return false;
      if (branchFilter !== "all" && a.primaryBranch !== branchFilter) return false;
      if (q && !a.fullName.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [athletes, branchFilter, searchQuery, statusFilter, teamFilter]);

  const sessionStatsByAthlete = useMemo(() => {
    const map = new Map<string, { count: number; avgScore: number | null; latestIso?: string }>();
    for (const s of sessions) {
      if (!s.athleteId) continue;
      const cur = map.get(s.athleteId) ?? { count: 0, avgScore: null, latestIso: undefined };
      const nextCount = cur.count + 1;
      const prevSum = (cur.avgScore ?? 0) * cur.count;
      const latestIso =
        !cur.latestIso || new Date(s.dateIso) > new Date(cur.latestIso)
          ? s.dateIso
          : cur.latestIso;
      map.set(s.athleteId, {
        count: nextCount,
        avgScore: Math.round((prevSum + s.formScore) / nextCount),
        latestIso,
      });
    }
    return map;
  }, [sessions]);

  if (authLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-slate-500 dark:text-zinc-400">
        Sporcu kadrosu yükleniyor...
      </div>
    );
  }

  if (!authenticated || !user || !organization) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-12 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-slate-200/90 bg-white p-8 shadow-xs dark:border-zinc-800 dark:bg-[#18181B]">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-orange-50 text-orange-600 dark:bg-cyan-500/15 dark:text-cyan-400">
            <Lock className="h-5 w-5" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-slate-900 dark:text-zinc-50">
            Sporcu Kadrosu İçin Kurumsal Oturum Gerekli
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-zinc-400">
            Kurumunuzun sporcu/danışan kadrosunu yönetmek, analiz başlatmak ve
            detay raporlarını görmek için giriş yapın veya demo hesabı seçin.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href="/giris"
              className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-5 py-2.5 text-xs font-semibold text-white hover:bg-orange-600 dark:bg-cyan-500 dark:text-zinc-950 dark:hover:bg-cyan-400"
            >
              <span>Kurumsal Giriş Yap</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          {demoAccounts.length > 0 && (
            <div className="mt-6 grid grid-cols-1 gap-2.5 border-t border-slate-100 pt-5 sm:grid-cols-2 dark:border-zinc-800">
              {demoAccounts.map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => void switchDemoAccount(acc.id)}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-left text-xs transition-colors hover:border-orange-300 dark:border-zinc-800 dark:bg-[#121216] dark:hover:border-cyan-500/50"
                >
                  <span className="font-bold text-slate-900 dark:text-zinc-100">
                    {acc.name}
                  </span>{" "}
                  <span className="font-mono text-[10px] text-blue-700 dark:text-cyan-400">
                    ({acc.role})
                  </span>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
                    {acc.organizationName}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  const isStaff = user.role === "ORG_ADMIN" || user.role === "COACH";

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      {/* Üst Başlık */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200/90 pb-6 dark:border-zinc-800">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-700 dark:border-cyan-500/30 dark:bg-cyan-500/10 dark:text-cyan-300">
            <Users className="h-3.5 w-3.5" />
            <span>{organization.name} • Sporcu & Danışan Kadrosu</span>
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-zinc-50">
            Sporcu Yönetimi ve Analiz Başlatıcı
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-zinc-400">
            {isStaff
              ? "Sporcu seçin, performans geçmişini inceleyin veya doğrudan sporcu adına canlı kamera analizi başlatın."
              : "Kendi sporcu profiliniz ve analiz kısayollarınız aşağıda listelenir."}
          </p>
        </div>

        {isStaff && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setShowAddTeam((p) => !p);
                setShowAddAthlete(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:border-blue-300 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              <span>Yeni Takım</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowAddAthlete((p) => !p);
                setShowAddTeam(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-600 dark:bg-cyan-500 dark:text-zinc-950 dark:hover:bg-cyan-400"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Yeni Sporcu Ekle</span>
            </button>
          </div>
        )}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300"
        >
          {errorMsg}
        </div>
      )}

      {statusMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Yeni Takım Formu */}
      {isStaff && showAddTeam && (
        <form
          onSubmit={handleCreateTeam}
          className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:grid-cols-12 dark:border-zinc-800 dark:bg-[#18181B]"
        >
          <input
            type="text"
            required
            placeholder="Takım / Grup Adı (Örn. A Takım Kadın Voleybol)"
            value={teamName}
            onChange={(e) => setTeamName(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 sm:col-span-5 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
          <select
            value={teamBranch}
            onChange={(e) => setTeamBranch(e.target.value as ExerciseId | "mixed")}
            className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 sm:col-span-3 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          >
            <option value="mixed">Karma / Genel Kondisyon</option>
            {EXERCISE_LIST.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.label}
              </option>
            ))}
          </select>
          <input
            type="text"
            placeholder="Sezon (2026-2027)"
            value={teamSeason}
            onChange={(e) => setTeamSeason(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 sm:col-span-2 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
          <button
            type="submit"
            className="rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 sm:col-span-2 dark:bg-cyan-500 dark:text-zinc-950"
          >
            Takımı Kaydet
          </button>
        </form>
      )}

      {/* Yeni Sporcu Formu */}
      {isStaff && showAddAthlete && (
        <form
          onSubmit={handleCreateAthlete}
          className="space-y-4 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-[#18181B]"
        >
          <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-50">
            Yeni Sporcu / Danışan Kaydı
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-slate-700 dark:text-zinc-300">
                Ad Soyad *
              </span>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Örn. Mert Arslan"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-slate-700 dark:text-zinc-300">
                Öncelikli Branş
              </span>
              <select
                value={primaryBranch}
                onChange={(e) => setPrimaryBranch(e.target.value as ExerciseId)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              >
                {EXERCISE_LIST.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-slate-700 dark:text-zinc-300">
                Seviye
              </span>
              <select
                value={level}
                onChange={(e) => setLevel(e.target.value as AthleteLevel)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              >
                <option value="Başlangıç">Başlangıç</option>
                <option value="Orta Seviye">Orta Seviye</option>
                <option value="İleri Seviye">İleri Seviye</option>
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-slate-700 dark:text-zinc-300">
                Takım / Grup
              </span>
              <select
                value={teamId}
                onChange={(e) => setTeamId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              >
                <option value="">Takımsız / Bireysel</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-slate-700 dark:text-zinc-300">
                Doğum Yılı
              </span>
              <input
                type="number"
                value={birthYear}
                onChange={(e) => setBirthYear(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-mono text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-slate-700 dark:text-zinc-300">
                Boy (cm)
              </span>
              <input
                type="number"
                value={heightCm}
                onChange={(e) => setHeightCm(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-mono text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-slate-700 dark:text-zinc-300">
                Kilo (kg)
              </span>
              <input
                type="number"
                value={weightKg}
                onChange={(e) => setWeightKg(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-mono text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-slate-700 dark:text-zinc-300">
                Sakatlık / Klinik Not (Opsiyonel)
              </span>
              <input
                type="text"
                value={injuryNotes}
                onChange={(e) => setInjuryNotes(e.target.value)}
                placeholder="Örn. Sol diz stabilizasyon takibi"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </label>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="rounded-xl bg-orange-500 px-5 py-2 text-xs font-semibold text-white hover:bg-orange-600 dark:bg-cyan-500 dark:text-zinc-950"
            >
              Sporcuyu Kaydet
            </button>
            <button
              type="button"
              onClick={() => setShowAddAthlete(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 dark:border-zinc-700 dark:text-zinc-300"
            >
              Vazgeç
            </button>
          </div>
        </form>
      )}

      {/* Filtre Şeridi */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-4 dark:border-zinc-800 dark:bg-[#18181B]">
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 focus-within:border-orange-400 dark:border-zinc-700 dark:bg-zinc-900">
          <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Sporcu adı ara..."
            className="w-full bg-transparent text-xs text-slate-900 outline-none dark:text-zinc-100"
          />
        </div>

        <select
          aria-label="Takım filtresi"
          value={teamFilter}
          onChange={(e) => setTeamFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
        >
          <option value="all">Tüm Takımlar ({teams.length})</option>
          {teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Branş filtresi"
          value={branchFilter}
          onChange={(e) => setBranchFilter(e.target.value as ExerciseId | "all")}
          className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
        >
          <option value="all">Tüm Branşlar</option>
          {EXERCISE_LIST.map((ex) => (
            <option key={ex.id} value={ex.id}>
              {ex.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Durum filtresi"
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as "active" | "archived" | "all")
          }
          className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
        >
          <option value="active">Aktif Sporcular</option>
          <option value="archived">Arşivlenenler</option>
          <option value="all">Tüm Durumlar</option>
        </select>
      </div>

      {/* Sporcu Kartları */}
      {loadingData ? (
        <p className="text-xs text-slate-500 dark:text-zinc-400">
          Kadro verileri getiriliyor...
        </p>
      ) : filteredAthletes.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/90 bg-white p-8 text-center text-xs text-slate-500 dark:border-zinc-800 dark:bg-[#18181B] dark:text-zinc-400">
          Seçili filtrelere uygun sporcu / danışan bulunamadı.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredAthletes.map((athlete) => {
            const team = teams.find((t) => t.id === athlete.teamId);
            const stat = sessionStatsByAthlete.get(athlete.id);
            return (
              <article
                key={athlete.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition-all hover:border-orange-300 dark:border-zinc-800 dark:bg-[#18181B] dark:hover:border-cyan-500/50"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-base font-bold text-slate-900 dark:text-zinc-50">
                        {athlete.fullName}
                      </h2>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                        {team ? team.name : "Bireysel"} • {athlete.level}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-zinc-800 dark:text-zinc-300">
                      {EXERCISES[athlete.primaryBranch].label}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50/90 p-2.5 text-center text-[11px] dark:bg-[#121216]">
                    <div>
                      <span className="text-slate-500 dark:text-zinc-400">Boy/Kilo</span>
                      <p className="font-mono font-semibold text-slate-900 dark:text-zinc-100">
                        {athlete.heightCm}/{athlete.weightKg}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-zinc-400">Seans</span>
                      <p className="font-mono font-semibold text-slate-900 dark:text-zinc-100">
                        {stat?.count ?? 0}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-zinc-400">Ort. Form</span>
                      <p className="font-mono font-semibold text-orange-600 dark:text-cyan-400">
                        {stat?.avgScore !== null && stat?.avgScore !== undefined
                          ? `${stat.avgScore} p`
                          : "--"}
                      </p>
                    </div>
                  </div>

                  {athlete.injuryNotes && (
                    <p className="rounded-xl border border-amber-200/70 bg-amber-50/60 px-3 py-2 text-[11px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                      {athlete.injuryNotes}
                    </p>
                  )}
                </div>

                <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3.5 dark:border-zinc-800">
                  <Link
                    href={`/analiz?athleteId=${athlete.id}&brans=${athlete.primaryBranch}`}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-orange-500 px-3 py-2 text-xs font-semibold text-white hover:bg-orange-600 dark:bg-cyan-500 dark:text-zinc-950 dark:hover:bg-cyan-400"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>Analiz Başlat</span>
                  </Link>
                  <Link
                    href={`/sporcular/${athlete.id}`}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                  >
                    <Activity className="h-3.5 w-3.5" />
                    <span>Detay</span>
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
