import { describe, expect, it } from "vitest";
import type { ValidationRecordItem, WorkoutSession } from "../types";
import {
  BIOMECHANICS_ML_MODEL_VERSION,
  buildTrainingSamplesFromSessions,
  buildTrainingSamplesFromValidationRecords,
  evaluateBiomechanicsModel,
  extractSessionKinematicFeatures,
  predictWithBiomechanicsModel,
  trainBiomechanicsModel,
} from "./biomechanicsModel";

function makeSessionFixture(
  id: string,
  opts: {
    elbowAvg: number;
    elbowRom: number;
    kneeAvg: number;
    torsoAvg: number;
    warningFrames: number;
    correctReps: number;
    incorrectReps: number;
    pressure?: boolean;
    formScore: number;
    withFrames?: boolean;
  }
): WorkoutSession {
  const frames = opts.withFrames
    ? Array.from({ length: 10 }, (_, idx) => {
        const joints: Array<[number, number, number]> = Array.from(
          { length: 33 },
          () => [0.3, 0.5, 0]
        );
        joints[11] = [0.27, 0.34, 0];
        joints[12] = [0.33, 0.34, 0];
        joints[14] = [0.38, 0.31, 0];
        joints[16] = [0.39, idx % 2 === 0 ? 0.22 : 0.42, 0];
        joints[23] = [0.28, 0.56, 0];
        joints[24] = [0.32, 0.56, 0];
        return {
          tMs: idx * 100,
          joints,
          activeSide: "right" as const,
          hasWarning: idx < opts.warningFrames,
          formScore: opts.formScore,
        };
      })
    : undefined;

  return {
    id,
    dateIso: "2026-12-19T12:00:00.000Z",
    exerciseId: "basketball_ft",
    exerciseLabel: "Basketbol Serbest Atış",
    reps: opts.correctReps + opts.incorrectReps,
    correctReps: opts.correctReps,
    incorrectReps: opts.incorrectReps,
    formScore: opts.formScore,
    durationSeconds: 30,
    avgPrimaryAngle: opts.elbowAvg,
    notes: "Test oturumu",
    stressProtocol: opts.pressure ? "baski_alti" : "normal",
    metricsSummary: [
      {
        id: "elbow",
        label: "Dirsek",
        unit: "°",
        targetMin: 70,
        targetMax: 105,
        avgAngle: opts.elbowAvg,
        minAngle: opts.elbowAvg - opts.elbowRom / 2,
        maxAngle: opts.elbowAvg + opts.elbowRom / 2,
      },
      {
        id: "knee",
        label: "Diz",
        unit: "°",
        targetMin: 100,
        targetMax: 135,
        avgAngle: opts.kneeAvg,
        minAngle: opts.kneeAvg - 10,
        maxAngle: opts.kneeAvg + 10,
      },
      {
        id: "torso",
        label: "Gövde",
        unit: "°",
        targetMin: 0,
        targetMax: 20,
        avgAngle: opts.torsoAvg,
        minAngle: Math.max(0, opts.torsoAvg - 3),
        maxAngle: opts.torsoAvg + 3,
      },
    ],
    skeletonFrames: frames,
    detectedErrors: opts.incorrectReps > 0 ? ["Erken bırakış"] : [],
  };
}

