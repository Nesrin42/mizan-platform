import {
  formatShotOutcomeLabel,
  formatStressProtocolLabel,
} from "./sessionContextLabels";
import type { WorkoutSession } from "./types";

function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  if (/[",\n\r;]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

export function buildSessionsCsv(sessions: WorkoutSession[]): string {
  const header = [
    "ID",
    "Tarih",
    "Sporcu",
    "Egzersiz",
    "Tekrar / Blok",
    "Dogru Tekrar",
    "Hatali Tekrar",
    "Dogru Form Suresi (sn)",
    "Form Puani",
    "Ortalama Birincil Aci",
    "Toplam Sure (sn)",
    "Atis Sonucu",
    "Calisma Kosulu",
    "Tespit Edilen Hatalar",
    "Antrenor Notu",
    "Ozet",
  ];

  const rows = sessions.map((s) => [
    s.id,
    s.dateIso,
    s.athleteName ?? "",
    s.exerciseLabel,
    s.reps,
    typeof s.correctReps === "number" ? s.correctReps : "",
    typeof s.incorrectReps === "number" ? s.incorrectReps : "",
    typeof s.validHoldSeconds === "number" ? s.validHoldSeconds : "",
    s.formScore,
    s.avgPrimaryAngle !== null ? s.avgPrimaryAngle : "",
    s.durationSeconds,
    formatShotOutcomeLabel(s.shotOutcome) ?? "",
    formatStressProtocolLabel(s.stressProtocol) ?? "",
    Array.isArray(s.detectedErrors) ? s.detectedErrors.join(" | ") : "",
    s.coachNotes ?? "",
    s.summaryText ?? s.notes ?? "",
  ]);

  return [header, ...rows]
    .map((row) => row.map(escapeCsvCell).join(";"))
    .join("\r\n");
}

function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadSessionsCsv(
  sessions: WorkoutSession[],
  filename: string = "MIZAN_oturumlar.csv"
): void {
  const csvBody = buildSessionsCsv(sessions);
  const blob = new Blob([`\uFEFF${csvBody}`], {
    type: "text/csv;charset=utf-8;",
  });
  triggerFileDownload(blob, filename);
}

export function downloadSessionsJson(
  sessions: WorkoutSession[],
  filename: string = "MIZAN_oturumlar.json"
): void {
  const payload = JSON.stringify(
    {
      exportedAtIso: new Date().toISOString(),
      count: sessions.length,
      sessions,
    },
    null,
    2
  );
  const blob = new Blob([payload], {
    type: "application/json;charset=utf-8;",
  });
  triggerFileDownload(blob, filename);
}
