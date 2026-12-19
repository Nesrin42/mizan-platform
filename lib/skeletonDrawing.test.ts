import { describe, expect, it, vi } from "vitest";
import {
  drawSkeletonOverlay,
  VISIBLE_SKELETON_CONNECTIONS,
  VISIBLE_SKELETON_JOINT_INDICES,
} from "./biomechanics";
import type { PoseLandmark } from "./types";

describe("2B / 3B sadeleştirilmiş biyomekanik iskelet çizimi", () => {
  it("yalnızca 12 ana biyomekanik eklemi (11-16, 23-28) ve bunların bağlantılarını içerir", () => {
    const expected = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
    expect(VISIBLE_SKELETON_JOINT_INDICES.size).toBe(expected.length);
    for (const idx of expected) {
      expect(VISIBLE_SKELETON_JOINT_INDICES.has(idx)).toBe(true);
    }

    // Yüz (0-10), el/parmak (17-22) ve ayak ucu (29-32) hariç tutulmalıdır
    for (let i = 0; i <= 10; i++) {
      expect(VISIBLE_SKELETON_JOINT_INDICES.has(i)).toBe(false);
    }
    for (let i = 17; i <= 22; i++) {
      expect(VISIBLE_SKELETON_JOINT_INDICES.has(i)).toBe(false);
    }
    for (let i = 29; i <= 32; i++) {
      expect(VISIBLE_SKELETON_JOINT_INDICES.has(i)).toBe(false);
    }

    expect(VISIBLE_SKELETON_CONNECTIONS.length).toBeGreaterThanOrEqual(10);
    for (const conn of VISIBLE_SKELETON_CONNECTIONS) {
      expect(VISIBLE_SKELETON_JOINT_INDICES.has(conn.start)).toBe(true);
      expect(VISIBLE_SKELETON_JOINT_INDICES.has(conn.end)).toBe(true);
    }
  });

  it("drawSkeletonOverlay 33 nokta verildiğinde yalnızca 12 ana eklem dairesi çizer", () => {
    const arcCalls: Array<[number, number]> = [];
    const ctx = {
      save: vi.fn(),
      restore: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      fill: vi.fn(),
      arc: vi.fn((x: number, y: number) => {
        arcCalls.push([x, y]);
      }),
      roundRect: vi.fn(),
      measureText: vi.fn(() => ({ width: 32 })),
      fillText: vi.fn(),
      lineCap: "butt",
      strokeStyle: "",
      fillStyle: "",
      lineWidth: 1,
      font: "",
    } as unknown as CanvasRenderingContext2D;

    const landmarks: PoseLandmark[] = Array.from({ length: 33 }, (_, i) => ({
      x: (i + 1) / 40,
      y: (i + 1) / 40,
      z: 0,
      visibility: 0.99,
    }));

    drawSkeletonOverlay(ctx, 640, 480, landmarks, [], "right", false, "light");

    // Her görünür eklem için fill + stroke olmak üzere 2 arc çağrısı yapılır => 12 * 2 = 24
    expect(arcCalls.length).toBe(24);
  });
});
