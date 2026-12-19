import type { PoseLandmark } from "./types";

export type BallTrackingStatus = "searching" | "in_hand" | "in_flight";

export interface BallTrajectoryPoint {
  x: number; // 0..1 normalize
  y: number; // 0..1 normalize
  tMs: number;
}

export interface BasketballTrackerState {
  status: BallTrackingStatus;
  label: "Aranıyor" | "Elde" | "Uçuşta";
  confidence: number;
  position: { x: number; y: number } | null;
  radiusNorm: number;
  trajectory: BallTrajectoryPoint[];
  lastInHandMs: number;
  lastSeenMs: number;
}

export function createInitialBasketballTrackerState(): BasketballTrackerState {
  return {
    status: "searching",
    label: "Aranıyor",
    confidence: 0,
    position: null,
    radiusNorm: 0.035,
    trajectory: [],
    lastInHandMs: 0,
    lastSeenMs: 0,
  };
}

function isBasketballPixel(r: number, g: number, b: number): boolean {
  // Turuncu/deri basketbol topu kromatik koşulu
  return (
    r >= 118 &&
    g >= 42 &&
    g <= 185 &&
    b <= 115 &&
    r - b >= 48 &&
    r >= g * 1.18 &&
    g >= b * 1.15
  );
}

/**
 * Küçük örneklenmiş RGB(A) karesinden turuncu basketbol topu kümesini tespit eder.
 * Güvenilir küme bulunamazsa null döner (arayüz şeffaf biçimde "Aranıyor" gösterir).
 */
export function detectOrangeBasketballBlob(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  hints?: {
    wrist?: { x: number; y: number };
    nose?: { x: number; y: number };
    previous?: { x: number; y: number } | null;
  }
): { x: number; y: number; radiusNorm: number; confidence: number } | null {
  if (!rgba || rgba.length < width * height * 4 || width < 8 || height < 8) {
    return null;
  }

  // Kaba ızgara yoğunluğu (8x6 hücre) ile cilt/arka plan gürültüsünden en kompakt top adayını seç
  const gridCols = 8;
  const gridRows = 6;
  const cellCounts = new Int32Array(gridCols * gridRows);
  const cellSumX = new Float64Array(gridCols * gridRows);
  const cellSumY = new Float64Array(gridCols * gridRows);

  for (let py = 0; py < height; py += 1) {
    const normY = (py + 0.5) / height;
    const row = Math.min(gridRows - 1, Math.floor(normY * gridRows));

    for (let px = 0; px < width; px += 1) {
      const idx = (py * width + px) * 4;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      if (!isBasketballPixel(r, g, b)) continue;

      const normX = (px + 0.5) / width;
      // Baş/yüz bölgesine çok yakın cilt tonu yanlış pozitiflerini bastır
      if (hints?.nose) {
        const distNose = Math.hypot(normX - hints.nose.x, normY - hints.nose.y);
        if (distNose < 0.06) continue;
      }

      const col = Math.min(gridCols - 1, Math.floor(normX * gridCols));
      const cellIdx = row * gridCols + col;
      cellCounts[cellIdx] += 1;
      cellSumX[cellIdx] += normX;
      cellSumY[cellIdx] += normY;
    }
  }

  let bestScore = -1;
  let bestCell = -1;
  for (let i = 0; i < cellCounts.length; i += 1) {
    const c = cellCounts[i];
    if (c < 4) continue;
    const cx = cellSumX[i] / c;
    const cy = cellSumY[i] / c;
    let score = c;
    if (hints?.wrist) {
      const d = Math.hypot(cx - hints.wrist.x, cy - hints.wrist.y);
      if (d < 0.16) score *= 1.45;
    }
    if (hints?.previous) {
      const dp = Math.hypot(cx - hints.previous.x, cy - hints.previous.y);
      if (dp < 0.18) score *= 1.35;
    }
    if (score > bestScore) {
      bestScore = score;
      bestCell = i;
    }
  }

  if (bestCell < 0) return null;

  const anchorX = cellSumX[bestCell] / cellCounts[bestCell];
  const anchorY = cellSumY[bestCell] / cellCounts[bestCell];

  // Çapa hücresinin yakın çevresindeki (~0.11 yarıçap) eşleşen piksellerle hassas merkez
  let totalCount = 0;
  let sumX = 0;
  let sumY = 0;
  for (let py = 0; py < height; py += 1) {
    const normY = (py + 0.5) / height;
    if (Math.abs(normY - anchorY) > 0.12) continue;
    for (let px = 0; px < width; px += 1) {
      const normX = (px + 0.5) / width;
      if (Math.abs(normX - anchorX) > 0.12) continue;
      const idx = (py * width + px) * 4;
      if (isBasketballPixel(rgba[idx], rgba[idx + 1], rgba[idx + 2])) {
        totalCount += 1;
        sumX += normX;
        sumY += normY;
      }
    }
  }

  if (totalCount < 5 || totalCount > width * height * 0.14) {
    return null;
  }

  const areaFrac = totalCount / (width * height);
  const radiusNorm = Math.max(0.025, Math.min(0.075, Math.sqrt(areaFrac / Math.PI) * 1.15));
  const confidence = Math.min(1, totalCount / 22);

  return {
    x: sumX / totalCount,
    y: sumY / totalCount,
    radiusNorm,
    confidence: Number(confidence.toFixed(2)),
  };
}

