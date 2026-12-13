import { useCallback, useEffect, useState } from "react";
import { Download, FileSpreadsheet, FileText, Trash2 } from "lucide-react";
import { AnalysisResultCard } from "../components/AnalysisResultCard";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import { ALL_SPORT_KEYS, SPORTS_MAP } from "../lib/sports";
import type { AnalysisReport, AnalysisReportSummary, SportKey } from "../types/mizan";

export function ReportsPage() {
  const { athletes } = useAuth();
  const [reports, setReports] = useState<AnalysisReportSummary[]>([]);
  const [selectedReport, setSelectedReport] = useState<AnalysisReport | null>(null);
  const [filterAthleteId, setFilterAthleteId] = useState<number | "">("");
  const [filterSport, setFilterSport] = useState<SportKey | "">("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await api.listReports(
        filterAthleteId === "" ? undefined : filterAthleteId,
        filterSport === "" ? undefined : filterSport,
      );
      setReports(list);
      if (list.length > 0) {
        const full = await api.getReport(list[0].id);
        setSelectedReport(full);
      } else {
        setSelectedReport(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Raporlar yüklenemedi.");
    } finally {
      setLoading(false);
    }
  }, [filterAthleteId, filterSport]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const handleSelectReport = async (id: number) => {
    setError(null);
    try {
      const full = await api.getReport(id);
      setSelectedReport(full);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Rapor detayı alınamadı.");
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await api.deleteReport(id);
      await loadReports();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Rapor silinemedi.");
    }
  };

  const athleteNameMap = new Map(athletes.map((a) => [a.id, a.name]));

  return (
    <div className="mx-auto max-w-[1260px] space-y-5 px-5 py-6">
      <div
        className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-5"
        style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
      >
        <div>
          <span className="font-mono-tech text-[11px] font-bold" style={{ color: "var(--emerald-dark)" }}>
            VERİ DEPOSU · KAYITLI ANALİZLER
          </span>
          <h1 className="font-display mt-0.5 text-2xl font-extrabold">
            Geçmiş Analiz Raporları (PDF &amp; CSV)
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={filterAthleteId}
            onChange={(e) => setFilterAthleteId(e.target.value ? Number(e.target.value) : "")}
            className="rounded-lg border px-3 py-2 text-xs font-semibold"
            style={{
              backgroundColor: "var(--elevated)",
              borderColor: "var(--border-2)",
              color: "var(--ink)",
            }}
          >
            <option value="">Tüm Sporcular</option>
            {athletes.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>

          <select
            value={filterSport}
            onChange={(e) => setFilterSport((e.target.value as SportKey) || "")}
            className="rounded-lg border px-3 py-2 text-xs font-semibold"
            style={{
              backgroundColor: "var(--elevated)",
              borderColor: "var(--border-2)",
              color: "var(--ink)",
            }}
          >
            <option value="">Tüm Branşlar</option>
            {ALL_SPORT_KEYS.map((k) => (
              <option key={k} value={k}>
                {SPORTS_MAP[k].name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div
          className="rounded-xl border px-4 py-3 text-xs font-semibold"
          style={{ backgroundColor: "var(--red-soft)", borderColor: "var(--red)", color: "var(--red)" }}
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border p-10 text-center text-sm" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)", color: "var(--ink-3)" }}>
          Raporlar yükleniyor...
        </div>
      ) : reports.length === 0 ? (
        <div className="rounded-2xl border p-10 text-center" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
          <FileText className="mx-auto mb-2 h-8 w-8 text-gray-400" />
          <p className="text-sm font-semibold" style={{ color: "var(--ink)" }}>
            Henüz kayıtlı analiz raporu yok.
          </p>
          <p className="mt-1 text-xs" style={{ color: "var(--ink-3)" }}>
            Canlı Analiz sayfasından kamera veya video kaydını backend'e gönderdiğinizde raporlar burada listelenir.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
          {/* Sol Liste */}
          <div className="space-y-2.5">
            {reports.map((r) => {
              const active = selectedReport?.id === r.id;
              const athName = athleteNameMap.get(r.athlete_id) ?? `Sporcu #${r.athlete_id}`;
              return (
                <div
                  key={r.id}
                  onClick={() => void handleSelectReport(r.id)}
                  className="cursor-pointer rounded-xl border p-3.5 transition"
                  style={{
                    backgroundColor: active ? "var(--emerald-soft)" : "var(--surface)",
                    borderColor: active ? "var(--emerald)" : "var(--border)",
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono-tech text-[10.5px] font-bold" style={{ color: "var(--emerald-dark)" }}>
                        #{r.id} · {SPORTS_MAP[r.sport]?.shortName ?? r.sport}
                      </span>
                      <div className="text-sm font-bold" style={{ color: "var(--ink)" }}>
                        {athName}
                      </div>
                      <div className="text-[11px]" style={{ color: "var(--ink-3)" }}>
                        {new Date(r.created_at).toLocaleString("tr-TR")}
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="font-display text-lg font-extrabold" style={{ color: "var(--emerald)" }}>
                        {r.alignment_score.toFixed(0)}/100
                      </div>
                      <div className="font-mono-tech text-[10.5px]" style={{ color: "var(--ink-3)" }}>
                        Risk: %{r.breakdown_risk.toFixed(0)}
                      </div>
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => void api.downloadReportFile(r.id, "pdf")}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-white"
                      style={{ backgroundColor: "var(--emerald)" }}
                    >
                      <Download className="h-3 w-3" /> PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => void api.downloadReportFile(r.id, "csv")}
                      className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold"
                      style={{ backgroundColor: "var(--surface)", borderColor: "var(--border-2)", color: "var(--ink)" }}
                    >
                      <FileSpreadsheet className="h-3 w-3" /> CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(r.id)}
                      className="inline-flex items-center rounded-md border p-1 text-red-500"
                      style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
                      title="Raporu Sil"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Sağ Detay */}
          <div>
            {selectedReport && (
              <AnalysisResultCard
                report={selectedReport}
                athleteName={athleteNameMap.get(selectedReport.athlete_id)}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
