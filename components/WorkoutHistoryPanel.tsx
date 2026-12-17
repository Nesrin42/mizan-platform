"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  Filter,
  History,
  Loader2,
  Printer,
  Trash2,
} from "lucide-react";
import { useMizanData } from "@/hooks/useMizanData";
import { useWorkspaceAuth } from "@/hooks/useWorkspaceAuth";
import { EXERCISE_LIST, EXERCISES } from "@/lib/exercises";
import { downloadWorkoutPdf, printWorkoutPdf } from "@/lib/pdfReport";
import { INITIAL_SESSIONS } from "@/lib/storage";
import type { ExerciseId, WorkoutSession } from "@/lib/types";

const DEMO_SEED_IDS = new Set(INITIAL_SESSIONS.map((s) => s.id));

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("tr-TR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m === 0 ? `${s} sn` : `${m} dk ${s.toString().padStart(2, "0")} sn`;
}

type DateRangeFilter = "all" | "today" | "7d";

export function WorkoutHistoryPanel() {
  const { sessions, profile, deleteSession } = useMizanData();
  const { organization } = useWorkspaceAuth();

  const [exerciseFilter, setExerciseFilter] = useState<ExerciseId | "all">(
    "all"
  );
  const [dateFilter, setDateFilter] = useState<DateRangeFilter>("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const filteredSessions = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).getTime();
    const sevenDaysAgo = now.getTime() - 7 * 24 * 60 * 60 * 1000;

    return [...sessions]
      .sort(
        (a, b) => new Date(b.dateIso).getTime() - new Date(a.dateIso).getTime()
      )
      .filter((s) => {
        if (exerciseFilter !== "all" && s.exerciseId !== exerciseFilter) {
          return false;
        }
        const t = new Date(s.dateIso).getTime();
        if (dateFilter === "today" && t < startOfToday) return false;
        if (dateFilter === "7d" && t < sevenDaysAgo) return false;
        return true;
      });
  }, [dateFilter, exerciseFilter, sessions]);

  const handleDownloadPdf = async (session: WorkoutSession) => {
    setPdfError(null);
    setDownloadingId(session.id);
    try {
      await downloadWorkoutPdf(session, profile, {
        organizationName: organization?.name,
        whiteLabelTitle: organization?.whiteLabelTitle,
        athleteName: session.athleteName,
        coachNotes: session.coachNotes,
        kvkkNote: organization?.kvkkVideoPolicyNote,
      });
    } catch (err) {
      setPdfError(
        err instanceof Error ? err.message : "PDF raporu oluşturulamadı."
      );
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <section className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-zinc-800 dark:bg-[#18181B]">
      {/* Başlık ve Filtreler */}
      <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3.5 sm:px-5 dark:border-zinc-800 dark:bg-[#121216]">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-blue-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-blue-400">
              <History className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-bold text-slate-900 sm:text-sm dark:text-zinc-100">
                  Antrenman Geçmişi
                </h2>
                <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                  {filteredSessions.length} kayıt
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                Kaydedilen oturumları inceleyin, tekrar açın veya Türkçe PDF raporunu indirin.
              </p>
            </div>
          </div>

          {/* Tarih Filtresi */}
          <div className="flex items-center gap-1 rounded-md border border-slate-200 bg-white p-1 dark:border-zinc-700 dark:bg-zinc-900">
            {(
              [
                ["all", "Tüm Tarihler"],
                ["7d", "Son 7 Gün"],
                ["today", "Bugün"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setDateFilter(key)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  dateFilter === key
                    ? "bg-blue-700 text-white dark:bg-blue-600"
                    : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Egzersiz Türü Filtresi */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 pr-1 text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
            <Filter className="h-3 w-3" />
            <span>Filtre:</span>
          </span>
          <button
            type="button"
            onClick={() => setExerciseFilter("all")}
            className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              exerciseFilter === "all"
                ? "bg-blue-700 text-white dark:bg-blue-600"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            }`}
          >
            Tümü
          </button>
          {EXERCISE_LIST.map((ex) => (
            <button
              key={ex.id}
              type="button"
              onClick={() => setExerciseFilter(ex.id)}
              className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                exerciseFilter === ex.id
                  ? "bg-blue-700 text-white dark:bg-blue-600"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              }`}
            >
              {ex.label}
            </button>
          ))}
        </div>
      </div>

      {pdfError && (
        <div className="mx-4 mt-3 rounded-md border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/50 dark:text-amber-200">
          {pdfError}
        </div>
      )}

      {/* Kayıt Listesi */}
      <div className="divide-y divide-slate-100 dark:divide-zinc-800">
        {filteredSessions.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-slate-500 dark:text-zinc-400">
            Seçilen filtrelere uygun kayıtlı antrenman bulunamadı.
          </div>
        ) : (
          filteredSessions.map((session) => {
            const isOpen = expandedId === session.id;
            const isStatic = Boolean(EXERCISES[session.exerciseId]?.isStaticHold);
            const hasCorrect = typeof session.correctReps === "number";
            const hasIncorrect = typeof session.incorrectReps === "number";
            const hasHold = typeof session.validHoldSeconds === "number";

            return (
              <div key={session.id} className="px-4 py-3.5 sm:px-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                        {session.exerciseLabel}
                      </span>
                      {DEMO_SEED_IDS.has(session.id) && (
                        <span className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                          DEMO
                        </span>
                      )}
                      {session.athleteName && (
                        <span className="rounded-lg border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                          {session.athleteName}
                        </span>
                      )}
                      <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-[11px] font-bold text-blue-800 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300">
                        {session.formScore} / 100
                      </span>
                      {hasIncorrect && (session.incorrectReps ?? 0) > 0 && (
                        <span className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10.5px] font-semibold text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300">
                          {session.incorrectReps} eksik/hatalı
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-zinc-400">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {formatDateTime(session.dateIso)}
                      </span>
                      <span>
                        {isStatic
                          ? `Doğru duruş: ${
                              hasHold
                                ? formatDuration(session.validHoldSeconds ?? 0)
                                : `${session.reps} blok`
                            }`
                          : `Tekrar: ${
                              hasCorrect ? session.correctReps : session.reps
                            } adet`}
                      </span>
                      <span>Süre: {formatDuration(session.durationSeconds)}</span>
                      {session.avgPrimaryAngle !== null && (
                        <span className="font-mono">
                          Ort. Açı: {session.avgPrimaryAngle}°
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedId(isOpen ? null : session.id)
                        }
                        aria-expanded={isOpen}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        <span>{isOpen ? "Kapat" : "Ayrıntılar"}</span>
                        {isOpen ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={downloadingId === session.id}
                        onClick={() => void handleDownloadPdf(session)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
                      >
                        {downloadingId === session.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Download className="h-3.5 w-3.5" />
                        )}
                        <span>PDF İndir</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void printWorkoutPdf(session, profile, {
                            organizationName: organization?.name,
                            whiteLabelTitle: organization?.whiteLabelTitle,
                            athleteName: session.athleteName,
                            coachNotes: session.coachNotes,
                            kvkkNote: organization?.kvkkVideoPolicyNote,
                          })
                        }
                        title="PDF Yazdır"
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        <span>Yazdır</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (expandedId === session.id) setExpandedId(null);
                          deleteSession(session.id);
                        }}
                        title="Kaydı Sil"
                        aria-label={`${session.exerciseLabel} kaydını sil`}
                        className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white p-1.5 text-slate-400 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-500 dark:hover:border-red-500/40 dark:hover:bg-red-950/30 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Genişleyen Ayrıntı Görünümü */}
                  {isOpen && (
                    <div className="mt-3.5 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-zinc-800 dark:bg-[#121216]">
                      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                        <div className="rounded-md border border-slate-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
                          <span className="text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400">
                            Tamamlanan / Doğru
                          </span>
                          <p className="mt-1 font-mono text-sm font-bold text-slate-900 dark:text-zinc-100">
                            {hasCorrect
                              ? isStatic
                                ? `${session.correctReps} blok`
                                : `${session.correctReps} adet`
                              : isStatic
                              ? `${session.reps} blok`
                              : `${session.reps} adet`}
                          </p>
                        </div>

                        <div className="rounded-md border border-slate-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
                          <span className="text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400">
                            Eksik / Hatalı Tekrar
                          </span>
                          <p className="mt-1 font-mono text-sm font-bold text-amber-600 dark:text-amber-400">
                            {hasIncorrect
                              ? `${session.incorrectReps} adet`
                              : "Ölçülmedi"}
                          </p>
                        </div>

                        <div className="rounded-md border border-slate-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
                          <span className="text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400">
                            Doğru Formda Süre
                          </span>
                          <p className="mt-1 font-mono text-sm font-bold text-blue-700 dark:text-blue-400">
                            {hasHold
                              ? formatDuration(session.validHoldSeconds ?? 0)
                              : "Ölçülmedi"}
                          </p>
                        </div>

                        <div className="rounded-md border border-slate-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
                          <span className="text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400">
                            Toplam Oturum Süresi
                          </span>
                          <p className="mt-1 font-mono text-sm font-bold text-slate-900 dark:text-zinc-100">
                            {formatDuration(session.durationSeconds)}
                          </p>
                        </div>
                      </div>

                      {/* Ölçülen Eklem Açıları */}
                      <div>
                        <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                          Ölçülen Eklem Açıları ve Teknik Göstergeler
                        </p>
                        {session.metricsSummary &&
                        session.metricsSummary.length > 0 ? (
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                            {session.metricsSummary.map((m) => (
                              <div
                                key={m.id}
                                className="rounded-md border border-slate-200 bg-white p-3 text-xs dark:border-zinc-800 dark:bg-zinc-900"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-slate-800 dark:text-zinc-200">
                                    {m.label}
                                  </span>
                                  <span className="font-mono font-bold text-blue-700 dark:text-blue-400">
                                    {m.avgAngle !== null
                                      ? `${m.avgAngle}${m.unit}`
                                      : "--"}
                                  </span>
                                </div>
                                <p className="mt-1 text-[10.5px] text-slate-500 dark:text-zinc-400">
                                  Hedef: {m.targetMin}–{m.targetMax}
                                  {m.unit}
                                  {m.minAngle !== null && m.maxAngle !== null
                                    ? ` • Min/Maks: ${m.minAngle}–${m.maxAngle}${m.unit}`
                                    : ""}
                                </p>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                            Birincil ortalama açı:{" "}
                            <strong className="font-mono">
                              {session.avgPrimaryAngle !== null
                                ? `${session.avgPrimaryAngle}°`
                                : "Ölçülmedi"}
                            </strong>{" "}
                            (Bu oturumda alt metrik dağılımı kaydedilmedi.)
                          </div>
                        )}
                      </div>

                      {/* Tespit Edilen Hareket Hataları */}
                      <div>
                        <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                          Tespit Edilen Hareket Hataları
                        </p>
                        {session.detectedErrors &&
                        session.detectedErrors.length > 0 ? (
                          <ul className="space-y-1 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200">
                            {session.detectedErrors.map((err, idx) => (
                              <li key={idx} className="flex items-start gap-2">
                                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                                <span>{err}</span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                            {session.detectedErrors
                              ? "Oturum sırasında sistem tarafından hareket hatası tespit edilmedi."
                              : "Bu kayıt için ayrıntılı hata günlüğü bulunmuyor."}
                          </p>
                        )}
                      </div>

                      {/* Genel Özet */}
                      <div className="rounded-md border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                        <strong className="font-semibold text-slate-900 dark:text-zinc-100">
                          Genel Antrenman Özeti:
                        </strong>{" "}
                        {session.summaryText || session.notes}
                      </div>
                    </div>
                  )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
