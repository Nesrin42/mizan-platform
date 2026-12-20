import { BIOMECHANICS_THRESHOLDS } from "./biomechanicsThresholds";
import {
  DEFAULT_CURVE_POINTS,
  extractPrimaryAngleCurveFromFrames,
  resampleAngleCurve,
} from "./calibration";
import type {
  CalibrationProfileRecord,
  ExerciseId,
  RecordedSkeletonFrame,
} from "./types";

export interface DtwReferenceComparison {
  similarityScore: number; // 0..100
  meanAbsErrorDeg: number;
  timingOffsetFrames: number; // >0 geç kalma, <0 erken başlama, 0 senkron
  pathLength: number;
  referenceSource: "personal_calibration" | "ideal_template";
  summaryTr: string;
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Her branş için BIOMECHANICS_THRESHOLDS hedeflerinden türetilmiş
 * 24 noktalı ideal referans açı eğrisi şablonu döndürür.
 */
export function getDefaultReferenceCurveForExercise(
  exerciseId: ExerciseId
): number[] {
  switch (exerciseId) {
    case "basketball_ft": {
      const bt = BIOMECHANICS_THRESHOLDS.basketball_ft;
      const loadMid = (bt.loadElbowMin + bt.loadElbowMax) * 0.5; // ~87.5°
      const release = Math.min(172, bt.releaseElbowMin + 22); // ~167°
      return resampleAngleCurve(
        [loadMid - 4, loadMid, loadMid + 8, 125, 152, release, release - 3],
        DEFAULT_CURVE_POINTS
      );
    }
    case "tennis_serve": {
      const tt = BIOMECHANICS_THRESHOLDS.tennis_serve;
      const contact = (tt.contactElbowMin + tt.contactElbowMax) * 0.5; // ~170°
      const follow = tt.followThroughElbowMax - 15; // ~130°
      return resampleAngleCurve(
        [105, 88, 128, contact, contact - 5, follow],
        DEFAULT_CURVE_POINTS
      );
    }
    case "dart_throw": {
      const dt = BIOMECHANICS_THRESHOLDS.dart_throw;
      const back = (dt.setBackElbowMin + dt.setBackElbowMax) * 0.5; // ~80°
      const rel = Math.min(168, dt.releaseElbowMin + 12); // ~157°
      return resampleAngleCurve(
        [95, back, back - 4, 108, rel, rel + 4],
        DEFAULT_CURVE_POINTS
      );
    }
    case "pushup": {
      const pt = BIOMECHANICS_THRESHOLDS.pushup;
      const bottom = (pt.elbowTargetMin + pt.elbowTargetMax) * 0.5; // ~85°
      return resampleAngleCurve(
        [pt.readyThreshold + 18, pt.descentEnterThreshold, bottom + 12, bottom, bottom + 15, pt.descentEnterThreshold, pt.readyThreshold + 18],
        DEFAULT_CURVE_POINTS
      );
    }
    case "situp": {
      const st = BIOMECHANICS_THRESHOLDS.situp;
      const crunch = (st.torsoTargetMin + st.torsoTargetMax) * 0.5; // ~58.5°
      return resampleAngleCurve(
        [st.readyThreshold + 16, st.descentEnterThreshold, crunch, st.descentEnterThreshold, st.readyThreshold + 16],
        DEFAULT_CURVE_POINTS
      );
    }
    case "plank": {
      const pkt = BIOMECHANICS_THRESHOLDS.plank;
      const ideal = (pkt.torsoTargetMin + pkt.torsoTargetMax) * 0.5; // ~166°
      return Array.from({ length: DEFAULT_CURVE_POINTS }, () => ideal);
    }
  }
}

/**
 * İki eklem açısı zaman serisini (kullanıcı vs. referans) Dynamic Time Warping (DTW)
 * ile hizalayarak benzerlik puanı (0–100), ortalama mutlak derece hatası,
 * zamanlama kayması (erken/geç kalma) ve Türkçe özet üretir.
 */
export function compareCurvesWithDtw(
  userAngles: number[],
  referenceAngles: number[],
  options?: {
    referenceSource?: "personal_calibration" | "ideal_template";
  }
): DtwReferenceComparison | null {
  const user = userAngles.filter((v) => Number.isFinite(v));
  const ref = referenceAngles.filter((v) => Number.isFinite(v));

  if (user.length < 2 || ref.length < 2) {
    return null;
  }

  const n = user.length;
  const m = ref.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () =>
    Array.from({ length: m + 1 }, () => Number.POSITIVE_INFINITY)
  );
  // Geri izleme yönü: 1 = diag (i-1,j-1), 2 = up (i-1,j), 3 = left (i,j-1)
  const back: Uint8Array[] = Array.from(
    { length: n + 1 },
    () => new Uint8Array(m + 1)
  );

