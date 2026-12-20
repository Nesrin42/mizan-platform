import { describe, expect, it } from "vitest";
import type { MlModelArtifactRecord, WorkoutSession } from "../types";
import {
  BASKETBALL_FT_ML_MODEL_KEY,
  buildTrainingSamplesFromSessions,
  extractSessionKinematicFeatures,
  KINEMATIC_FEATURE_NAMES,
  trainBiomechanicsModel,
} from "./biomechanicsModel";
import {
  BASKETBALL_DUAL_FEATURE_ORDER,
  evaluateBasketballDualModel,
  evaluateBasketballSessionDual,
  isValidProfessionalReferenceProfile,
  type ProfessionalReferenceProfile,
} from "./basketballDualEvaluation";

function makeSession(
  id: string,
  opts: {
    elbowAvg: number;
    elbowRom: number;
    kneeAvg: number;
    torsoAvg: number;
    formScore: number;
    incorrectReps?: number;
    pressure?: boolean;
  }
): WorkoutSession {
  const incorrect = opts.incorrectReps ?? 0;
  const correct = Math.max(0, 10 - incorrect);
  return {
    id,
    dateIso: "2026-12-20T12:00:00.000Z",
    exerciseId: "basketball_ft",
    exerciseLabel: "Basketbol Serbest Atış",
    reps: 10,
    correctReps: correct,
    incorrectReps: incorrect,
    formScore: opts.formScore,
    durationSeconds: 35,
    avgPrimaryAngle: opts.elbowAvg,
    notes: "Test oturumu",
    stressProtocol: opts.pressure ? "baski_alti" : "normal",
    metricsSummary: [
      {
        id: "elbow",
        label: "Dirsek Açısı",
        unit: "°",
        targetMin: 70,
        targetMax: 105,
        avgAngle: opts.elbowAvg,
        minAngle: opts.elbowAvg - opts.elbowRom / 2,
        maxAngle: opts.elbowAvg + opts.elbowRom / 2,
      },
      {
        id: "knee",
        label: "Diz Açısı",
        unit: "°",
        targetMin: 100,
        targetMax: 135,
        avgAngle: opts.kneeAvg,
        minAngle: opts.kneeAvg - 10,
        maxAngle: opts.kneeAvg + 10,
      },
      {
        id: "torso",
        label: "Gövde Açısı",
        unit: "°",
        targetMin: 0,
        targetMax: 15,
        avgAngle: opts.torsoAvg,
        minAngle: Math.max(0, opts.torsoAvg - 3),
        maxAngle: opts.torsoAvg + 3,
      },
    ],
  };
}

// Yalnızca birim testleri için kullanılan sentetik test fikstürü; canlı kodda kullanılmaz.
const TEST_ONLY_REFERENCE_PROFILE: ProfessionalReferenceProfile = {
  profileKey: "test-unit-only-ft-v1",
  sport: "basketball",
  exerciseId: "basketball_ft",
  population: "Unit Test Fixture",
  measurementProtocol: "Unit Test Protocol",
  ranges: [
    {
      featureName: "primaryAngleMeanDeg",
      min: 80,
      max: 100,
      unit: "deg",
      movementPhase: "hazirlik",
      sourceTitle: "Unit Test Source A",
      reviewedBy: "Unit Test Reviewer",
      reviewedAtIso: "2026-12-01T00:00:00.000Z",
    },
    {
      featureName: "secondaryAngleMeanDeg",
      min: 110,
      max: 130,
      unit: "deg",
      movementPhase: "yukleme",
      sourceTitle: "Unit Test Source B",
      reviewedBy: "Unit Test Reviewer",
      reviewedAtIso: "2026-12-01T00:00:00.000Z",
    },
    {
      featureName: "torsoStabilityDeg",
      min: 0,
      max: 12,
      unit: "deg",
      movementPhase: "birakis",
      sourceTitle: "Unit Test Source C",
      reviewedBy: "Unit Test Reviewer",
      reviewedAtIso: "2026-12-01T00:00:00.000Z",
    },
  ],
};

