import {
  artifactToTrainedModel,
  checkMlArtifactCompatibility,
  extractSessionKinematicFeaturesDetailed,
  isKinematicFeatureOrderMatching,
  KINEMATIC_FEATURE_NAMES,
  predictWithBiomechanicsModel,
  type BiomechanicsModelPrediction,
  type TrainedBiomechanicsModel,
} from "./biomechanicsModel";
import type { MlModelArtifactRecord, WorkoutSession } from "../types";

/**
 * Profesyonel referans aralığı.
 * min/max değerleri uygulama koduna gömülmez; uzman ve kaynak onayıyla
 * veri kaynağından/DB'den sağlanmalıdır.
 */
export interface ProfessionalReferenceRange {
  featureName: string;
  min: number;
  max: number;
  unit: "deg" | "ratio";
  movementPhase: string;
  sourceTitle: string;
  sourceUrl?: string;
  reviewedBy: string;
  reviewedAtIso: string;
}

export interface ProfessionalReferenceProfile {
  profileKey: string;
  sport: "basketball";
  exerciseId: "basketball_ft";
  population: string;
  measurementProtocol: string;
  ranges: ProfessionalReferenceRange[];
}

export interface BasketballDualEvaluation {
  personal: {
    score: number;
    faultRiskProbability: number;
    modelVersion: string;
    hasFieldGroundTruth: boolean;
    explanation: string;
  };
  professionalReference: {
    score: number;
    comparedFeatureCount: number;
    details: Array<{
      featureName: string;
      value: number;
      min: number;
      max: number;
      deviation: number;
      status: "within_range" | "below_range" | "above_range";
      sourceTitle: string;
    }>;
    profileKey: string;
    note: string;
  };
  combined: {
    score: number;
    method: "equal_weight_v1";
    note: string;
  };
}

export const BASKETBALL_DUAL_FEATURE_ORDER = KINEMATIC_FEATURE_NAMES;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function isValidRange(range: ProfessionalReferenceRange): boolean {
  return (
    Number.isFinite(range.min) &&
    Number.isFinite(range.max) &&
    range.min <= range.max &&
    range.featureName.trim().length > 0 &&
    range.movementPhase.trim().length > 0 &&
    range.sourceTitle.trim().length > 0 &&
    range.reviewedBy.trim().length > 0 &&
    Number.isFinite(Date.parse(range.reviewedAtIso))
  );
}

export function isValidProfessionalReferenceProfile(
  profile: ProfessionalReferenceProfile | null | undefined
): profile is ProfessionalReferenceProfile {
  if (!profile) return false;
  if (profile.sport !== "basketball" || profile.exerciseId !== "basketball_ft") {
    return false;
  }
  if (
    profile.profileKey.trim().length === 0 ||
    profile.population.trim().length === 0 ||
    profile.measurementProtocol.trim().length === 0
  ) {
    return false;
  }
  return profile.ranges.length > 0 && profile.ranges.every(isValidRange);
}

/**
 * İki ayrı sinyali aynı raporda sunar:
 * 1) Kişisel model: sporcunun kendi geçmiş oturumlarından öğrenilmiş model.
 * 2) Profesyonel referans: kaynağı ve uzman onayı belirtilmiş aralık karşılaştırması.
 *
 * Profesyonel referans puanı, ML tahmini değildir; açıklanabilir aralık uyum puanıdır.
 */
