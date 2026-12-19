export interface BallDetectorHints {
  wrist?: { x: number; y: number };
  otherWrist?: { x: number; y: number };
  shoulder?: { x: number; y: number };
  otherShoulder?: { x: number; y: number };
  nose?: { x: number; y: number };
  previous?: { x: number; y: number } | null;
  predicted?: { x: number; y: number } | null;
  expectedRadiusNorm?: number;
  inFlight?: boolean;
}

export interface BasketballDetectorInput {
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  prevLuma?: Uint8ClampedArray | null;
  currentLumaOut?: Uint8ClampedArray;
  dtMs?: number;
  hints?: BallDetectorHints;
}

export interface BallCandidateScoreBreakdown {
  color: number;
  shape: number;
  edge: number;
  motion: number;
  size: number;
}

export interface BallDetectionCandidate {
  x: number;
  y: number;
  radiusNorm: number;
  confidence: number;
  circularity: number;
  aspectRatio: number;
  edgeStrength: number;
  motionRatio: number;
  cameraMotionShift: number;
  source: string;
  scores: BallCandidateScoreBreakdown;
}

export interface HoopObservation {
  visible: boolean;
  confidence: number;
  rimCenter: { x: number; y: number } | null;
  rimRadiusNorm: number;
  box: { x: number; y: number; w: number; h: number } | null;
}

export interface BasketballDetectionFrameResult {
  ball: BallDetectionCandidate | null;
  hoop: HoopObservation;
  cameraMotionLevel: number;
  rejectedCount: number;
}

