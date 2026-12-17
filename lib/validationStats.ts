export interface PairedMeasurement {
  label?: string;
  reference: number;
  camera: number;
}

export interface ValidationStatistics {
  sampleCount: number;
  mae: number;
  rmse: number;
  pearsonR: number | null;
  meanBias: number;
  sdDiff: number;
  loaUpper: number;
  loaLower: number;
  withinFiveDegPct: number;
  diffs: Array<{
    index: number;
    label: string;
    reference: number;
    camera: number;
    mean: number;
    diff: number;
  }>;
}

/**
 * Referans ölçüm (gonyometre / Kinovea / IMU) ile kamera açısı çiftleri arasında
 * MAE, RMSE, Pearson korelasyon (r) ve Bland-Altman (±1.96 SD) uyum sınırlarını hesaplar.
 */
export function computeValidationStatistics(
  pairs: PairedMeasurement[]
): ValidationStatistics | null {
  const valid = pairs.filter(
    (p) => Number.isFinite(p.reference) && Number.isFinite(p.camera)
  );
  const n = valid.length;
  if (n === 0) return null;

  let sumAbs = 0;
  let sumSq = 0;
  let sumDiff = 0;
  let within5 = 0;
  let sumRef = 0;
  let sumCam = 0;

  const diffs = valid.map((p, idx) => {
    const diff = p.camera - p.reference;
    const absErr = Math.abs(diff);
    sumAbs += absErr;
    sumSq += diff * diff;
    sumDiff += diff;
    if (absErr <= 5) within5 += 1;
    sumRef += p.reference;
    sumCam += p.camera;

    return {
      index: idx + 1,
      label: p.label?.trim() || `Ölçüm #${idx + 1}`,
      reference: Number(p.reference.toFixed(2)),
      camera: Number(p.camera.toFixed(2)),
      mean: Number(((p.reference + p.camera) / 2).toFixed(2)),
      diff: Number(diff.toFixed(2)),
    };
  });

  const mae = sumAbs / n;
  const rmse = Math.sqrt(sumSq / n);
  const meanBias = sumDiff / n;

  // Örneklem standart sapması (n > 1 ise n - 1 paydası)
  const varianceDiff =
    n > 1
      ? diffs.reduce((acc, d) => acc + Math.pow(d.diff - meanBias, 2), 0) /
        (n - 1)
      : 0;
  const sdDiff = Math.sqrt(varianceDiff);
  const loaUpper = meanBias + 1.96 * sdDiff;
  const loaLower = meanBias - 1.96 * sdDiff;

  // Pearson korelasyon katsayısı
  let pearsonR: number | null = null;
  if (n >= 2) {
    const meanRef = sumRef / n;
    const meanCam = sumCam / n;
    let num = 0;
    let denRef = 0;
    let denCam = 0;
    for (const p of valid) {
      const dr = p.reference - meanRef;
      const dc = p.camera - meanCam;
      num += dr * dc;
      denRef += dr * dr;
      denCam += dc * dc;
    }
    const denom = Math.sqrt(denRef * denCam);
    if (denom > 1e-9) {
      pearsonR = Number(Math.max(-1, Math.min(1, num / denom)).toFixed(4));
    }
  }

  return {
    sampleCount: n,
    mae: Number(mae.toFixed(2)),
    rmse: Number(rmse.toFixed(2)),
    pearsonR,
    meanBias: Number(meanBias.toFixed(2)),
    sdDiff: Number(sdDiff.toFixed(2)),
    loaUpper: Number(loaUpper.toFixed(2)),
    loaLower: Number(loaLower.toFixed(2)),
    withinFiveDegPct: Number(((within5 / n) * 100).toFixed(1)),
    diffs,
  };
}

/**
 * CSV veya iki sütunlu ham metni (referans,kamera veya etiket,referans,kamera) ayrıştırır.
 */
export function parseValidationCsv(text: string): PairedMeasurement[] {
  const out: PairedMeasurement[] = [];
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of lines) {
    const sep = line.includes(";") ? ";" : line.includes("\t") ? "\t" : ",";
    const parts = line.split(sep).map((s) => s.trim());
    if (parts.length < 2) continue;

    if (parts.length === 2) {
      const refVal = Number(parts[0].replace(",", "."));
      const camVal = Number(parts[1].replace(",", "."));
      if (Number.isFinite(refVal) && Number.isFinite(camVal)) {
        out.push({ reference: refVal, camera: camVal });
      }
    } else {
      const refVal = Number(parts[1].replace(",", "."));
      const camVal = Number(parts[2].replace(",", "."));
      if (Number.isFinite(refVal) && Number.isFinite(camVal)) {
        out.push({ label: parts[0], reference: refVal, camera: camVal });
      }
    }
  }
  return out;
}
