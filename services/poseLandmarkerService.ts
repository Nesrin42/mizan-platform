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

async function isLocalAssetReachable(url: string): Promise<boolean> {
  if (typeof window === "undefined") return false;
  try {
    const res = await fetch(url, { method: "HEAD", cache: "no-store" });
    if (!res.ok) return false;
    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    return !contentType.includes("text/html");
  } catch {
    return false;
  }
}

async function createPoseLandmarkerWithPaths(
  wasmBaseUrl: string,
  modelAssetPath: string
): Promise<PoseLandmarker> {
  const vision = await FilesetResolver.forVisionTasks(wasmBaseUrl);
  try {
    return await PoseLandmarker.createFromOptions(vision, {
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
  } catch {
    return await PoseLandmarker.createFromOptions(vision, {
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
  }
}

async function resolveWasmBaseUrl(): Promise<string> {
  const hasLocalWasm = await isLocalAssetReachable(
    `${LOCAL_MEDIAPIPE_WASM_BASE}/vision_wasm_internal.js`
  );
  return hasLocalWasm ? LOCAL_MEDIAPIPE_WASM_BASE : CDN_MEDIAPIPE_WASM_URL;
}

async function resolveModelAssetPath(
  complexity: PoseModelComplexity
): Promise<string> {
  const spec = MODEL_PATHS[complexity];
  const hasLocalModel = await isLocalAssetReachable(spec.local);
  return hasLocalModel ? spec.local : spec.cdn;
}

/**
 * MediaPipe PoseLandmarker örneğini VIDEO modunda tekil (singleton) olarak başlatır.
 * Önce yerel `/mediapipe/wasm` ve `/mediapipe/models` varlıklarını kullanır,
 * eksik/erişilemez durumda sabitlenmiş (1.3.0) CDN ve modele güvenli fallback yapar.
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
    const [wasmBaseUrl, modelAssetPath] = await Promise.all([
      resolveWasmBaseUrl(),
      resolveModelAssetPath(complexity),
    ]);

    try {
      const instance = await createPoseLandmarkerWithPaths(
        wasmBaseUrl,
        modelAssetPath
      );
      landmarkerInstance = instance;
      activeComplexity = complexity;
      return instance;
    } catch (localErr) {
      const cdnModel = MODEL_PATHS[complexity].cdn;
      if (
        wasmBaseUrl !== CDN_MEDIAPIPE_WASM_URL ||
        modelAssetPath !== cdnModel
      ) {
        const fallbackInstance = await createPoseLandmarkerWithPaths(
          CDN_MEDIAPIPE_WASM_URL,
          cdnModel
        );
        landmarkerInstance = fallbackInstance;
        activeComplexity = complexity;
        return fallbackInstance;
      }
      throw localErr;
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
