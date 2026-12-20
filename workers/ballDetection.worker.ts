/// <reference lib="webworker" />

import {
  defaultBasketballDetectorService,
  type BallDetectorHints,
  type BasketballDetectionFrameResult,
} from "../lib/basketballDetectorService";

export interface BallWorkerRequest {
  type: "detect";
  requestId: number;
  rgbaBuffer: ArrayBuffer;
  width: number;
  height: number;
  dtMs: number;
  hints?: BallDetectorHints;
  resetHistory?: boolean;
}

export interface BallWorkerResponse {
  type: "result";
  requestId: number;
  result: BasketballDetectionFrameResult;
  processMs: number;
}

let prevLuma: Uint8ClampedArray | null = null;
let curLuma: Uint8ClampedArray | null = null;
let hasPrev = false;

self.onmessage = (event: MessageEvent<BallWorkerRequest>) => {
  const msg = event.data;
  if (!msg || msg.type !== "detect") return;

  const total = msg.width * msg.height;
  if (msg.resetHistory || !prevLuma || prevLuma.length !== total) {
    prevLuma = new Uint8ClampedArray(total);
    curLuma = new Uint8ClampedArray(total);
    hasPrev = false;
  }

  const t0 = performance.now();
  const rgba = new Uint8ClampedArray(msg.rgbaBuffer);
  const result = defaultBasketballDetectorService.detect({
    rgba,
    width: msg.width,
    height: msg.height,
    prevLuma: hasPrev ? prevLuma : null,
    currentLumaOut: curLuma ?? undefined,
    dtMs: msg.dtMs,
    hints: msg.hints,
  });

  const tmp = prevLuma;
  prevLuma = curLuma;
  curLuma = tmp;
  hasPrev = true;

  const response: BallWorkerResponse = {
    type: "result",
    requestId: msg.requestId,
    result,
    processMs: Number((performance.now() - t0).toFixed(2)),
  };
  self.postMessage(response);
};
