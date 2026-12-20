import { describe, expect, it } from "vitest";
import {
  compareCurvesWithDtw,
  compareFramesWithReferenceDtw,
  getDefaultReferenceCurveForExercise,
} from "./dtwComparison";
import type { CalibrationProfileRecord, RecordedSkeletonFrame } from "./types";

describe("DTW Referans Hareket Karşılaştırması", () => {
  it("özdeş iki açı eğrisinde %100 uyum, 0° hata ve 0 kare zamanlama kayması döndürür", () => {
    const ref = getDefaultReferenceCurveForExercise("basketball_ft");
    expect(ref.length).toBe(24);

    const res = compareCurvesWithDtw(ref, ref);
    expect(res).not.toBeNull();
    expect(res!.similarityScore).toBe(100);
    expect(res!.meanAbsErrorDeg).toBe(0);
    expect(res!.timingOffsetFrames).toBe(0);
    expect(res!.summaryTr).toContain("%100");
    expect(res!.summaryTr).toContain("tempo dengeli");
  });

  it("aynı hareketi daha geç tamamlayan eğride yüksek uyum ve pozitif geç kalma ölçer", () => {
    const ref = [85, 86, 92, 118, 148, 165, 167, 166, 165, 165];
    // Kullanıcı başta bekleyip uzanımı daha geç yapıyor
    const delayed = [85, 85, 85, 85, 86, 92, 118, 148, 165, 167];

    const res = compareCurvesWithDtw(delayed, ref);
    expect(res).not.toBeNull();
    expect(res!.similarityScore).toBeGreaterThanOrEqual(85);
    expect(res!.timingOffsetFrames).toBeGreaterThan(0);
    expect(res!.summaryTr).toContain("geç kalma");
  });

  it("büyük açı sapması olan bozuk eğride düşük benzerlik puanı ve yüksek hata verir", () => {
    const ref = getDefaultReferenceCurveForExercise("basketball_ft");
    const faulty = ref.map((v) => Math.max(30, v - 52));

    const res = compareCurvesWithDtw(faulty, ref);
    expect(res).not.toBeNull();
    expect(res!.meanAbsErrorDeg).toBeGreaterThan(20);
    expect(res!.similarityScore).toBeGreaterThanOrEqual(0);
    expect(res!.similarityScore).toBeLessThan(60);
  });

  it("yetersiz veri (<2 nokta) durumunda güvenli şekilde null döner", () => {
    expect(compareCurvesWithDtw([90], [90, 120])).toBeNull();
    expect(compareCurvesWithDtw([], [])).toBeNull();
  });

  it("kişisel kalibrasyon profili varsa onu, yoksa ideal branş şablonunu kullanır", () => {
    const frames: RecordedSkeletonFrame[] = Array.from({ length: 8 }, (_, idx) => {
      const joints: [number, number, number][] = Array.from({ length: 33 }, () => [
        0.5, 0.5, 0,
      ]);
      // Sağ omuz(12), dirsek(14), bilek(16) ile 90° -> 160° açılma
      joints[12] = [0.5, 0.3, 0];
      joints[14] = [0.5, 0.5, 0];
      const angleRad = ((90 + idx * 10) * Math.PI) / 180;
      joints[16] = [
        0.5 + Math.sin(angleRad) * 0.2,
        0.5 + Math.cos(angleRad) * 0.2,
        0,
      ];
      return { tMs: idx * 100, joints };
    });

    const fallbackRes = compareFramesWithReferenceDtw(frames, "basketball_ft", null);
    expect(fallbackRes).not.toBeNull();
    expect(fallbackRes!.referenceSource).toBe("ideal_template");

    const profile: CalibrationProfileRecord = {
      id: "cal-1",
      organizationId: "org-1",
      athleteId: "ath-1",
      exerciseKey: "basketball_ft",
      sampleCount: 3,
      meanAngles: { elbow: 120 },
      stdAngles: { elbow: 8 },
      referenceCurve: Array.from({ length: 24 }, (_, i) => 90 + (i / 23) * 70),
      isActive: true,
      createdAtIso: new Date().toISOString(),
      updatedAtIso: new Date().toISOString(),
    };
    const personalRes = compareFramesWithReferenceDtw(
      frames,
      "basketball_ft",
      profile
    );
    expect(personalRes).not.toBeNull();
    expect(personalRes!.referenceSource).toBe("personal_calibration");
  });
});
