import type { PoseLandmark } from "./types";

function smoothingAlpha(cutoffHz: number, dtSec: number): number {
  const safeCutoff = Math.max(1e-3, cutoffHz);
  const tau = 1.0 / (2.0 * Math.PI * safeCutoff);
  return 1.0 / (1.0 + tau / Math.max(1e-4, dtSec));
}

export interface OneEuroOptions {
  minCutoff?: number;
  beta?: number;
  dCutoff?: number;
}

/**
 * 1€ (One Euro) Adaptif Alçak Geçiren Filtre (Casiez et al., CHI 2012).
 * Durağan anlarda titremeyi bastırır; hızlı eklem hareketlerinde gecikmeyi azaltır.
 */
export class OneEuroFilter {
  private readonly minCutoff: number;
  private readonly beta: number;
  private readonly dCutoff: number;
  private lastTimestampMs: number | null = null;
  private prevFiltered: number | null = null;
  private prevDerivative = 0;

  constructor(options: OneEuroOptions = {}) {
    this.minCutoff = options.minCutoff ?? 1.6;
    this.beta = options.beta ?? 0.06;
    this.dCutoff = options.dCutoff ?? 1.0;
  }

  public reset(): void {
    this.lastTimestampMs = null;
    this.prevFiltered = null;
    this.prevDerivative = 0;
  }

  public filter(value: number, timestampMs: number): number {
    if (!Number.isFinite(value)) return this.prevFiltered ?? 0;

    if (this.lastTimestampMs === null || this.prevFiltered === null) {
      this.lastTimestampMs = timestampMs;
      this.prevFiltered = value;
      this.prevDerivative = 0;
      return value;
    }

    const dtMs = timestampMs - this.lastTimestampMs;
    if (dtMs <= 0) {
      return this.prevFiltered;
    }

    const dtSec = Math.min(0.25, Math.max(1e-3, dtMs / 1000));
    const rawDerivative = (value - this.prevFiltered) / dtSec;

    const dAlpha = smoothingAlpha(this.dCutoff, dtSec);
    const filteredDerivative =
      dAlpha * rawDerivative + (1 - dAlpha) * this.prevDerivative;

    const adaptiveCutoff =
      this.minCutoff + this.beta * Math.abs(filteredDerivative);
    const alpha = smoothingAlpha(adaptiveCutoff, dtSec);
    const filteredValue = alpha * value + (1 - alpha) * this.prevFiltered;

    this.lastTimestampMs = timestampMs;
    this.prevDerivative = filteredDerivative;
    this.prevFiltered = filteredValue;

    return filteredValue;
  }
}

/**
 * MediaPipe worldLandmarks (3B metrik uzay) noktaları arasında
 * 2B kamera perspektif sapmasından bağımsız gerçek 3B eklem açısını (derece) hesaplar.
 */
export function calculateAngle3D(
  a: PoseLandmark,
  b: PoseLandmark,
  c: PoseLandmark
): number {
  const abX = a.x - b.x;
  const abY = a.y - b.y;
  const abZ = (a.z ?? 0) - (b.z ?? 0);

  const cbX = c.x - b.x;
  const cbY = c.y - b.y;
  const cbZ = (c.z ?? 0) - (b.z ?? 0);

  const magAB = Math.hypot(abX, abY, abZ);
  const magCB = Math.hypot(cbX, cbY, cbZ);

  if (magAB < 1e-6 || magCB < 1e-6) return 0;

  const dot = abX * cbX + abY * cbY + abZ * cbZ;
  const cosine = Math.min(1, Math.max(-1, dot / (magAB * magCB)));
  return Math.round((Math.acos(cosine) * 180) / Math.PI);
}

interface BiquadCoeffs {
  b0: number;
  b1: number;
  b2: number;
  a1: number;
  a2: number;
}

function computeLowpassBiquad(cutoffHz: number, sampleRateHz: number): BiquadCoeffs {
  const safeFs = Math.max(5, sampleRateHz);
  const nyquist = safeFs * 0.5;
  const clampedCutoff = Math.min(nyquist * 0.9, Math.max(0.5, cutoffHz));
  const w0 = (2 * Math.PI * clampedCutoff) / safeFs;
  const cosW0 = Math.cos(w0);
  const sinW0 = Math.sin(w0);
  // Q = 1 / sqrt(2) -> 2. derece kritik sönümlü Butterworth; ileri-geri geçişte 4. derece sıfır fazlı olur.
  const alpha = sinW0 / Math.SQRT2;
  const a0 = 1 + alpha;

  return {
    b0: ((1 - cosW0) / 2) / a0,
    b1: (1 - cosW0) / a0,
    b2: ((1 - cosW0) / 2) / a0,
    a1: (-2 * cosW0) / a0,
    a2: (1 - alpha) / a0,
  };
}