  dp[0][0] = 0;

  for (let i = 1; i <= n; i += 1) {
    for (let j = 1; j <= m; j += 1) {
      const cost = Math.abs(user[i - 1] - ref[j - 1]);
      const diag = dp[i - 1][j - 1];
      const up = dp[i - 1][j];
      const left = dp[i][j - 1];

      if (diag <= up && diag <= left) {
        dp[i][j] = cost + diag;
        back[i][j] = 1;
      } else if (up <= left) {
        dp[i][j] = cost + up;
        back[i][j] = 2;
      } else {
        dp[i][j] = cost + left;
        back[i][j] = 3;
      }
    }
  }

  // En iyi hizalama yolunu geriye doğru izle ve zamanlama kaymasını hesapla
  let ci = n;
  let cj = m;
  let pathLength = 0;
  let offsetSum = 0;

  while (ci > 0 && cj > 0) {
    const uNormIdx = ((ci - 1) * (m - 1)) / Math.max(1, n - 1);
    const rIdx = cj - 1;
    // Kullanıcı aynı faza referanstan daha sonraki örnekte ulaşıyorsa pozitif (geç kalma)
    offsetSum += uNormIdx - rIdx;
    pathLength += 1;

    const dir = back[ci][cj];
    if (dir === 1) {
      ci -= 1;
      cj -= 1;
    } else if (dir === 2) {
      ci -= 1;
    } else if (dir === 3) {
      cj -= 1;
    } else {
      break;
    }
  }

  const safePathLen = Math.max(1, pathLength);
  const meanAbsErrorDeg = round1(dp[n][m] / safePathLen);
  const similarityScore = clamp(
    Math.round(100 - meanAbsErrorDeg * 2.4),
    0,
    100
  );
  const timingOffsetFrames = Math.round(offsetSum / safePathLen);
  const referenceSource = options?.referenceSource ?? "ideal_template";

  let timingText = "tempo dengeli";
  if (timingOffsetFrames >= 2) {
    timingText = `~${timingOffsetFrames} kare geç kalma`;
  } else if (timingOffsetFrames <= -2) {
    timingText = `~${Math.abs(timingOffsetFrames)} kare erken başlama`;
  }

  const summaryTr = `Referans eğriyle %${similarityScore} uyum (ort. ${meanAbsErrorDeg}° sapma, ${timingText}).`;

  return {
    similarityScore,
    meanAbsErrorDeg,
    timingOffsetFrames,
    pathLength: safePathLen,
    referenceSource,
    summaryTr,
  };
}

/**
 * Kaydedilen iskelet karelerini kişisel kalibrasyon eğrisi veya branş referans şablonu ile DTW üzerinden karşılaştırır.
 */
export function compareFramesWithReferenceDtw(
  frames: RecordedSkeletonFrame[] | undefined,
  exerciseId: ExerciseId,
  calibrationProfile?: CalibrationProfileRecord | null
): DtwReferenceComparison | null {
  const userCurve = extractPrimaryAngleCurveFromFrames(
    frames,
    exerciseId,
    DEFAULT_CURVE_POINTS
  );
  if (userCurve.length < 2) {
    return null;
  }

  const hasPersonal =
    calibrationProfile?.exerciseKey === exerciseId &&
    Array.isArray(calibrationProfile.referenceCurve) &&
    calibrationProfile.referenceCurve.length >= 4;

  const refCurve = hasPersonal
    ? calibrationProfile!.referenceCurve!
    : getDefaultReferenceCurveForExercise(exerciseId);

  return compareCurvesWithDtw(userCurve, refCurve, {
    referenceSource: hasPersonal ? "personal_calibration" : "ideal_template",
  });
}
