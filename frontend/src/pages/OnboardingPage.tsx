import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Check } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import { ALL_SPORT_KEYS, SPORTS_MAP } from "../lib/sports";
import type { SportKey } from "../types/mizan";

export function OnboardingPage() {
  const { user, athletes, completeOnboarding, refreshAthletes } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const sportParam = searchParams.get("sport");
  const validPreset =
    sportParam && ALL_SPORT_KEYS.includes(sportParam as SportKey)
      ? (sportParam as SportKey)
      : null;

  const [selected, setSelected] = useState<SportKey[]>(() => {
    const base: SportKey[] = user?.interests?.length
      ? user.interests
      : ["basketball", "pushup"];
    return validPreset && !base.includes(validPreset) ? [...base, validPreset] : base;
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const toggleSport = (key: SportKey) => {
    setError(null);
    setSelected((prev) => {
      if (prev.includes(key)) {
        if (prev.length === 1) {
          setError("Ekranın boş açılmaması için en az bir alan seçili kalmalıdır.");
          return prev;
        }
        return prev.filter((k) => k !== key);
      }
      return [...prev, key];
    });
  };

  const handleSave = async () => {
    if (selected.length === 0) {
      setError("Lütfen en az bir branş veya egzersiz seçin.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await completeOnboarding(selected);
      if (athletes.length === 0 && user) {
        const firstSport = selected[0];
        await api.createAthlete({
          name: user.full_name,
          branch: SPORTS_MAP[firstSport].shortName,
          default_sport: firstSport,
          meta: `${SPORTS_MAP[firstSport].shortName} · Başlangıç Profili`,
          target_accuracy: 90,
        });
        await refreshAthletes();
      }
      navigate(validPreset ? `/analysis?sport=${validPreset}` : "/analysis");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Seçimler kaydedilemedi.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-5 py-12">
      <div
        className="rounded-2xl border p-7"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
          boxShadow: "var(--shadow)",
        }}
      >
        <span className="font-mono-tech text-[11px] font-bold" style={{ color: "var(--emerald-dark)" }}>
          İLK GİRİŞ TERCİHLERİ · ADIM 1/1
        </span>
        <h1 className="font-display mt-1 text-2xl font-extrabold">
          Hangi branş ve egzersizlerle ilgileniyorsunuz?
        </h1>
        <p className="mt-1.5 text-sm" style={{ color: "var(--ink-2)" }}>
          Uygulama yalnızca seçtiğiniz alanlara göre sadeleşir. Seçimleriniz sunucuda saklanır ve
          dilediğiniz zaman Ayarlar sayfasından değiştirilebilir.
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ALL_SPORT_KEYS.map((key) => {
            const spec = SPORTS_MAP[key];
            const isSelected = selected.includes(key);
            return (
              <button
                key={key}
                type="button"
                onClick={() => toggleSport(key)}
                className="flex flex-col justify-between rounded-xl border p-4 text-left transition"
                style={{
                  backgroundColor: isSelected ? "var(--emerald-soft)" : "var(--elevated)",
                  borderColor: isSelected ? "var(--emerald)" : "var(--border)",
                }}
              >
                <div className="flex w-full items-center justify-between">
                  <span
                    className="font-mono-tech text-[10px] font-bold uppercase"
                    style={{ color: isSelected ? "var(--emerald-dark)" : "var(--ink-3)" }}
                  >
                    {spec.categoryLabel}
                  </span>
                  <span
                    className="grid h-5 w-5 place-items-center rounded-md border"
                    style={{
                      backgroundColor: isSelected ? "var(--emerald)" : "var(--surface)",
                      borderColor: isSelected ? "var(--emerald)" : "var(--border-2)",
                      color: "#fff",
                    }}
                  >
                    {isSelected && <Check className="h-3.5 w-3.5" />}
                  </span>
                </div>
                <div className="mt-3">
                  <div className="font-display text-base font-bold" style={{ color: "var(--ink)" }}>
                    {spec.shortName}
                  </div>
                  <div className="text-xs" style={{ color: "var(--ink-2)" }}>
                    {spec.tripletLabel} ({spec.minAngle}°–{spec.maxAngle}°)
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {error && (
          <div
            className="mt-4 rounded-xl border px-4 py-2.5 text-xs font-semibold"
            style={{
              backgroundColor: "var(--amber-soft)",
              borderColor: "var(--amber)",
              color: "var(--amber)",
            }}
          >
            {error}
          </div>
        )}

        <div className="mt-6 flex items-center justify-between gap-4">
          <span className="text-xs" style={{ color: "var(--ink-3)" }}>
            Seçili modül sayısı: <strong>{selected.length}</strong> (En az 1 zorunlu)
          </span>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="rounded-xl px-6 py-2.5 text-sm font-semibold text-white transition hover:opacity-95 disabled:opacity-50"
            style={{ backgroundColor: "var(--emerald)" }}
          >
            {saving ? "Kaydediliyor..." : "Çalışma Alanına Geç →"}
          </button>
        </div>
      </div>
    </div>
  );
}
