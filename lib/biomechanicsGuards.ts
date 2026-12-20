import type { ExerciseId, PoseLandmark } from "./types";

export type CameraAngleStatus = "good" | "caution" | "warning";

export interface CameraAngleGuide {
  estimatedYawDeg: number;
  status: CameraAngleStatus;
  badgeLabel: string;
  guidanceText: string | null;
}

export interface BranchValidationSample {
  torsoTiltDeg: number;
  elbowAngleDeg: number | null;
  wristAboveShoulderDelta: number | null; // pozitif => bilek omuzun üzerinde (ekran Y yukarı küçülür: shoulderY - wristY)
}

export interface BranchGateDecision {
  valid: boolean;
  reasonCode?:
    | "horizontal_pose_in_throwing_branch"
    | "upright_pose_in_horizontal_branch"
    | "insufficient_elbow_rom"
    | "invalid_release_geometry";
  message?: string;
  stats: {
    sampleCount: number;
    medianTorsoTiltDeg: number;
    elbowRomDeg: number | null;
  };
}

const THROWING_BRANCHES = new Set<ExerciseId>([
  "basketball_ft",
  "tennis_serve",
  "dart_throw",
]);

const HORIZONTAL_BRANCHES = new Set<ExerciseId>(["pushup", "plank"]);

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Mevcut gövde dikey eğim analizinde kullanılan minimum omuz/kalça görünürlük eşiği.
 * (Bkz. computeTorsoTiltFromVerticalDeg)
 */
export const MIN_TORSO_LANDMARK_VISIBILITY = 0.25;

export interface TorsoRecordingCheckResult {
  valid: boolean;
  reason?: "missing_landmarks" | "low_torso_visibility" | "collapsed_torso_geometry";
}

/**
 * Oturum içi skeletonFrames kaydına eklenecek karede omuz (11,12) ve kalça (23,24)
 * noktalarının mevcut proje görünürlük eşiğini (0.25) ve geometrisini doğrulayıp
 * düşük güvenilirlikli karelerin kaydını engeller.
 */
export function hasValidTorsoLandmarksForRecording(
  landmarks2D: PoseLandmark[] | undefined,
  joints33?: PoseLandmark[] | undefined
): TorsoRecordingCheckResult {
  if (!landmarks2D || landmarks2D.length < 25) {
    return { valid: false, reason: "missing_landmarks" };
  }
  const lShoulder = landmarks2D[11];
  const rShoulder = landmarks2D[12];
  const lHip = landmarks2D[23];
  const rHip = landmarks2D[24];
  if (!lShoulder || !rShoulder || !lHip || !rHip) {
    return { valid: false, reason: "missing_landmarks" };
  }

  const lsVisRaw = lShoulder.visibility ?? joints33?.[11]?.visibility;
  const rsVisRaw = rShoulder.visibility ?? joints33?.[12]?.visibility;
  const lhVisRaw = lHip.visibility ?? joints33?.[23]?.visibility;
  const rhVisRaw = rHip.visibility ?? joints33?.[24]?.visibility;

  const hasAnyVisibility =
    typeof lsVisRaw === "number" ||
    typeof rsVisRaw === "number" ||
    typeof lhVisRaw === "number" ||
    typeof rhVisRaw === "number";

  if (hasAnyVisibility) {
    const shoulderVis = Math.max(lsVisRaw ?? 0, rsVisRaw ?? 0);
    const hipVis = Math.max(lhVisRaw ?? 0, rhVisRaw ?? 0);
    if (
      shoulderVis < MIN_TORSO_LANDMARK_VISIBILITY ||
      hipVis < MIN_TORSO_LANDMARK_VISIBILITY
    ) {
      return { valid: false, reason: "low_torso_visibility" };
    }
  }

  const target = joints33 && joints33.length >= 25 ? joints33 : landmarks2D;
  const tLs = target[11];
  const tRs = target[12];
  const tLh = target[23];
  const tRh = target[24];
  if (
    !tLs ||
    !tRs ||
    !tLh ||
    !tRh ||
    !Number.isFinite(tLs.x) ||
    !Number.isFinite(tLs.y) ||
    !Number.isFinite(tRs.x) ||
    !Number.isFinite(tRs.y) ||
    !Number.isFinite(tLh.x) ||
    !Number.isFinite(tLh.y) ||
    !Number.isFinite(tRh.x) ||
    !Number.isFinite(tRh.y)
  ) {
    return { valid: false, reason: "missing_landmarks" };
  }

  const sx = (tLs.x + tRs.x) / 2;
  const sy = (tLs.y + tRs.y) / 2;
  const hx = (tLh.x + tRh.x) / 2;
  const hy = (tLh.y + tRh.y) / 2;
  if (Math.hypot(sx - hx, hy - sy) < 1e-4) {
    return { valid: false, reason: "collapsed_torso_geometry" };
  }

  return { valid: true };
}

/**
 * Gövdenin dikey eksenle yaptığı eğim açısını derece cinsinden hesaplar.
 * 0° ≈ dik ayakta duruş, 90° ≈ yere tam yatay şınav/plank duruşu.
 */
