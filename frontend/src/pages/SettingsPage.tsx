import { useEffect, useState, type FormEvent } from "react";
import { Check, Plus, Trash2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import { ALL_SPORT_KEYS, SPORTS_MAP } from "../lib/sports";
import type { SportKey } from "../types/mizan";

export function SettingsPage() {
  const {
    user,
    athletes,
    activeAthlete,
    setActiveAthleteId,
    updateInterests,
    refreshAthletes,
  } = useAuth();

  const [selectedInterests, setSelectedInterests] = useState<SportKey[]>(
    user?.interests ?? ALL_SPORT_KEYS,
  );
  const [interestMsg, setInterestMsg] = useState<string | null>(null);
  const [interestErr, setInterestErr] = useState<string | null>(null);

  // Aktif sporcu düzenleme
  const [editName, setEditName] = useState("");
  const [editMeta, setEditMeta] = useState("");
  const [editSport, setEditSport] = useState<SportKey>("basketball");
  const [editMsg, setEditMsg] = useState<string | null>(null);

  // Yeni sporcu ekleme
  const [newName, setNewName] = useState("");
  const [newBranch, setNewBranch] = useState("Basketbol");
  const [newSport, setNewSport] = useState<SportKey>("basketball");
  const [newMeta, setNewMeta] = useState("");
  const [createErr, setCreateErr] = useState<string | null>(null);

  useEffect(() => {
    if (user?.interests) setSelectedInterests(user.interests);
  }, [user]);

  useEffect(() => {
    if (activeAthlete) {
      setEditName(activeAthlete.name);
      setEditMeta(activeAthlete.meta);
      setEditSport(activeAthlete.default_sport);
    }
  }, [activeAthlete]);

  const toggleInterest = (key: SportKey) => {
    setInterestErr(null);
    setInterestMsg(null);
    setSelectedInterests((prev) => {
      if (prev.includes(key)) {
        if (prev.length === 1) {
          setInterestErr("En az bir branş veya egzersiz seçili kalmalıdır.");
          return prev;
        }
        return prev.filter((k) => k !== key);
      }
      return [...prev, key];
    });
  };

  const handleSaveInterests = async () => {
    setInterestErr(null);
    setInterestMsg(null);
    try {
      await updateInterests(selectedInterests);
      setInterestMsg("İlgi alanlarınız sunucuda güncellendi.");
    } catch (err) {
      setInterestErr(err instanceof Error ? err.message : "Güncellenemedi.");
    }
  };

  const handleUpdateAthlete = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeAthlete) return;
    setEditMsg(null);
    await api.updateAthlete(activeAthlete.id, {
      name: editName.trim(),
      meta: editMeta.trim(),
      default_sport: editSport,
      branch: SPORTS_MAP[editSport].shortName,
    });
    await refreshAthletes();
    setEditMsg("Sporcu profili güncellendi.");
  };

  const handleCreateAthlete = async (e: FormEvent) => {
    e.preventDefault();
    setCreateErr(null);
    if (newName.trim().length < 2) {
      setCreateErr("Sporcu adı en az 2 karakter olmalıdır.");
      return;
    }
    try {
      const created = await api.createAthlete({
        name: newName.trim(),
        branch: newBranch.trim() || SPORTS_MAP[newSport].shortName,
        default_sport: newSport,
        meta: newMeta.trim() || `${SPORTS_MAP[newSport].shortName} Sporcusu`,
      });
      await refreshAthletes();
      setActiveAthleteId(created.id);
      setNewName("");
      setNewMeta("");
    } catch (err) {
      setCreateErr(err instanceof Error ? err.message : "Sporcu oluşturulamadı.");
    }
  };

  const handleDeleteAthlete = async (id: number) => {
    await api.deleteAthlete(id);
    await refreshAthletes();
  };

  return (
    <div className="mx-auto max-w-[1260px] space-y-6 px-5 py-6">
      {/* İlgi Alanları */}
      <section
        className="rounded-2xl border p-6"
        style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="font-mono-tech text-[11px] font-bold" style={{ color: "var(--emerald-dark)" }}>
              İLGI ALANLARI VE ÇALIŞMA ALANI SADELEŞTİRME
            </span>
            <h2 className="font-display mt-0.5 text-xl font-extrabold">
              Aktif Branş ve Egzersiz Modülleri
            </h2>
          </div>
          <button
            type="button"
            onClick={() => void handleSaveInterests()}
            className="rounded-xl px-4 py-2 text-xs font-semibold text-white"
            style={{ backgroundColor: "var(--emerald)" }}
          >
            Tercihleri Kaydet
          </button>
        </div>

        <div className="mt-4 grid gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {ALL_SPORT_KEYS.map((key) => {
            const spec = SPORTS_MAP[key];
            const active = selectedInterests.includes(key);
            return (
              <button
                key={key}
                type="button"
                onClick={() => toggleInterest(key)}
                className="flex items-center justify-between rounded-xl border px-3 py-2.5 text-xs font-semibold transition"
                style={{
                  backgroundColor: active ? "var(--emerald-soft)" : "var(--elevated)",
                  borderColor: active ? "var(--emerald)" : "var(--border)",
                  color: active ? "var(--emerald-dark)" : "var(--ink-2)",
                }}
              >
                <span>{spec.shortName}</span>
                {active && <Check className="h-4 w-4" />}
              </button>
            );
          })}
        </div>

        {interestErr && <p className="mt-2 text-xs font-semibold text-red-500">{interestErr}</p>}
        {interestMsg && (
          <p className="mt-2 text-xs font-semibold" style={{ color: "var(--emerald-dark)" }}>
            {interestMsg}
          </p>
        )}
      </section>

      {/* Sporcu Yönetimi */}
      <div className="grid gap-5 lg:grid-cols-2">
        <form
          onSubmit={handleUpdateAthlete}
          className="space-y-4 rounded-2xl border p-6"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
        >
          <span className="font-mono-tech text-[11px] font-bold" style={{ color: "var(--blue)" }}>
            AKTİF SPORCU PROFİLİNİ DÜZENLE
          </span>
          <h3 className="font-display text-lg font-bold">
            {activeAthlete ? activeAthlete.name : "Seçili Sporcu Yok"}
          </h3>

          <div>
            <label className="font-mono-tech mb-1 block text-[11px]" style={{ color: "var(--ink-3)" }}>
              SPORCU ADI SOYADI
            </label>
            <input
              type="text"
              disabled={!activeAthlete}
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-sm"
              style={{ backgroundColor: "var(--elevated)", borderColor: "var(--border-2)", color: "var(--ink)" }}
            />
          </div>

          <div>
            <label className="font-mono-tech mb-1 block text-[11px]" style={{ color: "var(--ink-3)" }}>
              FİZİKSEL BİLGİ / NOT
            </label>
            <input
              type="text"
              disabled={!activeAthlete}
              value={editMeta}
              onChange={(e) => setEditMeta(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-sm"
              style={{ backgroundColor: "var(--elevated)", borderColor: "var(--border-2)", color: "var(--ink)" }}
            />
          </div>

          <div>
            <label className="font-mono-tech mb-1 block text-[11px]" style={{ color: "var(--ink-3)" }}>
              VARSAYILAN BRANŞ
            </label>
            <select
              disabled={!activeAthlete}
              value={editSport}
              onChange={(e) => setEditSport(e.target.value as SportKey)}
              className="w-full rounded-lg border px-3 py-2 text-sm"
              style={{ backgroundColor: "var(--elevated)", borderColor: "var(--border-2)", color: "var(--ink)" }}
            >
              {ALL_SPORT_KEYS.map((k) => (
                <option key={k} value={k}>
                  {SPORTS_MAP[k].name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={!activeAthlete}
            className="rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-45"
            style={{ backgroundColor: "var(--emerald)" }}
          >
            Profili Güncelle
          </button>
          {editMsg && (
            <p className="text-xs font-semibold" style={{ color: "var(--emerald-dark)" }}>
              {editMsg}
            </p>
          )}
        </form>

        <form
          onSubmit={handleCreateAthlete}
          className="space-y-4 rounded-2xl border p-6"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
        >
          <span className="font-mono-tech text-[11px] font-bold" style={{ color: "var(--emerald-dark)" }}>
            YENİ SPORCU EKLE
          </span>
          <h3 className="font-display text-lg font-bold">Sporcu Kaydı Oluştur</h3>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="font-mono-tech mb-1 block text-[11px]" style={{ color: "var(--ink-3)" }}>
                AD SOYAD
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Örn: Zeynep Kaya"
                className="w-full rounded-lg border px-3 py-2 text-sm"
                style={{ backgroundColor: "var(--elevated)", borderColor: "var(--border-2)", color: "var(--ink)" }}
              />
            </div>

            <div>
              <label className="font-mono-tech mb-1 block text-[11px]" style={{ color: "var(--ink-3)" }}>
                BRANŞ ETİKETİ
              </label>
              <input
                type="text"
                value={newBranch}
                onChange={(e) => setNewBranch(e.target.value)}
                placeholder="Örn: Tenis"
                className="w-full rounded-lg border px-3 py-2 text-sm"
                style={{ backgroundColor: "var(--elevated)", borderColor: "var(--border-2)", color: "var(--ink)" }}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="font-mono-tech mb-1 block text-[11px]" style={{ color: "var(--ink-3)" }}>
                VARSAYILAN MODÜL
              </label>
              <select
                value={newSport}
                onChange={(e) => setNewSport(e.target.value as SportKey)}
                className="w-full rounded-lg border px-3 py-2 text-sm"
                style={{ backgroundColor: "var(--elevated)", borderColor: "var(--border-2)", color: "var(--ink)" }}
              >
                {ALL_SPORT_KEYS.map((k) => (
                  <option key={k} value={k}>
                    {SPORTS_MAP[k].name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="font-mono-tech mb-1 block text-[11px]" style={{ color: "var(--ink-3)" }}>
                YAŞ / BOY / NOT
              </label>
              <input
                type="text"
                value={newMeta}
                onChange={(e) => setNewMeta(e.target.value)}
                placeholder="Örn: 19 Yaş · 1.74 m"
                className="w-full rounded-lg border px-3 py-2 text-sm"
                style={{ backgroundColor: "var(--elevated)", borderColor: "var(--border-2)", color: "var(--ink)" }}
              />
            </div>
          </div>

          {createErr && <p className="text-xs font-semibold text-red-500">{createErr}</p>}

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
            style={{ backgroundColor: "var(--dark-btn)", color: "var(--dark-btn-ink)" }}
          >
            <Plus className="h-4 w-4" />
            Yeni Sporcu Ekle
          </button>

          {athletes.length > 0 && (
            <div className="border-t pt-4" style={{ borderColor: "var(--border)" }}>
              <span className="font-mono-tech mb-2 block text-[10.5px] font-bold" style={{ color: "var(--ink-3)" }}>
                KAYITLI SPORCULARINIZ ({athletes.length})
              </span>
              <div className="space-y-1.5">
                {athletes.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
                    style={{ backgroundColor: "var(--elevated)", borderColor: "var(--border)" }}
                  >
                    <div>
                      <strong style={{ color: "var(--ink)" }}>{a.name}</strong>{" "}
                      <span style={{ color: "var(--ink-3)" }}>({a.branch})</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteAthlete(a.id)}
                      className="text-red-500 hover:opacity-80"
                      title="Sporcuyu Sil"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
