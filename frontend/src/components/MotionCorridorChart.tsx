import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { AnalysisReport } from "../types/mizan";

interface MotionCorridorChartProps {
  report: AnalysisReport;
}

export function MotionCorridorChart({ report }: MotionCorridorChartProps) {
  const { measured_aligned, reference_curve, corridor_low, corridor_high } =
    report.series_data;

  const data = reference_curve.map((refVal, idx) => ({
    step: `${Math.round((idx / Math.max(reference_curve.length - 1, 1)) * 100)}%`,
    corridor: [
      corridor_low[idx] ?? refVal - 10,
      corridor_high[idx] ?? refVal + 10,
    ] as [number, number],
    reference: refVal,
    measured: measured_aligned[idx] ?? refVal,
  }));

  return (
    <div
      className="rounded-2xl border p-4"
      style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="font-mono-tech text-[11px] font-bold" style={{ color: "var(--emerald-dark)" }}>
            RECHARTS · REFERANS KORİDORU VE HAREKET EĞRİSİ (DTW HİZALI)
          </span>
          <h4 className="text-sm font-bold" style={{ color: "var(--ink)" }}>
            Yeşil İdeal Koridor vs. Ölçülen Sporcu Eğrisi
          </h4>
        </div>
        <span
          className="font-mono-tech rounded-full px-2.5 py-1 text-[11px] font-bold"
          style={{ backgroundColor: "var(--emerald-soft)", color: "var(--emerald-dark)" }}
        >
          {report.reference_type === "personal" ? "Kişisel İmza Referansı" : "Standart Branş Referansı"}
        </span>
      </div>

      <div className="h-[260px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 16, left: -12, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--grid)" />
            <XAxis
              dataKey="step"
              tick={{ fill: "var(--ink-3)", fontSize: 11 }}
              interval={7}
            />
            <YAxis
              domain={[0, 185]}
              tick={{ fill: "var(--ink-3)", fontSize: 11 }}
              unit="°"
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
                borderRadius: "10px",
                color: "var(--ink)",
                fontSize: "12px",
              }}
              formatter={(value: unknown, name: string) => {
                if (name === "İdeal Koridor" && Array.isArray(value)) {
                  return [`${value[0]}° – ${value[1]}°`, name];
                }
                return [`${value}°`, name];
              }}
            />
            <Legend wrapperStyle={{ fontSize: "12px" }} />
            <Area
              type="monotone"
              dataKey="corridor"
              name="İdeal Koridor"
              stroke="none"
              fill="#10b981"
              fillOpacity={0.22}
            />
            <Line
              type="monotone"
              dataKey="reference"
              name="İdeal Referans"
              stroke="#059669"
              strokeWidth={2}
              strokeDasharray="5 4"
              dot={false}
            />
            <Line
              type="monotone"
              dataKey="measured"
              name="Ölçülen Hareket"
              stroke="#dc2626"
              strokeWidth={2.75}
              dot={false}
              activeDot={{ r: 5 }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
