import { afterEach, describe, expect, it } from "vitest";
import {
  createInitialBasketballTrackerState,
  detectOrangeBasketballBlob,
  updateBasketballTracker,
} from "./basketballBallTracker";
import {
  assessCameraAngleQuality,
  computeTorsoTiltFromVerticalDeg,
  evaluateBranchValidationGate,
  hasValidTorsoLandmarksForRecording,
  MIN_TORSO_LANDMARK_VISIBILITY,
} from "./biomechanicsGuards";
import { loadPreferredBranches, savePreferredBranches } from "./storage";
import type { PoseLandmark } from "./types";

function makePoseLandmarks(opts: {
  shoulderSpan?: number;
  hipSpan?: number;
  torsoHeight?: number;
  horizontal?: boolean;
}): PoseLandmark[] {
  const arr: PoseLandmark[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 0.9,
  }));

  if (opts.horizontal) {
    // Yatay şınav/plank pozu
    arr[11] = { x: 0.3, y: 0.6, z: 0, visibility: 0.95 };
    arr[12] = { x: 0.3, y: 0.62, z: 0, visibility: 0.95 };
    arr[23] = { x: 0.72, y: 0.62, z: 0, visibility: 0.95 };
    arr[24] = { x: 0.72, y: 0.64, z: 0, visibility: 0.95 };
    return arr;
  }

  const sSpan = opts.shoulderSpan ?? 0.24;
  const hSpan = opts.hipSpan ?? 0.18;
  const height = opts.torsoHeight ?? 0.32;
  arr[11] = { x: 0.5 - sSpan / 2, y: 0.3, z: 0, visibility: 0.95 };
  arr[12] = { x: 0.5 + sSpan / 2, y: 0.3, z: 0, visibility: 0.95 };
  arr[15] = { x: 0.5 - sSpan / 2, y: 0.45, z: 0, visibility: 0.95 };
  arr[16] = { x: 0.5 + sSpan / 2, y: 0.45, z: 0, visibility: 0.95 };
  arr[23] = { x: 0.5 - hSpan / 2, y: 0.3 + height, z: 0, visibility: 0.95 };
  arr[24] = { x: 0.5 + hSpan / 2, y: 0.3 + height, z: 0, visibility: 0.95 };
  return arr;
}

