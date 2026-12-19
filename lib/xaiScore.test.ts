import { describe, expect, it } from "vitest";
import { EXERCISES } from "./exercises";
import {
  computeAdaptivePriorWeights,
  evaluateWithXai,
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
});
