"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  Circle,
  Clock,
  Layers,
} from "lucide-react";
import { useMizanData } from "@/hooks/useMizanData";
import { useWorkspaceAuth } from "@/hooks/useWorkspaceAuth";
import { EXERCISE_LIST, WEEKLY_PROGRAM_BY_LEVEL } from "@/lib/exercises";
import type {
  AthleteLevel,
  ExerciseId,
  ProgramAssignment,
  RosterAthlete,
} from "@/lib/types";

const LEVELS: AthleteLevel[] = ["Başlangıç", "Orta Seviye", "İleri Seviye"];

export default function ProgramPage() {
  const { profile, completedPlanIds, togglePlanCompleted } = useMizanData();
  const { authenticated, user, organization } = useWorkspaceAuth();
  const [selectedLevel, setSelectedLevel] = useState<AthleteLevel | null>(null);

  const [assignments, setAssignments] = useState<ProgramAssignment[]>([]);
  const [athletes, setAthletes] = useState<RosterAthlete[]>([]);
  const [asgAthleteId, setAsgAthleteId] = useState("");
  const [asgExerciseId, setAsgExerciseId] = useState<ExerciseId>("pushup");
  const [asgTitle, setAsgTitle] = useState("");
  const [asgSets, setAsgSets] = useState(3);
  const [asgReps, setAsgReps] = useState("12 tekrar");
  const [asgMsg, setAsgMsg] = useState<string | null>(null);

  const isStaff = user?.role === "ORG_ADMIN" || user?.role === "COACH";

  const loadAssignments = useCallback(async () => {
    if (!authenticated) return;
    const [asgRes, athRes] = await Promise.all([
      fetch("/api/assignments", { cache: "no-store" }),
      fetch("/api/athletes", { cache: "no-store" }),
    ]);
    if (asgRes.ok) {
      const json = (await asgRes.json()) as { assignments?: ProgramAssignment[] };
      setAssignments(json.assignments ?? []);
    }
    if (athRes.ok) {
      const json = (await athRes.json()) as { athletes?: RosterAthlete[] };
      const active = (json.athletes ?? []).filter((a) => a.status === "active");
      setAthletes(active);
      if (active.length > 0) {
        setAsgAthleteId((prev) =>
          prev && active.some((a) => a.id === prev) ? prev : active[0].id
        );
      }
    }
  }, [authenticated]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadAssignments();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadAssignments, organization?.id, user?.id]);

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAsgMsg(null);
    const res = await fetch("/api/assignments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        athleteId: asgAthleteId,
        exerciseId: asgExerciseId,
        title: asgTitle,
        sets: asgSets,
        repsOrDuration: asgReps,
      }),
    });
    if (res.ok) {
      setAsgTitle("");
      setAsgMsg("Görev sporcuya başarıyla atandı.");
      await loadAssignments();
    }
  };

  const handleToggleAssignment = async (item: ProgramAssignment) => {
    const nextStatus = item.status === "completed" ? "assigned" : "completed";
    const res = await fetch(`/api/assignments/${encodeURIComponent(item.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      await loadAssignments();
    }
  };

  const b2bCompletedCount = assignments.filter(
    (a) => a.status === "completed"
  ).length;
  const b2bCompliancePct =
    assignments.length > 0
      ? Math.round((b2bCompletedCount / assignments.length) * 100)
      : 0;

  const activeLevel = selectedLevel ?? profile.level;
  const planItems = WEEKLY_PROGRAM_BY_LEVEL[activeLevel];
  const completedCount = planItems.filter((item) =>
    completedPlanIds.includes(item.id)
  ).length;
  const progressPct =
    planItems.length > 0
      ? Math.round((completedCount / planItems.length) * 100)
      : 0;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      {/* Kurumsal Program Atamaları ve Uyum Takibi */}
      {authenticated && organization && (
        <section className="space-y-4 rounded border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#18181B]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                {organization.name} • Program Atama ve Uyum
              </p>
              <h2 className="mt-1 text-lg font-bold text-slate-900 dark:text-zinc-50">
                Kurumsal Görev Listesi ({b2bCompletedCount}/{assignments.length} • %
                {b2bCompliancePct} uyum)
              </h2>
            </div>
          </div>

          {isStaff && athletes.length > 0 && (
            <form
              onSubmit={handleAssignSubmit}
              className="grid grid-cols-1 gap-2.5 rounded border border-slate-200 bg-slate-50 p-4 sm:grid-cols-12 dark:border-zinc-800 dark:bg-[#121216]"
            >
              <label className="space-y-1 sm:col-span-3">
                <span className="block text-[10px] font-semibold uppercase text-slate-500 dark:text-zinc-400">
                  Sporcu
                </span>
                <select
                  aria-label="Hedef sporcu"
                  value={asgAthleteId}
                  onChange={(e) => setAsgAthleteId(e.target.value)}
                  className="w-full rounded border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                >
                  {athletes.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.fullName}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="block text-[10px] font-semibold uppercase text-slate-500 dark:text-zinc-400">
                  Branş
                </span>
                <select
                  aria-label="Egzersiz"
                  value={asgExerciseId}
                  onChange={(e) => setAsgExerciseId(e.target.value as ExerciseId)}
                  className="w-full rounded border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                >
                  {EXERCISE_LIST.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 sm:col-span-3">
                <span className="block text-[10px] font-semibold uppercase text-slate-500 dark:text-zinc-400">
                  Görev Başlığı
                </span>
                <input
                  type="text"
                  required
                  value={asgTitle}
                  onChange={(e) => setAsgTitle(e.target.value)}
                  placeholder="Görev başlığı..."
                  className="w-full rounded border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </label>
              <label className="space-y-1 sm:col-span-1">
                <span className="block text-[10px] font-semibold uppercase text-slate-500 dark:text-zinc-400">
                  Set
                </span>
                <input
                  type="number"
                  aria-label="Set sayısı"
                  min={1}
                  max={20}
                  value={asgSets}
                  onChange={(e) => setAsgSets(Number(e.target.value))}
                  className="w-full rounded border border-slate-200 bg-white px-2.5 py-2 text-xs font-mono text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </label>
              <label className="space-y-1 sm:col-span-1">
                <span className="block text-[10px] font-semibold uppercase text-slate-500 dark:text-zinc-400">
                  Hedef
                </span>
                <input
                  type="text"
                  aria-label="Tekrar veya süre hedefi"
                  required
                  value={asgReps}
                  onChange={(e) => setAsgReps(e.target.value)}
                  className="w-full rounded border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </label>
              <div className="flex items-end sm:col-span-2">
                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-1 rounded bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 dark:text-white"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  <span>Görev Ata</span>
                </button>
              </div>
            </form>
          )}

          {asgMsg && (
            <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              {asgMsg}
            </p>
          )}

          {assignments.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Aktif kurumsal program ataması bulunmuyor.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {assignments.map((asg) => (
                <div
                  key={asg.id}
                  className="flex items-start justify-between gap-3 rounded border border-slate-200 bg-slate-50 p-4 dark:border-zinc-800 dark:bg-[#121216]"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-white px-2 py-0.5 text-[10px] font-bold text-blue-700 dark:bg-zinc-900 dark:text-blue-300">
                        {asg.athleteName}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                        {asg.exerciseLabel} • {asg.sets} set × {asg.repsOrDuration}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                      {asg.title}
                    </p>
                    <Link
                      href={`/analiz?athleteId=${asg.athleteId}&brans=${asg.exerciseId}&assignmentId=${encodeURIComponent(asg.id)}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
                    >
                      <span>Analizde Başlat</span>
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleToggleAssignment(asg)}
                    aria-label={`${asg.title} tamamlandı işaretle`}
                    className="shrink-0 text-slate-400 hover:text-emerald-600 dark:text-zinc-500 dark:hover:text-blue-400"
                  >
                    {asg.status === "completed" ? (
                      <CheckCircle2 className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Circle className="h-6 w-6" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Üst Seviye Seçici ve İlerleme */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200/90 bg-white p-6 dark:border-zinc-800 dark:bg-[#18181B]">
        <div>
          <div className="inline-flex items-center gap-2 rounded-md border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300">
            <CalendarDays className="h-3.5 w-3.5" />
            <span>Haftalık Kişisel Antrenman Planı</span>
          </div>
          <h1 className="mt-3 text-xl sm:text-2xl font-bold text-slate-900 dark:text-zinc-50">
            {activeLevel} Haftalık Program
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-zinc-400">
            Profilinizdeki seviye temel alınır; isterseniz diğer seviyeleri de
            önizleyebilirsiniz.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 p-1 dark:border-zinc-800 dark:bg-zinc-900">
          {LEVELS.map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setSelectedLevel(lvl)}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                activeLevel === lvl
                  ? "bg-blue-700 text-white dark:bg-blue-600 dark:text-white"
                  : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>
      </div>

      {/* İlerleme Çubuğu */}
      <div className="rounded-lg border border-slate-200/90 bg-white p-5 dark:border-zinc-800 dark:bg-[#18181B]">
        <div className="flex items-center justify-between text-xs font-semibold">
          <span className="text-slate-700 dark:text-zinc-300">
            Haftalık Program Tamamlama
          </span>
          <span className="font-mono text-blue-700 dark:text-blue-400">
            {completedCount} / {planItems.length} gün (%{progressPct})
          </span>
        </div>
        <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
          <div
            className="h-full rounded-full bg-blue-700 transition-all duration-300 dark:bg-blue-500"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Günlük Program Kartları */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {planItems.map((item) => {
          const done = completedPlanIds.includes(item.id);
          return (
            <article
              key={item.id}
              className={`flex flex-col justify-between rounded-lg border p-5 transition-colors ${
                done
                  ? "border-blue-200 bg-blue-50/40 dark:border-blue-800 dark:bg-blue-950/30"
                  : "border-slate-200/90 bg-white dark:border-zinc-800 dark:bg-[#18181B]"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="inline-block rounded-md bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:bg-zinc-800 dark:text-blue-400">
                      {item.dayName}
                    </span>
                    <h2 className="mt-2 text-base font-bold text-slate-900 dark:text-zinc-50">
                      {item.name}
                    </h2>
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-zinc-400">
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <Layers className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
                        {item.sets} set × {item.repsOrDuration}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        Dinlenme: {item.restSeconds} sn
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => togglePlanCompleted(item.id)}
                    aria-label={`${item.dayName} - ${item.name} tamamlandı olarak işaretle`}
                    className={`rounded-lg p-1.5 transition-colors ${
                      done
                        ? "text-blue-700 dark:text-blue-400"
                        : "text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                    }`}
                  >
                    {done ? (
                      <CheckCircle2 className="h-6 w-6" />
                    ) : (
                      <Circle className="h-6 w-6" />
                    )}
                  </button>
                </div>

                <div className="mt-4 rounded-md border border-slate-100 bg-slate-50/80 px-3.5 py-2.5 text-xs leading-relaxed text-slate-700 dark:border-zinc-800 dark:bg-[#121216] dark:text-zinc-300">
                  <strong className="font-semibold text-slate-900 dark:text-zinc-100">
                    Biyomekanik Odak:
                  </strong>{" "}
                  {item.focus}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3.5 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => togglePlanCompleted(item.id)}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                >
                  {done ? "Tamamlandı ✓" : "Tamamlandı İşaretle"}
                </button>

                <Link
                  href={`/analiz?brans=${item.exerciseId}`}
                  className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500"
                >
                  <span>Stüdyoda Uygula</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </article>
          );
        })}
      </div>

      {/* Hafta Sonu Dinlenme Notu */}
      <div className="rounded-lg border border-slate-200/90 bg-white px-5 py-4 text-xs text-slate-600 dark:border-zinc-800 dark:bg-[#18181B] dark:text-zinc-400">
        <strong className="font-semibold text-slate-900 dark:text-zinc-100">
          Cumartesi ve Pazar (Aktif Toparlanma):
        </strong>{" "}
        Eklem hareket açıklığını korumak için hafif esneme ve omuz/kalça mobilite
        çalışmaları önerilir.
      </div>
    </div>
  );
}
