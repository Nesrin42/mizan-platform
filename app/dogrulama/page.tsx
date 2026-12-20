"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  Database,
  Download,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from "lucide-react";
import { useWorkspaceAuth } from "@/hooks/useWorkspaceAuth";
import {
  computeValidationStatistics,
  parseValidationCsv,
  type PairedMeasurement,
} from "@/lib/validationStats";
import type { ValidationRecordItem } from "@/lib/types";

interface DisplayPair extends PairedMeasurement {
  id?: string;
  organizationId?: string;
  createdById?: string;
  createdByName?: string;
  exerciseKey?: ValidationRecordItem["exerciseKey"];
  sourceMethod?: "manual" | "csv";
  createdAtIso?: string;
}

const VALIDATION_EXPORT_FIELDS = [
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

function mapValidationRecordsToDisplayPairs(
  records: ValidationRecordItem[]
): DisplayPair[] {
  return records.map((r) => ({
    id: r.id,
    organizationId: r.organizationId,
    createdById: r.createdById,
    createdByName: r.createdByName,
    label: r.label,
    reference: r.reference,
    camera: r.camera,
    exerciseKey: r.exerciseKey,
    sourceMethod: r.sourceMethod,
    createdAtIso: r.createdAtIso,
  }));
}

function escapeValidationCsvCell(value: string | number | undefined): string {
  const raw = value === undefined ? "" : String(value);
  if (/[",\n\r;]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

function toValidationExportRows(pairs: DisplayPair[]) {
  return pairs.map((r, idx) => ({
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
  }));
}

function triggerValidationFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const GUEST_VALIDATION_STORAGE_KEY = "mizan_guest_validation_pairs_v1";

function formatSignedDeg(val: number): string {
  return val > 0 ? `+${val}°` : `${val}°`;
}

const SAMPLE_VALIDATION_PAIRS: DisplayPair[] = [
  { label: "Şınav Dip #1", reference: 84, camera: 86 },
  { label: "Şınav Dip #2", reference: 89, camera: 88 },
  { label: "Şınav Dip #3", reference: 93, camera: 95 },
  { label: "Mekik Kalkış #1", reference: 61, camera: 63 },
  { label: "Mekik Kalkış #2", reference: 66, camera: 64 },
  { label: "Basketbol Yükleme", reference: 79, camera: 81 },
  { label: "Basketbol Bırakış", reference: 161, camera: 159 },
  { label: "Tenis Temas", reference: 167, camera: 165 },
  { label: "Plank Omurga #1", reference: 173, camera: 172 },
  { label: "Dart Kurulum", reference: 82, camera: 83 },
];

export default function DogrulamaLabPage() {
  const { authenticated, loading: authLoading } = useWorkspaceAuth();
  const [pairs, setPairs] = useState<DisplayPair[]>([]);
  const [isSampleData, setIsSampleData] = useState(false);
  const [loadingDb, setLoadingDb] = useState(false);
  const [savingDb, setSavingDb] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [labelInput, setLabelInput] = useState("");
  const [refInput, setRefInput] = useState("");
  const [camInput, setCamInput] = useState("");
  const [csvText, setCsvText] = useState("");
  const [csvMsg, setCsvMsg] = useState<string | null>(null);
  const csvFileInputRef = useRef<HTMLInputElement | null>(null);

  const loadGuestPairs = useCallback((): DisplayPair[] => {
    if (typeof window === "undefined") return [];
    try {
      const raw = window.localStorage.getItem(GUEST_VALIDATION_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, []);

  const saveGuestPairs = useCallback((nextPairs: DisplayPair[]) => {
    if (typeof window === "undefined") return;
    try {
      if (nextPairs.length === 0) {
        window.localStorage.removeItem(GUEST_VALIDATION_STORAGE_KEY);
      } else {
        window.localStorage.setItem(
          GUEST_VALIDATION_STORAGE_KEY,
          JSON.stringify(nextPairs)
        );
      }
    } catch {
      // Yoksay
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    const t = window.setTimeout(async () => {
      if (!authenticated) {
        if (active) {
          setPairs(loadGuestPairs());
          setIsSampleData(false);
        }
        return;
      }

      if (active) setLoadingDb(true);
      try {
        const res = await fetch("/api/validation", { cache: "no-store" });
        if (res.ok && active) {
          const json = (await res.json()) as {
            records?: ValidationRecordItem[];
          };
          const mapped = mapValidationRecordsToDisplayPairs(json.records ?? []);
          setPairs(mapped);
          setIsSampleData(false);
        }
      } catch {
        // Ağ hatasında mevcut liste korunur
      } finally {
        if (active) setLoadingDb(false);
      }
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(t);
    };
  }, [authLoading, authenticated, loadGuestPairs]);

  const stats = useMemo(() => computeValidationStatistics(pairs), [pairs]);

  const handleAddPair = async (e: React.FormEvent) => {
    e.preventDefault();
    const refVal = Number(refInput);
    const camVal = Number(camInput);
    if (!Number.isFinite(refVal) || !Number.isFinite(camVal)) return;

    setSyncMsg(null);
    const basePairs = isSampleData ? [] : pairs;
    const newItem: DisplayPair = {
      label: labelInput.trim() || `Deneme #${basePairs.length + 1}`,
      reference: refVal,
      camera: camVal,
      sourceMethod: "manual",
      createdAtIso: new Date().toISOString(),
    };

    if (authenticated) {
      setSavingDb(true);
      try {
        const res = await fetch("/api/validation", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: [{ ...newItem, sourceMethod: "manual" }],
            replace: false,
          }),
        });
        const json = (await res.json()) as {
          records?: ValidationRecordItem[];
          error?: string;
        };
        if (res.ok && json.records) {
          setPairs(mapValidationRecordsToDisplayPairs(json.records));
          setIsSampleData(false);
          setSyncMsg("Ölçüm veritabanına kaydedildi.");
        } else {
          setSyncMsg(json.error ?? "Ölçüm kaydedilemedi.");
        }
      } catch {
        setSyncMsg("Sunucu bağlantısı sağlanamadı.");
      } finally {
        setSavingDb(false);
      }
    } else {
      const updated = [...basePairs, newItem];
      setIsSampleData(false);
      setPairs(updated);
      saveGuestPairs(updated);
    }

    setLabelInput("");
    setRefInput("");
    setCamInput("");
  };

  const handleImportCsv = async (rawText = csvText) => {
    setCsvMsg(null);
    setSyncMsg(null);
    const parsed = parseValidationCsv(rawText);
    if (parsed.length === 0) {
      setCsvMsg(
        "Geçerli sayısal çift bulunamadı. Örnek biçim: '88, 90' veya 'Deneme 1, 88, 90'."
      );
      return;
    }

    if (authenticated) {
      setSavingDb(true);
      try {
        const res = await fetch("/api/validation", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: parsed.map((p) => ({ ...p, sourceMethod: "csv" })),
            replace: true,
          }),
        });
        const json = (await res.json()) as {
          records?: ValidationRecordItem[];
          error?: string;
        };
        if (res.ok && json.records) {
          setPairs(mapValidationRecordsToDisplayPairs(json.records));
          setIsSampleData(false);
          setCsvMsg(
            `${json.records.length} adet ölçüm çifti içe aktarıldı ve veritabanına kaydedildi.`
          );
        } else {
          setCsvMsg(json.error ?? "CSV veritabanına kaydedilemedi.");
        }
      } catch {
        setCsvMsg("Sunucu bağlantısı sağlanamadı.");
      } finally {
        setSavingDb(false);
      }
    } else {
      const nowIso = new Date().toISOString();
      const guestRows: DisplayPair[] = parsed.map((p) => ({
        ...p,
        sourceMethod: "csv",
        createdAtIso: nowIso,
      }));
      setIsSampleData(false);
      setPairs(guestRows);
      saveGuestPairs(guestRows);
      setCsvMsg(`${parsed.length} adet ölçüm çifti içe aktarıldı.`);
    }
  };

  const handleDeleteRow = async (idx: number, row: DisplayPair) => {
    if (isSampleData) {
      setPairs((prev) => prev.filter((_, i) => i !== idx));
      return;
    }

    if (authenticated && row.id) {
      try {
        const res = await fetch(
          `/api/validation?id=${encodeURIComponent(row.id)}`,
          { method: "DELETE" }
        );
        if (res.ok) {
          setPairs((prev) => prev.filter((_, i) => i !== idx));
          setSyncMsg("Kayıt silindi.");
        }
      } catch {
        setSyncMsg("Kayıt silinirken ağ hatası oluştu.");
      }
      return;
    }

    const updated = pairs.filter((_, i) => i !== idx);
    setPairs(updated);
    saveGuestPairs(updated);
  };

  const handleClearAll = async () => {
    setSyncMsg(null);
    if (isSampleData) {
      setIsSampleData(false);
      setPairs([]);
      return;
    }
    if (authenticated) {
      try {
        const res = await fetch("/api/validation?all=true", {
          method: "DELETE",
        });
        if (res.ok) {
          setPairs([]);
          setSyncMsg("Tüm doğrulama kayıtları temizlendi.");
        }
      } catch {
        setSyncMsg("Kayıtlar temizlenirken hata oluştu.");
      }
      return;
    }
    setPairs([]);
    saveGuestPairs([]);
  };

  const handleCsvFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === "string" ? reader.result : "";
      setCsvText(content);
      handleImportCsv(content);
    };
    reader.readAsText(file, "utf-8");
  };

  const handleExportCsv = () => {
    if (pairs.length === 0) {
      setSyncMsg("Dışa aktarılacak doğrulama kaydı bulunmuyor.");
      return;
    }
    const rows = toValidationExportRows(pairs);
    const lines = [
      VALIDATION_EXPORT_FIELDS.join(","),
      ...rows.map((row) =>
        VALIDATION_EXPORT_FIELDS.map((key) =>
          escapeValidationCsvCell(row[key])
        ).join(",")
      ),
    ];
    const csvContent = `\uFEFF${lines.join("\r\n")}`;
    const stamp = new Date().toISOString().slice(0, 10);
    triggerValidationFileDownload(
      new Blob([csvContent], { type: "text/csv;charset=utf-8;" }),
      `MIZAN_dogrulama_kayitlari_${stamp}.csv`
    );
    setSyncMsg(`${rows.length} kayıt CSV olarak indirildi.`);
  };

  const handleExportJson = () => {
    if (pairs.length === 0) {
      setSyncMsg("Dışa aktarılacak doğrulama kaydı bulunmuyor.");
      return;
    }
    const rows = toValidationExportRows(pairs);
    const jsonContent = JSON.stringify(rows, null, 2);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerValidationFileDownload(
      new Blob([jsonContent], { type: "application/json;charset=utf-8;" }),
      `MIZAN_dogrulama_kayitlari_${stamp}.json`
    );
    setSyncMsg(`${rows.length} kayıt JSON olarak indirildi.`);
  };

  // Bland-Altman SVG Ölçüleri
  const svgW = 580;
  const svgH = 230;
  const padL = 48;
  const padR = 24;
  const padT = 22;
  const padB = 34;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const baLayout = useMemo(() => {
    if (!stats || stats.diffs.length === 0) return null;
    const minMean = Math.min(...stats.diffs.map((d) => d.mean)) - 5;
    const maxMean = Math.max(...stats.diffs.map((d) => d.mean)) + 5;
    const meanSpan = Math.max(10, maxMean - minMean);

    const extremeDiff = Math.max(
      10,
      Math.abs(stats.loaUpper) + 2,
      Math.abs(stats.loaLower) + 2,
      ...stats.diffs.map((d) => Math.abs(d.diff) + 2)
    );
    const yMin = -extremeDiff;
    const yMax = extremeDiff;
    const ySpan = yMax - yMin;

    const toX = (m: number) => padL + ((m - minMean) / meanSpan) * plotW;
    const toY = (d: number) => padT + ((yMax - d) / ySpan) * plotH;

    return {
      minMean: Math.round(minMean),
      maxMean: Math.round(maxMean),
      yMin: Math.round(yMin),
      yMax: Math.round(yMax),
      toX,
      toY,
      yBias: toY(stats.meanBias),
      yLoaUpper: toY(stats.loaUpper),
      yLoaLower: toY(stats.loaLower),
      yZero: toY(0),
      points: stats.diffs.map((d) => ({
        ...d,
        cx: toX(d.mean),
        cy: toY(d.diff),
      })),
    };
  }, [plotH, plotW, stats]);

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      {/* Üst Başlık */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5 dark:border-zinc-800">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400">
            Kalibrasyon ve Doğrulama
          </p>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-zinc-50">
            Referans vs. Kamera Açı Uyum Analizi
          </h1>
          <p className="mt-1.5 max-w-3xl text-xs sm:text-sm text-slate-600 dark:text-zinc-400">
            Gonyometre, Kinovea veya IMU referans ölçümlerinizle MİZAN kamera açısı
            çıktılarını karşılaştırın; MAE, RMSE, Pearson korelasyonu (r) ve
            Bland-Altman (±1.96 SD) uyum sınırlarını hesaplayın.
          </p>
        </div>

        <Link
          href="/analiz"
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Analiz Ekranına Dön</span>
        </Link>
      </div>

      {isSampleData && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-blue-900 dark:border-blue-800 dark:bg-blue-950/30 dark:text-blue-200">
          <span>
            <strong>ÖRNEK VERİ (DEMO):</strong> Gösterilen 10 çift ölçüm yalnızca
            arayüz önizlemesi içindir ve veritabanına kaydedilmez.
          </span>
          <button
            type="button"
            onClick={() => void handleClearAll()}
            className="rounded border border-blue-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-blue-800 hover:bg-blue-100 dark:border-blue-700 dark:bg-zinc-900 dark:text-blue-300"
          >
            Örnekleri Kapat
          </button>
        </div>
      )}

      {!isSampleData && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-[11px] text-slate-600 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-300">
          <span className="inline-flex items-center gap-1.5">
            <Database className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
            {loadingDb
              ? "Veritabanı kayıtları yükleniyor..."
              : authenticated
              ? "Ölçüm çiftleri kurum veritabanınızda kalıcı olarak saklanır."
              : "Misafir modu: Ölçümler bu tarayıcıda tutulur; veritabanı kaydı için oturum açın."}
          </span>
          {syncMsg && (
            <span className="font-semibold text-blue-700 dark:text-blue-400">
              {syncMsg}
            </span>
          )}
        </div>
      )}

      {/* İstatistik KPI Kartları */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#18181B]">
          <span className="text-xs text-slate-500 dark:text-zinc-400">
            MAE (Ort. Mutlak Hata)
          </span>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-zinc-50">
            {stats ? `${stats.mae}°` : "--"}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#18181B]">
          <span className="text-xs text-slate-500 dark:text-zinc-400">
            RMSE (Kök Ort. Kare)
          </span>
          <p className="mt-1 font-mono text-2xl font-bold text-blue-700 dark:text-blue-400">
            {stats ? `${stats.rmse}°` : "--"}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#18181B]">
          <span className="text-xs text-slate-500 dark:text-zinc-400">
            Pearson Korelasyon (r)
          </span>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400">
            {stats && stats.pearsonR !== null ? stats.pearsonR : "--"}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#18181B]">
          <span className="text-xs text-slate-500 dark:text-zinc-400">
            Bias & ±1.96 SD (LoA)
          </span>
          <p className="mt-1 font-mono text-sm font-bold text-slate-900 dark:text-zinc-100">
            {stats
              ? `${formatSignedDeg(stats.meanBias)} [${formatSignedDeg(
                  stats.loaLower
                )} , ${formatSignedDeg(stats.loaUpper)}]`
              : "--"}
          </p>
        </div>
        <div className="col-span-2 rounded-lg border border-slate-200 bg-white p-4 lg:col-span-1 dark:border-zinc-800 dark:bg-[#18181B]">
          <span className="text-xs text-slate-500 dark:text-zinc-400">
            ≤5° Uyum Oranı
          </span>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-zinc-50">
            {stats ? `%${stats.withinFiveDegPct}` : "--"}
          </p>
        </div>
      </div>

      {/* Bland-Altman Grafiği + Veri Giriş Alanı */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-5 xl:col-span-7 dark:border-zinc-800 dark:bg-[#18181B]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-blue-700 dark:text-blue-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                Bland-Altman Uyum Grafiği (Kamera − Referans Farkı)
              </h2>
            </div>
            <span className="text-[11px] font-mono text-slate-500 dark:text-zinc-400">
              n = {pairs.length} çift
            </span>
          </div>

          {!baLayout || !stats ? (
            <div className="flex h-56 items-center justify-center rounded-md border border-dashed border-slate-300 text-xs text-slate-500 dark:border-zinc-700 dark:text-zinc-400">
              Grafik için en az 1 referans–kamera ölçüm çifti girin.
            </div>
          ) : (
            <div className="space-y-2">
              <svg
                viewBox={`0 0 ${svgW} ${svgH}`}
                className="w-full h-auto overflow-visible"
              >
                {/* Eksen çerçevesi ve ölçek işaretleri */}
                <line
                  x1={padL}
                  y1={padT}
                  x2={padL}
                  y2={svgH - padB}
                  className="stroke-slate-300 dark:stroke-zinc-700"
                />
                <line
                  x1={padL}
                  y1={svgH - padB}
                  x2={svgW - padR}
                  y2={svgH - padB}
                  className="stroke-slate-300 dark:stroke-zinc-700"
                />
                <text
                  x={padL - 6}
                  y={padT + 4}
                  textAnchor="end"
                  className="fill-slate-400 dark:fill-zinc-500 text-[9px] font-mono"
                >
                  +{baLayout.yMax}°
                </text>
                <text
                  x={padL - 6}
                  y={baLayout.yZero + 3}
                  textAnchor="end"
                  className="fill-slate-400 dark:fill-zinc-500 text-[9px] font-mono"
                >
                  0°
                </text>
                <text
                  x={padL - 6}
                  y={svgH - padB}
                  textAnchor="end"
                  className="fill-slate-400 dark:fill-zinc-500 text-[9px] font-mono"
                >
                  {baLayout.yMin}°
                </text>
                <text
                  x={padL}
                  y={svgH - padB + 14}
                  textAnchor="start"
                  className="fill-slate-400 dark:fill-zinc-500 text-[9px] font-mono"
                >
                  {baLayout.minMean}°
                </text>
                <text
                  x={svgW - padR}
                  y={svgH - padB + 14}
                  textAnchor="end"
                  className="fill-slate-400 dark:fill-zinc-500 text-[9px] font-mono"
                >
                  {baLayout.maxMean}°
                </text>

                {/* Sıfır çizgisi */}
                <line
                  x1={padL}
                  y1={baLayout.yZero}
                  x2={svgW - padR}
                  y2={baLayout.yZero}
                  className="stroke-slate-300 dark:stroke-zinc-700"
                />
                {/* Ortalama sapma (Bias) */}
                <line
                  x1={padL}
                  y1={baLayout.yBias}
                  x2={svgW - padR}
                  y2={baLayout.yBias}
                  strokeWidth="2"
                  className="stroke-blue-600 dark:stroke-blue-400"
                />
                {/* Üst/Alt ±1.96 SD sınırları */}
                <line
                  x1={padL}
                  y1={baLayout.yLoaUpper}
                  x2={svgW - padR}
                  y2={baLayout.yLoaUpper}
                  strokeDasharray="4 4"
                  strokeWidth="1.5"
                  className="stroke-amber-600 dark:stroke-amber-400"
                />
                <line
                  x1={padL}
                  y1={baLayout.yLoaLower}
                  x2={svgW - padR}
                  y2={baLayout.yLoaLower}
                  strokeDasharray="4 4"
                  strokeWidth="1.5"
                  className="stroke-amber-600 dark:stroke-amber-400"
                />

                <text
                  x={svgW - padR}
                  y={baLayout.yLoaUpper - 4}
                  textAnchor="end"
                  className="fill-amber-700 dark:fill-amber-300 text-[9px] font-mono"
                >
                  +1.96 SD ({formatSignedDeg(stats.loaUpper)})
                </text>
                <text
                  x={svgW - padR}
                  y={baLayout.yBias - 4}
                  textAnchor="end"
                  className="fill-blue-700 dark:fill-blue-300 text-[9px] font-mono"
                >
                  Bias ({formatSignedDeg(stats.meanBias)})
                </text>
                <text
                  x={svgW - padR}
                  y={baLayout.yLoaLower + 11}
                  textAnchor="end"
                  className="fill-amber-700 dark:fill-amber-300 text-[9px] font-mono"
                >
                  -1.96 SD ({formatSignedDeg(stats.loaLower)})
                </text>

                {baLayout.points.map((pt) => (
                  <g key={pt.index}>
                    <circle
                      cx={pt.cx}
                      cy={pt.cy}
                      r={4.5}
                      className="fill-blue-700 stroke-white dark:fill-blue-400 dark:stroke-zinc-950"
                      strokeWidth="1.5"
                    />
                    <title>
                      {`${pt.label}: Ref ${pt.reference}°, Kam ${pt.camera}° (Fark: ${pt.diff}°)`}
                    </title>
                  </g>
                ))}
              </svg>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                Yatay eksen: (Referans + Kamera) / 2 ortalaması • Dikey eksen: Kamera − Referans sapması (°).
              </p>
            </div>
          )}
        </section>

        <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-5 xl:col-span-5 dark:border-zinc-800 dark:bg-[#18181B]">
          <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
            Ölçüm Çifti Ekle veya CSV İçe Aktar
          </h2>

          <form onSubmit={handleAddPair} className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
            <input
              type="text"
              value={labelInput}
              onChange={(e) => setLabelInput(e.target.value)}
              placeholder="Etiket (opsiyonel)"
              className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 sm:col-span-5 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
            <input
              type="number"
              step="0.1"
              required
              value={refInput}
              onChange={(e) => setRefInput(e.target.value)}
              placeholder="Ref (°)"
              className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 font-mono text-xs text-slate-900 sm:col-span-3 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
            <input
              type="number"
              step="0.1"
              required
              value={camInput}
              onChange={(e) => setCamInput(e.target.value)}
              placeholder="Kam (°)"
              className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 font-mono text-xs text-slate-900 sm:col-span-3 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
            <button
              type="submit"
              disabled={savingDb}
              title="Ölçüm Ekle"
              className="inline-flex items-center justify-center rounded-md bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 sm:col-span-1 dark:bg-blue-600"
            >
              <Plus className="h-4 w-4" />
            </button>
          </form>

          <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-zinc-800">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
              Toplu CSV / Metin Girişi (her satıra: referans, kamera veya etiket, referans, kamera)
            </label>
            <textarea
              rows={4}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={"Şınav 1, 86, 88\nŞınav 2, 91, 90\nPlank 1, 174, 172"}
              className="w-full rounded-md border border-slate-200 bg-slate-50 p-2.5 font-mono text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={savingDb}
                  onClick={() => void handleImportCsv()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>CSV Uygula</span>
                </button>
                <input
                  ref={csvFileInputRef}
                  type="file"
                  accept=".csv,.txt,text/csv,text/plain"
                  onChange={handleCsvFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => csvFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>CSV Dosyası Seç</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPairs(SAMPLE_VALIDATION_PAIRS);
                  setIsSampleData(true);
                  setCsvMsg(null);
                  setSyncMsg(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Örnek Veri Yükle (Demo)</span>
              </button>
            </div>
            {csvMsg && (
              <p className="text-[11px] font-medium text-blue-700 dark:text-blue-400">
                {csvMsg}
              </p>
            )}
          </div>
        </section>
      </div>

      {/* Çift Ölçüm Tablosu */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-zinc-800 dark:bg-[#18181B]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3 dark:border-zinc-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
            Girilen Ölçüm Çiftleri ({pairs.length})
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={pairs.length === 0}
              title={
                pairs.length === 0
                  ? "Dışa aktarmak için en az 1 kayıt ekleyin"
                  : "Kayıtları UTF-8 BOM CSV olarak indir"
              }
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Download className="h-3 w-3" />
              <span>CSV Dışa Aktar</span>
            </button>
            <button
              type="button"
              disabled={pairs.length === 0}
              title={
                pairs.length === 0
                  ? "Dışa aktarmak için en az 1 kayıt ekleyin"
                  : "Kayıtları JSON olarak indir"
              }
              onClick={handleExportJson}
              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Download className="h-3 w-3" />
              <span>JSON Dışa Aktar</span>
            </button>
            {pairs.length > 0 && (
              <button
                type="button"
                onClick={() => void handleClearAll()}
                className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <Trash2 className="h-3 w-3" />
                <span>Tümünü Temizle</span>
              </button>
            )}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500 dark:border-zinc-800 dark:bg-[#121216] dark:text-zinc-400">
                <th className="px-4 py-2.5">Etiket</th>
                <th className="px-4 py-2.5">Referans (°)</th>
                <th className="px-4 py-2.5">MİZAN Kamera (°)</th>
                <th className="px-4 py-2.5">Fark (Kam − Ref)</th>
                <th className="px-4 py-2.5 text-right">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
              {pairs.map((p, idx) => {
                const diff = Number((p.camera - p.reference).toFixed(2));
                return (
                  <tr key={`${p.label}-${idx}`}>
                    <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-zinc-100">
                      {p.label || `Ölçüm #${idx + 1}`}
                    </td>
                    <td className="px-4 py-2.5 font-mono">{p.reference}°</td>
                    <td className="px-4 py-2.5 font-mono">{p.camera}°</td>
                    <td
                      className={`px-4 py-2.5 font-mono font-bold ${
                        Math.abs(diff) <= 5
                          ? "text-emerald-700 dark:text-emerald-400"
                          : "text-amber-600 dark:text-amber-400"
                      }`}
                    >
                      {diff >= 0 ? `+${diff}°` : `${diff}°`}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => void handleDeleteRow(idx, p)}
                        aria-label="Ölçümü sil"
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {pairs.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-8 text-center text-xs text-slate-500 dark:text-zinc-400"
                  >
                    Henüz ölçüm çifti girilmedi. Yukarıdaki formdan manuel ölçüm ekleyebilir, CSV içe aktarabilir veya Demo Örnek Veri yükleyebilirsiniz.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