export function computeTorsoTiltFromVerticalDeg(
  landmarks: PoseLandmark[]
): number | null {
  if (!landmarks || landmarks.length < 25) return null;
  const lShoulder = landmarks[11];
  const rShoulder = landmarks[12];
  const lHip = landmarks[23];
  const rHip = landmarks[24];
  if (!lShoulder || !rShoulder || !lHip || !rHip) return null;

  const shoulderVis = Math.max(
    lShoulder.visibility ?? 0.5,
    rShoulder.visibility ?? 0.5
  );
  const hipVis = Math.max(lHip.visibility ?? 0.5, rHip.visibility ?? 0.5);
  if (
    shoulderVis < MIN_TORSO_LANDMARK_VISIBILITY ||
    hipVis < MIN_TORSO_LANDMARK_VISIBILITY
  ) {
    return null;
  }

  const shoulderMidX = (lShoulder.x + rShoulder.x) / 2;
  const shoulderMidY = (lShoulder.y + rShoulder.y) / 2;
  const hipMidX = (lHip.x + rHip.x) / 2;
  const hipMidY = (lHip.y + rHip.y) / 2;

  const dx = Math.abs(shoulderMidX - hipMidX);
  const dy = Math.abs(hipMidY - shoulderMidY);
  if (dx + dy < 0.03) return null;

  return Math.round((Math.atan2(dx, Math.max(1e-4, dy)) * 180) / Math.PI);
}

/**
 * E-06: Omuz/kalça genişliğinin gövde boyuna oranından kameranın cepheye göre
 * tahmini sapma açısını (yaw) hesaplar ve branşa uygun konumlandırma önerisi üretir.
 */
export function assessCameraAngleQuality(
  landmarks: PoseLandmark[],
  exerciseId: ExerciseId,
  previousYawDeg?: number
): CameraAngleGuide | null {
  if (!landmarks || landmarks.length < 25) return null;
  const lShoulder = landmarks[11];
  const rShoulder = landmarks[12];
  const lHip = landmarks[23];
  const rHip = landmarks[24];
  if (!lShoulder || !rShoulder || !lHip || !rHip) return null;

  const minVis = Math.min(
    lShoulder.visibility ?? 0.5,
    rShoulder.visibility ?? 0.5,
    lHip.visibility ?? 0.5,
    rHip.visibility ?? 0.5
  );
  if (minVis < 0.2) return null;

  const shoulderSpan = Math.hypot(
    lShoulder.x - rShoulder.x,
    lShoulder.y - rShoulder.y
  );
  const hipSpan = Math.hypot(lHip.x - rHip.x, lHip.y - rHip.y);
  const shoulderMidX = (lShoulder.x + rShoulder.x) / 2;
  const shoulderMidY = (lShoulder.y + rShoulder.y) / 2;
  const hipMidX = (lHip.x + rHip.x) / 2;
  const hipMidY = (lHip.y + rHip.y) / 2;
  const torsoHeight = Math.hypot(shoulderMidX - hipMidX, shoulderMidY - hipMidY);

  if (torsoHeight < 0.06) return null;

  const widthToTorsoRatio = (shoulderSpan * 0.68 + hipSpan * 0.32) / torsoHeight;
  // Tam cephede tipik anatomik omuz/kalça-gövde oranı ~0.68; yan profilde ~0.16
  const cosApprox = clamp((widthToTorsoRatio - 0.16) / (0.68 - 0.16), 0, 1);
  const rawYawDeg = Math.round((Math.acos(cosApprox) * 180) / Math.PI);
  const estimatedYawDeg =
    typeof previousYawDeg === "number" && Number.isFinite(previousYawDeg)
      ? Math.round(previousYawDeg * 0.72 + rawYawDeg * 0.28)
      : rawYawDeg;

  const isHorizontal = HORIZONTAL_BRANCHES.has(exerciseId) || exerciseId === "situp";

  if (isHorizontal) {
    if (estimatedYawDeg >= 52) {
      return {
        estimatedYawDeg,
        status: "good",
        badgeLabel: `Yan Profil ~${estimatedYawDeg}°`,
        guidanceText: null,
      };
    }
    if (estimatedYawDeg >= 30) {
      return {
        estimatedYawDeg,
        status: "caution",
        badgeLabel: `Çapraz ~${estimatedYawDeg}°`,
        guidanceText: `Kamera ~${estimatedYawDeg}° çaprazda; yan profile biraz daha yaklaştırın.`,
      };
    }
    return {
      estimatedYawDeg,
      status: "warning",
      badgeLabel: `Cephe ~${estimatedYawDeg}°`,
      guidanceText: `Kamera ~${estimatedYawDeg}° karşı cephede; eklem açıları için yan profil çekim yapın.`,
    };
  }

  // Atış branşları (basketbol, tenis, dart)
  if (estimatedYawDeg <= 24) {
    return {
      estimatedYawDeg,
      status: "good",
      badgeLabel: `Cephe ~${estimatedYawDeg}°`,
      guidanceText: null,
    };
  }
  if (estimatedYawDeg <= 46) {
    return {
      estimatedYawDeg,
      status: "caution",
      badgeLabel: `Çapraz ~${estimatedYawDeg}°`,
      guidanceText: `Kamera ~${estimatedYawDeg}° çaprazda; atış kolu cephesine yaklaştırın.`,
    };
  }
  return {
    estimatedYawDeg,
    status: "warning",
    badgeLabel: `Yan Açıda ~${estimatedYawDeg}°`,
    guidanceText: `Kamera ~${estimatedYawDeg}° yan/çaprazda; daha doğru açı ölçümü için atış kolu cephesine alın.`,
  };
}

