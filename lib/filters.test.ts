import { describe, expect, it } from "vitest";
import {
  OneEuroFilter,
  butterworthFiltFilt,
  calculateAngle3D,
  segmentActiveWindow,
} from "./filters";

describe("OneEuroFilter", () => {
  it("durağan sinyalde titremeyi azaltır", () => {
    const filter = new OneEuroFilter({ minCutoff: 1.5, beta: 0.08, dCutoff: 1.0 });
    const raw = [90, 94, 86, 93, 87, 92, 88, 91, 89];
    const filtered = raw.map((v, i) => filter.filter(v, 1000 + i * 33));
    const spreadRaw = Math.max(...raw.slice(1)) - Math.min(...raw.slice(1));
    const spreadFiltered =
      Math.max(...filtered.slice(3)) - Math.min(...filtered.slice(3));
    expect(spreadFiltered).toBeLessThan(spreadRaw);
  });

  it("hızlı sıçramalarda adaptif olarak yanıt verir ve sıfırlanabilir", () => {
    const filter = new OneEuroFilter({ minCutoff: 1.5, beta: 0.1, dCutoff: 1.0 });
    filter.filter(90, 1000);
    filter.filter(91, 1033);
    const jumped = filter.filter(165, 1133);
    expect(jumped).toBeGreaterThan(135);

    filter.reset();
    expect(filter.filter(75, 2000)).toBe(75);
  });
});

describe("calculateAngle3D", () => {
  it("derinlik ekseninde (Z) 90 derece ve 180 derece açıları doğru hesaplar", () => {
    expect(
      calculateAngle3D(
        { x: 0, y: 0, z: 0.5, visibility: 1 },
        { x: 0, y: 0, z: 0, visibility: 1 },
        { x: 0.5, y: 0, z: 0, visibility: 1 }
      )
    ).toBe(90);

    expect(
      calculateAngle3D(
        { x: 0, y: 0, z: 0.5, visibility: 1 },
        { x: 0, y: 0, z: 0, visibility: 1 },
        { x: 0, y: 0, z: -0.5, visibility: 1 }
      )
    ).toBe(180);
  });
});

describe("butterworthFiltFilt", () => {
  it("sıfır faz kayması ile tepe indeksini koruyarak gürültüyü yumuşatır", () => {
    const peakIdx = 20;
    const noisy = Array.from({ length: 41 }, (_, i) => {
      const gaussian = 95 + 65 * Math.exp(-Math.pow((i - peakIdx) / 5, 2));
      return gaussian + (i % 2 === 0 ? 4 : -4);
    });
    const out = butterworthFiltFilt(noisy, 5, 30);
    expect(out).toHaveLength(noisy.length);
    const outPeakIdx = out.indexOf(Math.max(...out));
    expect(Math.abs(outPeakIdx - peakIdx)).toBeLessThanOrEqual(1);
  });
});

describe("segmentActiveWindow", () => {
  it("baştaki ve sondaki bekleme karelerini ayıklayıp aktif hareket penceresini döndürür", () => {
    const signal = [
      ...Array(20).fill(90),
      93,
      104,
      122,
      142,
      160,
      170,
      164,
      140,
      115,
      96,
      ...Array(20).fill(90),
    ];
    const seg = segmentActiveWindow(signal, {
      sampleRateHz: 30,
      velocityThresholdDegPerSec: 30,
      minActiveFrames: 3,
      padFrames: 2,
    });
    expect(seg.isActive).toBe(true);
    expect(seg.startIndex).toBeGreaterThanOrEqual(15);
    expect(seg.startIndex).toBeLessThanOrEqual(22);
    expect(seg.endIndex).toBeGreaterThanOrEqual(27);
    expect(seg.endIndex).toBeLessThanOrEqual(35);
  });
});
