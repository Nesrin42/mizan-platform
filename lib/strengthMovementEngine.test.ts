import { describe, expect, it } from "vitest";
import {
  createInitialStrengthState,
  evaluateStrengthMovement,
} from "./strengthMovementEngine";

const baseSidePoints = {
  shoulder: { x: 0.3, y: 0.58, z: 0, visibility: 0.99 },
  elbow: { x: 0.3, y: 0.7, z: 0, visibility: 0.99 },
  wrist: { x: 0.3, y: 0.8, z: 0, visibility: 0.99 },
  hip: { x: 0.55, y: 0.66, z: 0, visibility: 0.99 },
  knee: { x: 0.68, y: 0.71, z: 0, visibility: 0.99 },
  ankle: { x: 0.8, y: 0.74, z: 0, visibility: 0.99 },
  leftShoulder: { x: 0.3, y: 0.58, z: 0, visibility: 0.99 },
  rightShoulder: { x: 0.31, y: 0.64, z: 0, visibility: 0.99 },
};

describe("strengthMovementEngine Faz 2 regresyon testleri", () => {
  it("şınavda tam tekrarı sayar, yarım tekrarı eksik olarak ayırır ve yavaşlamada yorgunluk algılar", () => {
    let state = createInitialStrengthState("pushup");
    let t = 1000;
    let completed = 0;
    let incomplete = 0;
    let fatigued = false;

    const runPushup = (seq: number[], stepMs: number) => {
      for (const elbowDeg of seq) {
        t += stepMs;
        const out = evaluateStrengthMovement({
          exerciseId: "pushup",
          angles: {
            elbowAngle: elbowDeg,
            shoulderAngle: 50,
            kneeAngle: 175,
            torsoHipKneeAngle: 172,
            torsoHipAnkleAngle: 172,
          },
          points: baseSidePoints,
          prevState: state,
          holdValidSeconds: 0,
          timestampMs: t,
          dtSeconds: stepMs / 1000,
          targetGoal: 10,
        });
        state = out.nextState;
        if (out.repIncremented) completed += 1;
        if (out.incompleteRepDetected) incomplete += 1;
        if (out.fatigueDetected) fatigued = true;
      }
    };

    // 1 yarım tekrar (112° dibe inmiyor, >=320ms gerçekçi yarım tekrar süresi)
    runPushup([165, 165, 128, 112, 112, 128, 165, 165], 120);
    expect(completed).toBe(0);
    expect(incomplete).toBe(1);

    // 3 hızlı temiz tekrar
    for (let i = 0; i < 3; i++) {
      runPushup([165, 165, 120, 120, 82, 82, 125, 125, 165, 165], 80);
    }
    expect(completed).toBe(3);
    expect(fatigued).toBe(false);

    // 3 yavaşlamış tekrar -> mekanik yorgunluk tetiklenir
    for (let i = 0; i < 3; i++) {
      runPushup([165, 165, 120, 120, 88, 88, 125, 125, 165, 165], 160);
    }
    expect(completed).toBe(6);
    expect(fatigued).toBe(true);
  });

  it("yan profil plank çekiminde çift omuz simetri kilidi ile hatalı uyarıyı bastırır", () => {
    let state = createInitialStrengthState("plank");
    let t = 1000;
    let sawSymmetry = false;

    for (let i = 0; i < 8; i++) {
      t += 150;
      const out = evaluateStrengthMovement({
        exerciseId: "plank",
        angles: {
          elbowAngle: 90,
          shoulderAngle: 85,
          kneeAngle: 175,
          torsoHipKneeAngle: 172,
          torsoHipAnkleAngle: 172,
        },
        points: baseSidePoints,
        prevState: state,
        holdValidSeconds: i * 0.15,
        timestampMs: t,
        dtSeconds: 0.15,
      });
      state = out.nextState;
      if (out.cue?.message.includes("simetrin")) sawSymmetry = true;
    }
    expect(sawSymmetry).toBe(false);
  });

  it("cepheden asimetrik omuz duruşunda simetri uyarısı üretir", () => {
    let state = createInitialStrengthState("plank");
    let t = 1000;
    let sawSymmetry = false;

    for (let i = 0; i < 8; i++) {
      t += 150;
      const out = evaluateStrengthMovement({
        exerciseId: "plank",
        angles: {
          elbowAngle: 90,
          shoulderAngle: 85,
          kneeAngle: 175,
          torsoHipKneeAngle: 172,
          torsoHipAnkleAngle: 172,
        },
        points: {
          ...baseSidePoints,
          leftShoulder: { x: 0.25, y: 0.5, z: 0, visibility: 0.99 },
          rightShoulder: { x: 0.55, y: 0.62, z: 0, visibility: 0.99 },
        },
        prevState: state,
        holdValidSeconds: i * 0.15,
        timestampMs: t,
        dtSeconds: 0.15,
      });
      state = out.nextState;
      if (out.cue?.message.includes("simetrin")) sawSymmetry = true;
    }
    expect(sawSymmetry).toBe(true);
  });

  it("hedef tekrar ve plank süre kilometre taşlarını sırayla ve set başına en fazla bir kez tetikler", () => {
    // 12 tekrarlı şınavda tüm kilometre taşları: Yarı yoldasın (6), Son 5 (7), 3 (9), 2 (10), 1 (11), Hedef tamamlandı (12)
    let state = createInitialStrengthState("pushup");
    let t = 1000;
    const milestones: string[] = [];

    const doCleanRep = () => {
      for (const elbowDeg of [165, 165, 120, 82, 82, 125, 165, 165]) {
        t += 80;
        const out = evaluateStrengthMovement({
          exerciseId: "pushup",
          angles: {
            elbowAngle: elbowDeg,
            shoulderAngle: 50,
            kneeAngle: 175,
            torsoHipKneeAngle: 172,
            torsoHipAnkleAngle: 172,
          },
          points: baseSidePoints,
          prevState: state,
          holdValidSeconds: 0,
          timestampMs: t,
          dtSeconds: 0.08,
          targetGoal: 12,
        });
        state = out.nextState;
        if (out.spokenMilestone) {
          milestones.push(out.spokenMilestone);
        }
      }
    };

    for (let rep = 0; rep < 14; rep++) {
      doCleanRep();
    }

    expect(milestones).toEqual([
      "Yarı yoldasın",
      "Son 5",
      "3",
      "2",
      "1",
      "Hedef tamamlandı",
    ]);

    // 30 sn plankta kilometre taşları tek seferlik ve doğru saniyelerde tetiklenir
    let plankState = createInitialStrengthState("plank");
    const plankMilestones: string[] = [];
    let holdSec = 0;
    for (let step = 1; step <= 32; step++) {
      holdSec = step;
      const out = evaluateStrengthMovement({
        exerciseId: "plank",
        angles: {
          elbowAngle: 90,
          shoulderAngle: 85,
          kneeAngle: 175,
          torsoHipKneeAngle: 172,
          torsoHipAnkleAngle: 172,
        },
        points: baseSidePoints,
        prevState: plankState,
        holdValidSeconds: holdSec,
        timestampMs: 1000 + step * 1000,
        dtSeconds: 1,
        targetGoal: 30,
      });
      plankState = out.nextState;
      if (out.spokenMilestone) {
        plankMilestones.push(out.spokenMilestone);
      }
    }

    expect(plankMilestones).toEqual([
      "Yarı yoldasın",
      "Son 5",
      "3",
      "2",
      "1",
      "Hedef tamamlandı",
    ]);
  });
});
