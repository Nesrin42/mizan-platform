import { NextResponse } from "next/server";
import { EXERCISES } from "@/lib/exercises";
import {
  buildTrainingSamplesFromSessionsWithReport,
  evaluateBiomechanicsModel,
  splitTrainTestSamples,
  trainBiomechanicsModel,
} from "@/lib/ml/biomechanicsModel";
import {
  jsonError,
  rateLimitErrorResponse,
  requireApiAuth,
} from "@/lib/server/http";
import { checkApiRateLimit } from "@/lib/server/rateLimit";
import {
  listSessionsForOrg,
  saveMlModelArtifactForOrg,
} from "@/lib/server/store";
import { validateMlTrainRequest } from "@/lib/server/validators";

const MIN_TRAINING_SESSIONS = 8;

export async function POST(req: Request) {
  const guard = await requireApiAuth(["ORG_ADMIN", "COACH"]);
  if (!guard.ok) return guard.response;

  const rl = await checkApiRateLimit(
    req,
    "ml_train",
    { limit: 15, windowMs: 60_000 },
    undefined,
    `${guard.ctx.organization.id}:${guard.ctx.user.id}`
  );
  if (!rl.allowed) {
    return rateLimitErrorResponse(
      "Çok fazla model eğitim isteği gönderildi. Lütfen kısa süre bekleyin.",
      rl
    );
  }

  let body: unknown = {};
  try {
    const raw = await req.text();
    body = raw.trim() ? JSON.parse(raw) : {};
  } catch {
    return jsonError("Geçersiz JSON gövdesi.", 400);
  }

  const parsed = validateMlTrainRequest(body);
  if (!parsed.ok) {
    return jsonError(parsed.error, 400);
  }

  const { modelKey, exerciseId, testRatio, l2Lambda } = parsed.data;

  try {
    const allSessions = await listSessionsForOrg(
      guard.ctx.organization.id,
      guard.ctx.user
    );

    const eligible = allSessions
      .filter(
        (s) =>
          s.exerciseId === exerciseId &&
          Number.isFinite(s.formScore) &&
          typeof s.reps === "number" &&
          Number.isFinite(s.reps) &&
          s.reps >= 1 &&
          (s.metricsSummary?.length ?? 0) > 0
      )
      .sort(
        (a, b) =>
          new Date(a.dateIso).getTime() - new Date(b.dateIso).getTime()
      );

    const uniqueEligible = Array.from(
      new Map(eligible.map((s) => [s.id, s])).values()
    );

    const dataset = buildTrainingSamplesFromSessionsWithReport(uniqueEligible, {
      minReps: 1,
      deduplicateById: true,
    });
    const samples = dataset.samples;

    if (samples.length < MIN_TRAINING_SESSIONS) {
      const skippedHint =
        dataset.skippedCount > 0
          ? ` (eksik/geçersiz ölçüm veya reps < 1 nedeniyle atlanan: ${dataset.skippedCount})`
          : "";
      return jsonError(
        `${EXERCISES[exerciseId].label} ML eğitimi için tüm kinematik öznitelikleri geçerli (reps >= 1) en az ${MIN_TRAINING_SESSIONS} benzersiz oturum gerekir (uygun: ${samples.length}${skippedHint}).`,
        400
      );
    }

    const { trainSamples, testSamples } = splitTrainTestSamples(samples, {
      testRatio,
      minTestSamples: 2,
    });

    const trained = trainBiomechanicsModel(trainSamples, {
      l2Lambda,
      minSamples: 4,
      datasetOrigin: "real_sessions",
      hasFieldGroundTruth: false,
    });
    if (!trained.ok) {
      return jsonError(trained.error, 400);
    }

    const testMetrics = evaluateBiomechanicsModel(trained.model, testSamples);

    const artifact = await saveMlModelArtifactForOrg(
      guard.ctx.organization.id,
      guard.ctx.user,
      {
        modelKey,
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
        metrics: {
          mae: trained.model.trainMetrics.mae,
          rmse: trained.model.trainMetrics.rmse,
          r2: trained.model.trainMetrics.r2,
          classificationAccuracy:
            trained.model.trainMetrics.classificationAccuracy,
          testMae: testMetrics.mae,
          testRmse: testMetrics.rmse,
          testR2: testMetrics.r2,
          testClassificationAccuracy: testMetrics.classificationAccuracy,
          trainSampleCount: trainSamples.length,
          testSampleCount: testSamples.length,
        },
        sampleCount: samples.length,
      }
    );

    return NextResponse.json(
      {
        artifact,
        split: {
          total: samples.length,
          train: trainSamples.length,
          test: testSamples.length,
          skippedIncomplete: dataset.skippedCount,
          skippedReasons: dataset.skippedReasons,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[API ML Train POST] Model eğitim hatası:", err);
    return jsonError(
      "Sunucu hatası oluştu. Lütfen daha sonra tekrar deneyin.",
      500
    );
  }
}