describe("E-04, E-06, E-03 ve E-07 biyomekanik korumaları", () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    Object.defineProperty(globalThis, "window", {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
  });

  it("E-04: basketbol branşında yatay gövde (>42°) veya yetersiz dirsek ROM (<15°) tespitinde raporu engeller", () => {
    const horizTilt = computeTorsoTiltFromVerticalDeg(
      makePoseLandmarks({ horizontal: true })
    );
    expect(horizTilt).toBeGreaterThan(75);

    const horizontalSamples = Array.from({ length: 28 }, () => ({
      torsoTiltDeg: horizTilt ?? 85,
      elbowAngleDeg: 90,
      wristAboveShoulderDelta: -0.1,
    }));
    const rejectedTilt = evaluateBranchValidationGate({
      exerciseId: "basketball_ft",
      samples: horizontalSamples,
      repCount: 0,
    });
    expect(rejectedTilt.valid).toBe(false);
    expect(rejectedTilt.reasonCode).toBe("horizontal_pose_in_throwing_branch");

    const staticStandingSamples = Array.from({ length: 35 }, (_, i) => ({
      torsoTiltDeg: 8,
      elbowAngleDeg: 145 + (i % 4),
      wristAboveShoulderDelta: 0.05,
    }));
    const rejectedRom = evaluateBranchValidationGate({
      exerciseId: "tennis_serve",
      samples: staticStandingSamples,
      repCount: 0,
      isFinalCheck: true,
    });
    expect(rejectedRom.valid).toBe(false);
    expect(rejectedRom.reasonCode).toBe("insufficient_elbow_rom");

    const validShotSamples = Array.from({ length: 35 }, (_, i) => ({
      torsoTiltDeg: 10,
      elbowAngleDeg: i < 15 ? 85 : 168,
      wristAboveShoulderDelta: i < 15 ? 0.02 : 0.14,
    }));
    const okDecision = evaluateBranchValidationGate({
      exerciseId: "basketball_ft",
      samples: validShotSamples,
      repCount: 1,
      isFinalCheck: true,
    });
    expect(okDecision.valid).toBe(true);
  });

  it("E-06: kamera açısı sapmasını hesaplayıp cephe ve çapraz uyarısı üretir", () => {
    const frontLm = makePoseLandmarks({
      shoulderSpan: 0.24,
      hipSpan: 0.18,
      torsoHeight: 0.32,
    });
    const frontGuide = assessCameraAngleQuality(frontLm, "basketball_ft");
    expect(frontGuide?.status).toBe("good");
    expect(frontGuide?.guidanceText).toBeNull();

    const obliqueLm = makePoseLandmarks({
      shoulderSpan: 0.21,
      hipSpan: 0.16,
      torsoHeight: 0.34,
    });
    const obliqueGuide = assessCameraAngleQuality(obliqueLm, "basketball_ft");
    expect(obliqueGuide?.status).toBe("caution");
    expect(obliqueGuide?.guidanceText).toContain("atış kolu cephesine yaklaştırın");
  });

  it("E-03: top tespiti ve Elde -> Uçuşta -> Aranıyor durum geçişlerini yürütür", () => {
    const width = 40;
    const height = 30;
    const rgba = new Uint8ClampedArray(width * height * 4);
    // (x=28, y=14 -> norm ~0.71, 0.48) çevresinde turuncu top kümesi çiz
    for (let y = 12; y <= 16; y++) {
      for (let x = 26; x <= 30; x++) {
        const idx = (y * width + x) * 4;
        rgba[idx] = 235;
        rgba[idx + 1] = 115;
        rgba[idx + 2] = 35;
        rgba[idx + 3] = 255;
      }
    }

    const lm = makePoseLandmarks({});
    lm[16] = { x: 0.7, y: 0.48, z: 0, visibility: 0.95 }; // sağ bilek

    const blob = detectOrangeBasketballBlob(rgba, width, height, {
      wrist: { x: 0.7, y: 0.48 },
      nose: { x: 0.5, y: 0.15 },
    });
    expect(blob).not.toBeNull();

    let state = createInitialBasketballTrackerState();
    state = updateBasketballTracker(state, blob, lm, "right", 1000);
    expect(state.status).toBe("in_hand");
    expect(state.label).toBe("Elde");

    // Top bilekten uzaklaşıp omuz üstüne yükseldiğinde "Uçuşta" olmalı
    state = updateBasketballTracker(
      state,
      { x: 0.72, y: 0.18, radiusNorm: 0.04, confidence: 0.9 },
      lm,
      "right",
      1250
    );
    expect(state.status).toBe("in_flight");
    expect(state.label).toBe("Uçuşta");
    expect(state.trajectory.length).toBeGreaterThanOrEqual(2);

    // Uzun süre algılanmazsa şeffaf şekilde Aranıyor durumuna döner
    state = updateBasketballTracker(state, null, lm, "right", 3000);
    expect(state.status).toBe("searching");
    expect(state.label).toBe("Aranıyor");
  });

  it("E-07: tercih edilen branşlar kaydedilirken en az 1 branş kuralını korur", () => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, "window", {
      value: {
        localStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => store.set(k, v),
          removeItem: (k: string) => store.delete(k),
        },
      },
      configurable: true,
      writable: true,
    });

    const saved = savePreferredBranches(["basketball_ft", "pushup"]);
    expect(saved).toEqual(["basketball_ft", "pushup"]);
    expect(loadPreferredBranches()).toEqual(["basketball_ft", "pushup"]);

    // Boş liste verilse bile en az 1 branş korunur
    const fallback = savePreferredBranches([]);
    expect(fallback.length).toBeGreaterThanOrEqual(1);
  });

  it("skeletonFrames kaydı için omuz ve kalça visibility eşiğini (0.25) uygular", () => {
    expect(MIN_TORSO_LANDMARK_VISIBILITY).toBe(0.25);

    const validSideProfile = makePoseLandmarks({});
    validSideProfile[11].visibility = 0.05; // sol taraf kapalı
    validSideProfile[23].visibility = 0.05;
    validSideProfile[12].visibility = 0.88; // sağ omuz ve kalça görünür
    validSideProfile[24].visibility = 0.84;
    expect(hasValidTorsoLandmarksForRecording(validSideProfile)).toEqual({
      valid: true,
    });

    const lowHipVis = makePoseLandmarks({});
    lowHipVis[23].visibility = 0.12;
    lowHipVis[24].visibility = 0.18;
    expect(hasValidTorsoLandmarksForRecording(lowHipVis)).toEqual({
      valid: false,
      reason: "low_torso_visibility",
    });

    const lowShoulderVis = makePoseLandmarks({});
    lowShoulderVis[11].visibility = 0.2;
    lowShoulderVis[12].visibility = 0.24;
    expect(hasValidTorsoLandmarksForRecording(lowShoulderVis)).toEqual({
      valid: false,
      reason: "low_torso_visibility",
    });

    // 3B worldLandmarks üzerinde visibility tanımsız olsa bile 2D landmarks visibility esas alınır
    const worldNoVis = makePoseLandmarks({}).map(({ x, y, z }) => ({ x, y, z }));
    expect(hasValidTorsoLandmarksForRecording(lowHipVis, worldNoVis)).toEqual({
      valid: false,
      reason: "low_torso_visibility",
    });

    const collapsed = makePoseLandmarks({});
    collapsed[11] = { x: 0.5, y: 0.5, z: 0, visibility: 0.9 };
    collapsed[12] = { x: 0.5, y: 0.5, z: 0, visibility: 0.9 };
    collapsed[23] = { x: 0.5, y: 0.5, z: 0, visibility: 0.9 };
    collapsed[24] = { x: 0.5, y: 0.5, z: 0, visibility: 0.9 };
    expect(hasValidTorsoLandmarksForRecording(collapsed)).toEqual({
      valid: false,
      reason: "collapsed_torso_geometry",
    });
  });
});
