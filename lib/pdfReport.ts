import type {
  Column,
  Content,
  TableCell,
  TDocumentDefinitions,
} from "pdfmake/interfaces";
import { EXERCISE_LIST, EXERCISES } from "./exercises";
import {
  computePressureComparison,
  formatShotOutcomeLabel,
  formatStressProtocolLabel,
} from "./sessionContextLabels";
import type { AthleteProfile, WorkoutSession } from "./types";

export interface PdfBrandOptions {
  organizationName?: string;
  whiteLabelTitle?: string;
  athleteName?: string;
  coachNotes?: string;
  kvkkNote?: string;
}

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

let vfsInitialized = false;

async function getPdfMakeClient() {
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
  return pdfMake;
}

function buildMizanVectorLogo(): Column {
  return {
    width: 34,
    canvas: [
      {
        type: "rect",
        x: 0,
        y: 0,
        w: 30,
        h: 30,
        r: 6,
        color: "#1e3a8a",
      },
      {
        type: "line",
        x1: 7,
        y1: 21,
        x2: 15,
        y2: 9,
        lineWidth: 2,
        lineColor: "#60a5fa",
      },
      {
        type: "line",
        x1: 15,
        y1: 9,
        x2: 23,
        y2: 21,
        lineWidth: 2,
        lineColor: "#ffffff",
      },
      {
        type: "ellipse",
        x: 15,
        y: 9,
        r1: 2.3,
        r2: 2.3,
        color: "#f97316",
      },
      {
        type: "ellipse",
        x: 7,
        y: 21,
        r1: 2,
        r2: 2,
        color: "#93c5fd",
      },
      {
        type: "ellipse",
        x: 23,
        y: 21,
        r1: 2,
        r2: 2,
        color: "#93c5fd",
      },
    ],
  };
}

/**
 * Yalnızca oturumda gerçekten ölçülmüş verilerden Türkçe PDF rapor tanımı oluşturur.
 */
