import { describe, expect, it } from "vitest";
import { AdaptivePerformanceController } from "./adaptivePerformance";
import { BallDetectorWorkerClient } from "./ballDetectorWorkerClient";
import {
  BasketballShotReportAccumulator,
  createInitialBasketballTrackerState,
  runSharedBasketballFrameStep,
} from "./dualModeBasketballPipeline";
import { LiveCameraSource, UploadedVideoSource } from "./frameSource";
import type { JointMetricReading, PoseLandmark } from "./types";

function makeFrame(
  w: number,
  h: number,
  ball?: { x: number; y: number; radPx: number },
  withHoop = false
): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i += 1) {
    buf[i * 4] = 32;
    buf[i * 4 + 1] = 36;
    buf[i * 4 + 2] = 46;
    buf[i * 4 + 3] = 255;
  }
  if (withHoop) {
    // Panya + turuncu çember (üst sağ)
    for (let y = Math.floor(0.12 * h); y <= Math.floor(0.25 * h); y += 1) {
      for (let x = Math.floor(0.74 * w); x <= Math.floor(0.90 * w); x += 1) {
        const idx = (y * w + x) * 4;
        buf[idx] = 230;
        buf[idx + 1] = 234;
        buf[idx + 2] = 240;
      }
    }
    for (let y = Math.floor(0.25 * h); y <= Math.floor(0.275 * h); y += 1) {
      for (let x = Math.floor(0.74 * w); x <= Math.floor(0.90 * w); x += 1) {
        const idx = (y * w + x) * 4;
        buf[idx] = 230;
        buf[idx + 1] = 72;
        buf[idx + 2] = 28;
      }
    }
  }
  if (ball) {
    const cx = ball.x * w;
    const cy = ball.y * h;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= ball.radPx) {
          const idx = (y * w + x) * 4;
          buf[idx] = 232;
          buf[idx + 1] = 114;
          buf[idx + 2] = 30;
        }
      }
    }
  }
  return buf;
}

function makeLandmarks(): PoseLandmark[] {
  const lm: PoseLandmark[] = Array.from({ length: 33 }, () => ({
    x: 0.3,
    y: 0.5,
    z: 0,
    visibility: 0.95,
  }));
  lm[0] = { x: 0.3, y: 0.22, z: 0, visibility: 0.95 };
  lm[11] = { x: 0.26, y: 0.34, z: 0, visibility: 0.95 };
  lm[12] = { x: 0.34, y: 0.34, z: 0, visibility: 0.95 };
  lm[14] = { x: 0.38, y: 0.26, z: 0, visibility: 0.95 };
  lm[16] = { x: 0.36, y: 0.20, z: 0, visibility: 0.95 };
  lm[15] = { x: 0.24, y: 0.44, z: 0, visibility: 0.95 };
  return lm;
}

const sampleMetrics: JointMetricReading[] = [
  { id: "elbow", label: "Dirsek Açısı", angle: 162, unit: "°", targetMin: 70, targetMax: 105, status: "optimal", description: "" },
  { id: "knee", label: "Diz Açısı", angle: 158, unit: "°", targetMin: 100, targetMax: 135, status: "optimal", description: "" },
  { id: "shoulder", label: "Omuz Açısı", angle: 128, unit: "°", targetMin: 95, targetMax: 165, status: "optimal", description: "" },
];