export function evaluateBasketballDualModel(input: {
  personalModel: TrainedBiomechanicsModel;
  features: number[];
  referenceProfile: ProfessionalReferenceProfile;
}): BasketballDualEvaluation {
  const { personalModel, features, referenceProfile } = input;

  if (
    referenceProfile.sport !== "basketball" ||
    referenceProfile.exerciseId !== "basketball_ft"
  ) {
    throw new Error("Yalnızca basketbol serbest atış referans profili desteklenir.");
  }

  if (
    !referenceProfile.ranges.length ||
    referenceProfile.ranges.some((range) => !isValidRange(range))
  ) {
    throw new Error("Profesyonel referans aralıkları eksik veya geçersiz.");
  }

  const personalPrediction = predictWithBiomechanicsModel(
    personalModel,
    features
  );

  const featureIndex = new Map(
    personalModel.featureNames.map((name, index) => [name, index])
  );

  const details = referenceProfile.ranges.map((range) => {
    const index = featureIndex.get(range.featureName);
    if (index === undefined || !Number.isFinite(features[index])) {
      throw new Error(
        `Referans özelliği model girdisinde bulunamadı: ${range.featureName}`
      );
    }

    const value = features[index];
    const span = Math.max(range.max - range.min, 1);
    let deviation = 0;
    let status: "within_range" | "below_range" | "above_range" =
      "within_range";

    if (value < range.min) {
      deviation = (range.min - value) / span;
      status = "below_range";
    } else if (value > range.max) {
      deviation = (value - range.max) / span;
      status = "above_range";
    }

    return {
      featureName: range.featureName,
      value,
      min: range.min,
      max: range.max,
      deviation,
      status,
      sourceTitle: range.sourceTitle,
    };
  });

  // Her özellik eşit ağırlıktadır. Referans aralığının dışına çıkıldıkça
  // puan kademeli düşer; bu skor tek başına teknik/sağlık hükmü değildir.
  const averageDeviation =
    details.reduce((sum, item) => sum + item.deviation, 0) / details.length;
  const referenceScore = Math.round(
    clamp(100 / (1 + averageDeviation), 0, 100)
  );

  // Kişisel ve referans skorları eşit ağırlıklı raporlanır.
  // Bu bir kalibre edilmiş olasılık veya bilimsel norm değildir.
  const combinedScore = Math.round(
    (personalPrediction.predictedScore + referenceScore) / 2
  );

  return {
    personal: {
      score: personalPrediction.predictedScore,
      faultRiskProbability: personalPrediction.faultRiskProb,
      modelVersion: personalPrediction.modelVersion,
      hasFieldGroundTruth: personalPrediction.hasFieldGroundTruth,
      explanation: personalPrediction.explanationTr,
    },
    professionalReference: {
      score: referenceScore,
      comparedFeatureCount: details.length,
      details,
      profileKey: referenceProfile.profileKey,
      note:
        "Bu bölüm ML tahmini değil, kaynak ve uzman onaylı referans aralıklarıyla karşılaştırmadır.",
    },
    combined: {
      score: combinedScore,
      method: "equal_weight_v1",
      note:
        "Kişisel model skoru ile referans aralık uyum skorunun eşit ağırlıklı özetidir; bilimsel olarak doğrulanmış tekil performans puanı değildir.",
    },
  };
}

export interface BasketballDualSessionReport {
  featureNames: string[];
  features: number[];
  featureOrderAligned: boolean;
  torsoSource: "metric_torso" | "skeleton_frames" | "missing";
  personal: {
    available: boolean;
    prediction: BiomechanicsModelPrediction | null;
    requiresRetraining?: boolean;
    missingFeatures?: string[];
    reasonTr?: string;
  };
  professionalReference: {
    available: boolean;
    evaluation: BasketballDualEvaluation["professionalReference"] | null;
    reasonTr: string;
  };
  combined: BasketballDualEvaluation["combined"] | null;
}

/**
 * Mevcut MLModelArtifact + WorkoutSession akışını, kaynak ve uzman onaylı
 * profesyonel referans profiliyle güvenli biçimde birleştirir.
 * - Eski v1 modeller veya uyumsuz featureNames sırası sessizce çalıştırılmaz.
 * - Eksik gövde/eklem ölçümü varsa yapay değer üretilmez; kişisel ML tahmini atlanır.
 * - Geçerli bir referans profili yoksa evaluateBasketballDualModel çağrılmaz.
 */