export function buildWorkoutPdfDefinition(
  session: WorkoutSession,
  athlete?: AthleteProfile,
  brand?: PdfBrandOptions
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

  const headerKicker =
    brand?.whiteLabelTitle?.trim() ||
    brand?.organizationName?.trim() ||
    "MİZAN · BİYOMEKANİK ANTRENMAN RAPORU";

  const resolvedAthleteName =
    brand?.athleteName?.trim() ||
    session.athleteName?.trim() ||
    athlete?.name?.trim();

  const resolvedCoachNotes =
    brand?.coachNotes?.trim() || session.coachNotes?.trim() || "";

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

  const hasMeasuredAccuracy =
    typeof session.correctReps === "number" &&
    typeof session.incorrectReps === "number" &&
    session.correctReps + session.incorrectReps > 0;
  const accuracyPct = hasMeasuredAccuracy
    ? Math.round(
        (session.correctReps! /
          (session.correctReps! + session.incorrectReps!)) *
          100
      )
    : null;

  const measuredMetrics = (session.metricsSummary ?? []).filter(
    (m) => m.avgAngle !== null
  );
  const inRangeMetrics = measuredMetrics.filter(
    (m) =>
      m.avgAngle !== null &&
      m.avgAngle >= m.targetMin &&
      m.avgAngle <= m.targetMax
  );
  const outOfRangeMetrics = measuredMetrics.filter(
    (m) =>
      m.avgAngle !== null &&
      (m.avgAngle < m.targetMin || m.avgAngle > m.targetMax)
  );

  const scoreTierText =
    session.formScore >= 85
      ? "Yüksek form tutarlılığı"
      : session.formScore >= 70
      ? "Orta-iyi form kararlılığı"
      : "Geliştirilmesi gereken mekanik tutarlılık";

  const perfParts: string[] = [
    `Ölçülen ortalama form puanı ${session.formScore}/100 (${scoreTierText}).`,
  ];
  if (accuracyPct !== null) {
    perfParts.push(
      `Tekrar doğruluk oranı %${accuracyPct} (${session.correctReps} doğru, ${session.incorrectReps} eksik/hatalı).`
    );
  }
  if (measuredMetrics.length > 0) {
    perfParts.push(
      `İzlenen ${measuredMetrics.length} eklem açısı göstergesinden ${inRangeMetrics.length} tanesi ortalama bazda hedef aralık içinde kaldı.`
    );
  } else {
    perfParts.push(
      "Ayrıntılı eklem açısı dağılımı (min/maks) bu kayıtta ölçülmediğinden yalnızca genel form skoru raporlanmıştır."
    );
  }

  const recommendations: string[] = [];
  if (session.detectedErrors && session.detectedErrors.length > 0) {
    for (const err of session.detectedErrors.slice(0, 4)) {
      recommendations.push(`Tespit edilen hata odağı (${err}): Tekrar hızını yavaşlatıp ilgili fazda form kontrolünü koruyun.`);
    }
  }
  for (const m of outOfRangeMetrics.slice(0, 3)) {
    recommendations.push(
      `${m.label} ortalaması ${m.avgAngle}${m.unit} ölçüldü (hedef ${m.targetMin}–${m.targetMax}${m.unit}); bir sonraki oturumda hedef açı bandına odaklanın.`
    );
  }
  if (recommendations.length === 0) {
    if (measuredMetrics.length > 0 || session.formScore > 0) {
      recommendations.push(
        "Ölçülen göstergelerde kritik teknik hata görülmedi; mevcut hareket temposunu ve açı aralığını koruyarak hacmi kademeli artırabilirsiniz."
      );
    } else {
      recommendations.push("Bu oturum için ayrıntılı öneri üretilebilecek eklem sapması ölçülmedi.");
    }
  }

  const primaryMeasured = measuredMetrics[0];
  const primaryRange3D =
    primaryMeasured &&
    primaryMeasured.minAngle !== null &&
    primaryMeasured.maxAngle !== null
      ? `${primaryMeasured.label}: ${primaryMeasured.minAngle}° – ${primaryMeasured.maxAngle}° (ort. ${primaryMeasured.avgAngle}°)`
      : session.avgPrimaryAngle !== null
      ? `Birincil ortalama açı: ${session.avgPrimaryAngle}°`
      : "Ölçülmedi";

  const activeSideLabel =
    session.activeSide === "left"
      ? "Sol Taraf"
      : session.activeSide === "right"
      ? "Sağ Taraf"
      : "Ölçülmedi";

  const threeDJointLabel =
    typeof session.tracked3DJointCount === "number"
      ? `${session.tracked3DJointCount} eklem noktası (MediaPipe 3B iskelet oturum boyunca izlendi)`
      : "3B iskelet örnekleme kaydı bulunmuyor";

  const content: Content[] = [
    {
      table: {
        widths: ["*"],
        body: [
          [
            {
              columns: [
                buildMizanVectorLogo(),
                {
                  width: "*",
                  margin: [10, 0, 0, 0],
                  stack: [
                    {
                      text: headerKicker.toUpperCase(),
                      fontSize: 9,
                      bold: true,
                      color: "#60a5fa",
                      characterSpacing: 0.8,
                    },
                    {
                      text: session.exerciseLabel,
                      fontSize: 20,
                      bold: true,
                      color: "#ffffff",
                      margin: [0, 3, 0, 2],
                    },
                    {
                      text: `${formatDateTimeTr(session.dateIso)}${
                        resolvedAthleteName ? `  •  Sporcu: ${resolvedAthleteName}` : ""
                      }`,
                      fontSize: 10,
                      color: "#cbd5e1",
                    },
                  ],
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
      margin: [0, 6, 0, 14],
    },
    {
      text: "Performans Değerlendirmesi ve 3B Analiz Özeti",
      style: "sectionTitle",
    },
    {
      table: {
        widths: ["*", "*"],
        body: [
          [
            {
              stack: [
                { text: "PERFORMANS DEĞERLENDİRMESİ", style: "kpiLabel" },
                { text: perfParts.join(" "), style: "bodyText" },
              ],
              fillColor: "#f8fafc",
              margin: [10, 8, 10, 8],
            },
            {
              stack: [
                { text: "3B İSKELET ANALİZ ÖZETİ", style: "kpiLabel" },
                {
                  text: `Takip Kapsamı: ${threeDJointLabel}\nBaskın Taraf: ${activeSideLabel}\nBirincil Hareket Aralığı: ${primaryRange3D}\nGizlilik: Ham 3B poz koordinatları cihaz içinde işlenir; sunucuda ham kare tutulmaz.`,
                  style: "bodyText",
                },
              ],
              fillColor: "#eff6ff",
              margin: [10, 8, 10, 8],
            },
          ],
        ],
      },
      layout: {
        hLineColor: () => "#cbd5e1",
        vLineColor: () => "#cbd5e1",
      },
      margin: [0, 6, 0, 14],
    },
    {
      text: "Ölçümlere Dayalı Gelişim Önerileri",
      style: "sectionTitle",
    },
    {
      table: {
        widths: ["*"],
        body: [
          [
            {
              ul: recommendations.map((rec) => ({
                text: rec,
                style: "bodyText",
                margin: [0, 2, 0, 2],
              })),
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
  ];

  const shotOutcomeLabel = formatShotOutcomeLabel(session.shotOutcome);
  const stressProtocolLabel = formatStressProtocolLabel(session.stressProtocol);
  if (shotOutcomeLabel || stressProtocolLabel) {
    const contextLines: string[] = [];
    if (shotOutcomeLabel) contextLines.push(`Atış Sonucu: ${shotOutcomeLabel}`);
    if (stressProtocolLabel) {
      contextLines.push(`Çalışma Koşulu: ${stressProtocolLabel}`);
    }
    content.push(
      {
        text: "Atış Sonucu ve Çalışma Koşulu",
        style: "sectionTitle",
        margin: [0, 14, 0, 2],
      },
      {
        table: {
          widths: ["*"],
          body: [
            [
              {
                text: contextLines.join("   •   "),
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
      }
    );
  }

  if (resolvedCoachNotes) {
    content.push(
      {
        text: "Antrenör / Klinik Değerlendirme Notu",
        style: "sectionTitle",
        margin: [0, 14, 0, 2],
      },
      {
        table: {
          widths: ["*"],
          body: [
            [
              {
                text: resolvedCoachNotes,
                style: "bodyText",
                fillColor: "#eff6ff",
                margin: [10, 8, 10, 8],
              },
            ],
          ],
        },
        layout: {
          hLineColor: () => "#bfdbfe",
          vLineColor: () => "#bfdbfe",
        },
      }
    );
  }

  return {
    pageSize: "A4",
    pageMargins: [36, 40, 36, 42],
    defaultStyle: {
      font: "Roboto",
      fontSize: 10,
      color: "#0f172a",
    },
    content,
    footer: (currentPage: number, pageCount: number) => ({
      columns: [
        {
          text: `${
            brand?.organizationName?.trim() || "MİZAN Biyomekanik Analiz Platformu"
          } • Kayıt ID: ${session.id}`,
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

/**
 * Filtrelenmiş çoklu oturumlardan White-Label Kurumsal İlerleme Raporu üretir.
 * Yalnızca gerçekten ölçülmüş değerleri toplar; veri uydurmaz.
 */
export function buildProgressPdfDefinition(
  sessions: WorkoutSession[],
  brand?: PdfBrandOptions
): TDocumentDefinitions {
  const ordered = [...sessions].sort(
    (a, b) => new Date(b.dateIso).getTime() - new Date(a.dateIso).getTime()
  );

  const count = ordered.length;
  const totalReps = ordered.reduce((acc, s) => acc + s.reps, 0);
  const totalDuration = ordered.reduce((acc, s) => acc + s.durationSeconds, 0);
  const avgScore =
    count > 0
      ? Math.round(ordered.reduce((acc, s) => acc + s.formScore, 0) / count)
      : null;

  const headerKicker =
    brand?.whiteLabelTitle?.trim() ||
    brand?.organizationName?.trim() ||
    "MİZAN · KURUMSAL İLERLEME VE PERFORMANS RAPORU";

  const branchRows: TableCell[][] = [
    [
      { text: "Branş / Hareket", style: "tableHeader" },
      { text: "Oturum", style: "tableHeader" },
      { text: "Toplam Tekrar", style: "tableHeader" },
      { text: "Ort. Form", style: "tableHeader" },
      { text: "Ort. Birincil Açı", style: "tableHeader" },
    ],
  ];

  for (const ex of EXERCISE_LIST) {
    const items = ordered.filter((s) => s.exerciseId === ex.id);
    if (items.length === 0) continue;
    const exReps = items.reduce((a, s) => a + s.reps, 0);
    const exAvgScore = Math.round(
      items.reduce((a, s) => a + s.formScore, 0) / items.length
    );
    const angleItems = items.filter((s) => s.avgPrimaryAngle !== null);
    const exAvgAngle =
      angleItems.length > 0
        ? `${Math.round(
            angleItems.reduce((a, s) => a + (s.avgPrimaryAngle ?? 0), 0) /
              angleItems.length
          )}°`
        : "Ölçülmedi";

    branchRows.push([
      { text: ex.label, style: "tableCellBold" },
      { text: `${items.length}`, style: "tableCell" },
      { text: `${exReps}`, style: "tableCell" },
      { text: `${exAvgScore} / 100`, style: "tableCell" },
      { text: exAvgAngle, style: "tableCell" },
    ]);
  }

  if (branchRows.length === 1) {
    branchRows.push([
      { text: "Kayıtlı oturum bulunmuyor", style: "mutedText", colSpan: 5 },
      "",
      "",
      "",
      "",
    ]);
  }

  const sessionRows: Content[][] = [
    [
      { text: "Tarih", style: "tableHeader" },
      { text: "Sporcu", style: "tableHeader" },
      { text: "Branş", style: "tableHeader" },
      { text: "Tekrar", style: "tableHeader" },
      { text: "Açı", style: "tableHeader" },
      { text: "Form", style: "tableHeader" },
      { text: "Süre", style: "tableHeader" },
    ],
  ];

  for (const s of ordered.slice(0, 40)) {
    const outcomeTag = formatShotOutcomeLabel(s.shotOutcome);
    const protocolTag = formatStressProtocolLabel(s.stressProtocol);
    const extraTags = [outcomeTag, protocolTag].filter(Boolean).join(" • ");
    sessionRows.push([
      { text: formatDateTimeTr(s.dateIso), style: "tableCell" },
      {
        text: s.athleteName || brand?.athleteName || "-",
        style: "tableCell",
      },
      {
        text: extraTags ? `${s.exerciseLabel}\n(${extraTags})` : s.exerciseLabel,
        style: "tableCellBold",
      },
      { text: `${s.reps}`, style: "tableCell" },
      {
        text: s.avgPrimaryAngle !== null ? `${s.avgPrimaryAngle}°` : "Ölçülmedi",
        style: "tableCell",
      },
      { text: `${s.formScore}`, style: "tableCellBold" },
      { text: formatDurationTr(s.durationSeconds), style: "tableCell" },
    ]);
  }

  const pressureStats = computePressureComparison(ordered);

  // Gerçek tespit edilen hataların frekansı
  const errorFreq = new Map<string, number>();
  for (const s of ordered) {
    if (!Array.isArray(s.detectedErrors)) continue;
    for (const err of s.detectedErrors) {
      errorFreq.set(err, (errorFreq.get(err) ?? 0) + 1);
    }
  }
  const topErrors = [...errorFreq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);

  const subtitleParts: string[] = [];
  if (brand?.athleteName) subtitleParts.push(`Odak: ${brand.athleteName}`);
  subtitleParts.push(`Toplam ${count} oturum incelendi`);

  const content: Content[] = [
    {
      table: {
        widths: ["*"],
        body: [
          [
            {
              stack: [
                {
                  text: headerKicker.toUpperCase(),
                  fontSize: 9,
                  bold: true,
                  color: "#f97316",
                  characterSpacing: 0.8,
                },
                {
                  text: "Kurumsal İlerleme ve Biyomekanik Özet Raporu",
                  fontSize: 18,
                  bold: true,
                  color: "#ffffff",
                  margin: [0, 4, 0, 2],
                },
                {
                  text: subtitleParts.join("  •  "),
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
      table: {
        widths: ["*", "*", "*", "*"],
        body: [
          [
            {
              stack: [
                { text: "Toplam Oturum", style: "kpiLabel" },
                { text: `${count}`, style: "kpiValue" },
              ],
              fillColor: "#f8fafc",
              margin: [8, 8, 8, 8],
            },
            {
              stack: [
                { text: "Ortalama Form Puanı", style: "kpiLabel" },
                {
                  text: avgScore !== null ? `${avgScore} / 100` : "Ölçülmedi",
                  style: "kpiValueSmall",
                },
              ],
              fillColor: "#f8fafc",
              margin: [8, 8, 8, 8],
            },
            {
              stack: [
                { text: "Toplam Tekrar / Set", style: "kpiLabel" },
                { text: `${totalReps}`, style: "kpiValueSmall" },
              ],
              fillColor: "#f8fafc",
              margin: [8, 8, 8, 8],
            },
            {
              stack: [
                { text: "Toplam Çalışma Süresi", style: "kpiLabel" },
                { text: formatDurationTr(totalDuration), style: "kpiValueSmall" },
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
      margin: [0, 0, 0, 16],
    },
    {
      text: "Branş Bazlı Özet",
      style: "sectionTitle",
    },
    {
      table: {
        headerRows: 1,
        widths: ["*", "auto", "auto", "auto", "auto"],
        body: branchRows,
      },
      layout: {
        fillColor: (rowIndex: number) =>
          rowIndex === 0 ? "#f1f5f9" : rowIndex % 2 === 0 ? "#f8fafc" : null,
        hLineColor: () => "#e2e8f0",
        vLineColor: () => "#e2e8f0",
        paddingLeft: () => 7,
        paddingRight: () => 7,
        paddingTop: () => 5,
        paddingBottom: () => 5,
      },
      margin: [0, 6, 0, 16],
    },
  ];

  if (pressureStats.normalCount > 0 || pressureStats.pressureCount > 0) {
    const parts: string[] = [
      `Normal Antrenman: ${
        pressureStats.normalAvgScore !== null
          ? `${pressureStats.normalAvgScore}/100 ort. (${pressureStats.normalCount} oturum)`
          : "Kayıt yok"
      }`,
      `Baskı Altı: ${
        pressureStats.pressureAvgScore !== null
          ? `${pressureStats.pressureAvgScore}/100 ort. (${pressureStats.pressureCount} oturum)`
          : "Kayıt yok"
      }`,
    ];
    if (pressureStats.scoreDelta !== null) {
      const sign = pressureStats.scoreDelta > 0 ? "+" : "";
      parts.push(`Skor Farkı (Baskı − Normal): ${sign}${pressureStats.scoreDelta} puan`);
    }
    content.push(
      {
        text: "Çalışma Koşulu Karşılaştırması (Normal vs. Baskı Altı)",
        style: "sectionTitle",
      },
      {
        table: {
          widths: ["*"],
          body: [
            [
              {
                text: parts.join("   •   "),
                style: "bodyText",
                fillColor: "#eff6ff",
                margin: [10, 8, 10, 8],
              },
            ],
          ],
        },
        layout: {
          hLineColor: () => "#bfdbfe",
          vLineColor: () => "#bfdbfe",
        },
        margin: [0, 6, 0, 14],
      }
    );
  }

  if (topErrors.length > 0) {
    content.push(
      {
        text: "En Sık Tespit Edilen Hareket Hataları",
        style: "sectionTitle",
      },
      {
        table: {
          widths: ["*"],
          body: [
            [
              {
                ul: topErrors.map(([msg, hits]) => ({
                  text: `${msg} (${hits} oturumda gözlemlendi)`,
                  style: "bodyText",
                  margin: [0, 2, 0, 2],
                })),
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
      }
    );
  }

  content.push(
    {
      text: `Oturum Geçmişi Listesi (${Math.min(ordered.length, 40)} kayıt)`,
      style: "sectionTitle",
    },
    {
      table: {
        headerRows: 1,
        widths: ["auto", "auto", "*", "auto", "auto", "auto", "auto"],
        body: sessionRows,
      },
      layout: {
        fillColor: (rowIndex: number) =>
          rowIndex === 0 ? "#f1f5f9" : rowIndex % 2 === 0 ? "#f8fafc" : null,
        hLineColor: () => "#e2e8f0",
        vLineColor: () => "#e2e8f0",
        paddingLeft: () => 6,
        paddingRight: () => 6,
        paddingTop: () => 4,
        paddingBottom: () => 4,
      },
    }
  );

  if (brand?.kvkkNote) {
    content.push({
      text: `Gizlilik Politikası: ${brand.kvkkNote}`,
      fontSize: 8,
      color: "#64748b",
      margin: [0, 12, 0, 0],
    });
  }

  return {
    pageSize: "A4",
    pageMargins: [32, 36, 32, 40],
    defaultStyle: {
      font: "Roboto",
      fontSize: 9.5,
      color: "#0f172a",
    },
    content,
    footer: (currentPage: number, pageCount: number) => ({
      columns: [
        {
          text: brand?.organizationName?.trim() || "MİZAN Kurumsal Analitik",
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
      margin: [32, 10, 32, 0],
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
        fontSize: 8.5,
        bold: true,
        color: "#334155",
      },
      tableCell: {
        fontSize: 8.5,
        color: "#334155",
      },
      tableCellBold: {
        fontSize: 8.5,
        bold: true,
        color: "#0f172a",
      },
      bodyText: {
        fontSize: 9,
        lineHeight: 1.35,
        color: "#1e293b",
      },
      mutedText: {
        fontSize: 9,
        italics: true,
        color: "#64748b",
      },
    },
  };
}

export async function downloadWorkoutPdf(
  session: WorkoutSession,
  athlete?: AthleteProfile,
  brand?: PdfBrandOptions
): Promise<void> {
  const pdfMake = await getPdfMakeClient();
  const docDef = buildWorkoutPdfDefinition(session, athlete, brand);
  const fileName = `MIZAN_${session.exerciseId}_${formatDateSlug(
    session.dateIso
  )}.pdf`;

  const created = pdfMake.createPdf(docDef);
  await created.download(fileName);
}

export async function printWorkoutPdf(
  session: WorkoutSession,
  athlete?: AthleteProfile,
  brand?: PdfBrandOptions
): Promise<void> {
  const pdfMake = await getPdfMakeClient();
  const docDef = buildWorkoutPdfDefinition(session, athlete, brand);
  const created = pdfMake.createPdf(docDef);
  created.print();
}

export async function downloadProgressPdf(
  sessions: WorkoutSession[],
  brand?: PdfBrandOptions
): Promise<void> {
  const pdfMake = await getPdfMakeClient();
  const docDef = buildProgressPdfDefinition(sessions, brand);
  const fileName = `MIZAN_Ilerleme_Raporu_${formatDateSlug(
    new Date().toISOString()
  )}.pdf`;

  const created = pdfMake.createPdf(docDef);
  await created.download(fileName);
}

export async function printProgressPdf(
  sessions: WorkoutSession[],
  brand?: PdfBrandOptions
): Promise<void> {
  const pdfMake = await getPdfMakeClient();
  const docDef = buildProgressPdfDefinition(sessions, brand);
  const created = pdfMake.createPdf(docDef);
  created.print();
}
