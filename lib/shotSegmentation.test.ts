import { describe, expect, it } from "vitest";
import {
  alignSkeletonFramesToActiveWindow,
  segmentActiveVideoFrames,
  type VideoFrameTelemetry,
} from "./shotSegmentation";
import type { RecordedSkeletonFrame } from "./types";

describe("segmentActiveVideoFrames aktif şut penceresi segmentasyonu", () => {
  it("baştaki ve sondaki boş bekleme karelerini dışarıda bırakıp yalnızca aktif atış penceresini puanlar", () => {
    const frames: VideoFrameTelemetry[] = [];
    const dt = 1 / 30;

    // 0.0s - 0.9s (28 kare): bekleme / yürüme (düşük skor 48)
    for (let i = 0; i < 28; i++) {
      frames.push({
        timeSec: i * dt,
        primaryAngle: 170,
        wristSpeedNorm: 0.04,
        score: 48,
        metricAngles: { elbow: 170, knee: 172 },
      });
    }

    // 0.93s - 1.6s (21 kare): aktif şut (yüksek açısal/bilek hızı ve yüksek form skoru 92)
    const activeAngles = [
      165, 145, 118, 92, 85, 88, 102, 126, 150, 168, 174, 176, 172, 165, 140,
      115, 95, 112, 142, 166, 172,
    ];
    for (let j = 0; j < activeAngles.length; j++) {
      const idx = 28 + j;
      frames.push({
        timeSec: idx * dt,
        primaryAngle: activeAngles[j],
        wristSpeedNorm: 0.95,
        score: 92,
        metricAngles: { elbow: activeAngles[j], knee: 122 },
      });
    }

    // 1.63s - 2.5s (28 kare): bitiş sonrası bekleme (düşük skor 44)
    for (let k = 0; k < 28; k++) {
      const idx = 49 + k;
      frames.push({
        timeSec: idx * dt,
        primaryAngle: 172,
        wristSpeedNorm: 0.03,
        score: 44,
        metricAngles: { elbow: 172, knee: 174 },
      });
    }

    const res = segmentActiveVideoFrames(frames);

    expect(res.windowSummary.trimmed).toBe(true);
    expect(res.windowSummary.startSec).toBeGreaterThanOrEqual(0.7);
    expect(res.windowSummary.endSec).toBeLessThanOrEqual(1.9);
    expect(res.windowSummary.activeFrameCount).toBeLessThan(
      res.windowSummary.totalFrameCount
    );
    expect(res.avgScore).toBeGreaterThanOrEqual(82);
    expect(res.metricStats.knee.count).toBe(res.windowSummary.activeFrameCount);
    expect(
      Math.round(res.metricStats.knee.sum / res.metricStats.knee.count)
    ).toBeLessThan(145);
  });

  it("kısa veya tamamen durağan kliplerde veriyi kaybetmeden güvenli fallback yapar", () => {
    const shortFrames: VideoFrameTelemetry[] = [
      {
        timeSec: 0,
        primaryAngle: 90,
        wristSpeedNorm: 0.02,
        score: 80,
        metricAngles: { elbow: 90 },
      },
      {
        timeSec: 0.1,
        primaryAngle: 91,
        wristSpeedNorm: 0.02,
        score: 82,
        metricAngles: { elbow: 91 },
      },
    ];

    const res = segmentActiveVideoFrames(shortFrames);
    expect(res.windowSummary.trimmed).toBe(false);
    expect(res.windowSummary.activeFrameCount).toBe(2);
    expect(res.avgScore).toBe(81);
  });

  it("skeletonFrames zaman damgalarını video aktif penceresine hizalar ve eski/sıradışı kareleri eler", () => {
    const mkFrame = (tMs: number): RecordedSkeletonFrame => ({
      tMs,
      joints: Array.from({ length: 33 }, () => [0.5, 0.5, 0]),
      activeSide: "right",
      hasWarning: false,
      formScore: 88,
    });

    const rawFrames: RecordedSkeletonFrame[] = [
      mkFrame(-50),     // geçersiz negatif zaman damgası
      mkFrame(200),     // aktif pencere öncesi (yürüme)
      mkFrame(800),     // aktif pencere öncesi
      mkFrame(1200),    // aktif pencere içi
      mkFrame(1200),    // mükerrer zaman damgası
      mkFrame(1100),    // geriye dönük zaman damgası
      mkFrame(1500),    // aktif pencere içi
      mkFrame(2100),    // aktif pencere içi
      mkFrame(2900),    // aktif pencere sonrası (bekleme)
    ];

    const aligned = alignSkeletonFramesToActiveWindow(rawFrames, {
      trimmed: true,
      startSec: 1.0,
      endSec: 2.2,
      totalDurationSec: 3.0,
      activeFrameCount: 25,
      totalFrameCount: 60,
    });

    expect(aligned.droppedInvalidTimestampCount).toBe(3); // -50, dup 1200, backward 1100
    expect(aligned.droppedOutsideWindowCount).toBe(3);    // 200, 800, 2900
    expect(aligned.alignedFrames.map((f) => f.tMs)).toEqual([1200, 1500, 2100]);
  });
});