export function evaluateBasketballSessionDual(input: {
  artifact: MlModelArtifactRecord | null | undefined;
  session: WorkoutSession;
  referenceProfile?: ProfessionalReferenceProfile | null;
}): BasketballDualSessionReport | null {
  if (input.session.exerciseId !== "basketball_ft") {
    return null;
  }

  const extraction = extractSessionKinematicFeaturesDetailed(input.session);
  const compat = checkMlArtifactCompatibility(input.artifact);

  if (!compat.compatible) {
    return {
      featureNames: [...BASKETBALL_DUAL_FEATURE_ORDER],
      features: extraction.features,
      featureOrderAligned: isKinematicFeatureOrderMatching(
        input.artifact?.featureNames
      ),
      torsoSource: extraction.torsoSource,
      personal: {
        available: false,
        prediction: null,
        requiresRetraining: compat.requiresRetraining,
        missingFeatures: extraction.ok ? undefined : extraction.missingFeatures,
        reasonTr: compat.reasonTr,
      },
      professionalReference: {
        available: false,
        evaluation: null,
        reasonTr: isValidProfessionalReferenceProfile(input.referenceProfile)
          ? "Profesyonel referans karşılaştırması için önce uyumlu kişisel model ve tam oturum ölçümü gerekir."
          : "Kaynak ve uzman onaylı profesyonel referans profili henüz tanımlanmadığı için karşılaştırma devre dışı.",
      },
      combined: null,
    };
  }

  const trainedModel = artifactToTrainedModel(input.artifact);
  if (!trainedModel) {
    return {
      featureNames: [...BASKETBALL_DUAL_FEATURE_ORDER],
      features: extraction.features,
      featureOrderAligned: false,
      torsoSource: extraction.torsoSource,
      personal: {
        available: false,
        prediction: null,
        requiresRetraining: true,
        reasonTr: "Kayıtlı ML modeli çalışma zamanına dönüştürülemedi; yeniden eğitim gerekir.",
      },
      professionalReference: {
        available: false,
        evaluation: null,
        reasonTr:
          "Kaynak ve uzman onaylı profesyonel referans profili henüz tanımlanmadığı için karşılaştırma devre dışı.",
      },
      combined: null,
    };
  }

  const featureOrderAligned = isKinematicFeatureOrderMatching(
    trainedModel.featureNames
  );

  if (!extraction.ok) {
    return {
      featureNames: trainedModel.featureNames,
      features: extraction.features,
      featureOrderAligned,
      torsoSource: extraction.torsoSource,
      personal: {
        available: false,
        prediction: null,
        missingFeatures: extraction.missingFeatures,
        reasonTr:
          extraction.reasonTr ??
          "Oturumda eksik kinematik ölçüm bulunduğu için ML tahmini üretilmedi.",
      },
      professionalReference: {
        available: false,
        evaluation: null,
        reasonTr: isValidProfessionalReferenceProfile(input.referenceProfile)
          ? "Eksik kinematik ölçüm (ör. gövde stabilitesi) nedeniyle referans karşılaştırması güvenli biçimde atlandı."
          : "Kaynak ve uzman onaylı profesyonel referans profili henüz tanımlanmadığı için karşılaştırma devre dışı.",
      },
      combined: null,
    };
  }

  if (!isValidProfessionalReferenceProfile(input.referenceProfile)) {
    const prediction = predictWithBiomechanicsModel(
      trainedModel,
      extraction.features
    );
    return {
      featureNames: trainedModel.featureNames,
      features: extraction.features,
      featureOrderAligned,
      torsoSource: extraction.torsoSource,
      personal: {
        available: true,
        prediction,
      },
      professionalReference: {
        available: false,
        evaluation: null,
        reasonTr:
          "Kaynak ve uzman onaylı profesyonel referans profili henüz tanımlanmadığı için referans karşılaştırması yapılmadı.",
      },
      combined: null,
    };
  }

  try {
    const dual = evaluateBasketballDualModel({
      personalModel: trainedModel,
      features: extraction.features,
      referenceProfile: input.referenceProfile,
    });
    const prediction = predictWithBiomechanicsModel(
      trainedModel,
      extraction.features
    );
    return {
      featureNames: trainedModel.featureNames,
      features: extraction.features,
      featureOrderAligned,
      torsoSource: extraction.torsoSource,
      personal: {
        available: true,
        prediction,
      },
      professionalReference: {
        available: true,
        evaluation: dual.professionalReference,
        reasonTr: dual.professionalReference.note,
      },
      combined: dual.combined,
    };
  } catch (err) {
    const prediction = predictWithBiomechanicsModel(
      trainedModel,
      extraction.features
    );
    return {
      featureNames: trainedModel.featureNames,
      features: extraction.features,
      featureOrderAligned,
      torsoSource: extraction.torsoSource,
      personal: {
        available: true,
        prediction,
      },
      professionalReference: {
        available: false,
        evaluation: null,
        reasonTr:
          err instanceof Error
            ? err.message
            : "Profesyonel referans profili doğrulanamadığı için karşılaştırma atlandı.",
      },
      combined: null,
    };
  }
}
