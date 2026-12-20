import type { ExerciseId } from "./types";

export interface ValidationExportInputRow {
  id?: string;
  organizationId?: string;
  createdById?: string;
  createdByName?: string;
  label?: string;
  reference: number;
  camera: number;
  exerciseKey?: ExerciseId;
  sourceMethod?: "manual" | "csv";
  createdAtIso?: string;
  workoutSessionId?: string;
  measurementDimension?: "3D_world" | "2D_tahmini";
  estimatedYawDeg?: number;
  jointName?: string;
  repPhase?: string;
  outcomeClass?: string;
  jointSeriesSummary?: Record<string, unknown>;
}

export const VALIDATION_BASE_EXPORT_FIELDS = [
  "id",
  "organizationId",
  "createdById",
  "createdByName",
  "label",
  "reference",
  "camera",
  "exerciseKey",
  "sourceMethod",
  "createdAtIso",
] as const;

export const VALIDATION_ML_EXTRA_FIELDS = [
  "workoutSessionId",
  "measurementDimension",
  "estimatedYawDeg",
  "jointName",
  "repPhase",
  "outcomeClass",
  "jointSeriesSummary",
] as const;

export const VALIDATION_EXPORT_FIELDS = [
  ...VALIDATION_BASE_EXPORT_FIELDS,
  ...VALIDATION_ML_EXTRA_FIELDS,
] as const;

export interface ValidationExportJsonRow {
  id: string;
  organizationId: string;
  createdById: string;
  createdByName: string;
  label: string;
  reference: number;
  camera: number;
  exerciseKey: string;
  sourceMethod: string;
  createdAtIso: string;
  workoutSessionId?: string;
  measurementDimension?: "3D_world" | "2D_tahmini";
  estimatedYawDeg?: number;
  jointName?: string;
  repPhase?: string;
  outcomeClass?: string;
  jointSeriesSummary?: Record<string, unknown>;
}

export function escapeValidationCsvCell(
  value: string | number | undefined
): string {
  const raw = value === undefined ? "" : String(value);
  if (/[",\n\r;]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

/**
 * Mevcut 10 sütunu koruyarak opsiyonel ML eğitim alanlarını geriye uyumlu ekler.
 */
export function buildValidationExportRows(
  rows: ValidationExportInputRow[]
): ValidationExportJsonRow[] {
  return rows.map((r, idx) => {
    const out: ValidationExportJsonRow = {
      id: r.id ?? `local-${idx + 1}`,
      organizationId: r.organizationId ?? "",
      createdById: r.createdById ?? "",
      createdByName: r.createdByName ?? "",
      label: r.label?.trim() || `Ölçüm #${idx + 1}`,
      reference: r.reference,
      camera: r.camera,
      exerciseKey: r.exerciseKey ?? "",
      sourceMethod: r.sourceMethod ?? "",
      createdAtIso: r.createdAtIso ?? "",
    };

    if (r.workoutSessionId) out.workoutSessionId = r.workoutSessionId;
    if (r.measurementDimension) {
      out.measurementDimension = r.measurementDimension;
    }
    if (
      typeof r.estimatedYawDeg === "number" &&
      Number.isFinite(r.estimatedYawDeg)
    ) {
      out.estimatedYawDeg = r.estimatedYawDeg;
    }
    if (r.jointName) out.jointName = r.jointName;
    if (r.repPhase) out.repPhase = r.repPhase;
    if (r.outcomeClass) out.outcomeClass = r.outcomeClass;
    if (r.jointSeriesSummary && Object.keys(r.jointSeriesSummary).length > 0) {
      out.jointSeriesSummary = r.jointSeriesSummary;
    }

    return out;
  });
}

/**
 * UTF-8 BOM uyumlu ML-hazır doğrulama CSV metnini üretir.
 */
export function buildValidationCsv(rows: ValidationExportInputRow[]): string {
  const exportRows = buildValidationExportRows(rows);
  const lines = [
    VALIDATION_EXPORT_FIELDS.join(","),
    ...exportRows.map((row) =>
      VALIDATION_EXPORT_FIELDS.map((key) => {
        if (key === "jointSeriesSummary") {
          return escapeValidationCsvCell(
            row.jointSeriesSummary ? JSON.stringify(row.jointSeriesSummary) : ""
          );
        }
        return escapeValidationCsvCell(row[key]);
      }).join(",")
    ),
  ];
  return `\uFEFF${lines.join("\r\n")}`;
}
