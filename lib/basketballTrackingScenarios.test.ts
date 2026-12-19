import { describe, expect, it } from "vitest";
import {
  createInitialBasketballTrackerState,
  detectBasketballFrame,
  updateBasketballTracker,
  type BasketballTrackerState,
} from "./basketballBallTracker";
import { MultiFeatureBasketballDetector } from "./basketballDetectorService";
import type { PoseLandmark } from "./types";

const W = 160;
const H = 90;

function createBlankFrame(r = 36, g = 40, b = 48): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i += 1) {
    const idx = i * 4;
    buf[idx] = r;
    buf[idx + 1] = g;
    buf[idx + 2] = b;
    buf[idx + 3] = 255;
  }
  return buf;
}

function drawCircle(
  rgba: Uint8ClampedArray,
  cxNorm: number,
  cyNorm: number,
  radiusPx: number,
  color: [number, number, number],
  seamDarken = true
): void {
  const cx = cxNorm * W;
  const cy = cyNorm * H;
  for (let py = 0; py < H; py += 1) {
    for (let px = 0; px < W; px += 1) {
      const dist = Math.hypot(px + 0.5 - cx, py + 0.5 - cy);
      if (dist <= radiusPx) {
        const idx = (py * W + px) * 4;
        // Gerçekçi hafif gölgeleme + dikiş çizgisi
        const shade = 1 - Math.min(0.25, (dist / radiusPx) * 0.2);
        const onSeam = seamDarken && Math.abs(py + 0.5 - cy) < 0.7;
        const factor = onSeam ? shade * 0.72 : shade;
        rgba[idx] = Math.round(color[0] * factor);
        rgba[idx + 1] = Math.round(color[1] * factor);
        rgba[idx + 2] = Math.round(color[2] * factor);
      }
    }
  }
}

function drawRect(
  rgba: Uint8ClampedArray,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: [number, number, number]
): void {
  const ix0 = Math.max(0, Math.floor(x0 * W));
  const ix1 = Math.min(W - 1, Math.floor(x1 * W));
  const iy0 = Math.max(0, Math.floor(y0 * H));
  const iy1 = Math.min(H - 1, Math.floor(y1 * H));
  for (let py = iy0; py <= iy1; py += 1) {
    for (let px = ix0; px <= ix1; px += 1) {
      const idx = (py * W + px) * 4;
      rgba[idx] = color[0];
      rgba[idx + 1] = color[1];
      rgba[idx + 2] = color[2];
    }
  }
}

function makeShooterLandmarks(overrides?: {
  wrist?: { x: number; y: number };
  elbow?: { x: number; y: number };
  shoulder?: { x: number; y: number };
  nose?: { x: number; y: number };
}): PoseLandmark[] {
  const lm: PoseLandmark[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 0.95,
  }));
  lm[0] = { ...(overrides?.nose ?? { x: 0.5, y: 0.2 }), z: 0, visibility: 0.95 };
  lm[11] = { x: 0.42, y: 0.36, z: 0, visibility: 0.95 };
  lm[12] = { ...(overrides?.shoulder ?? { x: 0.58, y: 0.36 }), z: 0, visibility: 0.95 };
  lm[14] = { ...(overrides?.elbow ?? { x: 0.65, y: 0.46 }), z: 0, visibility: 0.95 };
  lm[16] = { ...(overrides?.wrist ?? { x: 0.67, y: 0.34 }), z: 0, visibility: 0.95 };
  lm[15] = { x: 0.39, y: 0.48, z: 0, visibility: 0.95 };
  return lm;
}