export function updateBasketballTracker(
  prev: BasketballTrackerState,
  detection: { x: number; y: number; radiusNorm: number; confidence: number } | null,
  landmarks: PoseLandmark[] | undefined,
  activeSide: "left" | "right",
  timestampMs: number
): BasketballTrackerState {
  const wrist = landmarks?.[activeSide === "left" ? 15 : 16];
  const shoulder = landmarks?.[activeSide === "left" ? 11 : 12];

  if (!detection) {
    // Kısa kayıpta son bilinen uçuş izini 650ms tut, sonra Aranıyor'a dön
    if (timestampMs - prev.lastSeenMs > 650) {
      return {
        ...prev,
        status: "searching",
        label: "Aranıyor",
        confidence: 0,
        position: null,
        trajectory: prev.status === "in_flight" && timestampMs - prev.lastSeenMs < 1400 ? prev.trajectory : [],
      };
    }
    return prev;
  }

  const distToWrist = wrist
    ? Math.hypot(detection.x - wrist.x, detection.y - wrist.y)
    : 1;
  const nearHand = distToWrist <= 0.14;
  const aboveReleaseBand = shoulder ? detection.y < shoulder.y + 0.08 : true;
  const recentlyHeld = timestampMs - prev.lastInHandMs <= 2200;

  if (nearHand) {
    return {
      status: "in_hand",
      label: "Elde",
      confidence: detection.confidence,
      position: { x: detection.x, y: detection.y },
      radiusNorm: detection.radiusNorm,
      trajectory: [{ x: detection.x, y: detection.y, tMs: timestampMs }],
      lastInHandMs: timestampMs,
      lastSeenMs: timestampMs,
    };
  }

  if ((recentlyHeld || prev.status === "in_flight") && aboveReleaseBand) {
    const nextTraj = [
      ...prev.trajectory.filter((pt) => timestampMs - pt.tMs <= 1600),
      { x: detection.x, y: detection.y, tMs: timestampMs },
    ].slice(-24);

    return {
      status: "in_flight",
      label: "Uçuşta",
      confidence: detection.confidence,
      position: { x: detection.x, y: detection.y },
      radiusNorm: detection.radiusNorm,
      trajectory: nextTraj,
      lastInHandMs: prev.lastInHandMs,
      lastSeenMs: timestampMs,
    };
  }

  return {
    status: "searching",
    label: "Aranıyor",
    confidence: Number((detection.confidence * 0.5).toFixed(2)),
    position: { x: detection.x, y: detection.y },
    radiusNorm: detection.radiusNorm,
    trajectory: [],
    lastInHandMs: prev.lastInHandMs,
    lastSeenMs: timestampMs,
  };
}

/**
 * Basketbol top takip halkasını ve uçuş parabol izini 2B iskelet tuvaline çizer.
 */
export function drawBasketballTrackerOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  tracker: BasketballTrackerState,
  mirror: boolean
): void {
  const mapX = (nx: number) => (mirror ? 1 - nx : nx) * width;
  const mapY = (ny: number) => ny * height;

  // Uçuş parabol izi
  if (tracker.trajectory.length >= 2 && tracker.status === "in_flight") {
    ctx.save();
    ctx.strokeStyle = "rgba(249, 115, 22, 0.85)";
    ctx.lineWidth = Math.max(2, width * 0.004);
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    tracker.trajectory.forEach((pt, idx) => {
      const px = mapX(pt.x);
      const py = mapY(pt.y);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.restore();
  }

  // Aktif top halkası
  if (tracker.position && tracker.status !== "searching") {
    const cx = mapX(tracker.position.x);
    const cy = mapY(tracker.position.y);
    const radiusPx = Math.max(12, tracker.radiusNorm * Math.min(width, height));

    ctx.save();
    ctx.strokeStyle = tracker.status === "in_flight" ? "#F97316" : "#F59E0B";
    ctx.fillStyle = "rgba(249, 115, 22, 0.16)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, radiusPx, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#F97316";
    ctx.beginPath();
    ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
