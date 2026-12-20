"use client";

import {
  FilesetResolver,
  PoseLandmarker,
  type PoseLandmarkerResult,
} from "@mediapipe/tasks-vision";
import type { PoseModelComplexity } from "@/lib/types";

// @mediapipe/tasks-vision package.json ile birebir uyumlu sabit CDN sürümü
const TASKS_VISION_VERSION = "1.3.0";

const LOCAL_MEDIAPIPE_WASM_BASE = "/mediapipe/wasm";
const CDN_MEDIAPIPE_WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${TASKS_VISION_VERSION}/wasm`;

const MODEL_PATHS: Record<
  PoseModelComplexity,
  { local: string; cdn: string }
> = {
  lite: {
    local: "/mediapipe/models/pose_landmarker_lite.task",
    cdn: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
  },
  full: {
    local: "/mediapipe/models/pose_landmarker_full.task",
    cdn: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task",
  },
};

let landmarkerInstance: PoseLandmarker | null = null;
let activeComplexity: PoseModelComplexity | null = null;
let initializationPromise: Promise<PoseLandmarker> | null = null;
let initializingComplexity: PoseModelComplexity | null = null;
let lastVideoTimestampMs = -1;

const EMPTY_POSE_RESULT: PoseLandmarkerResult = {
  landmarks: [],
  worldLandmarks: [],
  close: () => {},
};

const MEDIAPIPE_TELEMETRY_URL = "https://odml.pa.googleapis.com/v1/log";

let telemetryFetchGuardInstalled = false;

/**
 * MediaPipe'ın dahili ODML telemetri uç noktasına (yalnızca kullanım günlüğü)
 * gönderdiği arka plan isteklerini CSP politikasını gevşetmeden sessizce sonlandırır.
 */
function installMediaPipeTelemetryFetchGuard(): void {
  if (
    telemetryFetchGuardInstalled ||
    typeof globalThis === "undefined" ||
    typeof globalThis.fetch !== "function"
  ) {
    return;
  }
  telemetryFetchGuardInstalled = true;
  const originalFetch = globalThis.fetch.bind(globalThis);

  globalThis.fetch = (
    input: RequestInfo | URL,
    init?: RequestInit
  ): Promise<Response> => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
        ? input.href
        : typeof Request !== "undefined" && input instanceof Request
        ? input.url
        : "";
    if (url === MEDIAPIPE_TELEMETRY_URL) {
      return Promise.resolve(new Response("", { status: 204 }));
    }
    return originalFetch(input, init);
  };
}

/**
 * Oluşturulan PoseLandmarker örneğindeki dahili telemetri zamanlayıcısını (60 sn)
 * ve kuyruğunu durdurarak gereksiz arka plan telemetri denemelerini engeller.
 */
export function disableMediaPipeTelemetry(landmarker: unknown): void {
  if (!landmarker || typeof landmarker !== "object") return;
  const visited = new Set<object>();

  const scan = (obj: object, depth: number) => {
    if (depth > 2 || visited.has(obj)) return;
    visited.add(obj);

    const rec = obj as Record<string, unknown>;
    if (
      Array.isArray(rec.i) &&
      typeof rec.flush === "function" &&
      ("h" in rec || "l" in rec)
    ) {
      rec.error = new Error("odml-telemetry-disabled");
      rec.i = [];
      if (typeof rec.h === "number" && typeof clearInterval === "function") {
        clearInterval(rec.h);
        rec.h = undefined;
      }
      rec.flush = (onSuccess?: () => void) => {
        onSuccess?.();
      };
      rec.close = () => {};
      return;
    }

    for (const val of Object.values(rec)) {
      if (val && typeof val === "object" && !Array.isArray(val)) {
        scan(val, depth + 1);
      }
    }
  };

  scan(landmarker, 0);
}

async function createPoseLandmarkerWithPaths(
  wasmBaseUrl: string,
  modelAssetPath: string
): Promise<PoseLandmarker> {
  installMediaPipeTelemetryFetchGuard();
  const vision = await FilesetResolver.forVisionTasks(wasmBaseUrl);
  try {
    const instance = await PoseLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath,
        delegate: "GPU",
      },
      runningMode: "VIDEO",
      numPoses: 1,
      minPoseDetectionConfidence: 0.5,
      minPosePresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
    disableMediaPipeTelemetry(instance);
    return instance;
  } catch {
    const fallbackInstance = await PoseLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath,
        delegate: "CPU",
      },
      runningMode: "VIDEO",
      numPoses: 1,
      minPoseDetectionConfidence: 0.5,
      minPosePresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
    disableMediaPipeTelemetry(fallbackInstance);
    return fallbackInstance;
  }
}

/**
 * MediaPipe PoseLandmarker örneğini VIDEO modunda tekil (singleton) olarak başlatır.
 * Ön HEAD kontrolü yapmadan doğrudan yerel `/mediapipe/wasm` ve `/mediapipe/models` varlıklarını yükler;
 * yükleme başarısız olursa sabitlenmiş (1.3.0) CDN ve modele güvenli fallback yapar.
 * GPU delegesi desteklenmezse otomatik olarak CPU delegesine geçer.
 */
export async function getPoseLandmarker(
  complexity: PoseModelComplexity = "lite"
): Promise<PoseLandmarker> {
  if (landmarkerInstance && activeComplexity === complexity) {
    return landmarkerInstance;
  }

  if (initializationPromise && initializingComplexity === complexity) {
    return initializationPromise;
  }

  if (landmarkerInstance && activeComplexity !== complexity) {
    try {
      landmarkerInstance.close();
    } catch {
      // Kapatma hatasını yoksay
    }
    landmarkerInstance = null;
    activeComplexity = null;
  }

  initializingComplexity = complexity;
  initializationPromise = (async () => {
    const spec = MODEL_PATHS[complexity];
    try {
      const instance = await createPoseLandmarkerWithPaths(
        LOCAL_MEDIAPIPE_WASM_BASE,
        spec.local
      );
      landmarkerInstance = instance;
      activeComplexity = complexity;
      return instance;
    } catch {
      const fallbackInstance = await createPoseLandmarkerWithPaths(
        CDN_MEDIAPIPE_WASM_URL,
        spec.cdn
      );
      landmarkerInstance = fallbackInstance;
      activeComplexity = complexity;
      return fallbackInstance;
    }
  })();

  try {
    return await initializationPromise;
  } catch (err) {
    initializationPromise = null;
    initializingComplexity = null;
    throw err;
  }
}

export function detectPoseForVideo(
  landmarker: PoseLandmarker,
  video: HTMLVideoElement,
  timestampMs: number
): PoseLandmarkerResult {
  if (video.videoWidth === 0 || video.videoHeight === 0) {
    return EMPTY_POSE_RESULT;
  }

  const roundedTimestamp = Math.floor(timestampMs);
  const safeTimestamp = Math.max(roundedTimestamp, lastVideoTimestampMs + 1);
  lastVideoTimestampMs = safeTimestamp;

  return landmarker.detectForVideo(video, safeTimestamp);
}

export const MEDIAPIPE_POSE_CONNECTIONS = PoseLandmarker.POSE_CONNECTIONS;