describe("Basketbol 2. Aşama Top Takip ve Şut Analizi Senaryoları", () => {
  const detector = new MultiFeatureBasketballDetector();

  it("Senaryo 1: Turuncu basketbol topunu elde ve uçuşta kararlı takip eder", () => {
    const lm = makeShooterLandmarks();
    let tracker: BasketballTrackerState = createInitialBasketballTrackerState();
    let prevLuma: Uint8ClampedArray | null = null;
    const curLuma = new Uint8ClampedArray(W * H);

    const sequence = [
      { x: 0.67, y: 0.34, t: 1000 }, // elde hazırlık
      { x: 0.67, y: 0.31, t: 1040 }, // yükseliş
      { x: 0.68, y: 0.24, t: 1080 }, // bırakış
      { x: 0.70, y: 0.16, t: 1120 }, // uçuş
      { x: 0.73, y: 0.12, t: 1160 }, // tepe
    ];

    let detectedCount = 0;
    for (const step of sequence) {
      const frame = createBlankFrame(35, 38, 45);
      drawCircle(frame, step.x, step.y, 5.5, [224, 118, 36]);
      const res = detectBasketballFrame(
        {
          rgba: frame,
          width: W,
          height: H,
          prevLuma,
          currentLumaOut: curLuma,
          dtMs: 40,
          tracker,
          landmarks: lm,
          activeSide: "right",
        },
        detector
      );
      if (res.ball) detectedCount += 1;
      tracker = updateBasketballTracker(
        tracker,
        res.ball,
        lm,
        "right",
        step.t,
        { hoop: res.hoop, cameraMotionLevel: res.cameraMotionLevel }
      );
      prevLuma = new Uint8ClampedArray(curLuma);
    }

    expect(detectedCount).toBe(5);
    expect(tracker.status).toBe("in_flight");
    expect(tracker.label).toBe("Uçuşta");
    expect(tracker.shotCount).toBe(1);
    expect(tracker.trajectory.length).toBeGreaterThanOrEqual(3);
    expect(tracker.activeLaunchAngleDeg).not.toBeNull();
    expect(tracker.confidence).toBeGreaterThan(0.5);
  });

  it("Senaryo 2: Farklı ışık koşullarında (loş ve parlak salon) topu algılar", () => {
    const lm = makeShooterLandmarks();
    const dimFrame = createBlankFrame(18, 22, 26);
    drawCircle(dimFrame, 0.67, 0.34, 5.5, [118, 58, 18], false);

    const brightFrame = createBlankFrame(195, 200, 208);
    drawCircle(brightFrame, 0.67, 0.34, 5.5, [242, 146, 56], false);

    const dimRes = detector.detect({
      rgba: dimFrame,
      width: W,
      height: H,
      hints: { wrist: { x: 0.67, y: 0.34 }, nose: lm[0] },
    });
    const brightRes = detector.detect({
      rgba: brightFrame,
      width: W,
      height: H,
      hints: { wrist: { x: 0.67, y: 0.34 }, nose: lm[0] },
    });

    expect(dimRes.ball).not.toBeNull();
    expect(brightRes.ball).not.toBeNull();
    expect(Math.abs((dimRes.ball?.x ?? 0) - 0.67)).toBeLessThan(0.05);
    expect(Math.abs((brightRes.ball?.x ?? 0) - 0.67)).toBeLessThan(0.05);
  });

  it("Senaryo 3: Top el tarafından kısa süreli örtüldüğünde takibi kaybetmez", () => {
    const lm = makeShooterLandmarks();
    let tracker = createInitialBasketballTrackerState();
    tracker = updateBasketballTracker(
      tracker,
      { x: 0.67, y: 0.34, radiusNorm: 0.04, confidence: 0.86 },
      lm,
      "right",
      1000
    );
    expect(tracker.status).toBe("in_hand");

    // El/vücut örtülmesi: 180ms tespit yok
    tracker = updateBasketballTracker(tracker, null, lm, "right", 1180);
    expect(tracker.status).toBe("in_hand");
    expect(tracker.occlusionState).toBe("hand_occluded");
    expect(tracker.position).not.toBeNull();
    expect(tracker.confidence).toBeGreaterThan(0);
    expect(tracker.statusNotice).toContain("örtüldü");
  });

  it("Senaryo 4: Top uçuşta kısa süre kadrajdan çıkıp döndüğünde rotayı korur", () => {
    const lm = makeShooterLandmarks();
    let tracker = createInitialBasketballTrackerState();
    tracker = updateBasketballTracker(
      tracker,
      { x: 0.67, y: 0.34, radiusNorm: 0.04, confidence: 0.85 },
      lm,
      "right",
      1000
    );
    tracker = updateBasketballTracker(
      tracker,
      { x: 0.7, y: 0.16, radiusNorm: 0.04, confidence: 0.84 },
      lm,
      "right",
      1150
    );
    expect(tracker.status).toBe("in_flight");

    // 250ms kısa kadraj dışı kayıp -> tahmini yörünge sürdürülür
    tracker = updateBasketballTracker(tracker, null, lm, "right", 1400);
    expect(tracker.status).toBe("in_flight");
    expect(tracker.occlusionState).toBe("brief_lost");
    expect(tracker.predictedArc.length).toBeGreaterThan(0);

    // Top tekrar kadraja döner
    tracker = updateBasketballTracker(
      tracker,
      { x: 0.75, y: 0.14, radiusNorm: 0.04, confidence: 0.82 },
      lm,
      "right",
      1520
    );
    expect(tracker.status).toBe("in_flight");
    expect(tracker.occlusionState).toBe("none");
    expect(tracker.shotCount).toBe(1);
  });

  it("Senaryo 5: Hızlı şut hareketi ve FPS düşüşünde kararlı kalır", () => {
    const lm = makeShooterLandmarks();
    let tracker = createInitialBasketballTrackerState();

    tracker = updateBasketballTracker(
      tracker,
      { x: 0.67, y: 0.34, radiusNorm: 0.04, confidence: 0.88 },
      lm,
      "right",
      1000
    );
    // Düşük FPS adımı (180ms) ile hızlı yukarı çıkış
    tracker = updateBasketballTracker(
      tracker,
      { x: 0.72, y: 0.14, radiusNorm: 0.04, confidence: 0.86 },
      lm,
      "right",
      1180
    );
    // Tek karelik sahte uzakta sıçrama reddedilir
    const afterSpike = updateBasketballTracker(
      tracker,
      { x: 0.12, y: 0.85, radiusNorm: 0.035, confidence: 0.52 },
      lm,
      "right",
      1215
    );

    expect(afterSpike.status).toBe("in_flight");
    expect(afterSpike.position!.x).toBeGreaterThan(0.5);
    expect(afterSpike.jumpStreak).toBe(1);
  });

  it("Senaryo 6: Kamera hareketi altında arka plan kaymasını top hareketi sanmaz", () => {
    const lm = makeShooterLandmarks();
    const prevLuma = new Uint8ClampedArray(W * H);
    // Önceki kare arka plan parlaklığı ~40
    prevLuma.fill(40);

    // Kamera kaymasıyla tüm arka plan parlaklığı ~70'e yükselir (küresel kayma + top yok)
    const pannedFrame = createBlankFrame(70, 74, 80);
    // Sağ altta büyük statik turuncu pano
    drawRect(pannedFrame, 0.76, 0.55, 0.98, 0.95, [215, 110, 35]);

    const res = detector.detect({
      rgba: pannedFrame,
      width: W,
      height: H,
      prevLuma,
      hints: { wrist: lm[16], nose: lm[0] },
    });

    expect(res.cameraMotionLevel).toBeGreaterThan(0.4);
    expect(res.ball).toBeNull();
  });

  it("Senaryo 7: Top olmayan turuncu nesneleri (uzun şerit, büyük pano, yüz cildi, minik leke) eler", () => {
    const lm = makeShooterLandmarks({ nose: { x: 0.5, y: 0.25 } });
    let falsePositives = 0;

    // 1) İnce uzun turuncu şerit (dubalar / şerit bant)
    const barFrame = createBlankFrame();
    drawRect(barFrame, 0.15, 0.65, 0.55, 0.69, [230, 118, 34]);
    if (detector.detect({ rgba: barFrame, width: W, height: H, hints: { nose: lm[0] } }).ball) {
      falsePositives += 1;
    }

    // 2) Kadrajın %20'sini kaplayan dev turuncu tişört/duvar
    const wallFrame = createBlankFrame();
    drawRect(wallFrame, 0.05, 0.4, 0.55, 0.9, [222, 115, 42]);
    if (detector.detect({ rgba: wallFrame, width: W, height: H, hints: { nose: lm[0] } }).ball) {
      falsePositives += 1;
    }

    // 3) Yüz/cilt bölgesinde turuncuya yakın yuvarlak leke
    const faceFrame = createBlankFrame();
    drawCircle(faceFrame, 0.5, 0.25, 4, [215, 130, 72], false);
    if (detector.detect({ rgba: faceFrame, width: W, height: H, hints: { nose: lm[0] } }).ball) {
      falsePositives += 1;
    }

    // 4) Çok küçük 2 piksel turuncu gürültü
    const speckFrame = createBlankFrame();
    drawRect(speckFrame, 0.3, 0.4, 0.31, 0.42, [235, 120, 35]);
    if (detector.detect({ rgba: speckFrame, width: W, height: H, hints: { nose: lm[0] } }).ball) {
      falsePositives += 1;
    }

    expect(falsePositives).toBe(0);
  });

  it("Senaryo 8: Pota yoksa sonucu uydurmaz ('Doğrulanamadı'); pota görünürse gerçek sonuca göre karar verir", () => {
    const lm = makeShooterLandmarks();

    // A) Pota görüntüde yok -> sonuç kesinlikle "Doğrulanamadı"
    let noHoopTracker = createInitialBasketballTrackerState();
    noHoopTracker = updateBasketballTracker(
      noHoopTracker,
      { x: 0.67, y: 0.34, radiusNorm: 0.04, confidence: 0.9 },
      lm,
      "right",
      1000
    );
    noHoopTracker = updateBasketballTracker(
      noHoopTracker,
      { x: 0.72, y: 0.22, radiusNorm: 0.04, confidence: 0.88 },
      lm,
      "right",
      1150
    );
    noHoopTracker = updateBasketballTracker(
      noHoopTracker,
      { x: 0.78, y: 0.14, radiusNorm: 0.04, confidence: 0.87 },
      lm,
      "right",
      1300
    );
    // Uçuş tamamlanıp top kaybolunca
    noHoopTracker = updateBasketballTracker(noHoopTracker, null, lm, "right", 2300);

    expect(noHoopTracker.shotCount).toBe(1);
    expect(noHoopTracker.verifiedMadeCount).toBe(0);
    expect(noHoopTracker.verifiedMissedCount).toBe(0);
    expect(noHoopTracker.unverifiedCount).toBe(1);
    expect(noHoopTracker.lastShot?.outcome).toBe("unverified");
    expect(noHoopTracker.lastShot?.outcomeLabel).toBe("Doğrulanamadı");

    // B) Pota görüntüde net algılandığında çemberden geçen top -> "İsabet"
    const hoopFrame = createBlankFrame(32, 36, 44);
    // Beyaz panya + kırmızı-turuncu yatay çember
    drawRect(hoopFrame, 0.74, 0.12, 0.90, 0.25, [228, 232, 238]);
    drawRect(hoopFrame, 0.74, 0.25, 0.90, 0.275, [228, 74, 28]);
    const hoopDet = detector.detect({
      rgba: hoopFrame,
      width: W,
      height: H,
      hints: { wrist: lm[16], nose: lm[0] },
    });
    expect(hoopDet.hoop.visible).toBe(true);

    let madeTracker = createInitialBasketballTrackerState();
    madeTracker = updateBasketballTracker(
      madeTracker,
      { x: 0.67, y: 0.34, radiusNorm: 0.04, confidence: 0.9 },
      lm,
      "right",
      1000,
      { hoop: hoopDet.hoop }
    );
    madeTracker = updateBasketballTracker(
      madeTracker,
      { x: 0.74, y: 0.16, radiusNorm: 0.04, confidence: 0.9 },
      lm,
      "right",
      1150,
      { hoop: hoopDet.hoop }
    );
    madeTracker = updateBasketballTracker(
      madeTracker,
      {
        x: hoopDet.hoop.rimCenter!.x,
        y: hoopDet.hoop.rimCenter!.y,
        radiusNorm: 0.04,
        confidence: 0.9,
      },
      lm,
      "right",
      1320,
      { hoop: hoopDet.hoop }
    );
    madeTracker = updateBasketballTracker(madeTracker, null, lm, "right", 2300, {
      hoop: hoopDet.hoop,
    });

    expect(madeTracker.shotCount).toBe(1);
    expect(madeTracker.verifiedMadeCount).toBe(1);
    expect(madeTracker.lastShot?.outcome).toBe("verified_made");
    expect(madeTracker.lastShot?.outcomeLabel).toBe("İsabet");

    // C) Pota görünürken top çemberden uzak geçerse -> "İsabet Yok"
    let missedTracker = createInitialBasketballTrackerState();
    missedTracker = updateBasketballTracker(
      missedTracker,
      { x: 0.67, y: 0.34, radiusNorm: 0.04, confidence: 0.9 },
      lm,
      "right",
      1000,
      { hoop: hoopDet.hoop }
    );
    missedTracker = updateBasketballTracker(
      missedTracker,
      { x: 0.58, y: 0.12, radiusNorm: 0.04, confidence: 0.88 },
      lm,
      "right",
      1150,
      { hoop: hoopDet.hoop }
    );
    missedTracker = updateBasketballTracker(
      missedTracker,
      { x: 0.54, y: 0.44, radiusNorm: 0.04, confidence: 0.88 },
      lm,
      "right",
      1320,
      { hoop: hoopDet.hoop }
    );
    missedTracker = updateBasketballTracker(missedTracker, null, lm, "right", 2400, {
      hoop: hoopDet.hoop,
    });

    expect(missedTracker.shotCount).toBe(1);
    expect(missedTracker.verifiedMissedCount).toBe(1);
    expect(missedTracker.lastShot?.outcome).toBe("verified_missed");
    expect(missedTracker.lastShot?.outcomeLabel).toBe("İsabet Yok");
  });

  it("Senaryo 9 (Video Regresyon): El cilt tonuna kilitlenmez, üst kadraj çıkışında şutu ikiye bölmez", () => {
    const lm = makeShooterLandmarks({
      wrist: { x: 0.34, y: 0.19 },
      shoulder: { x: 0.27, y: 0.32 },
      nose: { x: 0.27, y: 0.26 },
    });
    const prevLuma = new Uint8ClampedArray(W * H).fill(32);

    // Uçuş sırasında bilek konumunda hareketsiz cilt tonu + sağda hareketsiz turuncu pano -> ikisi de reddedilmeli
    const frame = createBlankFrame(32, 36, 46);
    drawCircle(frame, 0.34, 0.19, 4.5, [212, 168, 136], false); // el cilt tonu
    drawRect(frame, 0.50, 0.60, 0.60, 0.78, [220, 108, 36]); // sabit turuncu duvar panosu
    // Önceki karede de aynı cilt ve pano mevcut (hareketsiz)
    for (let i = 0; i < W * H; i += 1) {
      const idx = i * 4;
      prevLuma[i] = Math.round(
        0.299 * frame[idx] + 0.587 * frame[idx + 1] + 0.114 * frame[idx + 2]
      );
    }

    const detDuringFlight = detector.detect({
      rgba: frame,
      width: W,
      height: H,
      prevLuma,
      hints: { wrist: lm[16], nose: lm[0], inFlight: true },
    });
    expect(detDuringFlight.ball).toBeNull();

    // Üst kenardan ~650ms ayrılıp dönen şut tek şut (shotCount = 1) kalmalı
    let tState = createInitialBasketballTrackerState();
    tState = updateBasketballTracker(
      tState,
      { x: 0.34, y: 0.19, radiusNorm: 0.04, confidence: 0.88 },
      lm,
      "right",
      1000
    );
    tState = updateBasketballTracker(
      tState,
      { x: 0.44, y: 0.03, radiusNorm: 0.04, confidence: 0.88 },
      lm,
      "right",
      1250
    );
    // 650ms üst kenar çıkışı
    tState = updateBasketballTracker(tState, null, lm, "right", 1900);
    expect(tState.status).toBe("in_flight");
    expect(tState.occlusionState).toBe("brief_lost");

    // Tekrar kadraja dönüş
    tState = updateBasketballTracker(
      tState,
      { x: 0.65, y: 0.04, radiusNorm: 0.04, confidence: 0.88 },
      lm,
      "right",
      1960
    );
    expect(tState.shotCount).toBe(1);
    expect(tState.status).toBe("in_flight");
  });
});
