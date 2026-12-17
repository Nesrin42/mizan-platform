import { describe, expect, it } from "vitest";
import { EXERCISES } from "./exercises";
import { evaluateWithXai } from "./xaiScore";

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
  });
});
