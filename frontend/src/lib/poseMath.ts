import { SPORTS_MAP } from "./sports";
import type { LandmarkPoint, SportKey } from "../types/mizan";

export function calcJointAngle(
  a: LandmarkPoint,
  b: LandmarkPoint,
  c: LandmarkPoint,
): number {
  const abx = a.x - b.x;
  const aby = a.y - b.y;
  const cbx = c.x - b.x;
  const cby = c.y - b.y;
  const dot = abx * cbx + aby * cby;
  const mag = Math.hypot(abx, aby) * Math.hypot(cbx, cby) || 1;
  const clamped = Math.max(-1, Math.min(1, dot / mag));
  return Math.round((Math.acos(clamped) * 180) / Math.PI);
}

export function pickBestSide(
  landmarks: LandmarkPoint[],
  sport: SportKey,
): { side: "left" | "right"; joints: [number, number, number] } {
  const spec = SPORTS_MAP[sport];
  const score = (arr: [number, number, number]) =>
    arr.reduce((sum, idx) => sum + (landmarks[idx]?.visibility ?? 0), 0);

  if (score(spec.rightJoints) >= score(spec.leftJoints)) {
    return { side: "right", joints: spec.rightJoints };
  }
  return { side: "left", joints: spec.leftJoints };
}

export interface RepTrackerState {
  phaseState: "IDLE" | "MOVING";
  bestAngle: number;
  hipBroken: boolean;
  holdStartMs: number;
  lastWarnMs: number;
}

export function createInitialRepTracker(): RepTrackerState {
  return {
    phaseState: "IDLE",
    bestAngle: 180,
    hipBroken: false,
    holdStartMs: 0,
    lastWarnMs: 0,
  };
}

export interface RepEvalOutcome {
  event: "none" | "correct" | "wrong";
  phaseLabel: string;
  feedbackText: string;
  angleUsed: number;
}

