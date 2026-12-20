export type PerformanceQualityTier = "high" | "balanced" | "low";

export interface PerformanceTelemetry {
  qualityTier: PerformanceQualityTier;
  targetFps: number;
  measuredFps: number | null;
  avgProcessMs: number;
  sampleWidth: number;
  sampleHeight: number;
  skippedFrames: number;
  workerEnabled: boolean;
  trackingLossEvents: number;
}

const TIER_CONFIG: Record<
  PerformanceQualityTier,
  { targetFps: number; sampleWidth: number; sampleHeight: number }
> = {
  high: { targetFps: 30, sampleWidth: 160, sampleHeight: 90 },
  balanced: { targetFps: 24, sampleWidth: 160, sampleHeight: 90 },
  low: { targetFps: 15, sampleWidth: 128, sampleHeight: 72 },
};

export function detectHardwareQualityTier(
  hardwareConcurrency?: number
): PerformanceQualityTier {
  const cores =
    typeof hardwareConcurrency === "number"
      ? hardwareConcurrency
      : typeof navigator !== "undefined" &&
        typeof navigator.hardwareConcurrency === "number"
      ? navigator.hardwareConcurrency
      : 6;

  if (cores <= 4) return "low";
  if (cores <= 7) return "balanced";
  return "high";
}

/**
 * Donanım çekirdek sayısı ve ölçülen kare işlem süresine göre
 * hedef FPS ve örnekleme çözünürlüğünü dinamik ayarlar.
 */
export class AdaptivePerformanceController {
  private initialTier: PerformanceQualityTier;
  private tier: PerformanceQualityTier;
  private recentDurationsMs: number[] = [];
  private lastProcessedAtMs = 0;
  private skippedFrames = 0;
  private workerEnabled = false;
  private trackingLossEvents = 0;
  private measuredFps: number | null = null;

  constructor(hardwareConcurrency?: number) {
    this.initialTier = detectHardwareQualityTier(hardwareConcurrency);
    this.tier = this.initialTier;
  }

  setWorkerEnabled(enabled: boolean): void {
    this.workerEnabled = enabled;
  }

  setMeasuredFps(fps: number | null): void {
    this.measuredFps = fps;
  }

  setTrackingLossEvents(count: number): void {
    this.trackingLossEvents = count;
  }

  getTargetIntervalMs(): number {
    return 1000 / TIER_CONFIG[this.tier].targetFps;
  }

  shouldProcessFrame(nowMs: number, ignoreBudget = false): boolean {
    if (ignoreBudget || this.lastProcessedAtMs === 0) {
      return true;
    }
    const elapsed = nowMs - this.lastProcessedAtMs;
    if (elapsed + 2 < this.getTargetIntervalMs()) {
      this.skippedFrames += 1;
      return false;
    }
    return true;
  }

  recordFrameProcessed(nowMs: number, durationMs: number): void {
    this.lastProcessedAtMs = nowMs;
    this.recentDurationsMs.push(Math.max(0, durationMs));
    if (this.recentDurationsMs.length > 24) {
      this.recentDurationsMs.shift();
    }

    if (this.recentDurationsMs.length >= 8) {
      const avg = this.getAvgProcessMs();
      if (avg > 45 && this.tier === "high") {
        this.tier = "balanced";
      } else if (avg > 56 && this.tier === "balanced") {
        this.tier = "low";
      } else if (avg < 18 && this.tier === "low" && this.initialTier !== "low") {
        this.tier = "balanced";
      }
    }
  }

  getAvgProcessMs(): number {
    if (this.recentDurationsMs.length === 0) return 0;
    const sum = this.recentDurationsMs.reduce((a, b) => a + b, 0);
    return Number((sum / this.recentDurationsMs.length).toFixed(2));
  }

  getTelemetry(): PerformanceTelemetry {
    const cfg = TIER_CONFIG[this.tier];
    return {
      qualityTier: this.tier,
      targetFps: cfg.targetFps,
      measuredFps: this.measuredFps,
      avgProcessMs: this.getAvgProcessMs(),
      sampleWidth: cfg.sampleWidth,
      sampleHeight: cfg.sampleHeight,
      skippedFrames: this.skippedFrames,
      workerEnabled: this.workerEnabled,
      trackingLossEvents: this.trackingLossEvents,
    };
  }

  reset(): void {
    this.tier = this.initialTier;
    this.recentDurationsMs = [];
    this.lastProcessedAtMs = 0;
    this.skippedFrames = 0;
    this.trackingLossEvents = 0;
    this.measuredFps = null;
  }
}
