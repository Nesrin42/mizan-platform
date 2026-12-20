import {
  defaultBasketballDetectorService,
  type BallDetectorHints,
  type BasketballDetectionFrameResult,
} from "./basketballDetectorService";
import type { BallWorkerResponse } from "../workers/ballDetection.worker";

/**
 * Ağır piksel tabanlı top algılamayı tarayıcı Web Worker üzerinde yürüten istemci.
 * Worker desteklenmiyorsa (SSR/Node veya kısıtlı ortam) ana iş parçacığında güvenli yedeğe düşer.
 */
export class BallDetectorWorkerClient {
  private worker: Worker | null = null;
  private busy = false;
  private nextRequestId = 1;
  private latestResult: BasketballDetectionFrameResult | null = null;
  private lastWorkerProcessMs = 0;
  private resetPending = true;

  // Ana iş parçacığı yedeği için yeniden kullanılabilir tamponlar
  private fallbackPrevLuma: Uint8ClampedArray | null = null;
  private fallbackCurLuma: Uint8ClampedArray | null = null;
  private fallbackHasPrev = false;

  constructor(enableWorker = true) {
    if (enableWorker && typeof Worker !== "undefined") {
      try {
        this.worker = new Worker(
          new URL("../workers/ballDetection.worker.ts", import.meta.url),
          { type: "module" }
        );
        this.worker.onmessage = (event: MessageEvent<BallWorkerResponse>) => {
          const data = event.data;
          if (data?.type === "result") {
            this.latestResult = data.result;
            this.lastWorkerProcessMs = data.processMs;
          }
          this.busy = false;
        };
        this.worker.onerror = () => {
          this.disposeWorkerOnly();
        };
      } catch {
        this.worker = null;
      }
    }
  }

  isWorkerActive(): boolean {
    return this.worker !== null;
  }

  getLastWorkerProcessMs(): number {
    return this.lastWorkerProcessMs;
  }

  resetHistory(): void {
    this.resetPending = true;
    this.latestResult = null;
    this.fallbackHasPrev = false;
  }

  /**
   * Worker meşgul değilse Transferable buffer ile arka planda tespit başlatır
   * ve en güncel tamamlanmış sonucu döndürür (ana UI iş parçacığını kilitlemez).
   */
  submitOrDetectSync(input: {
    rgba: Uint8ClampedArray;
    width: number;
    height: number;
    dtMs: number;
    hints?: BallDetectorHints;
  }): {
    result: BasketballDetectionFrameResult | null;
    dispatchedToWorker: boolean;
  } {
    if (this.worker) {
      if (!this.busy) {
        this.busy = true;
        const copy = new Uint8ClampedArray(input.rgba);
        const reqId = this.nextRequestId++;
        const resetHistory = this.resetPending;
        this.resetPending = false;
        this.worker.postMessage(
          {
            type: "detect",
            requestId: reqId,
            rgbaBuffer: copy.buffer,
            width: input.width,
            height: input.height,
            dtMs: input.dtMs,
            hints: input.hints,
            resetHistory,
          },
          [copy.buffer]
        );
      }
      return {
        result: this.latestResult,
        dispatchedToWorker: true,
      };
    }

    // Ana iş parçacığı yedeği
    const total = input.width * input.height;
    if (
      this.resetPending ||
      !this.fallbackPrevLuma ||
      this.fallbackPrevLuma.length !== total
    ) {
      this.fallbackPrevLuma = new Uint8ClampedArray(total);
      this.fallbackCurLuma = new Uint8ClampedArray(total);
      this.fallbackHasPrev = false;
      this.resetPending = false;
    }

    const result = defaultBasketballDetectorService.detect({
      rgba: input.rgba,
      width: input.width,
      height: input.height,
      prevLuma: this.fallbackHasPrev ? this.fallbackPrevLuma : null,
      currentLumaOut: this.fallbackCurLuma ?? undefined,
      dtMs: input.dtMs,
      hints: input.hints,
    });
    const tmp = this.fallbackPrevLuma;
    this.fallbackPrevLuma = this.fallbackCurLuma;
    this.fallbackCurLuma = tmp;
    this.fallbackHasPrev = true;
    this.latestResult = result;

    return {
      result,
      dispatchedToWorker: false,
    };
  }

  private disposeWorkerOnly(): void {
    if (this.worker) {
      try {
        this.worker.terminate();
      } catch {
        // Kapatma hatasını yoksay
      }
      this.worker = null;
      this.busy = false;
    }
  }

  dispose(): void {
    this.disposeWorkerOnly();
    this.latestResult = null;
    this.fallbackPrevLuma = null;
    this.fallbackCurLuma = null;
    this.fallbackHasPrev = false;
  }
}
