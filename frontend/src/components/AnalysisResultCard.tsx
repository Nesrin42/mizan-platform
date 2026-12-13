import { useState } from "react";
import { Download, FileSpreadsheet, ShieldAlert, Sparkles } from "lucide-react";
import { api } from "../lib/api";
import { SPORTS_MAP } from "../lib/sports";
import type { AnalysisReport } from "../types/mizan";
import { MotionCorridorChart } from "./MotionCorridorChart";

interface AnalysisResultCardProps {
  report: AnalysisReport;
  athleteName?: string;
}

export function AnalysisResultCard({ report, athleteName }: AnalysisResultCardProps) {
  const [downloading, setDownloading] = useState<"pdf" | "csv" | null>(null);
  const [dlError, setDlError] = useState<string | null>(null);

  const spec = SPORTS_MAP[report.sport];
  const filterMetrics = report.filter_comparison.metrics;

  const handleDownload = async (kind: "pdf" | "csv") => {
    setDlError(null);
    setDownloading(kind);
    try {
      await api.downloadReportFile(report.id, kind);
    } catch (err) {
      setDlError(err instanceof Error ? err.message : "Dosya indirilemedi.");
    } finally {
      setDownloading(null);
    }
  };

  const riskColor =
    report.breakdown_risk >= 45
      ? "var(--red)"
      : report.breakdown_risk >= 25
        ? "var(--amber)"
        : "var(--emerald)";

  return (
    <div className="space-y-4">
      {/* Üst Özet ve PDF/CSV İndirme */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4"
        style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
      >
        <div>
          <span className="font-mono-tech text-[11px] font-bold" style={{ color: "var(--emerald-dark)" }}>
            RAPOR #{report.id} · {spec?.name ?? report.sport}
          </span>
          <h3 className="text-lg font-extrabold" style={{ color: "var(--ink)" }}>
            {athleteName ? `${athleteName} — ` : ""}Biyomekanik Analiz Sonucu
          </h3>
          <p className="text-xs" style={{ color: "var(--ink-3)" }}>
            Atış Penceresi: Kare {report.release_window.start_frame}–{report.release_window.end_frame} (
            {report.release_window.duration_ms} ms · Ayıklanan boş kare:{" "}
            {report.release_window.trimmed_frames})
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={downloading !== null}
            onClick={() => void handleDownload("pdf")}
            className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white transition hover:opacity-95 disabled:opacity-50"
            style={{ backgroundColor: "var(--emerald)" }}
          >
            <Download className="h-4 w-4" />
            {downloading === "pdf" ? "PDF Hazırlanıyor..." : "PDF Raporu İndir"}
          </button>
          <button
            type="button"
            disabled={downloading !== null}
            onClick={() => void handleDownload("csv")}
            className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold transition hover:opacity-90 disabled:opacity-50"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border-2)",
              color: "var(--ink)",
            }}
          >
            <FileSpreadsheet className="h-4 w-4" />
            {downloading === "csv" ? "CSV Hazırlanıyor..." : "Ham Veri (CSV)"}
          </button>
        </div>
      </div>

      {dlError && (
        <div
          className="rounded-xl border px-4 py-2.5 text-xs font-semibold"
          style={{
            backgroundColor: "var(--red-soft)",
            borderColor: "var(--red)",
            color: "var(--red)",
          }}
        >
          {dlError}
        </div>
      )}

      {/* 4 KPI Kartı */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div
          className="rounded-2xl border p-4"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--emerald-b)" }}
        >
          <span className="font-mono-tech text-[10.5px] font-bold" style={{ color: "var(--ink-3)" }}>
            UYUM SKORU
          </span>
          <div className="mt-1 font-display text-3xl font-extrabold" style={{ color: "var(--emerald)" }}>
            {report.alignment_score.toFixed(1)} <span className="text-sm font-semibold text-gray-400">/ 100</span>
          </div>
          <p className="mt-1 text-xs" style={{ color: "var(--ink-2)" }}>
            Referans harekete yakınlık
          </p>
        </div>

        <div
          className="rounded-2xl border p-4"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
        >
          <span className="font-mono-tech text-[10.5px] font-bold" style={{ color: "var(--ink-3)" }}>
            ÇÖZÜLME RİSKİ
          </span>
          <div className="mt-1 font-display text-3xl font-extrabold" style={{ color: riskColor }}>
            %{report.breakdown_risk.toFixed(1)}
          </div>
          <p className="mt-1 text-xs" style={{ color: "var(--ink-2)" }}>
            Baskı altında form bozulma ihtimali
          </p>
        </div>

        <div
          className="rounded-2xl border p-4"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
        >
          <span className="font-mono-tech text-[10.5px] font-bold" style={{ color: "var(--ink-3)" }}>
            MİZAN PUANI
          </span>
          <div className="mt-1 font-display text-3xl font-extrabold" style={{ color: "var(--blue)" }}>
            {report.smart_score} <span className="text-sm font-semibold text-gray-400">/ 1000</span>
          </div>
          <p className="mt-1 text-xs" style={{ color: "var(--ink-2)" }}>
            Ölçülen açı: {report.peak_angle.toFixed(1)}°
          </p>
        </div>

        <div
          className="rounded-2xl border p-4"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
        >
          <span className="font-mono-tech text-[10.5px] font-bold" style={{ color: "var(--ink-3)" }}>
            DTW MESAFESİ
          </span>
          <div className="mt-1 font-display text-3xl font-extrabold" style={{ color: "var(--ink)" }}>
            {report.dtw_distance.toFixed(1)}°
          </div>
          <p className="mt-1 text-xs" style={{ color: "var(--ink-2)" }}>
            Ritim hizalı eğri farkı
          </p>
        </div>
      </div>

      {/* Koçluk Özeti */}
      <div
        className="rounded-2xl border border-l-4 p-4"
        style={{
          backgroundColor: "var(--emerald-soft)",
          borderColor: "var(--emerald-b)",
          borderLeftColor: "var(--emerald)",
        }}
      >
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4" style={{ color: "var(--emerald-dark)" }} />
          <span className="font-mono-tech text-xs font-bold" style={{ color: "var(--emerald-dark)" }}>
            YAPAY ZEKÂ KOÇLUK YORUMU
          </span>
        </div>
        <p className="mt-1.5 text-sm font-semibold" style={{ color: "var(--ink)" }}>
          {report.coaching_summary}
        </p>
        <ul className="mt-2 space-y-1 pl-4 text-xs" style={{ color: "var(--ink-2)" }}>
          {report.coaching_tips.map((tip, idx) => (
            <li key={idx} className="list-disc">
              {tip}
            </li>
          ))}
        </ul>
      </div>

      {/* Recharts Yeşil Koridor Grafiği */}
      <MotionCorridorChart report={report} />

      {/* SHAP Hata Yüzdeleri & Filtre Karşılaştırması */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div
          className="rounded-2xl border p-4"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
        >
          <div className="mb-3 flex items-center gap-2">
            <ShieldAlert className="h-4 w-4" style={{ color: "var(--blue)" }} />
            <span className="font-mono-tech text-xs font-bold" style={{ color: "var(--ink)" }}>
              SHAP AÇIKLANABİLİRLİK — HATANIN YÜZDELİK SEBEPLERİ
            </span>
          </div>
          <div className="space-y-3">
            {report.shap_contributions.map((item) => (
              <div key={item.feature}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium" style={{ color: "var(--ink-2)" }}>
                    {item.label_tr}
                  </span>
                  <span className="font-mono-tech font-bold" style={{ color: "var(--ink)" }}>
                    %{item.percentage.toFixed(1)}{" "}
                    <span className="font-normal" style={{ color: "var(--ink-3)" }}>
                      (sapma: {item.observed_value.toFixed(1)})
                    </span>
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full" style={{ backgroundColor: "var(--border)" }}>
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.min(100, item.percentage)}%`,
                      backgroundColor: item.percentage >= 35 ? "var(--red)" : "var(--blue)",
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div
          className="rounded-2xl border p-4"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
        >
          <span className="font-mono-tech text-xs font-bold" style={{ color: "var(--ink)" }}>
            SİNYAL YUMUŞATMA FİLTRE KARŞILAŞTIRMASI
          </span>
          <p className="mt-1 text-xs" style={{ color: "var(--ink-3)" }}>
            {report.filter_comparison.selected_reason}
          </p>

          <div className="mt-3 space-y-2.5">
            {(
              [
                ["one_euro", "Tek Euro Filtresi (Ana Seçim)"],
                ["butterworth", "Butterworth Filtresi"],
                ["moving_average", "Hareketli Ortalama"],
              ] as const
            ).map(([key, title]) => {
              const m = filterMetrics[key];
              const selected = key === report.filter_comparison.selected_filter;
              return (
                <div
                  key={key}
                  className="flex items-center justify-between rounded-xl border px-3 py-2.5 text-xs"
                  style={{
                    backgroundColor: selected ? "var(--emerald-soft)" : "var(--elevated)",
                    borderColor: selected ? "var(--emerald-b)" : "var(--border)",
                  }}
                >
                  <div>
                    <div className="font-semibold" style={{ color: "var(--ink)" }}>
                      {title}
                    </div>
                    <div style={{ color: "var(--ink-3)" }}>
                      Gecikme: {m?.lag_frames ?? 0} kare · RMSE: {m?.rmse_vs_raw ?? 0}°
                    </div>
                  </div>
                  <span
                    className="font-mono-tech font-bold"
                    style={{ color: selected ? "var(--emerald-dark)" : "var(--ink-2)" }}
                  >
                    -%{m?.noise_reduction_pct ?? 0} titreme
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
