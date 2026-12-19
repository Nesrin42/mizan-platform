import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  INITIAL_SESSIONS,
  loadWorkoutSessions,
  setDemoModeEnabled,
} from "./storage";
import { validateValidationCreateInput } from "./server/validators";

describe("E-05 Doğrulama Kalıcılığı ve Demo Veri İzolasyonu", () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    Object.defineProperty(globalThis, "window", {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
    vi.resetModules();
  });

  it("loadWorkoutSessions varsayılan olarak boş dizi döner, yalnızca demo modu açıldığında örnek oturumları yükler", () => {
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

    expect(loadWorkoutSessions()).toEqual([]);

    setDemoModeEnabled(true);
    expect(loadWorkoutSessions()).toEqual(INITIAL_SESSIONS);

    setDemoModeEnabled(false);
    expect(loadWorkoutSessions()).toEqual([]);
  });

  it("validateValidationCreateInput tekli/toplu girdiyi doğrular ve sınır dışı açıları reddeder", () => {
    const okBatch = validateValidationCreateInput({
      items: [
        { label: "Şınav #1", reference: 88.25, camera: 90.1, sourceMethod: "csv" },
        { reference: 170, camera: 172 },
      ],
      replace: true,
    });
    expect(okBatch.ok).toBe(true);
    if (okBatch.ok) {
      expect(okBatch.data.replace).toBe(true);
      expect(okBatch.data.items).toHaveLength(2);
      expect(okBatch.data.items[1].label).toBe("Ölçüm #2");
    }

    const badAngle = validateValidationCreateInput({
      reference: 420,
      camera: 90,
    });
    expect(badAngle.ok).toBe(false);
  });

  it("localRepository ValidationRecord çok kiracılı izolasyonu korur ve ALLOW_DEMO_SEED olmadan sahte seans basmaz", async () => {
    const tempDir = mkdtempSync(path.join(os.tmpdir(), "mizan-val-test-"));
    const prevDir = process.env.MIZAN_DATA_DIR;
    const prevSeed = process.env.ALLOW_DEMO_SEED;
    process.env.MIZAN_DATA_DIR = tempDir;
    delete process.env.ALLOW_DEMO_SEED;
    vi.resetModules();

    try {
      const repo = await import("./server/localRepository");
      const sessionsAnadolu = await repo.listSessionsForOrg("org-anadolu", {
        id: "user-admin-1",
        organizationId: "org-anadolu",
        email: "yonetici@mizan-demo.tr",
        name: "Selin Demir",
        role: "ORG_ADMIN",
        status: "active",
        createdAtIso: new Date().toISOString(),
      });
      expect(sessionsAnadolu).toEqual([]);

      const actorA = {
        id: "user-a",
        organizationId: "org-anadolu",
        email: "a@test.tr",
        name: "Antrenör A",
        role: "COACH" as const,
        status: "active" as const,
        createdAtIso: new Date().toISOString(),
      };
      const actorB = {
        id: "user-b",
        organizationId: "org-bosphorus",
        email: "b@test.tr",
        name: "Klinik B",
        role: "COACH" as const,
        status: "active" as const,
        createdAtIso: new Date().toISOString(),
      };

      const savedA = await repo.createValidationRecordsForOrg(
        "org-anadolu",
        actorA,
        [{ label: "Test A", reference: 90, camera: 91, sourceMethod: "manual" }],
        false
      );
      expect(savedA).toHaveLength(1);

      const listedB = await repo.listValidationRecordsForOrg("org-bosphorus");
      expect(listedB).toHaveLength(0);

      const crossDelete = await repo.deleteValidationRecordForOrg(
        "org-bosphorus",
        actorB,
        { id: savedA[0].id }
      );
      expect(crossDelete.ok).toBe(false);
    } finally {
      if (prevDir === undefined) delete process.env.MIZAN_DATA_DIR;
      else process.env.MIZAN_DATA_DIR = prevDir;
      if (prevSeed === undefined) delete process.env.ALLOW_DEMO_SEED;
      else process.env.ALLOW_DEMO_SEED = prevSeed;
      rmSync(tempDir, { recursive: true, force: true });
    }
  }, 15000);
});
