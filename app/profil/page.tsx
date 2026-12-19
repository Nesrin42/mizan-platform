"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Moon, Save, Sun, User } from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { useMizanData } from "@/hooks/useMizanData";
import { useWorkspaceAuth } from "@/hooks/useWorkspaceAuth";
import { EXERCISE_LIST } from "@/lib/exercises";
import type { AthleteLevel, AthleteProfile, ExerciseId } from "@/lib/types";

const LEVELS: AthleteLevel[] = ["Başlangıç", "Orta Seviye", "İleri Seviye"];

function ProfileEditorForm({
  initialProfile,
  initialPreferredBranches,
  onSave,
  onUpdatePreferredBranches,
}: {
  initialProfile: AthleteProfile;
  initialPreferredBranches: ExerciseId[];
  onSave: (updated: AthleteProfile) => void;
  onUpdatePreferredBranches: (branches: ExerciseId[]) => void;
}) {
  const [form, setForm] = useState<AthleteProfile>(initialProfile);
  const [visibleBranches, setVisibleBranches] = useState<ExerciseId[]>(
    initialPreferredBranches
  );
  const [branchMinWarning, setBranchMinWarning] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const { theme, setTheme } = useTheme();

  const toggleVisibleBranch = (branchId: ExerciseId) => {
    setBranchMinWarning(false);
    const active = visibleBranches.includes(branchId);
    if (active) {
      if (visibleBranches.length <= 1) {
        setBranchMinWarning(true);
        return;
      }
      const next = visibleBranches.filter((id) => id !== branchId);
      setVisibleBranches(next);
      onUpdatePreferredBranches(next);
    } else {
      const next = [...visibleBranches, branchId];
      setVisibleBranches(next);
      onUpdatePreferredBranches(next);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdatePreferredBranches(visibleBranches);
    onSave(form);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2600);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-6 rounded-lg border border-slate-200/90 bg-white p-6 dark:border-zinc-800 dark:bg-[#18181B]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-zinc-800">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-blue-700 text-white dark:bg-blue-600 dark:text-white">
            <User className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-zinc-50">
              Sporcu Profili ve Cihaz Ayarları
            </h1>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Fiziksel ölçütler, haftalık hedefler, sesli koçluk ve tema
              tercihleri.
            </p>
          </div>
        </div>
      </div>

      {/* Kişisel Bilgiler */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="athlete-name"
            className="block text-xs font-semibold text-slate-700 dark:text-zinc-300"
          >
            Ad Soyad
          </label>
          <input
            id="athlete-name"
            type="text"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="mt-1.5 w-full rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-[#121216] dark:text-zinc-100 dark:focus:border-blue-500"
          />
        </div>

        <div>
          <label
            htmlFor="athlete-level"
            className="block text-xs font-semibold text-slate-700 dark:text-zinc-300"
          >
            Antrenman Seviyesi
          </label>
          <select
            id="athlete-level"
            value={form.level}
            onChange={(e) =>
              setForm({ ...form, level: e.target.value as AthleteLevel })
            }
            className="mt-1.5 w-full rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-[#121216] dark:text-zinc-100 dark:focus:border-blue-500"
          >
            {LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {lvl}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="athlete-branch"
            className="block text-xs font-semibold text-slate-700 dark:text-zinc-300"
          >
            Öncelikli Branş
          </label>
          <select
            id="athlete-branch"
            value={form.primaryBranch}
            onChange={(e) =>
              setForm({ ...form, primaryBranch: e.target.value as ExerciseId })
            }
            className="mt-1.5 w-full rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-[#121216] dark:text-zinc-100 dark:focus:border-blue-500"
          >
            {EXERCISE_LIST.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.label}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div>
            <label
              htmlFor="athlete-age"
              className="block text-xs font-semibold text-slate-700 dark:text-zinc-300"
            >
              Yaş
            </label>
            <input
              id="athlete-age"
              type="number"
              min={10}
              max={90}
              value={form.age}
              onChange={(e) =>
                setForm({ ...form, age: Number(e.target.value) || 18 })
              }
              className="mt-1.5 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-[#121216] dark:text-zinc-100 dark:focus:border-blue-500"
            />
          </div>
          <div>
            <label
              htmlFor="athlete-height"
              className="block text-xs font-semibold text-slate-700 dark:text-zinc-300"
            >
              Boy (cm)
            </label>
            <input
              id="athlete-height"
              type="number"
              min={120}
              max={230}
              value={form.heightCm}
              onChange={(e) =>
                setForm({ ...form, heightCm: Number(e.target.value) || 175 })
              }
              className="mt-1.5 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-[#121216] dark:text-zinc-100 dark:focus:border-blue-500"
            />
          </div>
          <div>
            <label
              htmlFor="athlete-weight"
              className="block text-xs font-semibold text-slate-700 dark:text-zinc-300"
            >
              Kilo (kg)
            </label>
            <input
              id="athlete-weight"
              type="number"
              min={35}
              max={180}
              value={form.weightKg}
              onChange={(e) =>
                setForm({ ...form, weightKg: Number(e.target.value) || 70 })
              }
              className="mt-1.5 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-[#121216] dark:text-zinc-100 dark:focus:border-blue-500"
            />
          </div>
        </div>
      </div>

      {/* Haftalık Hedef Halkası Ayarları */}
      <div className="grid grid-cols-1 gap-4 rounded-lg border border-slate-200/80 bg-slate-50/70 p-4 sm:grid-cols-2 dark:border-zinc-800 dark:bg-[#121216]">
        <div>
          <label
            htmlFor="goal-sessions"
            className="block text-xs font-semibold text-slate-700 dark:text-zinc-300"
          >
            Haftalık Oturum Hedefi
          </label>
          <input
            id="goal-sessions"
            type="number"
            min={1}
            max={21}
            value={form.weeklySessionGoal}
            onChange={(e) =>
              setForm({
                ...form,
                weeklySessionGoal: Math.max(1, Number(e.target.value) || 1),
              })
            }
            className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-blue-500"
          />
        </div>
        <div>
          <label
            htmlFor="goal-reps"
            className="block text-xs font-semibold text-slate-700 dark:text-zinc-300"
          >
            Haftalık Toplam Tekrar Hedefi
          </label>
          <input
            id="goal-reps"
            type="number"
            min={10}
            max={1000}
            value={form.weeklyRepsGoal}
            onChange={(e) =>
              setForm({
                ...form,
                weeklyRepsGoal: Math.max(10, Number(e.target.value) || 10),
              })
            }
            className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-blue-500"
          />
        </div>
      </div>

      {/* Görünüm, Ses ve Kamera Tercihleri */}
      <div className="space-y-4 rounded-lg border border-slate-200/80 bg-slate-50/70 p-4 dark:border-zinc-800 dark:bg-[#121216]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
              Arayüz Teması
            </p>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              Gün Işığı Spor Stüdyosu veya Gece Performans Laboratuvarı
            </p>
          </div>
          <div className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-white p-1 dark:border-zinc-700 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => setTheme("light")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                theme === "light"
                  ? "bg-blue-700 text-white"
                  : "text-slate-600 dark:text-zinc-400"
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              <span>Açık Mod</span>
            </button>
            <button
              type="button"
              onClick={() => setTheme("dark")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                theme === "dark"
                  ? "bg-blue-700 text-white"
                  : "text-slate-600 dark:text-zinc-400"
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              <span>Koyu Mod</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-3 dark:border-zinc-800">
          <div>
            <p className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
              Türkçe Sesli Koçluk Konuşma Hızı
            </p>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              Tarayıcı ses sentezi temposu ({form.speechRate.toFixed(1)}x)
            </p>
          </div>
          <input
            type="range"
            min={0.8}
            max={1.3}
            step={0.1}
            value={form.speechRate}
            onChange={(e) =>
              setForm({ ...form, speechRate: Number(e.target.value) })
            }
            className="w-40 accent-blue-700 dark:accent-blue-500"
            aria-label="Sesli koçluk hızı"
          />
        </div>

        <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-slate-200/70 pt-3 dark:border-zinc-800">
          <div>
            <span className="block text-xs font-semibold text-slate-900 dark:text-zinc-100">
              Ön Kamera Ayna Görünümü
            </span>
            <span className="block text-[11px] text-slate-500 dark:text-zinc-400">
              Canlı kamera akışı ve iskelet çizimini yatay eksende aynalar.
            </span>
          </div>
          <input
            type="checkbox"
            checked={form.mirrorCamera}
            onChange={(e) =>
              setForm({ ...form, mirrorCamera: e.target.checked })
            }
            className="h-4 w-4 rounded accent-blue-700 dark:accent-blue-500"
          />
        </label>

        {/* E-07: Analiz Stüdyosu Branş Görünürlük Anahtarları */}
        <div className="space-y-2.5 border-t border-slate-200/70 pt-3 dark:border-zinc-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                Analiz Stüdyosu Branş Görünürlüğü (İlgi Alanlarınız)
              </p>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                Stüdyoda yalnızca seçtiğiniz branş sekmeleri gösterilir (en az 1 branş açık kalmalıdır).
              </p>
            </div>
            {branchMinWarning && (
              <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                En az 1 branş açık kalmalıdır.
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {EXERCISE_LIST.map((ex) => {
              const enabled = visibleBranches.includes(ex.id);
              return (
                <label
                  key={ex.id}
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs font-medium transition-colors ${
                    enabled
                      ? "border-blue-200 bg-blue-50/60 text-slate-900 dark:border-blue-800 dark:bg-blue-950/30 dark:text-zinc-100"
                      : "border-slate-200 bg-white text-slate-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
                  }`}
                >
                  <span>{ex.label}</span>
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={() => toggleVisibleBranch(ex.id)}
                    className="h-4 w-4 rounded accent-blue-700 dark:accent-blue-500"
                  />
                </label>
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between pt-1">
        <div>
          {savedNotice && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-400">
              <Check className="h-4 w-4" />
              Profil ve cihaz ayarları kaydedildi.
            </span>
          )}
        </div>

        <button
          type="submit"
          className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500"
        >
          <Save className="h-4 w-4" />
          <span>Ayarları Kaydet</span>
        </button>
      </div>
    </form>
  );
}

export default function ProfilPage() {
  const router = useRouter();
  const { authenticated, loading } = useWorkspaceAuth();
  const {
    profile,
    preferredBranches,
    updateProfile,
    updatePreferredBranches,
  } = useMizanData();

  useEffect(() => {
    if (!loading && !authenticated) {
      router.replace("/giris");
    }
  }, [authenticated, loading, router]);

  if (loading || !authenticated) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8 text-sm text-slate-500 sm:px-6 lg:px-8 dark:text-zinc-400">
        Giriş sayfasına yönlendiriliyorsunuz...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
      <ProfileEditorForm
        key={`${profile.name}-${profile.level}-${profile.primaryBranch}-${profile.weeklySessionGoal}`}
        initialProfile={profile}
        initialPreferredBranches={preferredBranches}
        onSave={updateProfile}
        onUpdatePreferredBranches={updatePreferredBranches}
      />
    </div>
  );
}