export interface BasketballDetectorService {
  readonly id: string;
  detect(input: BasketballDetectorInput): BasketballDetectionFrameResult;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function computeLuma(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/**
 * Farklı aydınlatma (loş salon, gün ışığı, sıcak/soğuk beyaz denge) koşullarına
 * uyarlanan turuncu/deri/kahverengi basketbol topu renk puanı (0..1).
 */
function scoreBallChroma(r: number, g: number, b: number, luma: number): number {
  if (luma < 26 || luma > 244) return 0;

  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const delta = maxC - minC;
  if (maxC < 40 || delta < 22) return 0;

  const sat = delta / maxC;
  // R kanalı dominant olmalı; G orta bantta, B en düşük olmalı
  if (r < g || g < b - 6) return 0;

  const rbDiff = r - b;
  const rgRatio = r / Math.max(1, g);
  const gbRatio = g / Math.max(1, b);

  // Loş ışıkta mutlak eşikleri yumuşat, parlak ışıkta cilt tonlarını (r/g<=1.33, sat<=0.39) dışla
  const minRb = luma < 85 ? 28 : 48;
  const minRg = luma < 85 ? 1.28 : 1.38;
  const minSat = luma < 85 ? 0.36 : 0.43;
  if (rbDiff < minRb) return 0;
  if (rgRatio < minRg || rgRatio > 3.15) return 0;
  if (sat < minSat) return 0;
  if (gbRatio < 1.06 && b > 65) return 0;

  // Hue benzerliği: turuncu-kızıl deri spektrumu (hue ~ 12°..42°)
  const hueNorm = ((g - b) / delta) * 60; // 0=kırmızı, 60=sarı
  if (hueNorm < 6 || hueNorm > 48) return 0;

  const hueScore = 1 - Math.abs(hueNorm - 24) / 24;
  const satScore = clamp((sat - 0.22) / 0.55, 0, 1);
  const lumaScore = luma >= 55 && luma <= 215 ? 1 : 0.72;
  return clamp(0.45 * hueScore + 0.4 * satScore + 0.15 * lumaScore, 0, 1);
}

/**
 * Yüz/cilt tonu kaynaklı yanlış pozitifleri bastırmak için burun-omuz baş bölgesi kontrolü.
 */
function isInsideFaceExclusion(
  normX: number,
  normY: number,
  hints?: BallDetectorHints
): boolean {
  if (!hints?.nose) return false;
  const distNose = Math.hypot(normX - hints.nose.x, normY - hints.nose.y);
  // Başın tam üstündeki şut çıkışını engellememek için yalnızca yüz merkezini dışla
  return distNose < 0.055;
}

/**
 * Çember sınırında iç/dış parlaklık kontrastını ölçer (8 yön).
 * Gerçek topun küresel dış kenarı arka plandan belirgin ayrılır.
 */
function measureRadialBoundaryEdge(
  lumaBuf: Uint8ClampedArray,
  width: number,
  height: number,
  cxPx: number,
  cyPx: number,
  radiusPx: number
): number {
  const dirs = 8;
  const innerR = Math.max(1.2, radiusPx * 0.65);
  const outerR = Math.max(innerR + 1.8, radiusPx * 1.32);
  let strongEdges = 0;
  let totalDiff = 0;

  for (let d = 0; d < dirs; d += 1) {
    const theta = (d * Math.PI * 2) / dirs;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    const ix = clamp(Math.round(cxPx + cosT * innerR), 0, width - 1);
    const iy = clamp(Math.round(cyPx + sinT * innerR), 0, height - 1);
    const ox = clamp(Math.round(cxPx + cosT * outerR), 0, width - 1);
    const oy = clamp(Math.round(cyPx + sinT * outerR), 0, height - 1);

    const diff = Math.abs(lumaBuf[iy * width + ix] - lumaBuf[oy * width + ox]);
    totalDiff += diff;
    if (diff >= 14) {
      strongEdges += 1;
    }
  }

  const avgDiffScore = clamp(totalDiff / (dirs * 44), 0, 1);
  const symmetryScore = strongEdges / dirs;
  return clamp(0.55 * symmetryScore + 0.45 * avgDiffScore, 0, 1);
}

/**
 * Üst kadrajdaki (y < 0.48) yatay turuncu çember + parlak panya ipucunu konservatif biçimde arar.
 * Pota net görünmüyorsa visible=false döner; asla varsayımla pota üretmez.
 */
function detectConservativeHoop(
  rgba: Uint8ClampedArray,
  lumaBuf: Uint8ClampedArray,
  width: number,
  height: number
): HoopObservation {
  const maxRow = Math.floor(height * 0.46);
  if (maxRow < 6) {
    return {
      visible: false,
      confidence: 0,
      rimCenter: null,
      rimRadiusNorm: 0,
      box: null,
    };
  }

  // Satır bazında yatay turuncu çember adayı tara
  let bestRow = -1;
  let bestRunLen = 0;
  let bestRunStart = 0;

  for (let py = 2; py < maxRow; py += 1) {
    let curStart = -1;
    let curLen = 0;
    for (let px = 0; px < width; px += 1) {
      const idx = (py * width + px) * 4;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      // Çember genellikle yüksek doygunluklu kırmızı-turuncu ince yatay şerittir
      const isRimOrange =
        r >= 145 && g >= 35 && g <= 155 && b <= 95 && r - b >= 65 && r >= g * 1.35;
      if (isRimOrange) {
        if (curStart < 0) curStart = px;
        curLen += 1;
        if (curLen > bestRunLen) {
          bestRunLen = curLen;
          bestRunStart = curStart;
          bestRow = py;
        }
      } else {
        curStart = -1;
        curLen = 0;
      }
    }
  }

  const minRimPx = Math.max(6, Math.round(width * 0.045));
  const maxRimPx = Math.round(width * 0.28);
  if (bestRow < 0 || bestRunLen < minRimPx || bestRunLen > maxRimPx) {
    return {
      visible: false,
      confidence: 0,
      rimCenter: null,
      rimRadiusNorm: 0,
      box: null,
    };
  }

  // Çember kalınlığı ince yatay şerit olmalı (en boy oranı >= 2.2) — aksi halde büyük turuncu nesne/top olabilir
  const rimEnd = bestRunStart + bestRunLen - 1;
  let minY = bestRow;
  let maxY = bestRow;
  for (let py = Math.max(0, bestRow - 5); py <= Math.min(maxRow, bestRow + 5); py += 1) {
    let hits = 0;
    for (let px = bestRunStart; px <= rimEnd; px += 1) {
      const idx = (py * width + px) * 4;
      if (rgba[idx] >= 135 && rgba[idx] - rgba[idx + 2] >= 55) hits += 1;
    }
    if (hits >= Math.max(3, bestRunLen * 0.45)) {
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
  }

  const thickPx = maxY - minY + 1;
  const aspect = bestRunLen / Math.max(1, thickPx);
  if (aspect < 2.2) {
    return {
      visible: false,
      confidence: 0,
      rimCenter: null,
      rimRadiusNorm: 0,
      box: null,
    };
  }

  // Panya kontrolü: çemberin hemen üstünde belirgin kenar/parlaklık veya net kontrast alanı var mı?
  const boardTop = Math.max(0, minY - Math.round(bestRunLen * 0.9));
  const boardBottom = Math.max(0, minY - 1);
  let contrastSamples = 0;
  let totalBoardSamples = 0;
  for (let py = boardTop; py < boardBottom; py += 1) {
    for (let px = bestRunStart; px <= rimEnd; px += 2) {
      totalBoardSamples += 1;
      const centerL = lumaBuf[py * width + px];
      const leftL = lumaBuf[py * width + Math.max(0, px - 2)];
      if (centerL >= 150 || Math.abs(centerL - leftL) >= 18) {
        contrastSamples += 1;
      }
    }
  }

  const boardSupport =
    totalBoardSamples > 0 ? contrastSamples / totalBoardSamples : 0;
  if (boardSupport < 0.28) {
    return {
      visible: false,
      confidence: 0,
      rimCenter: null,
      rimRadiusNorm: 0,
      box: null,
    };
  }

  const confidence = clamp(
    0.45 * clamp(aspect / 5, 0, 1) + 0.55 * clamp(boardSupport / 0.7, 0, 1),
    0,
    1
  );
  if (confidence < 0.68) {
    return {
      visible: false,
      confidence: 0,
      rimCenter: null,
      rimRadiusNorm: 0,
      box: null,
    };
  }

  const rimCx = (bestRunStart + bestRunLen * 0.5) / width;
  const rimCy = (minY + thickPx * 0.5) / height;
  const rimRadiusNorm = (bestRunLen * 0.5) / width;
  return {
    visible: true,
    confidence: Number(confidence.toFixed(2)),
    rimCenter: { x: rimCx, y: rimCy },
    rimRadiusNorm,
    box: {
      x: bestRunStart / width,
      y: boardTop / height,
      w: bestRunLen / width,
      h: (maxY - boardTop + 1) / height,
    },
  };
}

export function estimateExpectedBallRadiusNorm(hints?: BallDetectorHints): number {
  if (hints?.expectedRadiusNorm) {
    return clamp(hints.expectedRadiusNorm, 0.022, 0.085);
  }
  if (hints?.shoulder && hints?.otherShoulder) {
    const shoulderSpan = Math.hypot(
      hints.shoulder.x - hints.otherShoulder.x,
      hints.shoulder.y - hints.otherShoulder.y
    );
    if (shoulderSpan > 0.04) {
      return clamp(shoulderSpan * 0.26, 0.024, 0.075);
    }
  }
  return 0.038;
}

/**
 * Çok özellikli basketbol topu algılayıcısı:
 * - Uyarlanabilir renk puanı (farklı ışık koşulları)
 * - Bağlı bileşen şekil/dairesellik ve en-boy oranı doğrulaması
 * - Küresel kenar/parlaklık kontrastı
 * - Kamera sarsıntısı telafili yerel hareket enerjisi
 * - Oyuncu el/omuz boyut önceliği
 */
export class MultiFeatureBasketballDetector implements BasketballDetectorService {
  readonly id = "multi-feature-cv-v2";

  detect(input: BasketballDetectorInput): BasketballDetectionFrameResult {
    const { rgba, width, height, prevLuma, currentLumaOut, hints } = input;
    const totalPixels = width * height;

    if (!rgba || rgba.length < totalPixels * 4 || width < 8 || height < 8) {
      return {
        ball: null,
        hoop: {
          visible: false,
          confidence: 0,
          rimCenter: null,
          rimRadiusNorm: 0,
          box: null,
        },
        cameraMotionLevel: 0,
        rejectedCount: 0,
      };
    }

    const lumaBuf =
      currentLumaOut && currentLumaOut.length >= totalPixels
        ? currentLumaOut
        : new Uint8ClampedArray(totalPixels);
    const colorScoreBuf = new Float32Array(totalPixels);
    const hasPrevLuma = Boolean(prevLuma && prevLuma.length >= totalPixels);

    // 1. Geçiş: parlaklık (luma), renk puanı ve küresel kamera hareket tahmini
    let globalDiffSum = 0;
    let globalDiffSamples = 0;
    for (let i = 0; i < totalPixels; i += 1) {
      const idx = i * 4;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      const luma = computeLuma(r, g, b);
      lumaBuf[i] = luma;

      const py = Math.floor(i / width);
      const px = i - py * width;
      const normX = (px + 0.5) / width;
      const normY = (py + 0.5) / height;

      if (!isInsideFaceExclusion(normX, normY, hints)) {
        colorScoreBuf[i] = scoreBallChroma(r, g, b, luma);
      }

      if (hasPrevLuma && prevLuma && (i & 3) === 0) {
        globalDiffSum += Math.abs(luma - prevLuma[i]);
        globalDiffSamples += 1;
      }
    }

    const cameraMotionLevel =
      globalDiffSamples > 0 ? clamp(globalDiffSum / globalDiffSamples / 36, 0, 1) : 0;
    const motionNoiseFloor = 10 + cameraMotionLevel * 20;

    // 2. Geçiş: 4-komşuluk bağlı bileşen kümeleme (aday maskesi)
    const visited = new Uint8Array(totalPixels);
    const queue = new Int32Array(totalPixels);
    const expectedRadius = estimateExpectedBallRadiusNorm(hints);

    let bestCandidate: BallDetectionCandidate | null = null;
    let bestCompositeScore = 0;
    let rejectedCount = 0;

    for (let startIdx = 0; startIdx < totalPixels; startIdx += 1) {
      if (visited[startIdx]) continue;

      const cScore = colorScoreBuf[startIdx];
      let motionStrong = false;
      if (hasPrevLuma && prevLuma) {
        const diff = Math.abs(lumaBuf[startIdx] - prevLuma[startIdx]);
        // Zayıf ışıkta bile hafif renk izi taşıyan hareketli top piksellerini aday al (saf arka plan izini alma)
        if (
          cScore >= 0.1 &&
          diff > motionNoiseFloor + 10 &&
          (hints?.wrist || hints?.previous || hints?.predicted)
        ) {
          const sy = (Math.floor(startIdx / width) + 0.5) / height;
          const sx = ((startIdx % width) + 0.5) / width;
          const nearAnchor =
            (hints?.previous && Math.hypot(sx - hints.previous.x, sy - hints.previous.y) < 0.14) ||
            (hints?.predicted && Math.hypot(sx - hints.predicted.x, sy - hints.predicted.y) < 0.14) ||
            (hints?.wrist && Math.hypot(sx - hints.wrist.x, sy - hints.wrist.y) < 0.13);
          motionStrong = Boolean(nearAnchor);
        }
      }

      if (cScore < 0.22 && !motionStrong) continue;

      // BFS kümesi
      let qHead = 0;
      let qTail = 0;
      queue[qTail++] = startIdx;
      visited[startIdx] = 1;

      let count = 0;
      let minPx = width;
      let maxPx = 0;
      let minPy = height;
      let maxPy = 0;
      let sumX = 0;
      let sumY = 0;
      let sumColor = 0;
      let movingCount = 0;

      while (qHead < qTail) {
        const cur = queue[qHead++];
        const py = Math.floor(cur / width);
        const px = cur - py * width;
        const normX = (px + 0.5) / width;
        const normY = (py + 0.5) / height;

        count += 1;
        if (px < minPx) minPx = px;
        if (px > maxPx) maxPx = px;
        if (py < minPy) minPy = py;
        if (py > maxPy) maxPy = py;
        sumX += normX;
        sumY += normY;
        sumColor += colorScoreBuf[cur];

        if (hasPrevLuma && prevLuma) {
          if (Math.abs(lumaBuf[cur] - prevLuma[cur]) > motionNoiseFloor) {
            movingCount += 1;
          }
        }

        // 4 komşu
        const neighbors = [
          px > 0 ? cur - 1 : -1,
          px + 1 < width ? cur + 1 : -1,
          py > 0 ? cur - width : -1,
          py + 1 < height ? cur + width : -1,
        ];
        for (let n = 0; n < 4; n += 1) {
          const nb = neighbors[n];
          if (nb < 0 || visited[nb]) continue;
          const nbColor = colorScoreBuf[nb];
          const nbMotion =
            hasPrevLuma &&
            prevLuma &&
            nbColor >= 0.08 &&
            Math.abs(lumaBuf[nb] - prevLuma[nb]) > motionNoiseFloor + 8;
          if (nbColor >= 0.18 || (motionStrong && nbMotion)) {
            visited[nb] = 1;
            queue[qTail++] = nb;
          }
        }
      }

      if (count < 6 || count > totalPixels * 0.14) {
        if (count >= 4) rejectedCount += 1;
        continue;
      }

      const boxW = (maxPx - minPx + 1) / width;
      const boxH = (maxPy - minPy + 1) / height;
      const boxPxW = maxPx - minPx + 1;
      const boxPxH = maxPy - minPy + 1;

      const aspectRatio =
        Math.min(boxPxW, boxPxH) / Math.max(1, Math.max(boxPxW, boxPxH));
      const boxAreaPx = boxPxW * boxPxH;
      const fillRatio = count / Math.max(1, boxAreaPx);
      // İdeal dolu daire fillRatio ~ 0.785; tam dikdörtgen (1.0) veya seyrek gürültüyü ayır
      const circularity = clamp(
        1 - Math.abs(fillRatio - 0.76) / 0.45,
        0,
        1
      );

      // Çubuk, duvar kenarı veya dev turuncu tişört gibi top olmayan şekilleri ele
      if (aspectRatio < 0.5 || fillRatio < 0.3) {
        rejectedCount += 1;
        continue;
      }

      const cx = sumX / count;
      const cy = sumY / count;
      const areaFrac = count / totalPixels;
      const radiusNorm = clamp(
        Math.max(Math.sqrt(areaFrac / Math.PI) * 1.12, (boxW + boxH) * 0.25),
        0.02,
        0.085
      );

      const radiusRatio =
        Math.min(radiusNorm, expectedRadius) / Math.max(radiusNorm, expectedRadius);
      const sizeScore = clamp((radiusRatio - 0.28) / 0.65, 0, 1);
      if (sizeScore <= 0.12) {
        rejectedCount += 1;
        continue;
      }

      const avgColorScore = clamp(sumColor / count, 0, 1);
      const shapeScore = clamp(0.55 * aspectRatio + 0.45 * circularity, 0, 1);
      const edgeStrength = measureRadialBoundaryEdge(
        lumaBuf,
        width,
        height,
        cx * width,
        cy * height,
        radiusNorm * Math.min(width, height)
      );
      const motionRatio = hasPrevLuma ? clamp(movingCount / count, 0, 1) : 0.5;
      const motionScore = hasPrevLuma
        ? clamp(motionRatio * 1.15, 0.2, 1)
        : 0.5;

      // Düz/kenarsız arka plan panolarını ve kamera hareketi altındaki statik cisimleri ele
      const minEdgeRequired = cameraMotionLevel > 0.35 ? 0.24 : 0.16;
      if (edgeStrength < minEdgeRequired) {
        rejectedCount += 1;
        continue;
      }
      if (fillRatio > 0.92 && edgeStrength < 0.3) {
        rejectedCount += 1;
        continue;
      }
      if (avgColorScore < 0.22 && (!hasPrevLuma || motionRatio < 0.25 || edgeStrength < 0.35)) {
        rejectedCount += 1;
        continue;
      }
      // Uçuş anında veya elden uzaktayken tamamen hareketsiz (mot<0.06) statik arka plan panolarını ele
      const allowStaticNearWrist = Boolean(
        hints?.wrist &&
          !hints?.inFlight &&
          Math.hypot(cx - hints.wrist.x, cy - hints.wrist.y) < 0.16
      );
      if (hasPrevLuma && motionRatio < 0.06 && !allowStaticNearWrist) {
        rejectedCount += 1;
        continue;
      }

      const baseQuality =
        0.34 * avgColorScore +
        0.26 * shapeScore +
        0.2 * edgeStrength +
        0.12 * motionScore +
        0.08 * sizeScore;

      // Konum devamlılığı ve (uçuşta değilken) oyuncu el yakınlığı önceliği
      let priorBonus = 1;
      if (hints?.wrist && !hints?.inFlight) {
        const dw = Math.hypot(cx - hints.wrist.x, cy - hints.wrist.y);
        if (dw < 0.16) priorBonus *= 1.24;
      }
      if (hints?.otherWrist && !hints?.inFlight) {
        const dow = Math.hypot(cx - hints.otherWrist.x, cy - hints.otherWrist.y);
        if (dow < 0.16) priorBonus *= 1.15;
      }
      if (hints?.predicted) {
        const dpred = Math.hypot(cx - hints.predicted.x, cy - hints.predicted.y);
        if (dpred < 0.12) priorBonus *= 1.28;
        else if (dpred > 0.36 && hints.inFlight) priorBonus *= 0.72;
      } else if (hints?.previous) {
        const dprev = Math.hypot(cx - hints.previous.x, cy - hints.previous.y);
        if (dprev < 0.15) priorBonus *= 1.2;
      }

      const compositeScore = baseQuality * priorBonus;
      const confidence = clamp(
        baseQuality * (0.86 + 0.14 * Math.min(1, count / 18)),
        0,
        1
      );

      if (confidence >= 0.34 && compositeScore > bestCompositeScore) {
        bestCompositeScore = compositeScore;
        bestCandidate = {
          x: cx,
          y: cy,
          radiusNorm,
          confidence: Number(confidence.toFixed(2)),
          circularity: Number(circularity.toFixed(2)),
          aspectRatio: Number(aspectRatio.toFixed(2)),
          edgeStrength: Number(edgeStrength.toFixed(2)),
          motionRatio: Number(motionRatio.toFixed(2)),
          cameraMotionShift: Number(cameraMotionLevel.toFixed(2)),
          source: this.id,
          scores: {
            color: Number(avgColorScore.toFixed(2)),
            shape: Number(shapeScore.toFixed(2)),
            edge: Number(edgeStrength.toFixed(2)),
            motion: Number(motionScore.toFixed(2)),
            size: Number(sizeScore.toFixed(2)),
          },
        };
      }
    }

    const hoop = detectConservativeHoop(rgba, lumaBuf, width, height);

    return {
      ball: bestCandidate,
      hoop,
      cameraMotionLevel: Number(cameraMotionLevel.toFixed(2)),
      rejectedCount,
    };
  }
}

export const defaultBasketballDetectorService: BasketballDetectorService =
  new MultiFeatureBasketballDetector();