function runBiquadForward(samples: number[], c: BiquadCoeffs): number[] {
  const out = new Array<number>(samples.length);
  let x1 = samples[0] ?? 0;
  let x2 = samples[0] ?? 0;
  let y1 = samples[0] ?? 0;
  let y2 = samples[0] ?? 0;

  for (let i = 0; i < samples.length; i++) {
    const x0 = samples[i];
    const y0 = c.b0 * x0 + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2;
    out[i] = y0;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
  }
  return out;
}

/**
 * Kayıtlı video sinyalleri için 4. derece sıfır fazlı Butterworth eşdeğeri (filtfilt) alçak geçiren filtre.
 * Uç etkilerini azaltmak için yansıtmalı kenar doldurma uygular.
 */
export function butterworthFiltFilt(
  signal: number[],
  cutoffHz = 6,
  sampleRateHz = 30
): number[] {
  if (signal.length < 4) {
    return [...signal];
  }

  const coeffs = computeLowpassBiquad(cutoffHz, sampleRateHz);
  const pad = Math.min(12, signal.length - 1);
  const padded: number[] = [];

  // Sol yansıtma doldurması
  for (let i = pad; i >= 1; i--) {
    padded.push(2 * signal[0] - signal[i]);
  }
  for (let i = 0; i < signal.length; i++) {
    padded.push(signal[i]);
  }
  // Sağ yansıtma doldurması
  const last = signal[signal.length - 1];
  for (let i = 1; i <= pad; i++) {
    padded.push(2 * last - signal[signal.length - 1 - i]);
  }

  const forward = runBiquadForward(padded, coeffs);
  const reversed = forward.slice().reverse();
  const backward = runBiquadForward(reversed, coeffs).reverse();

  return backward.slice(pad, pad + signal.length);
}

export interface ActiveWindowOptions {
  sampleRateHz?: number;
  velocityThresholdDegPerSec?: number;
  minActiveFrames?: number;
  padFrames?: number;
}

export interface ActiveWindowSegment {
  startIndex: number;
  endIndex: number;
  isActive: boolean;
  peakVelocity: number;
}

/**
 * Kayıtlı video başındaki ve sonundaki hareketsiz bekleme karelerini ayıklayarak
 * aktif şut/egzersiz penceresinin indeks aralığını döndürür.
 */
export function segmentActiveWindow(
  angleSignal: number[],
  options: ActiveWindowOptions = {}
): ActiveWindowSegment {
  const n = angleSignal.length;
  if (n < 3) {
    return {
      startIndex: 0,
      endIndex: Math.max(0, n - 1),
      isActive: false,
      peakVelocity: 0,
    };
  }

  const fs = Math.max(5, options.sampleRateHz ?? 30);
  const minFrames = Math.max(2, options.minActiveFrames ?? 4);
  const padFrames = Math.max(0, options.padFrames ?? 3);

  const smoothed = butterworthFiltFilt(angleSignal, Math.min(6, fs * 0.3), fs);
  const velocities = new Array<number>(n).fill(0);
  let peakVelocity = 0;

  for (let i = 1; i < n; i++) {
    const v = Math.abs(smoothed[i] - smoothed[i - 1]) * fs;
    velocities[i] = v;
    if (v > peakVelocity) peakVelocity = v;
  }

  const dynamicFloor = peakVelocity * 0.14;
  const threshold = Math.max(options.velocityThresholdDegPerSec ?? 18, dynamicFloor);

  // İlk ve son sürekli aktif kare indekslerini bul
  let firstActive = -1;
  let lastActive = -1;
  let streak = 0;

  for (let i = 1; i < n; i++) {
    if (velocities[i] >= threshold) {
      streak += 1;
      if (streak >= minFrames && firstActive === -1) {
        firstActive = i - streak + 1;
      }
      if (streak >= minFrames) {
        lastActive = i;
      }
    } else {
      streak = 0;
    }
  }

  if (firstActive === -1 || lastActive === -1) {
    return {
      startIndex: 0,
      endIndex: n - 1,
      isActive: false,
      peakVelocity: Math.round(peakVelocity),
    };
  }

  return {
    startIndex: Math.max(0, firstActive - padFrames),
    endIndex: Math.min(n - 1, lastActive + padFrames),
    isActive: true,
    peakVelocity: Math.round(peakVelocity),
  };
}
