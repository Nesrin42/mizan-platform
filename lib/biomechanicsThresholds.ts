import type { ExerciseId } from "./types";

/**
 * MİZAN Merkezi Biyomekanik Eşik Kütüphanesi (Tek Doğruluk Kaynağı).
 * Analiz motoru (strengthMovementEngine, biomechanics), egzersiz tanımları (exercises),
 * ana sayfa modül kartları ve branş kütüphanesi tüm açı eşiklerini buradan okur.
 */
export const BIOMECHANICS_THRESHOLDS = {
  pushup: {
    elbowTargetMin: 75,
    elbowTargetMax: 95,
    readyThreshold: 148,
    descentEnterThreshold: 136,
    targetDepthMax: 95,
    incompleteMinExcursion: 127,
    torsoTargetMin: 158,
    torsoTargetMax: 180,
    shoulderTargetMin: 35,
    shoulderTargetMax: 80,
    minRepDurationMs: 650,
    minCooldownBetweenRepsMs: 320,
    smoothingTauSec: 0.08,
    phaseAnglesSummary: "Başlangıç ≥148° • Dip ≤95° • Gövde 158°–180°",
    jointLogicSummary:
      "Omuz–Dirsek–Bilek açısı (≤95° tam iniş, 96°–127° eksik tekrar) ve Omuz–Kalça–Ayak Bileği düz hat hizası (158°–180°) ölçülür.",
  },
  situp: {
    torsoTargetMin: 45,
    torsoTargetMax: 72,
    readyThreshold: 102,
    descentEnterThreshold: 96,
    targetDepthMax: 72,
    incompleteMinExcursion: 91,
    kneeTargetMin: 60,
    kneeTargetMax: 130,
    shoulderTargetMin: 25,
    shoulderTargetMax: 85,
    neckPullElbowMax: 64,
    neckPullWristNoseRatioMax: 0.38,
    minRepDurationMs: 600,
    minCooldownBetweenRepsMs: 320,
    smoothingTauSec: 0.08,
    phaseAnglesSummary: "Başlangıç ≥102° • Kalkış ≤72° • Diz 60°–130°",
    jointLogicSummary:
      "Omuz–Kalça–Diz kapanış açısı (≤72° tam kalkış, 73°–91° eksik tekrar), Kalça–Diz–Ayak Bileği sabitliği (60°–130°) ve el–baş konumu (boyundan çekme) izlenir.",
  },
  plank: {
    torsoTargetMin: 152,
    torsoTargetMax: 180,
    elbowTargetMin: 78,
    elbowTargetMax: 105,
    shoulderTargetMin: 70,
    shoulderTargetMax: 100,
    graceMs: 350,
    smoothingTauSec: 0.11,
    phaseAnglesSummary: "Geçerli Hiza 152°–180° • Dirsek 78°–105°",
    jointLogicSummary:
      "Omuz–Kalça–Ayak Bileği doğrusal hizası (152°–180° aralığında süre artar; 350 ms sapmada duraklar) ve dirsek desteği (78°–105°) ölçülür.",
  },
  basketball_ft: {
    loadElbowMin: 70,
    loadElbowMax: 105,
    loadKneeMin: 100,
    loadKneeMax: 135,
    releaseElbowMin: 155,
    releaseKneeMin: 142,
    shoulderTargetMin: 95,
    shoulderTargetMax: 165,
    releaseShoulderMin: 115,
    shoulderTiltMaxNormalized: 0.085,
    supportHandLoadMaxDist: 0.36,
    supportHandReleaseOvertakeY: 0.05,
    incompleteReleaseElbowMin: 122,
    minRepDurationMs: 250,
    minCooldownBetweenRepsMs: 500,
    phaseAnglesSummary:
      "Yükleme Dirsek 70°–105° / Diz 100°–135° • Bırakış >155°",
    jointLogicSummary:
      "Diz (100°–135°) ve dirsek (70°–105°) yüklemesi sonrası dirsek >155°, diz >142° ve bırakışta omuz ≥115° kontrolü yapılır; omuz hizası, destek eli konumu ve erken bırakış izlenir.",
  },
  tennis_serve: {
    contactElbowMin: 160,
    contactElbowMax: 180,
    followThroughElbowMax: 145,
    incompletePeakElbowMin: 136,
    shoulderTargetMin: 145,
    shoulderTargetMax: 180,
    contactShoulderMin: 135,
    kneeTargetMin: 110,
    kneeTargetMax: 145,
    minCooldownBetweenRepsMs: 500,
    phaseAnglesSummary: "Temas Tepesi >160° • Takip İnişi <145°",
    jointLogicSummary:
      "El bileği burun üstündeyken dirsek >160° temas uzanımı (136°–160° arası eksik uzanım) ve ardından omuz altına <145° takip inişi izlenir.",
  },
  dart_throw: {
    setBackElbowMin: 65,
    setBackElbowMax: 95,
    releaseElbowMin: 145,
    incompleteReleaseElbowMin: 118,
    shoulderTargetMin: 65,
    shoulderTargetMax: 105,
    torsoTargetMin: 165,
    torsoTargetMax: 180,
    shoulderDriftMax: 0.045,
    minCooldownBetweenRepsMs: 450,
    phaseAnglesSummary:
      "Kurulum 65°–95° • Bırakış >145° • Omuz Δy <0.045",
    jointLogicSummary:
      "Omuz–Dirsek–Bilek kurulumundan (65°–95°) >145° öne bırakışı ile dikey omuz stabilitesi (Δy <0.045) ve gövde dengesi (165°–180°) izlenir.",
  },
} as const;

export type BiomechanicsThresholdsMap = typeof BIOMECHANICS_THRESHOLDS;

export function getPhaseSummaryForExercise(id: ExerciseId): string {
  return BIOMECHANICS_THRESHOLDS[id].phaseAnglesSummary;
}
