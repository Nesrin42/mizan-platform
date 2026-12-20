import { describe, expect, it } from "vitest";
import { createInitialPoseContext, evaluatePoseFrame } from "./biomechanics";
import { EXERCISES } from "./exercises";
import type { PoseLandmark } from "./types";
import {
  blendRuleAndLearnedScore,
  computeAdaptivePriorWeights,
  evaluateWithXai,
  formatShotOutcomeFeedback,
  XAI_MODEL_VERSION,
} from "./xaiScore";

describe("evaluateWithXai", () => {
  it("tüm hedefler tuttuğunda tam 100 puan ve sıfır kayıp döndürür", () => {
    const res = evaluateWithXai({
      exerciseId: "plank",
      metricDefs: EXERCISES.plank.metrics,
      computedAngles: { torso: 170, elbow: 90, shoulder: 85 },
    });
    expect(res.score).toBe(100);
    expect(res.totalLoss).toBe(0);
    expect(res.contributions.every((c) => c.contributionPct === 0)).toBe(true);
  });

  it("ciddi sapmalarda 0-100 aralığını kullanır (eski 40 alt sınırına takılmaz) ve % pay toplamı 100 olur", () => {
    const res = evaluateWithXai({
      exerciseId: "plank",
      metricDefs: EXERCISES.plank.metrics,
      computedAngles: { torso: 90, elbow: 35, shoulder: 25 },
    });
    expect(res.score).toBeGreaterThanOrEqual(0);
    expect(res.score).toBeLessThan(35);
    const totalShare = res.contributions.reduce(
      (sum, item) => sum + item.contributionPct,
      0
    );
    expect(totalShare).toBe(100);

    const torso = res.contributions.find((c) => c.metricId === "torso");
    expect(torso?.direction).toBe("low");
    expect((torso?.zScore ?? 0)).toBeLessThan(-3);
  });

  it("ölçülmemiş metrikleri unmeasured olarak işaretler ve ceza yazmaz", () => {
    const res = evaluateWithXai({
      exerciseId: "pushup",
      metricDefs: EXERCISES.pushup.metrics,
      computedAngles: { elbow: 85, torso: 170 },
    });
    const shoulder = res.contributions.find((c) => c.metricId === "shoulder");
    expect(shoulder?.direction).toBe("unmeasured");
    expect(shoulder?.contributionPct).toBe(0);
    expect(res.score).toBe(100);
    expect(res.modelCard.modelVersion).toBe(XAI_MODEL_VERSION);
    expect(res.modelCard.mode).toBe("kural_destekli");
    expect(res.modelCard.syntheticPriorWeight).toBe(1);
    expect(res.modelCard.empiricalWeight).toBe(0);
  });

  it("seans sayısı arttıkça sentetik ön ağırlığı azaltır, adaptif model künyesi ve eğri/filtre özeti üretir", () => {
    const w0 = computeAdaptivePriorWeights(0);
    const w3 = computeAdaptivePriorWeights(3);
    const w12 = computeAdaptivePriorWeights(12);
    expect(w0.mode).toBe("kural_destekli");
    expect(w0.syntheticPriorWeight).toBe(1);
    expect(w3.mode).toBe("hibrit_adaptif");
    expect(w3.syntheticPriorWeight).toBeLessThan(w0.syntheticPriorWeight);
    expect(w12.syntheticPriorWeight).toBeLessThan(w3.syntheticPriorWeight);
    expect(w12.syntheticPriorWeight).toBeGreaterThanOrEqual(0.15);

    const res = evaluateWithXai({
      exerciseId: "pushup",
      metricDefs: EXERCISES.pushup.metrics,
      computedAngles: { elbow: 84, torso: 171, shoulder: 55 },
      referenceStats: {
        elbow: { mean: 84, std: 4 },
        torso: { mean: 171, std: 3.5 },
      },
      sampleCount: 6,
      dtwComparison: { similarityScore: 92, normalizedMeanErrorDeg: 3.2 },
      rawSignalAngles: [82, 85, 81, 86, 83],
      filteredSignalAngles: [82.5, 84, 82.8, 84.5, 83.4],
    });

    expect(res.modelCard.mode).toBe("hibrit_adaptif");
    expect(res.modelCard.sampleCount).toBe(6);
    expect(res.modelCard.syntheticPriorWeight).toBe(0.25);
    expect(res.modelCard.empiricalWeight).toBe(0.75);
    expect(res.modelCard.curveComparison?.dtwAlignmentScore).toBe(92);
    expect(res.modelCard.curveComparison?.filterRmsDeltaDeg).toBeGreaterThan(0);
    expect(res.modelCard.curveComparison?.summaryText).toContain("DTW eğri uyumu");
  });

  it("E-08: shotOutcome 'isabet' ve kişisel kalibrasyon varken anatomik tolerans bandını genişletir", () => {
    // basketball_ft yükleme dirsek hedefi 70–105°: 66° sınır dışı ölçüm normalde ceza alır
    const missedRes = evaluateWithXai({
      exerciseId: "basketball_ft",
      metricDefs: EXERCISES.basketball_ft.metrics,
      computedAngles: { elbow: 66, shoulder: 130, knee: 118 },
      referenceStats: { elbow: { mean: 88, std: 4 } },
      sampleCount: 5,
      shotOutcome: "kisa",
      hasPersonalCalibration: true,
    });

    const madeRes = evaluateWithXai({
      exerciseId: "basketball_ft",
      metricDefs: EXERCISES.basketball_ft.metrics,
      computedAngles: { elbow: 66, shoulder: 130, knee: 118 },
      referenceStats: { elbow: { mean: 88, std: 4 } },
      sampleCount: 5,
      shotOutcome: "isabet",
      hasPersonalCalibration: true,
    });

    expect(madeRes.shotCalibratedGraceDeg).toBe(5);
    expect(madeRes.score).toBe(100);
    expect(madeRes.score).toBeGreaterThan(missedRes.score);
  });

  it("E-08: küçük sapmalı isabetli şutta gerçekçi taban puanı uygular ve kaçan şuttan yüksek puan verir", () => {
    const missedModerate = evaluateWithXai({
      exerciseId: "basketball_ft",
      metricDefs: EXERCISES.basketball_ft.metrics,
      computedAngles: { elbow: 58, shoulder: 80, knee: 84 },
      shotOutcome: "kisa",
      hasPersonalCalibration: false,
    });

    const madeModerate = evaluateWithXai({
      exerciseId: "basketball_ft",
      metricDefs: EXERCISES.basketball_ft.metrics,
      computedAngles: { elbow: 58, shoulder: 80, knee: 84 },
      shotOutcome: "isabet",
      hasPersonalCalibration: false,
    });

    expect(madeModerate.score).toBeGreaterThanOrEqual(68);
    expect(madeModerate.score).toBeGreaterThan(missedModerate.score);

    const madeFeedback = formatShotOutcomeFeedback({
      shotOutcome: "isabet",
      primaryIssueTr: "omuz hizanı koruyup kolu tam uzatabilirsin.",
    });
    const missedFeedback = formatShotOutcomeFeedback({
      shotOutcome: "kisa",
      primaryIssueTr: "omuz hizanı koruyup kolu tam uzat.",
    });
    expect(madeFeedback.tone).toBe("constructive");
    expect(madeFeedback.message).toContain("İsabetli şut; bir sonraki atışta");
    expect(missedFeedback.tone).toBe("corrective");
    expect(missedFeedback.message).toContain("Şut isabet bulmadı");

    const blended = blendRuleAndLearnedScore({
      ruleScore: 80,
      learnedScore: 90,
      sampleCount: 6,
    });
    expect(blended.blendedScore).toBe(88);
  });

  it("E-08: basketbol serbest atış bırakışında isabetli şutta yapıcı (info), kaçan şutta uyarı (warning) tonu verir", () => {
    const makeFrameLm = (opts: {
      elbowExt: boolean;
      shoulderLow?: boolean;
    }): PoseLandmark[] => {
      const lm: PoseLandmark[] = Array.from({ length: 33 }, () => ({
        x: 0.5,
        y: 0.5,
        z: 0,
        visibility: 0.95,
      }));
      lm[0] = { x: 0.5, y: 0.22, z: 0, visibility: 0.95 };
      lm[11] = { x: 0.44, y: 0.30, z: 0, visibility: 0.95 };
      lm[12] = { x: 0.56, y: 0.30, z: 0, visibility: 0.95 };
      // Sağ kol atış tarafı (yüksek visibility)
      lm[14] = opts.elbowExt
        ? {
            x: opts.shoulderLow ? 0.66 : 0.60,
            y: opts.shoulderLow ? 0.27 : 0.21,
            z: 0,
            visibility: 0.98,
          }
        : { x: 0.66, y: 0.30, z: 0, visibility: 0.98 };
      lm[16] = opts.elbowExt
        ? {
            x: opts.shoulderLow ? 0.76 : 0.63,
            y: opts.shoulderLow ? 0.23 : 0.11,
            z: 0,
            visibility: 0.98,
          }
        : { x: 0.66, y: 0.20, z: 0, visibility: 0.98 };
      // Sol destek eli aşağıda (overtake yok)
      lm[13] = { x: 0.38, y: 0.38, z: 0, visibility: 0.5 };
      lm[15] = { x: 0.36, y: 0.46, z: 0, visibility: 0.5 };
      lm[23] = { x: 0.46, y: 0.56, z: 0, visibility: 0.95 };
      lm[24] = { x: 0.54, y: 0.56, z: 0, visibility: 0.95 };
      // Dizler: bükük yükleme (~123°) -> uzanım (~174°)
      lm[26] = opts.elbowExt
        ? { x: 0.55, y: 0.75, z: 0, visibility: 0.95 }
        : { x: 0.64, y: 0.73, z: 0, visibility: 0.95 };
      lm[28] = opts.elbowExt
        ? { x: 0.54, y: 0.94, z: 0, visibility: 0.95 }
        : { x: 0.54, y: 0.93, z: 0, visibility: 0.95 };
      return lm;
    };

    const runRelease = (shotOutcome: "isabet" | "kisa") => {
      let ctx = createInitialPoseContext();
      const loadLm = makeFrameLm({ elbowExt: false });
      for (let i = 0; i < 4; i++) {
        ctx = evaluatePoseFrame(
          "basketball_ft",
          loadLm,
          ctx,
          1000 + i * 50,
          undefined,
          undefined,
          undefined,
          shotOutcome
        ).nextContext;
      }
      const relLm = makeFrameLm({ elbowExt: true, shoulderLow: true });
      let lastOut = evaluatePoseFrame(
        "basketball_ft",
        relLm,
        ctx,
        1300,
        undefined,
        undefined,
        undefined,
        shotOutcome
      );
      for (let i = 1; i <= 5 && !lastOut.repIncremented; i++) {
        lastOut = evaluatePoseFrame(
          "basketball_ft",
          relLm,
          lastOut.nextContext,
          1300 + i * 50,
          undefined,
          undefined,
          undefined,
          shotOutcome
        );
      }
      return lastOut;
    };

    const madeOut = runRelease("isabet");
    const missedOut = runRelease("kisa");

    expect(madeOut.repIncremented).toBe(true);
    expect(missedOut.repIncremented).toBe(true);
    expect(madeOut.cue?.severity).toBe("info");
    expect(madeOut.cue?.message).toContain("İsabetli şut; bir sonraki atışta");
    expect(missedOut.cue?.severity).toBe("warning");
  });

  it("enforces ML safety guardrails in blendRuleAndLearnedScore", () => {
    const missingModel = blendRuleAndLearnedScore({
      ruleScore: 76,
      learnedScore: null,
      sampleCount: 14,
      testMae: 6,
      testR2: 0.72,
      enforceGuardrails: true,
    });
    expect(missingModel.mlApplied).toBe(false);
    expect(missingModel.blendedScore).toBe(76);
    expect(missingModel.empiricalWeight).toBe(0);

    const lowSample = blendRuleAndLearnedScore({
      ruleScore: 76,
      learnedScore: 92,
      sampleCount: 6,
      testMae: 5,
      testR2: 0.85,
      enforceGuardrails: true,
    });
    expect(lowSample.mlApplied).toBe(false);
    expect(lowSample.blendedScore).toBe(76);
    expect(lowSample.fallbackReason).toContain("8");

    const highMae = blendRuleAndLearnedScore({
      ruleScore: 76,
      learnedScore: 92,
      sampleCount: 15,
      testMae: 21.5,
      testR2: 0.65,
      enforceGuardrails: true,
    });
    expect(highMae.mlApplied).toBe(false);
    expect(highMae.blendedScore).toBe(76);
    expect(highMae.fallbackReason).toContain("MAE");

    const lowR2 = blendRuleAndLearnedScore({
      ruleScore: 76,
      learnedScore: 92,
      sampleCount: 15,
      testMae: 8.5,
      testR2: 0.12,
      enforceGuardrails: true,
    });
    expect(lowR2.mlApplied).toBe(false);
    expect(lowR2.blendedScore).toBe(76);
    expect(lowR2.fallbackReason).toContain("R²");

    const validBlend = blendRuleAndLearnedScore({
      ruleScore: 70,
      learnedScore: 90,
      sampleCount: 12,
      testMae: 8.2,
      testR2: 0.58,
      enforceGuardrails: true,
    });
    expect(validBlend.mlApplied).toBe(true);
    expect(validBlend.empiricalWeight).toBeGreaterThan(0);
    expect(validBlend.blendedScore).toBeGreaterThan(70);
    expect(validBlend.blendedScore).toBeLessThan(90);
  });
});