describe("E-02 Öğrenen Deterministik Biyomekanik ML / XAI Modülü", () => {
  const sessionFixtures: WorkoutSession[] = [
    makeSessionFixture("s1", { elbowAvg: 90, elbowRom: 72, kneeAvg: 120, torsoAvg: 6, warningFrames: 0, correctReps: 10, incorrectReps: 0, formScore: 95, withFrames: true }),
    makeSessionFixture("s2", { elbowAvg: 88, elbowRom: 70, kneeAvg: 118, torsoAvg: 8, warningFrames: 1, correctReps: 9, incorrectReps: 1, formScore: 89, withFrames: true }),
    makeSessionFixture("s3", { elbowAvg: 85, elbowRom: 65, kneeAvg: 115, torsoAvg: 10, warningFrames: 2, correctReps: 8, incorrectReps: 2, formScore: 82, withFrames: true }),
    makeSessionFixture("s4", { elbowAvg: 92, elbowRom: 74, kneeAvg: 122, torsoAvg: 7, warningFrames: 0, correctReps: 10, incorrectReps: 0, pressure: true, formScore: 93, withFrames: true }),
    makeSessionFixture("s5", { elbowAvg: 72, elbowRom: 38, kneeAvg: 146, torsoAvg: 24, warningFrames: 6, correctReps: 3, incorrectReps: 7, formScore: 54, withFrames: true }),
    makeSessionFixture("s6", { elbowAvg: 68, elbowRom: 34, kneeAvg: 152, torsoAvg: 28, warningFrames: 7, correctReps: 2, incorrectReps: 8, pressure: true, formScore: 46, withFrames: true }),
    makeSessionFixture("s7", { elbowAvg: 75, elbowRom: 42, kneeAvg: 142, torsoAvg: 21, warningFrames: 5, correctReps: 4, incorrectReps: 6, formScore: 61, withFrames: true }),
    makeSessionFixture("s8", { elbowAvg: 80, elbowRom: 52, kneeAvg: 132, torsoAvg: 15, warningFrames: 3, correctReps: 6, incorrectReps: 4, formScore: 73, withFrames: true }),
  ];

  it("1. WorkoutSession ve skeletonFrames içinden tutarlı kinematik öznitelik çıkarır", () => {
    const featsClean = extractSessionKinematicFeatures(sessionFixtures[0]);
    const featsFaulty = extractSessionKinematicFeatures(sessionFixtures[5]);

    expect(featsClean).toHaveLength(7);
    expect(featsClean[4]).toBe(0); // frameWarningRatio = 0/10
    expect(featsClean[5]).toBe(1); // correctRepRatio = 10/10
    expect(featsClean[6]).toBe(0); // normal protokol
    expect(featsFaulty[4]).toBe(0.7); // frameWarningRatio = 7/10
    expect(featsFaulty[5]).toBe(0.2); // correctRepRatio = 2/10
    expect(featsFaulty[6]).toBe(1); // baskı altı
  });

  it("2. Oturumlardan Ridge + Lojistik model eğitir, yüksek R² ve doğru hata riski ayrımı sağlar", () => {
    const samples = buildTrainingSamplesFromSessions(sessionFixtures);
    const trained = trainBiomechanicsModel(samples, {
      l2Lambda: 0.5,
      datasetOrigin: "real_sessions",
      hasFieldGroundTruth: false,
    });

    expect(trained.ok).toBe(true);
    if (!trained.ok) return;

    expect(trained.model.modelVersion).toBe(BIOMECHANICS_ML_MODEL_VERSION);
    expect(trained.model.sampleCount).toBe(8);
    expect(trained.model.hasFieldGroundTruth).toBe(false);
    expect(trained.model.trainMetrics.r2).toBeGreaterThan(0.85);
    expect(trained.model.trainMetrics.mae).toBeLessThan(6);
    expect(trained.model.trainMetrics.classificationAccuracy).toBeGreaterThanOrEqual(0.875);

    // Dışa tutulmuş (held-out) yeni bir iyi ve kötü oturumda tahmin ve XAI katkı testi
    const goodPred = predictWithBiomechanicsModel(
      trained.model,
      extractSessionKinematicFeatures(
        makeSessionFixture("held-good", {
          elbowAvg: 91,
          elbowRom: 73,
          kneeAvg: 121,
          torsoAvg: 7,
          warningFrames: 0,
          correctReps: 10,
          incorrectReps: 0,
          formScore: 94,
          withFrames: true,
        })
      )
    );
    const badPred = predictWithBiomechanicsModel(
      trained.model,
      extractSessionKinematicFeatures(
        makeSessionFixture("held-bad", {
          elbowAvg: 70,
          elbowRom: 36,
          kneeAvg: 150,
          torsoAvg: 26,
          warningFrames: 7,
          correctReps: 2,
          incorrectReps: 8,
          formScore: 50,
          withFrames: true,
        })
      )
    );

    expect(goodPred.predictedScore).toBeGreaterThan(82);
    expect(goodPred.faultRiskProb).toBeLessThan(0.35);
    expect(badPred.predictedScore).toBeLessThan(62);
    expect(badPred.faultRiskProb).toBeGreaterThan(0.65);

    // Toplamsal XAI doğrulaması: bias + sum(katkılar) ≈ rawScore
    const sumContrib = goodPred.contributions.reduce(
      (acc, c) => acc + c.contribution,
      0
    );
    expect(
      Math.abs(trained.model.bias + sumContrib - goodPred.rawScore)
    ).toBeLessThan(0.1);
    expect(goodPred.explanationTr).toContain("ML tahmini");
    expect(goodPred.explanationTr).toContain("Gerçek saha etiketli veri seti yerine");
  });

  it("3. /dogrulama ValidationRecord çiftlerinden açı kalibrasyon modeli eğitir ve değerlendirir", () => {
    const valRecords: ValidationRecordItem[] = [
      { id: "v1", organizationId: "o1", label: "A", reference: 80, camera: 84, exerciseKey: "basketball_ft", sourceMethod: "manual", createdAtIso: "2026-12-19T10:00:00Z" },
      { id: "v2", organizationId: "o1", label: "B", reference: 90, camera: 94, exerciseKey: "basketball_ft", sourceMethod: "manual", createdAtIso: "2026-12-19T10:01:00Z" },
      { id: "v3", organizationId: "o1", label: "C", reference: 100, camera: 104, exerciseKey: "basketball_ft", sourceMethod: "csv", createdAtIso: "2026-12-19T10:02:00Z" },
      { id: "v4", organizationId: "o1", label: "D", reference: 120, camera: 124, exerciseKey: "basketball_ft", sourceMethod: "csv", createdAtIso: "2026-12-19T10:03:00Z" },
      { id: "v5", organizationId: "o1", label: "E", reference: 150, camera: 154, exerciseKey: "basketball_ft", sourceMethod: "manual", createdAtIso: "2026-12-19T10:04:00Z" },
      { id: "v6", organizationId: "o1", label: "F", reference: 110, camera: 119, exerciseKey: "basketball_ft", sourceMethod: "manual", createdAtIso: "2026-12-19T10:05:00Z" },
    ];

    const samples = buildTrainingSamplesFromValidationRecords(valRecords);
    const trained = trainBiomechanicsModel(samples, {
      l2Lambda: 0.2,
      datasetOrigin: "validation_pairs",
      hasFieldGroundTruth: true,
    });
    expect(trained.ok).toBe(true);
    if (!trained.ok) return;

    const evalRes = evaluateBiomechanicsModel(trained.model, samples);
    expect(evalRes.mae).toBeLessThan(3);

    const pred = predictWithBiomechanicsModel(trained.model, [
      134,
      (134 * 134) / 180,
      1,
    ]);
    // 4° sistematik kamera pozitif bias'ını ~130° referansa yakın tahmin eder
    expect(pred.rawScore).toBeGreaterThan(126);
    expect(pred.rawScore).toBeLessThan(134);
  });

  it("4. Yetersiz örnek sayısında eğitim hata döndürür ve sahte model üretmez", () => {
    const tooFew = buildTrainingSamplesFromSessions(sessionFixtures.slice(0, 2));
    const res = trainBiomechanicsModel(tooFew, { minSamples: 4 });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toContain("en az 4 örnek");
    }
  });
});
