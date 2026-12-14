import type { Content, TDocumentDefinitions } from "pdfmake/interfaces";
import { EXERCISES } from "./exercises";
import type { AthleteProfile, WorkoutSession } from "./types";

function formatDateTimeTr(iso: string): string {
  return new Date(iso).toLocaleString("tr-TR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDurationTr(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m === 0 ? `${s} sn` : `${m} dk ${s.toString().padStart(2, "0")} sn`;
}

function formatDateSlug(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "rapor";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${y}${m}${day}_${hh}${mm}`;
}

/**
 * Yalnızca oturumda gerçekten ölçülmüş verilerden Türkçe PDF rapor tanımı oluşturur.
 */
export function buildWorkoutPdfDefinition(
  session: WorkoutSession,
  athlete?: AthleteProfile
): TDocumentDefinitions {
  const exerciseDef = EXERCISES[session.exerciseId];
  const isStatic = Boolean(exerciseDef?.isStaticHold);

  const completedText = isStatic
    ? `${session.reps} blok`
    : `${session.reps} adet`;

  const correctText =
    typeof session.correctReps === "number"
      ? isStatic
        ? `${session.correctReps} blok`
        : `${session.correctReps} adet`
      : "Ölçülmedi";

  const incorrectText =
    typeof session.incorrectReps === "number"
      ? `${session.incorrectReps} adet`
      : "Ölçülmedi";

  const validHoldText =
    typeof session.validHoldSeconds === "number"
      ? formatDurationTr(session.validHoldSeconds)
      : "Ölçülmedi";

  const primaryAngleText =
    session.avgPrimaryAngle !== null ? `${session.avgPrimaryAngle}°` : "Ölçülmedi";

  const metricsRows: Content[][] = [
    [
      { text: "Teknik Gösterge", style: "tableHeader" },
      { text: "Hedef Aralık", style: "tableHeader" },
      { text: "Ortalama", style: "tableHeader" },
      { text: "Minimum", style: "tableHeader" },
      { text: "Maksimum", style: "tableHeader" },
    ],
  ];

  if (session.metricsSummary && session.metricsSummary.length > 0) {
    for (const m of session.metricsSummary) {
      metricsRows.push([
        { text: m.label, style: "tableCellBold" },
        { text: `${m.targetMin}${m.unit} – ${m.targetMax}${m.unit}`, style: "tableCell" },
        {
          text: m.avgAngle !== null ? `${m.avgAngle}${m.unit}` : "Ölçülmedi",
          style: "tableCell",
        },
        {
          text: m.minAngle !== null ? `${m.minAngle}${m.unit}` : "Ölçülmedi",
          style: "tableCell",
        },
        {
          text: m.maxAngle !== null ? `${m.maxAngle}${m.unit}` : "Ölçülmedi",
          style: "tableCell",
        },
      ]);
    }
  } else {
    const primaryMeta = exerciseDef?.metrics[0];
    metricsRows.push([
      { text: primaryMeta?.label ?? "Birincil Eklem Açısı", style: "tableCellBold" },
      {
        text: primaryMeta
          ? `${primaryMeta.targetMin}${primaryMeta.unit} – ${primaryMeta.targetMax}${primaryMeta.unit}`
          : "-",
        style: "tableCell",
      },
      { text: primaryAngleText, style: "tableCell" },
      { text: "Ölçülmedi", style: "tableCell" },
      { text: "Ölçülmedi", style: "tableCell" },
    ]);
  }

  const errorBlock: Content =
    session.detectedErrors && session.detectedErrors.length > 0
      ? {
          ul: session.detectedErrors.map((err) => ({
            text: err,
            style: "bodyText",
            margin: [0, 2, 0, 2],
          })),
        }
      : session.detectedErrors
      ? {
          text: "Oturum sırasında sistem tarafından hareket hatası tespit edilmedi.",
          style: "mutedText",
        }
      : {
          text: "Bu kayıt için ayrıntılı hata günlüğü bulunmuyor.",
          style: "mutedText",
        };

  const summaryContent =
    session.summaryText?.trim() ||
    session.notes?.trim() ||
    "Genel özet kaydı bulunmuyor.";

  return {
    pageSize: "A4",
    pageMargins: [36, 40, 36, 42],
    defaultStyle: {
      font: "Roboto",
      fontSize: 10,
      color: "#0f172a",
    },
    content: [
      {
        table: {
          widths: ["*"],
          body: [
            [
              {
                stack: [
                  {
                    text: "MİZAN · BİYOMEKANİK ANTRENMAN RAPORU",
                    fontSize: 9,
                    bold: true,
                    color: "#f97316",
                    characterSpacing: 0.8,
                  },
                  {
                    text: session.exerciseLabel,
                    fontSize: 20,
                    bold: true,
                    color: "#ffffff",
                    margin: [0, 4, 0, 2],
                  },
                  {
                    text: `${formatDateTimeTr(session.dateIso)}${
                      athlete?.name ? `  •  Sporcu: ${athlete.name}` : ""
                    }`,
                    fontSize: 10,
                    color: "#cbd5e1",
                  },
                ],
                fillColor: "#0f172a",
                margin: [14, 12, 14, 12],
              },
            ],
          ],
        },
        layout: "noBorders",
        margin: [0, 0, 0, 14],
      },
      {
        text: "Oturum Ölçüm Özeti",
        style: "sectionTitle",
      },
      {
        table: {
          widths: ["*", "*", "*", "*"],
          body: [
            [
              {
                stack: [
                  { text: "Tamamlanan Tekrar", style: "kpiLabel" },
                  { text: completedText, style: "kpiValue" },
                ],
                fillColor: "#f8fafc",
                margin: [8, 8, 8, 8],
              },
              {
                stack: [
                  { text: "Doğru / Hatalı", style: "kpiLabel" },
                  {
                    text: `${correctText} / ${incorrectText}`,
                    style: "kpiValueSmall",
                  },
                ],
                fillColor: "#f8fafc",
                margin: [8, 8, 8, 8],
              },
              {
                stack: [
                  { text: "Doğru Formda Süre", style: "kpiLabel" },
                  { text: validHoldText, style: "kpiValueSmall" },
                ],
                fillColor: "#f8fafc",
                margin: [8, 8, 8, 8],
              },
              {
                stack: [
                  { text: "Form Puanı / Süre", style: "kpiLabel" },
                  {
                    text: `${session.formScore}/100  (${formatDurationTr(
                      session.durationSeconds
                    )})`,
                    style: "kpiValueSmall",
                  },
                ],
                fillColor: "#f8fafc",
                margin: [8, 8, 8, 8],
              },
            ],
          ],
        },
        layout: {
          hLineColor: () => "#e2e8f0",
          vLineColor: () => "#e2e8f0",
        },
        margin: [0, 6, 0, 16],
      },
      {
        text: "Ölçülen Eklem Açıları ve Teknik Göstergeler",
        style: "sectionTitle",
      },
      {
        table: {
          headerRows: 1,
          widths: ["*", "auto", "auto", "auto", "auto"],
          body: metricsRows,
        },
        layout: {
          fillColor: (rowIndex: number) =>
            rowIndex === 0 ? "#f1f5f9" : rowIndex % 2 === 0 ? "#f8fafc" : null,
          hLineColor: () => "#e2e8f0",
          vLineColor: () => "#e2e8f0",
          paddingLeft: () => 8,
          paddingRight: () => 8,
          paddingTop: () => 6,
          paddingBottom: () => 6,
        },
        margin: [0, 6, 0, 16],
      },
      {
        text: "Tespit Edilen Hareket Hataları",
        style: "sectionTitle",
      },
      {
        table: {
          widths: ["*"],
          body: [
            [
              {
                stack: [errorBlock],
                fillColor: "#fff7ed",
                margin: [10, 8, 10, 8],
              },
            ],
          ],
        },
        layout: {
          hLineColor: () => "#fed7aa",
          vLineColor: () => "#fed7aa",
        },
        margin: [0, 6, 0, 16],
      },
      {
        text: "Genel Antrenman Özeti",
        style: "sectionTitle",
      },
      {
        table: {
          widths: ["*"],
          body: [
            [
              {
                text: summaryContent,
                style: "bodyText",
                fillColor: "#f8fafc",
                margin: [10, 8, 10, 8],
              },
            ],
          ],
        },
        layout: {
          hLineColor: () => "#e2e8f0",
          vLineColor: () => "#e2e8f0",
        },
      },
    ],
    footer: (currentPage: number, pageCount: number) => ({
      columns: [
        {
          text: `MİZAN Biyomekanik Analiz Platformu • Kayıt ID: ${session.id}`,
          fontSize: 8,
          color: "#64748b",
        },
        {
          text: `Sayfa ${currentPage} / ${pageCount}`,
          alignment: "right",
          fontSize: 8,
          color: "#64748b",
        },
      ],
      margin: [36, 10, 36, 0],
    }),
    styles: {
      sectionTitle: {
        fontSize: 11,
        bold: true,
        color: "#0f172a",
        margin: [0, 0, 0, 2],
      },
      kpiLabel: {
        fontSize: 8,
        bold: true,
        color: "#64748b",
        margin: [0, 0, 0, 3],
      },
      kpiValue: {
        fontSize: 14,
        bold: true,
        color: "#ea580c",
      },
      kpiValueSmall: {
        fontSize: 11,
        bold: true,
        color: "#0f172a",
      },
      tableHeader: {
        fontSize: 9,
        bold: true,
        color: "#334155",
      },
      tableCell: {
        fontSize: 9,
        color: "#334155",
      },
      tableCellBold: {
        fontSize: 9,
        bold: true,
        color: "#0f172a",
      },
      bodyText: {
        fontSize: 9.5,
        lineHeight: 1.35,
        color: "#1e293b",
      },
      mutedText: {
        fontSize: 9.5,
        italics: true,
        color: "#64748b",
      },
    },
  };
}

let vfsInitialized = false;

export async function downloadWorkoutPdf(
  session: WorkoutSession,
  athlete?: AthleteProfile
): Promise<void> {
  const [pdfMakeMod, vfsFontsMod] = await Promise.all([
    import("pdfmake/build/pdfmake"),
    import("pdfmake/build/vfs_fonts"),
  ]);

  const pdfMake = pdfMakeMod.default ?? pdfMakeMod;
  const vfs =
    (vfsFontsMod as { default?: Record<string, string> }).default ??
    (vfsFontsMod as unknown as Record<string, string>);

  if (!vfsInitialized && typeof pdfMake.addVirtualFileSystem === "function") {
    pdfMake.addVirtualFileSystem(vfs);
    vfsInitialized = true;
  }

  const docDef = buildWorkoutPdfDefinition(session, athlete);
  const fileName = `MIZAN_${session.exerciseId}_${formatDateSlug(
    session.dateIso
  )}.pdf`;

  const created = pdfMake.createPdf(docDef);
  await created.download(fileName);
}