export function evaluateLiveRep(
  sport: SportKey,
  angleDeg: number,
  landmarks: LandmarkPoint[],
  side: "left" | "right",
  tracker: RepTrackerState,
  nowMs: number,
): RepEvalOutcome {
  const spec = SPORTS_MAP[sport];

  if (spec.direction === "hold") {
    if (angleDeg >= spec.minAngle && angleDeg <= spec.maxAngle) {
      if (tracker.holdStartMs === 0) tracker.holdStartMs = nowMs;
      const elapsedSec = (nowMs - tracker.holdStartMs) / 1000;
      if (elapsedSec >= 4.0) {
        tracker.holdStartMs = nowMs;
        return {
          event: "correct",
          phaseLabel: "DOĞRU DURUŞ (+1)",
          feedbackText: spec.okText,
          angleUsed: angleDeg,
        };
      }
      return {
        event: "none",
        phaseLabel: `DOĞRU DURUŞ (${elapsedSec.toFixed(1)} sn)`,
        feedbackText: spec.okText,
        angleUsed: angleDeg,
      };
    }
    tracker.holdStartMs = 0;
    if (nowMs - tracker.lastWarnMs > 3000) {
      tracker.lastWarnMs = nowMs;
      return {
        event: "wrong",
        phaseLabel: "BEL HİZASI BOZULDU",
        feedbackText: spec.lowText,
        angleUsed: angleDeg,
      };
    }
    return {
      event: "none",
      phaseLabel: "DÜZELTME GEREKLİ",
      feedbackText: spec.lowText,
      angleUsed: angleDeg,
    };
  }

  if (sport === "pushup") {
    const sIdx = side === "right" ? 12 : 11;
    const hIdx = side === "right" ? 24 : 23;
    const aIdx = side === "right" ? 28 : 27;
    let plankDeg: number | null = null;
    if (
      landmarks[sIdx] &&
      landmarks[hIdx] &&
      landmarks[aIdx] &&
      landmarks[aIdx].visibility > 0.45
    ) {
      plankDeg = calcJointAngle(landmarks[sIdx], landmarks[hIdx], landmarks[aIdx]);
    }
    if (plankDeg !== null && plankDeg < 152) {
      tracker.hipBroken = true;
      if (nowMs - tracker.lastWarnMs > 3200) {
        tracker.lastWarnMs = nowMs;
        return {
          event: "wrong",
          phaseLabel: "BEL ÇÖKMESİ UYARISI",
          feedbackText: "Uyarı: Beliniz çöktü! Kalçayı sıkıp gövdeyi düz tutun.",
          angleUsed: angleDeg,
        };
      }
    }
  }

  if (spec.direction === "down") {
    if (tracker.phaseState === "IDLE") {
      if (angleDeg < spec.startAngle - 10) {
        tracker.phaseState = "MOVING";
        tracker.bestAngle = angleDeg;
        tracker.hipBroken = false;
        return {
          event: "none",
          phaseLabel: "İNİŞ FAZI ÖLÇÜLÜYOR",
          feedbackText: `${spec.name} iniş fazı izleniyor...`,
          angleUsed: angleDeg,
        };
      }
      return {
        event: "none",
        phaseLabel: "BAŞLANGIÇ BEKLENİYOR",
        feedbackText: `${spec.name} için başlangıç pozisyonundan harekete geçin.`,
        angleUsed: angleDeg,
      };
    }

    tracker.bestAngle = Math.min(tracker.bestAngle, angleDeg);
    if (angleDeg >= spec.startAngle - 5) {
      const peak = tracker.bestAngle;
      tracker.phaseState = "IDLE";
      const broken = tracker.hipBroken;
      tracker.hipBroken = false;

      if (broken) {
        return {
          event: "wrong",
          phaseLabel: "HATALI FORM — SAYAÇ ARTMADI",
          feedbackText: "Hatalı Şınav: Tekrar boyunca bel hizası bozuldu.",
          angleUsed: peak,
        };
      }
      if (peak >= spec.minAngle && peak <= spec.maxAngle) {
        return {
          event: "correct",
          phaseLabel: "DOĞRU TEKRAR (+1)",
          feedbackText: `${spec.okText} (Alt tepe: ${peak}°)`,
          angleUsed: peak,
        };
      }
      return {
        event: "wrong",
        phaseLabel: "YANLIŞ AÇI UYARISI",
        feedbackText: peak < spec.minAngle ? spec.lowText : spec.highText,
        angleUsed: peak,
      };
    }
    return {
      event: "none",
      phaseLabel: "HAREKET ÖLÇÜLÜYOR",
      feedbackText: `Alt tepe derinliği izleniyor (${angleDeg}°)...`,
      angleUsed: angleDeg,
    };
  }

  // direction === "up" (Basketbol, Tenis, Dart)
  if (tracker.phaseState === "IDLE") {
    if (angleDeg < spec.minAngle - 15 && nowMs - tracker.lastWarnMs > 3000) {
      tracker.lastWarnMs = nowMs;
      return {
        event: "wrong",
        phaseLabel: "HAZIRLIK UYARISI",
        feedbackText: spec.lowText,
        angleUsed: angleDeg,
      };
    }
    if (angleDeg > spec.startAngle + 15) {
      tracker.phaseState = "MOVING";
      tracker.bestAngle = angleDeg;
      return {
        event: "none",
        phaseLabel: "ATIŞ / SALINIM BAŞLADI",
        feedbackText: "Hareket izleniyor...",
        angleUsed: angleDeg,
      };
    }
    return {
      event: "none",
      phaseLabel: "HAZIRLIK POZİSYONU",
      feedbackText: spec.guide,
      angleUsed: angleDeg,
    };
  }

  tracker.bestAngle = Math.max(tracker.bestAngle, angleDeg);
  if (angleDeg <= spec.startAngle + 5) {
    const peak = tracker.bestAngle;
    tracker.phaseState = "IDLE";
    if (peak >= (spec.peakTrigger ?? 135)) {
      return {
        event: "correct",
        phaseLabel: "DOĞRU ATIŞ (+1)",
        feedbackText: spec.okText,
        angleUsed: peak,
      };
    }
    return {
      event: "wrong",
      phaseLabel: "EKSİK UZANIM",
      feedbackText: spec.highText,
      angleUsed: peak,
    };
  }

  return {
    event: "none",
    phaseLabel: "ÇIKIŞ FAZI",
    feedbackText: `Açılım: ${angleDeg}°`,
    angleUsed: angleDeg,
  };
}
