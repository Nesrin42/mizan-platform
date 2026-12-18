import { segmentActiveWindow } from "./filters";

export interface VideoFrameTelemetry {
  timeSec: number;
  primaryAngle: number;
  wristSpeedNorm: number;
  score: number;
  metricAngles: Record<string, number>;
}

export interface SegmentedMetricStat {
  sum: number;
  count: number;
  min: number;
  max: number;
}

export interface ActiveVideoWindowSummary {
  trimmed: boolean;
  startSec: number;
  endSec: number;
  totalDurationSec: number;
  activeFrameCount: number;
  totalFrameCount: number;
}

export interface SegmentedVideoMetricsResult {
  windowSummary: ActiveVideoWindowSummary;
  avgScore: number;
  avgPrimary: number | null;
  metricStats: Record<string, SegmentedMetricStat>;
}

function findActiveWristSpan(
  frames: VideoFrameTelemetry[],
  minFrames = 3,
  padFrames = 3
): { startIndex: number; endIndex: number; isActive: boolean } {
  const n = frames.length;
  if (n < 3) {
    return { startIndex: 0, endIndex: Math.max(0, n - 1), isActive: false };
  }

  let peakSpeed = 0;
  for (const f of frames) {
    if (f.wristSpeedNorm > peakSpeed) peakSpeed = f.wristSpeedNorm;
  }

  const threshold = Math.max(0.22, peakSpeed * 0.16);
  let first = -1;
  let last = -1;
  let streak = 0;

  for (let i = 1; i < n; i++) {
    if (frames[i].wristSpeedNorm >= threshold) {
      streak += 1;
      if (streak >= minFrames && first === -1) {
        first = i - streak + 1;
      }
      if (streak >= minFrames) {
        last = i;
      }
    } else {
      streak = 0;
    }
  }

  if (first === -1 || last === -1) {
    return { startIndex: 0, endIndex: n - 1, isActive: false };
  }

  return {
    startIndex: Math.max(0, first - padFrames),
    endIndex: Math.min(n - 1, last + padFrames),
    isActive: true,
  };
}

/**
 * Video yükleme modunda eklem açısal hızı ve bilek-dirsek hareket enerjisine göre
 * başlangıç/bitişteki boş bekleme karelerini dışarıda bırakarak aktif hareket penceresini hesaplar.
 */
export function segmentActiveVideoFrames(
  frames: VideoFrameTelemetry[]
): SegmentedVideoMetricsResult {
  const n = frames.length;
  if (n === 0) {
    return {
      windowSummary: {
        trimmed: false,
        startSec: 0,
        endSec: 0,
        totalDurationSec: 0,
        activeFrameCount: 0,
        totalFrameCount: 0,
      },
      avgScore: 0,
      avgPrimary: null,
      metricStats: {},
    };
  }

  const firstTime = frames[0].timeSec;
  const lastTime = frames[n - 1].timeSec;
  const totalSpanSec = Math.max(0.2, lastTime - firstTime);

  let startIndex = 0;
  let endIndex = n - 1;
  let trimmed = false;

  if (n >= 8) {
    const sampleRateHz = Math.min(60, Math.max(5, n / totalSpanSec));
    const angleSeg = segmentActiveWindow(
      frames.map((f) => f.primaryAngle),
      {
        sampleRateHz,
        velocityThresholdDegPerSec: 16,
        minActiveFrames: 4,
        padFrames: 3,
      }
    );
    const wristSeg = findActiveWristSpan(frames, 3, 3);

    if (angleSeg.isActive && wristSeg.isActive) {
      startIndex = Math.min(angleSeg.startIndex, wristSeg.startIndex);
      endIndex = Math.max(angleSeg.endIndex, wristSeg.endIndex);
    } else if (angleSeg.isActive) {
      startIndex = angleSeg.startIndex;
      endIndex = angleSeg.endIndex;
    } else if (wristSeg.isActive) {
      startIndex = wristSeg.startIndex;
      endIndex = wristSeg.endIndex;
    }

    if (endIndex - startIndex + 1 < 4) {
      startIndex = 0;
      endIndex = n - 1;
    } else {
      trimmed = startIndex > 0 || endIndex < n - 1;
    }
  }

  const activeFrames = frames.slice(startIndex, endIndex + 1);
  let scoreSum = 0;
  let scoreCount = 0;
  let primarySum = 0;
  let primaryCount = 0;
  const metricStats: Record<string, SegmentedMetricStat> = {};

  for (const frame of activeFrames) {
    if (frame.score > 0) {
      scoreSum += frame.score;
      scoreCount += 1;
    }
    if (Number.isFinite(frame.primaryAngle)) {
      primarySum += frame.primaryAngle;
      primaryCount += 1;
    }
    for (const [metricId, angle] of Object.entries(frame.metricAngles)) {
      if (!Number.isFinite(angle)) continue;
      const existing = metricStats[metricId];
      if (!existing) {
        metricStats[metricId] = {
          sum: angle,
          count: 1,
          min: angle,
          max: angle,
        };
      } else {
        existing.sum += angle;
        existing.count += 1;
        if (angle < existing.min) existing.min = angle;
        if (angle > existing.max) existing.max = angle;
      }
    }
  }

  return {
    windowSummary: {
      trimmed,
      startSec: Number(frames[startIndex].timeSec.toFixed(1)),
      endSec: Number(frames[endIndex].timeSec.toFixed(1)),
      totalDurationSec: Number(lastTime.toFixed(1)),
      activeFrameCount: activeFrames.length,
      totalFrameCount: n,
    },
    avgScore: scoreCount > 0 ? Math.round(scoreSum / scoreCount) : 0,
    avgPrimary:
      primaryCount > 0 ? Math.round(primarySum / primaryCount) : null,
    metricStats,
  };
}