describe("Aşama 2.5 Çift Modlu Basketbol Analiz Altyapısı", () => {
  it("1. LiveCameraSource ve UploadedVideoSource aynı girdi karesinde tutarlı FrameSample üretir", () => {
    const camVideo = {
      readyState: 4,
      videoWidth: 1280,
      videoHeight: 720,
      seeking: false,
      currentTime: 0,
    } as unknown as HTMLVideoElement;
    const camSource = new LiveCameraSource(camVideo);
    expect(camSource.isReady()).toBe(true);
    const camSample = camSource.pollFrame(2500);
    expect(camSample?.mode).toBe("camera");
    expect(camSample?.width).toBe(1280);
    expect(camSample?.height).toBe(720);

    const fileVideo = {
      readyState: 4,
      videoWidth: 1280,
      videoHeight: 720,
      seeking: false,
      currentTime: 0.033,
    } as unknown as HTMLVideoElement;
    const vidSource = new UploadedVideoSource(fileVideo);
    const s1 = vidSource.pollFrame();
    expect(s1?.mode).toBe("video");
    // Aynı currentTime tekrar okunmaz (gereksiz kare işleme engeli)
    expect(vidSource.pollFrame()).toBeNull();
    (fileVideo as { currentTime: number }).currentTime = 0.066;
    const s2 = vidSource.pollFrame();
    expect(s2?.timestampMs).toBeGreaterThan(s1!.timestampMs);
  });

  it("2. Ortak pipeline canlı kamera ve video modlarında aynı şut dizisi için tutarlı şut raporu üretir", () => {
    const lm = makeLandmarks();
    const seq = [
      { t: 1000, ball: { x: 0.36, y: 0.20, radPx: 5.5 } },
      { t: 1120, ball: { x: 0.44, y: 0.11, radPx: 5.5 } },
      { t: 1240, ball: { x: 0.56, y: 0.06, radPx: 5.5 } },
      { t: 1380, ball: { x: 0.82, y: 0.26, radPx: 5.5 } },
      { t: 1520, ball: { x: 0.83, y: 0.44, radPx: 5.5 } },
      { t: 1650, ball: { x: 0.83, y: 0.56, radPx: 5.5 } },
    ];

    const runForMode = (mode: "camera" | "video") => {
      let tracker = createInitialBasketballTrackerState();
      let prevLuma: Uint8ClampedArray | null = null;
      const curLuma = new Uint8ClampedArray(160 * 90);
      const acc = new BasketballShotReportAccumulator();

      for (const step of seq) {
        const rgba = makeFrame(160, 90, step.ball, true);
        const out = runSharedBasketballFrameStep({
          rgba,
          width: 160,
          height: 90,
          prevLuma,
          currentLumaOut: curLuma,
          dtMs: 120,
          timestampMs: step.t,
          tracker,
          landmarks: lm,
          activeSide: "right",
        });
        tracker = out.nextTracker;
        prevLuma = new Uint8ClampedArray(curLuma);
        acc.recordFrame({
          mode,
          tracker,
          metrics: sampleMetrics,
          torsoTiltDeg: 8,
          wristAboveShoulderDelta: 0.14,
          hasWorldLandmarks: false,
          cameraAngleGuide: {
            estimatedYawDeg: 48,
            status: "warning",
            badgeLabel: "Yan Açıda ~48°",
            guidanceText: "Kamera açısı yan.",
          },
        });
      }
      return acc.buildSummaryReport(mode, tracker, null);
    };

    const camSummary = runForMode("camera");
    const vidSummary = runForMode("video");

    expect(camSummary.totalShots).toBe(1);
    expect(vidSummary.totalShots).toBe(1);
    expect(camSummary.verifiedMadeCount).toBe(1);
    expect(vidSummary.verifiedMadeCount).toBe(1);
    expect(camSummary.shots[0].elbowAngleAtReleaseDeg).toBe(
      vidSummary.shots[0].elbowAngleAtReleaseDeg
    );
    expect(camSummary.shots[0].measurementDimension).toBe("2D_tahmini");
    expect(camSummary.shots[0].angleReliabilityWarning).toContain("Kamera açısı yetersiz");
  });

  it("3. Pota görünmediğinde şutu asla isabetli/isabetsiz uydurmaz ('Doğrulanamadı' ve isPredictedOnly=true)", () => {
    const lm = makeLandmarks();
    let tracker = createInitialBasketballTrackerState();
    let prevLuma: Uint8ClampedArray | null = null;
    const curLuma = new Uint8ClampedArray(160 * 90);
    const acc = new BasketballShotReportAccumulator();

    for (const [t, x, y] of [
      [1000, 0.36, 0.20],
      [1140, 0.48, 0.10],
      [1280, 0.64, 0.08],
      [2500, -1, -1],
    ] as const) {
      const rgba = makeFrame(
        160,
        90,
        x >= 0 ? { x, y, radPx: 5.5 } : undefined,
        false
      );
      const out = runSharedBasketballFrameStep({
        rgba,
        width: 160,
        height: 90,
        prevLuma,
        currentLumaOut: curLuma,
        dtMs: 140,
        timestampMs: t,
        tracker,
        landmarks: lm,
        activeSide: "right",
      });
      tracker = out.nextTracker;
      prevLuma = new Uint8ClampedArray(curLuma);
      acc.recordFrame({
        mode: "video",
        tracker,
        metrics: sampleMetrics,
        torsoTiltDeg: 9,
        wristAboveShoulderDelta: 0.12,
        hasWorldLandmarks: true,
        cameraAngleGuide: null,
      });
    }

    const summary = acc.buildSummaryReport("video", tracker, null);
    expect(summary.totalShots).toBe(1);
    expect(summary.verifiedMadeCount).toBe(0);
    expect(summary.unverifiedCount).toBe(1);
    expect(summary.shots[0].outcome).toBe("unverified");
    expect(summary.shots[0].outcomeLabel).toBe("Doğrulanamadı");
    expect(summary.shots[0].isPredictedOnly).toBe(true);
    expect(summary.shots[0].measurementDimension).toBe("3D_world");
  });

  it("4. Düşük donanımda (<=4 çekirdek veya yavaş işlem) hedef FPS ve örnekleme çözünürlüğünü düşürür", () => {
    const lowPc = new AdaptivePerformanceController(2);
    expect(lowPc.getTelemetry().qualityTier).toBe("low");
    expect(lowPc.getTelemetry().targetFps).toBe(15);
    expect(lowPc.getTelemetry().sampleWidth).toBe(128);

    expect(lowPc.shouldProcessFrame(1000)).toBe(true);
    lowPc.recordFrameProcessed(1000, 12);
    // 20ms sonra (<66.7ms) gereksiz kare atlanır
    expect(lowPc.shouldProcessFrame(1020)).toBe(false);
    expect(lowPc.getTelemetry().skippedFrames).toBe(1);

    // Yüksek donanımda işlem süresi yükselirse otomatik kalite düşürür
    const slowPc = new AdaptivePerformanceController(8);
    expect(slowPc.getTelemetry().qualityTier).toBe("high");
    for (let i = 0; i < 10; i += 1) {
      slowPc.recordFrameProcessed(1000 + i * 60, 55);
    }
    expect(slowPc.getTelemetry().qualityTier).toBe("balanced");
  });

  it("5. Farklı çözünürlüklerde (96x54, 160x90, 240x135) normalize top koordinatlarını korur", () => {
    const lm = makeLandmarks();
    const client = new BallDetectorWorkerClient(false);

    for (const [w, h, rad] of [
      [96, 54, 3.6],
      [160, 90, 5.5],
      [240, 135, 8.2],
    ]) {
      client.resetHistory();
      const rgba = makeFrame(w, h, { x: 0.62, y: 0.28, radPx: rad }, false);
      const res = client.submitOrDetectSync({
        rgba,
        width: w,
        height: h,
        dtMs: 33,
        hints: { wrist: lm[16], nose: lm[0] },
      });
      expect(res.result?.ball).not.toBeNull();
      expect(Math.hypot(res.result!.ball!.x - 0.62, res.result!.ball!.y - 0.28)).toBeLessThan(0.05);
    }
    client.dispose();
  });

  it("6. E-08: İsabetli şut raporunda yapıcı geliştirme notu, kaçan şut raporunda doğrudan teknik düzeltme üretir", () => {
    const acc = new BasketballShotReportAccumulator();
    const lowKneeMetrics: JointMetricReading[] = [
      { id: "elbow", label: "Dirsek Açısı", angle: 162, unit: "°", targetMin: 70, targetMax: 105, status: "optimal", description: "" },
      { id: "knee", label: "Diz Açısı", angle: 125, unit: "°", targetMin: 100, targetMax: 135, status: "optimal", description: "" },
      { id: "shoulder", label: "Omuz Açısı", angle: 128, unit: "°", targetMin: 95, targetMax: 165, status: "optimal", description: "" },
    ];

    const baseTracker = createInitialBasketballTrackerState();
    const madeTracker = {
      ...baseTracker,
      status: "in_flight" as const,
      lastShot: {
        id: 1,
        startedAtMs: 1000,
        endedAtMs: 1600,
        startPoint: { x: 0.36, y: 0.2, tMs: 1000 },
        releasePoint: { x: 0.44, y: 0.12, tMs: 1120 },
        peakPoint: { x: 0.52, y: 0.04, tMs: 1240 },
        endPoint: { x: 0.83, y: 0.56, tMs: 1600 },
        pointCount: 6,
        launchAngleDeg: 52,
        hoopVisible: true,
        outcome: "verified_made" as const,
        outcomeLabel: "İsabet" as const,
        trajectory: [],
      },
    };
    const missedTracker = {
      ...madeTracker,
      lastShot: {
        ...madeTracker.lastShot,
        id: 2,
        outcome: "verified_missed" as const,
        outcomeLabel: "İsabet Yok" as const,
      },
    };

    acc.recordFrame({
      mode: "video",
      tracker: madeTracker,
      metrics: lowKneeMetrics,
      torsoTiltDeg: 8,
      wristAboveShoulderDelta: 0.14,
      hasWorldLandmarks: true,
      cameraAngleGuide: null,
    });
    const shots = acc.recordFrame({
      mode: "video",
      tracker: missedTracker,
      metrics: lowKneeMetrics,
      torsoTiltDeg: 8,
      wristAboveShoulderDelta: 0.14,
      hasWorldLandmarks: true,
      cameraAngleGuide: null,
    });

    expect(shots).toHaveLength(2);
    expect(shots[0].outcomeLabel).toBe("İsabet");
    expect(shots[0].coordinationNote).toContain("İsabetli şut; bir sonraki atışta");
    expect(shots[1].outcomeLabel).toBe("İsabet Yok");
    expect(shots[1].coordinationNote).toContain("diz açılımı sınırlı kaldı");
  });
});