/**
 * E-04: Seçili branşa göre biyomekanik doğrulama kapısı.
 * Atış branşlarında aşırı gövde yataylığı (>42°), yetersiz dirsek hareket açıklığı (<15°)
 * veya bırakış geometrisi uyumsuzluğunu yakalayıp sahte rapor/puan üretimini durdurur.
 */
export function evaluateBranchValidationGate(input: {
  exerciseId: ExerciseId;
  samples: BranchValidationSample[];
  repCount: number;
  incompleteReps?: number;
  isFinalCheck?: boolean;
}): BranchGateDecision {
  const { exerciseId, samples, repCount, incompleteReps = 0, isFinalCheck = false } = input;
  if (samples.length < 20) {
    return {
      valid: true,
      stats: {
        sampleCount: samples.length,
        medianTorsoTiltDeg: 0,
        elbowRomDeg: null,
      },
    };
  }

  const tilts = samples.map((s) => s.torsoTiltDeg).filter(Number.isFinite);
  const medianTorsoTiltDeg = Math.round(computeMedian(tilts));

  const elbows = samples
    .map((s) => s.elbowAngleDeg)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const elbowRomDeg =
    elbows.length >= 10
      ? Math.round(Math.max(...elbows) - Math.min(...elbows))
      : null;

  const wristLifts = samples
    .map((s) => s.wristAboveShoulderDelta)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const maxWristLift =
    wristLifts.length >= 10 ? Math.max(...wristLifts) : null;

  if (THROWING_BRANCHES.has(exerciseId)) {
    // 1. Aşırı gövde yataylığı kontrolü (ör. atış branşında şınav/plank videosu)
    if (samples.length >= 25 && medianTorsoTiltDeg > 42) {
      return {
        valid: false,
        reasonCode: "horizontal_pose_in_throwing_branch",
        message: `Seçili atış branşı ile uyuşmayan yatay vücut duruşu algılandı (medyan gövde eğimi ${medianTorsoTiltDeg}° > 42°). Şınav veya plank videosu yüklüyorsanız ilgili branşı seçin.`,
        stats: {
          sampleCount: samples.length,
          medianTorsoTiltDeg,
          elbowRomDeg,
        },
      };
    }

    // 2. Final kontrolü: minimum dirsek hareket aralığı ve bırakış geometrisi
    if (isFinalCheck && samples.length >= 30) {
      if (elbowRomDeg !== null && elbowRomDeg < 15) {
        return {
          valid: false,
          reasonCode: "insufficient_elbow_rom",
          message: `Seçili atış branşı için yeterli dirsek hareket açıklığı tespit edilemedi (${elbowRomDeg}° < 15°). Lütfen atış/servis hareketi içeren bir video veya canlı pozisyon kullanın.`,
          stats: {
            sampleCount: samples.length,
            medianTorsoTiltDeg,
            elbowRomDeg,
          },
        };
      }

      if (
        (exerciseId === "basketball_ft" || exerciseId === "tennis_serve") &&
        repCount === 0 &&
        incompleteReps === 0 &&
        maxWristLift !== null &&
        maxWristLift < -0.06 &&
        (elbowRomDeg ?? 0) < 28
      ) {
        return {
          valid: false,
          reasonCode: "invalid_release_geometry",
          message:
            "Uygun bırakış geometrisi algılanamadı (atış kolu omuz hizasının üzerine yükselmedi). Doğru branşı seçtiğinizden ve atış hareketinin kadrajda olduğundan emin olun.",
          stats: {
            sampleCount: samples.length,
            medianTorsoTiltDeg,
            elbowRomDeg,
          },
        };
      }
    }
  }

  if (HORIZONTAL_BRANCHES.has(exerciseId) && samples.length >= 35) {
    if (medianTorsoTiltDeg < 22) {
      return {
        valid: false,
        reasonCode: "upright_pose_in_horizontal_branch",
        message: `Seçili yatay kuvvet branşı için vücut tamamen dik görünüyor (medyan eğim ${medianTorsoTiltDeg}°). Ayakta yapılan bir atış videosuysa ilgili branşı seçin.`,
        stats: {
          sampleCount: samples.length,
          medianTorsoTiltDeg,
          elbowRomDeg,
        },
      };
    }
  }

  return {
    valid: true,
    stats: {
      sampleCount: samples.length,
      medianTorsoTiltDeg,
      elbowRomDeg,
    },
  };
}
