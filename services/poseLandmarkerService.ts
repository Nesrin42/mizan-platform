"use client";

import {
  FilesetResolver,
  PoseLandmarker,
  type PoseLandmarkerResult,
} from "@mediapipe/tasks-vision";

const MEDIAPIPE_WASM_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm";

const POSE_LANDMARKER_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

let landmarkerInstance: PoseLandmarker | null = null;
let initializationPromise: Promise<PoseLandmarker> | null = null;
let lastVideoTimestampMs = -1;

const EMPTY_POSE_RESULT: PoseLandmarkerResult = {
  landmarks: [],
  worldLandmarks: [],
  close: () => {},
};

/**
 * MediaPipe PoseLandmarker örneğini VIDEO modunda tekil (singleton) olarak başlatır.
 * GPU delegesi desteklenmezse otomatik olarak CPU delegesine düşer.
 */
export async function getPoseLandmarker(): Promise<PoseLandmarker> {
  if (landmarkerInstance) {
    return landmarkerInstance;
  }

  if (initializationPromise) {
    return initializationPromise;
  }

  initializationPromise = (async () => {
    const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);

    try {
      const gpuInstance = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: POSE_LANDMARKER_MODEL_URL,
          delegate: "GPU",
        },
        runningMode: "VIDEO",
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
      landmarkerInstance = gpuInstance;
      return gpuInstance;
    } catch {
      const cpuInstance = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: POSE_LANDMARKER_MODEL_URL,
          delegate: "CPU",
        },
        runningMode: "VIDEO",
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
      landmarkerInstance = cpuInstance;
      return cpuInstance;
    }
  })();

  try {
    return await initializationPromise;
  } catch (err) {
    initializationPromise = null;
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