describe("Basketbol Çift Kaynaklı ML Değerlendirme Modülü", () => {
  const trainingSessions: WorkoutSession[] = [
    makeSession("s1", { elbowAvg: 90, elbowRom: 70, kneeAvg: 120, torsoAvg: 6, formScore: 94 }),
    makeSession("s2", { elbowAvg: 88, elbowRom: 68, kneeAvg: 118, torsoAvg: 8, formScore: 89, incorrectReps: 1 }),
    makeSession("s3", { elbowAvg: 74, elbowRom: 42, kneeAvg: 145, torsoAvg: 22, formScore: 58, incorrectReps: 6 }),
    makeSession("s4", { elbowAvg: 70, elbowRom: 36, kneeAvg: 150, torsoAvg: 26, formScore: 48, incorrectReps: 7, pressure: true }),
    makeSession("s5", { elbowAvg: 86, elbowRom: 64, kneeAvg: 115, torsoAvg: 9, formScore: 84, incorrectReps: 2 }),
    makeSession("s6", { elbowAvg: 78, elbowRom: 48, kneeAvg: 138, torsoAvg: 18, formScore: 67, incorrectReps: 4 }),
  ];

  it("1. Basketbol kinematik öznitelik sırası mevcut model ve README ile birebir uyumludur", () => {
    expect(BASKETBALL_DUAL_FEATURE_ORDER).toEqual([
      "primaryAngleMeanDeg",
      "primaryAngleRomDeg",
      "secondaryAngleMeanDeg",
      "torsoStabilityDeg",
      "frameWarningRatio",
      "correctRepRatio",
      "isPressureProtocol",
    ]);
    expect(BASKETBALL_DUAL_FEATURE_ORDER).toEqual(KINEMATIC_FEATURE_NAMES);

    const trained = trainBiomechanicsModel(
      buildTrainingSamplesFromSessions(trainingSessions)
    );
    expect(trained.ok).toBe(true);
    if (trained.ok) {
      expect(trained.model.featureNames).toEqual([...KINEMATIC_FEATURE_NAMES]);
    }
  });

  it("2. Kişisel model ile profesyonel referans karşılaştırmasını ayrı ve doğrulama notuyla üretir", () => {
    const trained = trainBiomechanicsModel(
      buildTrainingSamplesFromSessions(trainingSessions)
    );
    expect(trained.ok).toBe(true);
    if (!trained.ok) return;

    const targetSession = makeSession("target", {
      elbowAvg: 90,
      elbowRom: 70,
      kneeAvg: 120,
      torsoAvg: 18, // Referans ust siniri olan 12'nin ustunde
      formScore: 85,
    });
    const features = extractSessionKinematicFeatures(targetSession);

    const dual = evaluateBasketballDualModel({
      personalModel: trained.model,
      features,
      referenceProfile: TEST_ONLY_REFERENCE_PROFILE,
    });

    expect(dual.personal.modelVersion).toBe(trained.model.modelVersion);
    expect(dual.personal.hasFieldGroundTruth).toBe(false);
    expect(dual.professionalReference.profileKey).toBe(
      TEST_ONLY_REFERENCE_PROFILE.profileKey
    );
    expect(dual.professionalReference.comparedFeatureCount).toBe(3);
    expect(dual.professionalReference.details[0].status).toBe("within_range");
    expect(dual.professionalReference.details[2].status).toBe("above_range");
    expect(dual.professionalReference.score).toBeLessThan(100);
    expect(dual.professionalReference.note).toContain("ML tahmini değil");
    expect(dual.combined.method).toBe("equal_weight_v1");
    expect(dual.combined.note).toContain("bilimsel olarak doğrulanmış");
    expect(dual.combined.score).toBe(
      Math.round((dual.personal.score + dual.professionalReference.score) / 2)
    );
  });

  it("3. Kaynağı, uzman onayı veya feature eşleşmesi geçersiz referans profillerini reddeder", () => {
    const trained = trainBiomechanicsModel(
      buildTrainingSamplesFromSessions(trainingSessions)
    );
    expect(trained.ok).toBe(true);
    if (!trained.ok) return;

    const features = extractSessionKinematicFeatures(trainingSessions[0]);

    expect(isValidProfessionalReferenceProfile(null)).toBe(false);
    expect(
      isValidProfessionalReferenceProfile({
        ...TEST_ONLY_REFERENCE_PROFILE,
        ranges: [],
      })
    ).toBe(false);

    expect(() =>
      evaluateBasketballDualModel({
        personalModel: trained.model,
        features,
        referenceProfile: {
          ...TEST_ONLY_REFERENCE_PROFILE,
          ranges: [
            {
              ...TEST_ONLY_REFERENCE_PROFILE.ranges[0],
              reviewedBy: "",
            },
          ],
        },
      })
    ).toThrow();

    expect(() =>
      evaluateBasketballDualModel({
        personalModel: trained.model,
        features,
        referenceProfile: {
          ...TEST_ONLY_REFERENCE_PROFILE,
          ranges: [
            {
              ...TEST_ONLY_REFERENCE_PROFILE.ranges[0],
              min: 120,
              max: 80,
            },
          ],
        },
      })
    ).toThrow();

    expect(() =>
      evaluateBasketballDualModel({
        personalModel: trained.model,
        features,
        referenceProfile: {
          ...TEST_ONLY_REFERENCE_PROFILE,
          ranges: [
            {
              ...TEST_ONLY_REFERENCE_PROFILE.ranges[0],
              featureName: "nonExistentAngle",
            },
          ],
        },
      })
    ).toThrow();
  });

  it("4. evaluateBasketballSessionDual onaylı referans yoksa referans karşılaştırmasını pasif tutar", () => {
    const trained = trainBiomechanicsModel(
      buildTrainingSamplesFromSessions(trainingSessions)
    );
    expect(trained.ok).toBe(true);
    if (!trained.ok) return;

    const artifact: MlModelArtifactRecord = {
      id: "ml-test-1",
      organizationId: "org-1",
      modelKey: BASKETBALL_FT_ML_MODEL_KEY,
      version: trained.model.modelVersion,
      featureNames: trained.model.featureNames,
      weights: {
        ridgeWeights: trained.model.weights,
        means: trained.model.means,
        stds: trained.model.stds,
        l2Lambda: trained.model.l2Lambda,
        logisticWeights: trained.model.logisticWeights,
        logisticBias: trained.model.logisticBias,
        datasetOrigin: "real_sessions",
        hasFieldGroundTruth: false,
      },
      intercept: trained.model.bias,
      metrics: trained.model.trainMetrics,
      sampleCount: trained.model.sampleCount,
      createdAtIso: trained.model.trainedAtIso,
    };

    const session = makeSession("live-s1", {
      elbowAvg: 89,
      elbowRom: 69,
      kneeAvg: 119,
      torsoAvg: 7,
      formScore: 90,
    });

    const withoutRef = evaluateBasketballSessionDual({
      artifact,
      session,
      referenceProfile: null,
    });
    expect(withoutRef).not.toBeNull();
    expect(withoutRef?.featureOrderAligned).toBe(true);
    expect(withoutRef?.personal.available).toBe(true);
    expect(withoutRef?.professionalReference.available).toBe(false);
    expect(withoutRef?.professionalReference.evaluation).toBeNull();
    expect(withoutRef?.combined).toBeNull();

    const withRef = evaluateBasketballSessionDual({
      artifact,
      session,
      referenceProfile: TEST_ONLY_REFERENCE_PROFILE,
    });
    expect(withRef?.personal.available).toBe(true);
    expect(withRef?.professionalReference.available).toBe(true);
    expect(withRef?.professionalReference.evaluation?.score).toBe(100);
    expect(withRef?.combined).not.toBeNull();

    const withoutArtifact = evaluateBasketballSessionDual({
      artifact: null,
      session,
      referenceProfile: TEST_ONLY_REFERENCE_PROFILE,
    });
    expect(withoutArtifact?.personal.available).toBe(false);
    expect(withoutArtifact?.professionalReference.available).toBe(false);
    expect(withoutArtifact?.combined).toBeNull();

    // Eski v1 modeli sessizce calistirilmamali; yeniden egitim uyarisi vermeli
    const legacyV1Artifact: MlModelArtifactRecord = {
      ...artifact,
      version: "mizan-ml-ridge-logistic-v1",
    };
    const withLegacyV1 = evaluateBasketballSessionDual({
      artifact: legacyV1Artifact,
      session,
      referenceProfile: TEST_ONLY_REFERENCE_PROFILE,
    });
    expect(withLegacyV1?.personal.available).toBe(false);
    expect(withLegacyV1?.personal.requiresRetraining).toBe(true);
    expect(withLegacyV1?.combined).toBeNull();

    // basketball_ft oturumu yalnizca shoulder icerip kare icermiyorsa sahte torso ile tahmin yapmamali
    const shoulderOnlySession: WorkoutSession = {
      ...session,
      id: "shoulder-only",
      metricsSummary: [
        session.metricsSummary![0],
        session.metricsSummary![1],
        {
          id: "shoulder",
          label: "Omuz / Kol Açısı",
          unit: "°",
          targetMin: 90,
          targetMax: 145,
          avgAngle: 118,
          minAngle: 95,
          maxAngle: 140,
        },
      ],
    };
    const missingTorsoEval = evaluateBasketballSessionDual({
      artifact,
      session: shoulderOnlySession,
      referenceProfile: TEST_ONLY_REFERENCE_PROFILE,
    });
    expect(missingTorsoEval?.torsoSource).toBe("missing");
    expect(missingTorsoEval?.personal.available).toBe(false);
    expect(missingTorsoEval?.personal.missingFeatures).toContain("torsoStabilityDeg");
    expect(missingTorsoEval?.combined).toBeNull();
  });
});
