import { mkdtempSync, rmSync } from "fs";
import os from "os";
import path from "path";
import { describe, expect, it, vi } from "vitest";
import type { MemberUser, ValidationRecordItem, WorkoutSession } from "../types";
import { validateMlModelArtifactCreateInput } from "../server/validators";
import {
  buildValidationCsv,
  buildValidationExportRows,
  VALIDATION_BASE_EXPORT_FIELDS,
  VALIDATION_EXPORT_FIELDS,
} from "../validationExport";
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

  it("5. MLModelArtifact verisi kurum izolasyonuyla kaydedilir, okunur ve doğrulanır", async () => {
    const tempDir = mkdtempSync(path.join(os.tmpdir(), "mizan-ml-artifact-"));
    const prevDir = process.env.MIZAN_DATA_DIR;
    const prevForce = process.env.MIZAN_FORCE_LOCAL_STORE;
    process.env.MIZAN_DATA_DIR = tempDir;
    process.env.MIZAN_FORCE_LOCAL_STORE = "1";
    vi.resetModules();

    try {
      const store = await import("../server/store");
      const samples = buildTrainingSamplesFromSessions(sessionFixtures);
      const trained = trainBiomechanicsModel(samples, { l2Lambda: 0.5 });
      expect(trained.ok).toBe(true);
      if (!trained.ok) return;

      const payload = {
        modelKey: "basketball_ft_ridge",
        version: trained.model.modelVersion,
        featureNames: trained.model.featureNames,
        weights: {
          ridgeWeights: trained.model.weights,
          means: trained.model.means,
          stds: trained.model.stds,
          l2Lambda: trained.model.l2Lambda,
          logisticWeights: trained.model.logisticWeights,
          logisticBias: trained.model.logisticBias,
          datasetOrigin: trained.model.datasetOrigin,
          hasFieldGroundTruth: trained.model.hasFieldGroundTruth,
        },
        intercept: trained.model.bias,
        metrics: trained.model.trainMetrics,
        sampleCount: trained.model.sampleCount,
      };

      const validated = validateMlModelArtifactCreateInput(payload);
      expect(validated.ok).toBe(true);
      if (!validated.ok) return;

      const invalid = validateMlModelArtifactCreateInput({
        ...payload,
        weights: { ridgeWeights: [1, 2] }, // featureNames uzunluğuyla uyumsuz
      });
      expect(invalid.ok).toBe(false);

      const coachOrg1: MemberUser = {
        id: "coach-1",
        organizationId: "org-ml-1",
        name: "Koç Bir",
        email: "koc1@example.com",
        role: "COACH",
        status: "active",
        createdAtIso: "2026-12-20T10:00:00.000Z",
      };

      const saved = await store.saveMlModelArtifactForOrg(
        "org-ml-1",
        coachOrg1,
        validated.data
      );
      expect(saved.organizationId).toBe("org-ml-1");
      expect(saved.modelKey).toBe("basketball_ft_ridge");
      expect(saved.sampleCount).toBe(8);

      const loadedOrg1 = await store.getLatestMlModelArtifactForOrg(
        "org-ml-1",
        "basketball_ft_ridge"
      );
      const loadedOrg2 = await store.getLatestMlModelArtifactForOrg(
        "org-ml-2",
        "basketball_ft_ridge"
      );

      expect(loadedOrg1?.id).toBe(saved.id);
      expect(loadedOrg1?.weights.ridgeWeights).toEqual(trained.model.weights);
      expect(loadedOrg2).toBeNull();
    } finally {
      if (prevDir === undefined) delete process.env.MIZAN_DATA_DIR;
      else process.env.MIZAN_DATA_DIR = prevDir;
      if (prevForce === undefined) delete process.env.MIZAN_FORCE_LOCAL_STORE;
      else process.env.MIZAN_FORCE_LOCAL_STORE = prevForce;
      vi.resetModules();
      rmSync(tempDir, { recursive: true, force: true });
    }
  }, 20000);

  it("6. /dogrulama dışa aktarım şeması ilk 10 sütunu koruyup ML eğitim alanlarını geriye uyumlu ekler", () => {
    expect(VALIDATION_EXPORT_FIELDS.slice(0, 10)).toEqual(
      VALIDATION_BASE_EXPORT_FIELDS
    );
    expect(VALIDATION_EXPORT_FIELDS).toContain("workoutSessionId");
    expect(VALIDATION_EXPORT_FIELDS).toContain("measurementDimension");
    expect(VALIDATION_EXPORT_FIELDS).toContain("estimatedYawDeg");
    expect(VALIDATION_EXPORT_FIELDS).toContain("jointName");
    expect(VALIDATION_EXPORT_FIELDS).toContain("repPhase");
    expect(VALIDATION_EXPORT_FIELDS).toContain("outcomeClass");
    expect(VALIDATION_EXPORT_FIELDS).toContain("jointSeriesSummary");

    const rows = [
      {
        id: "val-legacy-1",
        organizationId: "org-1",
        createdById: "u-1",
        createdByName: "Koç",
        label: "Eski Kayıt",
        reference: 88,
        camera: 90,
        exerciseKey: "pushup" as const,
        sourceMethod: "manual" as const,
        createdAtIso: "2026-12-20T11:00:00.000Z",
      },
      {
        id: "val-ml-2",
        organizationId: "org-1",
        createdById: "u-1",
        createdByName: "Koç",
        label: "Bırakış Doğrulama",
        reference: 160,
        camera: 158,
        exerciseKey: "basketball_ft" as const,
        sourceMethod: "csv" as const,
        createdAtIso: "2026-12-20T11:05:00.000Z",
        workoutSessionId: "sess-99",
        measurementDimension: "3D_world" as const,
        estimatedYawDeg: 18,
        jointName: "elbow",
        repPhase: "release",
        outcomeClass: "isabet",
        jointSeriesSummary: { peakElbowDeg: 163, romDeg: 74 },
      },
    ];

    const jsonRows = buildValidationExportRows(rows);
    expect(jsonRows[0].workoutSessionId).toBeUndefined();
    expect(jsonRows[1].workoutSessionId).toBe("sess-99");
    expect(jsonRows[1].measurementDimension).toBe("3D_world");
    expect(jsonRows[1].estimatedYawDeg).toBe(18);
    expect(jsonRows[1].jointName).toBe("elbow");
    expect(jsonRows[1].repPhase).toBe("release");
    expect(jsonRows[1].outcomeClass).toBe("isabet");
    expect(jsonRows[1].jointSeriesSummary).toEqual({
      peakElbowDeg: 163,
      romDeg: 74,
    });

    const csv = buildValidationCsv(rows);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    const lines = csv.slice(1).split("\r\n");
    expect(lines[0]).toBe(VALIDATION_EXPORT_FIELDS.join(","));
    expect(lines[2]).toContain("sess-99");
    expect(lines[2]).toContain("3D_world");
    expect(lines[2]).toContain("isabet");
  });

  it("splits chronological train/test samples and enforces v2 artifact compatibility", async () => {
    const {
      artifactToTrainedModel,
      BASKETBALL_FT_ML_MODEL_KEY,
      checkMlArtifactCompatibility,
      KINEMATIC_FEATURE_NAMES,
      splitTrainTestSamples,
    } = await import("./biomechanicsModel");
    const { validateMlTrainRequest } = await import("../server/validators");

    const dummySamples = Array.from({ length: 10 }, (_, idx) => ({
      sessionId: `s-${idx}`,
      exerciseId: "basketball_ft" as const,
      features: [90 + idx, 65, 118, 7, 0.1, 0.9, 0],
      targetScore: 70 + idx * 2,
      targetOutcomePositive: idx % 2,
    }));

    const split = splitTrainTestSamples(dummySamples, {
      testRatio: 0.25,
      minTestSamples: 2,
    });
    expect(split.trainSamples).toHaveLength(7);
    expect(split.testSamples).toHaveLength(3);
    expect(split.testSamples[0].sessionId).toBe("s-7");

    const validArtifact: import("../types").MlModelArtifactRecord = {
      id: "art-valid",
      organizationId: "org-1",
      modelKey: BASKETBALL_FT_ML_MODEL_KEY,
      version: BIOMECHANICS_ML_MODEL_VERSION,
      featureNames: [...KINEMATIC_FEATURE_NAMES],
      weights: {
        ridgeWeights: [1, 0.5, -0.5, -0.4, -0.8, 1.1, -0.2],
        means: [88, 60, 120, 8, 0.15, 0.85, 0.2],
        stds: [8, 10, 12, 4, 0.1, 0.15, 0.4],
        l2Lambda: 1,
        datasetOrigin: "real_sessions",
      },
      intercept: 80,
      metrics: { mae: 4, rmse: 5, r2: 0.65, classificationAccuracy: 0.8 },
      sampleCount: 10,
      createdAtIso: "2026-12-20T12:00:00.000Z",
    };

    const reconstructed = artifactToTrainedModel(validArtifact);
    expect(reconstructed).not.toBeNull();
    expect(reconstructed?.bias).toBe(80);
    expect(reconstructed?.sampleCount).toBe(10);

    // Eski v1 modeli sessizce yuklenmemeli; yeniden egitim istemeli
    const legacyV1Artifact: import("../types").MlModelArtifactRecord = {
      ...validArtifact,
      id: "art-legacy-v1",
      version: "mizan-ml-ridge-logistic-v1",
    };
    const legacyCompat = checkMlArtifactCompatibility(legacyV1Artifact);
    expect(legacyCompat.compatible).toBe(false);
    expect(legacyCompat.requiresRetraining).toBe(true);
    expect(legacyCompat.reasonTr).toContain("mizan-ml-ridge-logistic-v1");
    expect(artifactToTrainedModel(legacyV1Artifact)).toBeNull();

    // Sirasi bozulmus veya eksik featureNames reddedilmeli
    const reorderedArtifact: import("../types").MlModelArtifactRecord = {
      ...validArtifact,
      featureNames: [...KINEMATIC_FEATURE_NAMES].reverse(),
    };
    expect(artifactToTrainedModel(reorderedArtifact)).toBeNull();

    const mismatched = artifactToTrainedModel({
      ...validArtifact,
      featureNames: ["only_one"],
    });
    expect(mismatched).toBeNull();

    const defaultTrainReq = validateMlTrainRequest({});
    expect(defaultTrainReq.ok).toBe(true);
    if (defaultTrainReq.ok) {
      expect(defaultTrainReq.data.modelKey).toBe(BASKETBALL_FT_ML_MODEL_KEY);
      expect(defaultTrainReq.data.testRatio).toBe(0.25);
    }

    const badRatio = validateMlTrainRequest({ testRatio: 0.9 });
    expect(badRatio.ok).toBe(false);
  });

  it("8. basketball_ft oturumunda shoulder acisini torsoStabilityDeg yerine kullanmaz ve eksik veriyi guvenle isler", async () => {
    const {
      buildTrainingSamplesFromSessionsWithReport,
      extractSessionKinematicFeaturesDetailed,
    } = await import("./biomechanicsModel");

    const basketballNoFrames: WorkoutSession = {
      id: "bft-no-frames",
      dateIso: "2026-12-20T14:00:00.000Z",
      exerciseId: "basketball_ft",
      exerciseLabel: "Basketbol Serbest Atış",
      reps: 10,
      correctReps: 8,
      incorrectReps: 2,
      formScore: 84,
      durationSeconds: 40,
      avgPrimaryAngle: 88,
      notes: "Omuz metrikli kare yok oturumu",
      metricsSummary: [
        { id: "elbow", label: "Dirsek Açısı", unit: "°", targetMin: 70, targetMax: 105, avgAngle: 88, minAngle: 68, maxAngle: 158 },
        { id: "knee", label: "Diz Açısı", unit: "°", targetMin: 100, targetMax: 135, avgAngle: 118, minAngle: 108, maxAngle: 160 },
        { id: "shoulder", label: "Omuz / Kol Açısı", unit: "°", targetMin: 90, targetMax: 145, avgAngle: 114, minAngle: 88, maxAngle: 138 },
      ],
    };

    const noFramesResult = extractSessionKinematicFeaturesDetailed(basketballNoFrames);
    expect(noFramesResult.ok).toBe(false);
    expect(noFramesResult.torsoSource).toBe("missing");
    expect(noFramesResult.missingFeatures).toEqual(["torsoStabilityDeg"]);
    // Ne omuz acisi (114) ne de sahte varsayilan (12) uretilmeli
    expect(Number.isNaN(noFramesResult.features[3])).toBe(true);

    // Ayni oturuma gercek iskelet kareleri eklendiginde torsoStabilityDeg kareden hesaplanmali
    const basketballWithFrames: WorkoutSession = {
      ...basketballNoFrames,
      id: "bft-with-frames",
      skeletonFrames: sessionFixtures[0].skeletonFrames,
    };
    const withFramesResult = extractSessionKinematicFeaturesDetailed(basketballWithFrames);
    expect(withFramesResult.ok).toBe(true);
    expect(withFramesResult.torsoSource).toBe("skeleton_frames");
    expect(withFramesResult.features[3]).toBeGreaterThanOrEqual(0);
    expect(withFramesResult.features[3]).toBeLessThan(15);

    const dataset = buildTrainingSamplesFromSessionsWithReport([
      basketballNoFrames,
      basketballWithFrames,
    ]);
    expect(dataset.samples).toHaveLength(1);
    expect(dataset.samples[0].id).toBe("bft-with-frames");
    expect(dataset.skippedCount).toBe(1);
    expect(dataset.skippedSessions[0]).toEqual({
      sessionId: "bft-no-frames",
      missingFeatures: ["torsoStabilityDeg"],
    });

    // Eksik ozellikli tahmin cagrisi NaN hatasi vermez ve eksik ozelligi acikca raporlar
    const trained = trainBiomechanicsModel(
      buildTrainingSamplesFromSessions(sessionFixtures)
    );
    expect(trained.ok).toBe(true);
    if (trained.ok) {
      const predMissing = predictWithBiomechanicsModel(
        trained.model,
        noFramesResult.features
      );
      expect(predMissing.missingFeatures).toEqual(["torsoStabilityDeg"]);
      expect(predMissing.explanationTr).toContain("Eksik öznitelikler nötr tutuldu");
      const torsoContrib = predMissing.contributions.find(
        (c) => c.feature === "torsoStabilityDeg"
      );
      expect(torsoContrib?.missing).toBe(true);
      expect(torsoContrib?.contribution).toBe(0);
    }
  });

  it("9. reps >= 1 kapısı, mükerrer ID önleme ve oturum-iskelet ilişkisini doğrular", async () => {
    const { buildTrainingSamplesFromSessionsWithReport } = await import(
      "./biomechanicsModel"
    );

    const baseValid = sessionFixtures[0]; // reps=10, metricsSummary + skeletonFrames var
    const zeroRepsSession: WorkoutSession = {
      ...baseValid,
      id: "zero-reps",
      reps: 0,
      correctReps: 0,
      incorrectReps: 0,
    };
    const nanRepsSession: WorkoutSession = {
      ...baseValid,
      id: "nan-reps",
      reps: Number.NaN,
      correctReps: undefined,
      incorrectReps: undefined,
    };
    const noMetricsSession: WorkoutSession = {
      ...baseValid,
      id: "no-metrics",
      metricsSummary: [],
    };
    const singleFrameSession: WorkoutSession = {
      id: "single-frame-bft",
      dateIso: "2026-12-20T15:00:00.000Z",
      exerciseId: "basketball_ft",
      exerciseLabel: "Basketbol Serbest Atış",
      reps: 5,
      correctReps: 5,
      incorrectReps: 0,
      formScore: 88,
      durationSeconds: 30,
      avgPrimaryAngle: 88,
      notes: "Tek kareli eksik kayıt",
      metricsSummary: [
        { id: "elbow", label: "Dirsek", unit: "°", targetMin: 70, targetMax: 105, avgAngle: 88, minAngle: 68, maxAngle: 158 },
        { id: "knee", label: "Diz", unit: "°", targetMin: 100, targetMax: 135, avgAngle: 118, minAngle: 108, maxAngle: 155 },
        { id: "shoulder", label: "Omuz", unit: "°", targetMin: 90, targetMax: 145, avgAngle: 112, minAngle: 92, maxAngle: 136 },
      ],
      skeletonFrames: baseValid.skeletonFrames?.slice(0, 1),
    };
    const multiRepValid: WorkoutSession = {
      ...baseValid,
      id: "multi-rep-25",
      reps: 25,
      correctReps: 22,
      incorrectReps: 3,
    };

    const report = buildTrainingSamplesFromSessionsWithReport([
      zeroRepsSession,
      nanRepsSession,
      noMetricsSession,
      singleFrameSession,
      multiRepValid,
      multiRepValid, // kasten yinelenen aynı oturum ID'si
    ]);

    // 25 tekrar tek benzersiz oturum örneği sayılmalı; tekrarlı ID ve eksik oturumlar elenmeli
    expect(report.samples).toHaveLength(1);
    expect(report.samples[0].id).toBe("multi-rep-25");
    expect(report.skippedCount).toBe(5);
    expect(report.skippedReasons.invalid_or_zero_reps).toBe(2);
    expect(report.skippedReasons.missing_metrics_summary).toBe(1);
    expect(report.skippedReasons.insufficient_skeleton_frames).toBe(1);
    expect(report.skippedReasons.duplicate_session_id).toBe(1);

    // Depo entegrasyonu: aynı ID ile tekrar kayıt mükerrer oturum üretmez, mevcutları korur
    const tempDir = mkdtempSync(path.join(os.tmpdir(), "mizan-sess-uniq-"));
    const prevDir = process.env.MIZAN_DATA_DIR;
    const prevForce = process.env.MIZAN_FORCE_LOCAL_STORE;
    process.env.MIZAN_DATA_DIR = tempDir;
    process.env.MIZAN_FORCE_LOCAL_STORE = "1";
    vi.resetModules();

    try {
      const store = await import("../server/store");
      const coach: MemberUser = {
        id: "coach-u1",
        organizationId: "org-anadolu",
        name: "Test Koçu",
        email: "koctest@example.com",
        role: "COACH",
        status: "active",
        createdAtIso: "2026-12-20T15:00:00.000Z",
      };

      const uniqueId1 = "sess-unique-test-001";
      const uniqueId2 = "sess-unique-test-002";

      const firstSave = await store.createSessionForOrg("org-anadolu", coach, {
        id: uniqueId1,
        dateIso: "2026-12-20T15:10:00.000Z",
        exerciseId: "basketball_ft",
        exerciseLabel: "Basketbol Serbest Atış",
        reps: 5,
        correctReps: 4,
        incorrectReps: 1,
        formScore: 86,
        durationSeconds: 32,
        avgPrimaryAngle: 89,
        notes: "İlk kayıt",
        metricsSummary: singleFrameSession.metricsSummary,
        skeletonFrames: baseValid.skeletonFrames,
      });
      expect(firstSave.ok).toBe(true);

      // Aynı oturum ID'siyle tekrar kayıt denemesi mükerrer oluşturmamalı
      const repeatSave = await store.createSessionForOrg("org-anadolu", coach, {
        id: uniqueId1,
        dateIso: "2026-12-20T15:10:00.000Z",
        exerciseId: "basketball_ft",
        exerciseLabel: "Basketbol Serbest Atış",
        reps: 5,
        correctReps: 4,
        incorrectReps: 1,
        formScore: 86,
        durationSeconds: 32,
        avgPrimaryAngle: 89,
        notes: "Tekrar kayıt denemesi",
        metricsSummary: singleFrameSession.metricsSummary,
        skeletonFrames: baseValid.skeletonFrames,
      });
      expect(repeatSave.ok).toBe(true);

      const secondSave = await store.createSessionForOrg("org-anadolu", coach, {
        id: uniqueId2,
        dateIso: "2026-12-20T15:15:00.000Z",
        exerciseId: "basketball_ft",
        exerciseLabel: "Basketbol Serbest Atış",
        reps: 3,
        correctReps: 3,
        incorrectReps: 0,
        formScore: 91,
        durationSeconds: 20,
        avgPrimaryAngle: 91,
        notes: "İkinci benzersiz oturum",
        metricsSummary: singleFrameSession.metricsSummary,
        skeletonFrames: baseValid.skeletonFrames,
      });
      expect(secondSave.ok).toBe(true);

      const savedList = await store.listSessionsForOrg("org-anadolu", coach);
      const matchingNew = savedList.filter(
        (s) => s.id === uniqueId1 || s.id === uniqueId2
      );
      expect(matchingNew).toHaveLength(2);
      const rec1 = matchingNew.find((s) => s.id === uniqueId1);
      expect(rec1?.metricsSummary).toHaveLength(3);
      expect(rec1?.skeletonFrames?.length).toBe(baseValid.skeletonFrames?.length);
    } finally {
      if (prevDir === undefined) delete process.env.MIZAN_DATA_DIR;
      else process.env.MIZAN_DATA_DIR = prevDir;
      if (prevForce === undefined) delete process.env.MIZAN_FORCE_LOCAL_STORE;
      else process.env.MIZAN_FORCE_LOCAL_STORE = prevForce;
      vi.resetModules();
      rmSync(tempDir, { recursive: true, force: true });
    }
  }, 20000);
});
