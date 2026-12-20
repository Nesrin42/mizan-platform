export type FrameSourceMode = "camera" | "video";

export interface FrameSample {
  mode: FrameSourceMode;
  timestampMs: number;
  videoTimeSec: number;
  width: number;
  height: number;
  isNewFrame: boolean;
}

export interface FrameSource {
  readonly mode: FrameSourceMode;
  isReady(): boolean;
  pollFrame(nowMs: number): FrameSample | null;
  resetClock(): void;
  release(): void;
}

/**
 * Canlı kamera (getUserMedia -> HTMLVideoElement) kare kaynağı.
 */
export class LiveCameraSource implements FrameSource {
  readonly mode: FrameSourceMode = "camera";
  private readonly video: HTMLVideoElement;

  constructor(video: HTMLVideoElement) {
    this.video = video;
  }

  isReady(): boolean {
    return (
      this.video.readyState >= 2 &&
      this.video.videoWidth > 0 &&
      this.video.videoHeight > 0
    );
  }

  pollFrame(nowMs: number): FrameSample | null {
    if (!this.isReady()) return null;
    return {
      mode: "camera",
      timestampMs: nowMs,
      videoTimeSec: 0,
      width: this.video.videoWidth,
      height: this.video.videoHeight,
      isNewFrame: true,
    };
  }

  resetClock(): void {
    // Canlı kamera duvar saati kullanır
  }

  release(): void {
    // Akış kapatma üst kancada stopMediaTracks ile yönetilir
  }
}

/**
 * Yüklenen MP4/WebM/MOV video kare kaynağı.
 * Monoton zaman damgası üretir ve aynı karenin tekrar işlenmesini engeller.
 */
export class UploadedVideoSource implements FrameSource {
  readonly mode: FrameSourceMode = "video";
  private readonly video: HTMLVideoElement;
  private lastVideoTime = -1;
  private evalClockMs = 1000;
  private activeDurationMs = 0;

  constructor(video: HTMLVideoElement) {
    this.video = video;
  }

  isReady(): boolean {
    return (
      this.video.readyState >= 2 &&
      this.video.videoWidth > 0 &&
      this.video.videoHeight > 0 &&
      !this.video.seeking
    );
  }

  pollFrame(): FrameSample | null {
    if (!this.isReady()) return null;
    const curTime = this.video.currentTime;
    if (curTime === this.lastVideoTime) return null;

    const prevTime = this.lastVideoTime;
    this.lastVideoTime = curTime;

    const rawDeltaSec = prevTime >= 0 ? curTime - prevTime : 0;
    const isForward = rawDeltaSec > 0 && rawDeltaSec <= 0.5;
    const stepMs = isForward ? Math.max(1, Math.round(rawDeltaSec * 1000)) : 16;

    this.evalClockMs += stepMs;
    if (isForward) {
      this.activeDurationMs += stepMs;
    }

    return {
      mode: "video",
      timestampMs: this.evalClockMs,
      videoTimeSec: Number.isFinite(curTime) ? curTime : this.activeDurationMs / 1000,
      width: this.video.videoWidth,
      height: this.video.videoHeight,
      isNewFrame: true,
    };
  }

  getActiveDurationMs(): number {
    return this.activeDurationMs;
  }

  resetClock(): void {
    this.lastVideoTime = -1;
    this.evalClockMs = 1000;
    this.activeDurationMs = 0;
  }

  release(): void {
    this.resetClock();
  }
}

export function createFrameSource(
  mode: FrameSourceMode,
  video: HTMLVideoElement
): FrameSource {
  return mode === "video"
    ? new UploadedVideoSource(video)
    : new LiveCameraSource(video);
}
