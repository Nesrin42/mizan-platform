import { describe, expect, it } from "vitest";
import { EXERCISES } from "./exercises";
import {
  buildCalibrationFromSessions,
  buildReferencePoseLandmarksForFrame,
  calibrateFromAngleSamples,
  compareOneEuroVsRawSignal,
  computeDtwDistance,
  resampleAngleCurve,
  resolveCalibratedMetricConfigs,
  resolveCalibratedThresholds,
  toXaiReferenceStats,
} from "./calibration";
import { calculateAngle3D } from "./filters";
import { evaluateWithXai } from "./xaiScore";
import type { CalibrationProfileRecord, RecordedSkeletonFrame, WorkoutSession } from "./types";

function makeSession(
  id: string,
  dateIso: string,
  formScore: number,
  elbowAvg: number,
  shoulderAvg = 132
): WorkoutSession {
  return {
    id,
    dateIso,
    exerciseId: "basketball_ft",
    exerciseLabel: "Basketbol Serbest Atış",
    reps: 10,
    formScore,
    durationSeconds: 45,
    avgPrimaryAngle: elbowAvg,
    notes: "Test seansı",
    metricsSummary: [
      {
        id: "elbow",
        label: "Dirsek Açısı",
        unit: "°",
        targetMin: 155,
        targetMax: 180,
        avgAngle: elbowAvg,
        minAngle: elbowAvg - 10,
        maxAngle: elbowAvg + 8,
      },
      {
        id: "shoulder",
        label: "Omuz Hizası",
        unit: "°",
        targetMin: 95,
        targetMax: 165,
        avgAngle: shoulderAvg,
        minAngle: shoulderAvg - 6,
        maxAngle: shoulderAvg + 6,
      },
    ],
  };
}

