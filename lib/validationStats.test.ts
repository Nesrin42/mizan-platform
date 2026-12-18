import { describe, expect, it } from "vitest";
import {
  computeValidationStatistics,
  parseValidationCsv,
} from "./validationStats";

describe("validationStats", () => {
  it("MAE, RMSE, Pearson r ve Bland-Altman sınırlarını doğru hesaplar", () => {
    const stats = computeValidationStatistics([
      { label: "Deneme 1", reference: 90, camera: 92 },
      { label: "Deneme 2", reference: 110, camera: 109 },
      { label: "Deneme 3", reference: 140, camera: 143 },
      { label: "Deneme 4", reference: 165, camera: 164 },
    ]);
    expect(stats).not.toBeNull();
    expect(stats?.sampleCount).toBe(4);
    expect(stats?.mae).toBeCloseTo(1.75, 2);
    expect(stats?.pearsonR).toBeGreaterThan(0.99);
    expect(stats!.loaUpper).toBeGreaterThan(stats!.meanBias);
    expect(stats!.loaLower).toBeLessThan(stats!.meanBias);
    expect(stats?.withinFiveDegPct).toBe(100);
  });

  it("CSV metnini iki ve üç sütunlu biçimlerden ayrıştırır", () => {
    const parsed = parseValidationCsv("88, 90\nTest 2; 120; 118");
    expect(parsed).toHaveLength(2);
    expect(parsed[0].reference).toBe(88);
    expect(parsed[1].label).toBe("Test 2");
    expect(parsed[1].camera).toBe(118);
  });

  it("boş listede null döner ve başlık satırlı noktalı virgül CSV'yi temiz ayrıştırır", () => {
    expect(parseValidationCsv("")).toEqual([]);
    expect(computeValidationStatistics([])).toBeNull();

    const zeroVar = computeValidationStatistics([
      { reference: 90, camera: 92 },
      { reference: 90, camera: 92 },
    ]);
    expect(zeroVar?.mae).toBe(2);
    expect(zeroVar?.rmse).toBe(2);
    expect(zeroVar?.pearsonR).toBeNull();

    const semi = parseValidationCsv(
      "Etiket;Referans;Kamera\nŞınav 1;85,5;87,0\nMekik 1;60,0;61,5"
    );
    expect(semi).toHaveLength(2);
    expect(semi[0]).toEqual({ label: "Şınav 1", reference: 85.5, camera: 87 });
    expect(semi[1]).toEqual({ label: "Mekik 1", reference: 60, camera: 61.5 });
  });
});