describe("lib/calibration kişisel referans koridoru", () => {
  it("3-5 başarılı oturumdan ortalama ve standart sapma koridoru oluşturur", () => {
    const sessions: WorkoutSession[] = [
      makeSession("s1", "2026-12-01T10:00:00Z", 55, 130), // Düşük skor, filtrelenir
      makeSession("s2", "2026-12-02T10:00:00Z", 78, 162, 130),
      makeSession("s3", "2026-12-03T10:00:00Z", 84, 166, 134),
      makeSession("s4", "2026-12-04T10:00:00Z", 90, 164, 132),
      makeSession("s5", "2026-12-05T10:00:00Z", 88, 168, 136),
    ];

    const res = buildCalibrationFromSessions({
      exerciseKey: "basketball_ft",
      sessions,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.corridor.sampleCount).toBe(4);
    expect(res.corridor.meanAngles.elbow).toBe(165);
    expect(res.corridor.stdAngles.elbow).toBeGreaterThanOrEqual(3);
    expect(res.corridor.sourceSessionIds).toEqual(["s5", "s4", "s3", "s2"]);
  });

  it("en az 3 başarılı oturum yoksa güvenli hata döner", () => {
    const sessions: WorkoutSession[] = [
      makeSession("s1", "2026-12-01T10:00:00Z", 85, 164),
      makeSession("s2", "2026-12-02T10:00:00Z", 82, 166),
      makeSession("s3", "2026-12-03T10:00:00Z", 60, 140),
    ];

    const res = buildCalibrationFromSessions({
      exerciseKey: "basketball_ft",
      sessions,
    });

    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.qualifyingCount).toBe(2);
    expect(res.requiredCount).toBe(3);
  });

  it("CalibrationProfile yokken veya pasifken BIOMECHANICS_THRESHOLDS varsayılanına fallback yapar", () => {
    const fallbackNone = resolveCalibratedMetricConfigs("pushup", null);
    expect(fallbackNone.isCalibrated).toBe(false);
    expect(fallbackNone.metrics).toEqual(EXERCISES.pushup.metrics);

    const inactiveProfile: CalibrationProfileRecord = {
      id: "cal-1",
      organizationId: "org-1",
      athleteId: "ath-1",
      exerciseKey: "pushup",
      sampleCount: 4,
      meanAngles: { elbow: 84, torso: 171 },
      stdAngles: { elbow: 4, torso: 3 },
      isActive: false,
      createdAtIso: "2026-12-10T00:00:00Z",
      updatedAtIso: "2026-12-10T00:00:00Z",
    };

    const fallbackInactive = resolveCalibratedThresholds("pushup", inactiveProfile);
    expect(fallbackInactive.isCalibrated).toBe(false);
    expect(fallbackInactive.corridors.elbow.targetMin).toBe(
      EXERCISES.pushup.metrics[0].targetMin
    );
    expect(toXaiReferenceStats(inactiveProfile)).toBeUndefined();
  });

  it("aktif CalibrationProfile ile kişisel koridor ve XAI referansı üretir", () => {
    const activeProfile: CalibrationProfileRecord = {
      id: "cal-2",
      organizationId: "org-1",
      athleteId: "ath-1",
      exerciseKey: "pushup",
      sampleCount: 4,
      meanAngles: { elbow: 85, torso: 172, shoulder: 56 },
      stdAngles: { elbow: 4, torso: 3.5, shoulder: 5 },
      isActive: true,
      createdAtIso: "2026-12-10T00:00:00Z",
      updatedAtIso: "2026-12-10T00:00:00Z",
    };

    const resolved = resolveCalibratedMetricConfigs("pushup", activeProfile);
    expect(resolved.isCalibrated).toBe(true);
    expect(resolved.sampleCount).toBe(4);
    expect(resolved.metrics[0].targetMin).toBeGreaterThanOrEqual(75);
    expect(resolved.metrics[0].targetMax).toBeLessThanOrEqual(95);

    const xaiRefs = toXaiReferenceStats(activeProfile);
    expect(xaiRefs?.torso).toEqual({ mean: 172, std: 3.5 });

    const xai = evaluateWithXai({
      exerciseId: "pushup",
      metricDefs: resolved.metrics,
      computedAngles: { elbow: 85, torso: 172, shoulder: 56 },
      referenceStats: xaiRefs,
    });
    expect(xai.score).toBe(100);
  });

  it("DTW eğri karşılaştırması tempo farkını tolere eder ve sapmayı algılar", () => {
    const baseCurve = [80, 95, 118, 142, 165, 170, 168];
    const slowerSameForm = resampleAngleCurve(
      [80, 86, 95, 108, 118, 130, 142, 154, 165, 170, 169, 168],
      baseCurve.length
    );
    const faultyForm = [70, 78, 88, 102, 112, 118, 115];

    const cal = calibrateFromAngleSamples({
      exerciseKey: "basketball_ft",
      samples: [
        { angles: { elbow: 164 }, curve: baseCurve },
        { angles: { elbow: 166 }, curve: slowerSameForm },
        { angles: { elbow: 165 }, curve: baseCurve },
      ],
    });

    expect(cal.ok).toBe(true);
    if (!cal.ok) return;
    expect(cal.corridor.referenceCurve?.length).toBe(24);

    const simGood = computeDtwDistance(slowerSameForm, baseCurve);
    const simBad = computeDtwDistance(faultyForm, baseCurve);

    expect(simGood.similarityScore).toBeGreaterThan(simBad.similarityScore);
    expect(simGood.normalizedMeanErrorDeg).toBeLessThan(10);
  });

  it("3B karşılaştırmalı tekrar için referans eğrisinden hedef eklem açılı 33 noktalı iskelet üretir", () => {
    const joints: Array<[number, number, number]> = Array.from({ length: 33 }, () => [
      0,
      0,
      0,
    ]);
    // Sağ omuz (12), dirsek (14), el bileği (16)
    joints[12] = [0.2, 0.3, 0];
    joints[14] = [0.2, 0.0, 0];
    joints[16] = [0.4, 0.0, 0]; // mevcut açı 90°
    joints[23] = [-0.1, -0.4, 0];
    joints[24] = [0.1, -0.4, 0];

    const frame: RecordedSkeletonFrame = {
      tMs: 500,
      joints,
      activeSide: "right",
      formScore: 82,
    };

    // Kalibrasyon ve referans oturum yokken null döner
    expect(
      buildReferencePoseLandmarksForFrame({
        currentFrame: frame,
        frameIndex: 0,
        totalFrames: 2,
        exerciseId: "pushup",
      })
    ).toBeNull();

    const activeProfile: CalibrationProfileRecord = {
      id: "cal-ref",
      organizationId: "org-1",
      athleteId: "ath-1",
      exerciseKey: "pushup",
      sampleCount: 3,
      meanAngles: { elbow: 86 },
      stdAngles: { elbow: 4 },
      referenceCurve: [150, 110, 82, 148],
      isActive: true,
      createdAtIso: "2026-12-10T00:00:00Z",
      updatedAtIso: "2026-12-10T00:00:00Z",
    };

    const refOut = buildReferencePoseLandmarksForFrame({
      currentFrame: frame,
      frameIndex: 2,
      totalFrames: 4,
      exerciseId: "pushup",
      calibrationProfile: activeProfile,
    });

    expect(refOut).not.toBeNull();
    if (!refOut) return;
    expect(refOut.landmarks).toHaveLength(33);
    const angle = calculateAngle3D(
      refOut.landmarks[12],
      refOut.landmarks[14],
      refOut.landmarks[16]
    );
    expect(Math.abs(angle - 82)).toBeLessThanOrEqual(1);
  });

  it("1€ vs ham sinyal kıyaslaması ve seans sayısına bağlı adaptif koridor daralmasını hesaplar", () => {
    const cmp = compareOneEuroVsRawSignal([80, 84, 79, 86, 82, 85], 30);
    expect(cmp).not.toBeNull();
    expect(cmp?.sampleCount).toBe(6);
    expect(cmp?.rmsDeltaDeg).toBeGreaterThan(0);

    const lowSamples: CalibrationProfileRecord = {
      id: "cal-low",
      organizationId: "org-1",
      athleteId: "ath-1",
      exerciseKey: "pushup",
      sampleCount: 3,
      meanAngles: { elbow: 76 },
      stdAngles: { elbow: 3 },
      isActive: true,
      createdAtIso: "2026-12-10T00:00:00Z",
      updatedAtIso: "2026-12-10T00:00:00Z",
    };
    const highSamples: CalibrationProfileRecord = {
      ...lowSamples,
      id: "cal-high",
      sampleCount: 15,
    };

    const resLow = resolveCalibratedMetricConfigs("pushup", lowSamples);
    const resHigh = resolveCalibratedMetricConfigs("pushup", highSamples);
    const spanLow = resLow.metrics[0].targetMax - resLow.metrics[0].targetMin;
    const spanHigh = resHigh.metrics[0].targetMax - resHigh.metrics[0].targetMin;
    expect(spanHigh).toBeLessThanOrEqual(spanLow);
  });
});
