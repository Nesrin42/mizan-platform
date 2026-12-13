"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Box, RotateCcw } from "lucide-react";
import { POSE_INDEX } from "@/lib/biomechanics";
import { EXERCISES } from "@/lib/exercises";
import type { ExerciseId, PoseLandmark, ThemeMode } from "@/lib/types";
import { MEDIAPIPE_POSE_CONNECTIONS } from "@/services/poseLandmarkerService";

export interface LiveSkeleton3DPayload {
  landmarks: PoseLandmark[];
  worldLandmarks?: PoseLandmark[];
  mirror: boolean;
  activeSide: "left" | "right";
  hasWarning: boolean;
}

interface Skeleton3DViewerProps {
  exerciseId: ExerciseId;
  theme: ThemeMode;
  isAnalyzing: boolean;
  poseDetected: boolean;
  subscribeLivePose: (
    listener: (payload: LiveSkeleton3DPayload | null) => void
  ) => () => void;
}

function getHighlightedJointSet(
  exerciseId: ExerciseId,
  side: "left" | "right"
): Set<number> {
  const isLeft = side === "left";
  const shoulder = isLeft
    ? POSE_INDEX.LEFT_SHOULDER
    : POSE_INDEX.RIGHT_SHOULDER;
  const elbow = isLeft ? POSE_INDEX.LEFT_ELBOW : POSE_INDEX.RIGHT_ELBOW;
  const wrist = isLeft ? POSE_INDEX.LEFT_WRIST : POSE_INDEX.RIGHT_WRIST;
  const hip = isLeft ? POSE_INDEX.LEFT_HIP : POSE_INDEX.RIGHT_HIP;
  const knee = isLeft ? POSE_INDEX.LEFT_KNEE : POSE_INDEX.RIGHT_KNEE;
  const ankle = isLeft ? POSE_INDEX.LEFT_ANKLE : POSE_INDEX.RIGHT_ANKLE;

  if (exerciseId === "pushup") {
    return new Set([shoulder, elbow, wrist, hip, ankle]);
  }
  if (exerciseId === "situp") {
    return new Set([shoulder, hip, knee, ankle]);
  }
  if (exerciseId === "plank") {
    return new Set([shoulder, elbow, hip, knee, ankle]);
  }
  return new Set([shoulder, elbow, wrist, hip, knee]);
}

export function Skeleton3DViewer({
  exerciseId,
  theme,
  isAnalyzing,
  poseDetected,
  subscribeLivePose,
}: Skeleton3DViewerProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState(false);

  const exerciseRef = useRef(exerciseId);
  const themeRef = useRef(theme);
  const livePayloadRef = useRef<LiveSkeleton3DPayload | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const gridRef = useRef<THREE.GridHelper | null>(null);

  useEffect(() => {
    exerciseRef.current = exerciseId;
  }, [exerciseId]);

  useEffect(() => {
    themeRef.current = theme;
    if (sceneRef.current) {
      sceneRef.current.background = new THREE.Color(
        theme === "dark" ? "#0d121a" : "#f1f5f9"
      );
    }
    if (gridRef.current && sceneRef.current) {
      sceneRef.current.remove(gridRef.current);
      gridRef.current.geometry.dispose();
      const mats = Array.isArray(gridRef.current.material)
        ? gridRef.current.material
        : [gridRef.current.material];
      mats.forEach((m) => m.dispose());

      const nextGrid = new THREE.GridHelper(
        3,
        14,
        theme === "dark" ? 0x22d3ee : 0x1d4ed8,
        theme === "dark" ? 0x1f2937 : 0xcbd5e1
      );
      nextGrid.position.y = -0.85;
      sceneRef.current.add(nextGrid);
      gridRef.current = nextGrid;
    }
  }, [theme]);

  useEffect(() => {
    return subscribeLivePose((payload) => {
      livePayloadRef.current = payload;
    });
  }, [subscribeLivePose]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 300;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      queueMicrotask(() => setWebglError(true));
      return;
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(
      themeRef.current === "dark" ? "#0d121a" : "#f1f5f9"
    );
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.set(0, 0.25, 2.35);
    cameraRef.current = camera;

    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(0, 0, 0);
    controlsRef.current = controls;

    // Zemin ızgarası ve aydınlatma
    const grid = new THREE.GridHelper(
      3,
      14,
      themeRef.current === "dark" ? 0x22d3ee : 0x1d4ed8,
      themeRef.current === "dark" ? 0x1f2937 : 0xcbd5e1
    );
    grid.position.y = -0.85;
    scene.add(grid);
    gridRef.current = grid;

    const ambient = new THREE.AmbientLight(0xffffff, 0.9);
    scene.add(ambient);
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.85);
    dirLight.position.set(2, 4, 3);
    scene.add(dirLight);

    // 33 eklem küresi oluştur
    const jointMeshes: THREE.Mesh[] = [];
    const sphereGeo = new THREE.SphereGeometry(0.024, 16, 16);
    for (let i = 0; i < 33; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        roughness: 0.35,
        metalness: 0.1,
      });
      const mesh = new THREE.Mesh(sphereGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      jointMeshes.push(mesh);
    }

    // Kemik bağlantıları (silindirler)
    const boneCylGeo = new THREE.CylinderGeometry(0.01, 0.01, 1, 8);
    const boneMeshes: Array<{
      mesh: THREE.Mesh;
      a: number;
      b: number;
    }> = MEDIAPIPE_POSE_CONNECTIONS.map((conn) => {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        roughness: 0.45,
      });
      const mesh = new THREE.Mesh(boneCylGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      return { mesh, a: conn.start, b: conn.end };
    });

    const upVec = new THREE.Vector3(0, 1, 0);
    const dirVec = new THREE.Vector3();
    const midVec = new THREE.Vector3();

    const applyPoseToScene = (payload: LiveSkeleton3DPayload | null) => {
      if (!payload) {
        jointMeshes.forEach((m) => {
          m.visible = false;
        });
        boneMeshes.forEach((b) => {
          b.mesh.visible = false;
        });
        return;
      }

      const useWorld =
        Boolean(payload.worldLandmarks) &&
        (payload.worldLandmarks?.length ?? 0) >= 33;
      const lm =
        useWorld && payload.worldLandmarks
          ? payload.worldLandmarks
          : payload.landmarks;

      if (!lm || lm.length < 33) {
        jointMeshes.forEach((m) => {
          m.visible = false;
        });
        boneMeshes.forEach((b) => {
          b.mesh.visible = false;
        });
        return;
      }

      // Kalça merkezini (23 & 24) sahne merkezine al
      const hipX = ((lm[23]?.x ?? 0.5) + (lm[24]?.x ?? 0.5)) * 0.5;
      const hipY = ((lm[23]?.y ?? 0.5) + (lm[24]?.y ?? 0.5)) * 0.5;
      const hipZ = ((lm[23]?.z ?? 0) + (lm[24]?.z ?? 0)) * 0.5;

      const scaleXY = useWorld ? 1.25 : 1.8;
      const scaleZ = useWorld ? 1.25 : 1.4;
      const mirrorSign = payload.mirror ? -1 : 1;

      const highlightSet = getHighlightedJointSet(
        exerciseRef.current,
        payload.activeSide
      );
      const isDark = themeRef.current === "dark";
      const activeHex = payload.hasWarning
        ? isDark
          ? 0xf59e0b
          : 0xf97316
        : isDark
        ? 0x22d3ee
        : 0x1d4ed8;
      const baseJointHex = isDark ? 0x38bdf8 : 0x3b82f6;
      const headHex = isDark ? 0xf8fafc : 0x0f172a;
      const baseBoneHex = isDark ? 0x94a3b8 : 0x64748b;

      const coords: THREE.Vector3[] = [];
      for (let i = 0; i < 33; i++) {
        const pt = lm[i];
        const pos = new THREE.Vector3(
          (pt.x - hipX) * scaleXY * mirrorSign,
          -(pt.y - hipY) * scaleXY,
          -((pt.z ?? 0) - hipZ) * scaleZ
        );
        coords.push(pos);

        const mesh = jointMeshes[i];
        mesh.position.copy(pos);
        // worldLandmarks bazen visibility taşımadığı için normalized landmarks'tan kontrol et
        const vis = payload.landmarks[i]?.visibility ?? pt.visibility ?? 1;
        mesh.visible = vis > 0.2;
        const mat = mesh.material as THREE.MeshStandardMaterial;

        if (highlightSet.has(i)) {
          mat.color.setHex(activeHex);
          mesh.scale.setScalar(1.3);
        } else {
          mat.color.setHex(i === 0 ? headHex : baseJointHex);
          mesh.scale.setScalar(i === 0 ? 1.55 : 0.9);
        }
      }

      boneMeshes.forEach(({ mesh, a, b }) => {
        const va = coords[a];
        const vb = coords[b];
        const visA = payload.landmarks[a]?.visibility ?? lm[a]?.visibility ?? 1;
        const visB = payload.landmarks[b]?.visibility ?? lm[b]?.visibility ?? 1;
        if (!va || !vb || visA <= 0.2 || visB <= 0.2) {
          mesh.visible = false;
          return;
        }
        dirVec.subVectors(vb, va);
        const len = dirVec.length();
        if (len < 0.001) {
          mesh.visible = false;
          return;
        }
        mesh.visible = true;
        midVec.addVectors(va, vb).multiplyScalar(0.5);
        mesh.position.copy(midVec);
        mesh.scale.set(1, len, 1);
        mesh.quaternion.setFromUnitVectors(upVec, dirVec.normalize());

        const mat = mesh.material as THREE.MeshStandardMaterial;
        const isActiveBone = highlightSet.has(a) && highlightSet.has(b);
        mat.color.setHex(isActiveBone ? activeHex : baseBoneHex);
      });
    };

    let raf = 0;
    const animate = () => {
      raf = requestAnimationFrame(animate);
      applyPoseToScene(livePayloadRef.current);
      controls.update();
      renderer.render(scene, camera);
    };

    raf = requestAnimationFrame(animate);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 300;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(handleResize)
        : null;
    observer?.observe(container);
    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(raf);
      observer?.disconnect();
      window.removeEventListener("resize", handleResize);
      controls.dispose();
      renderer.dispose();
      sphereGeo.dispose();
      boneCylGeo.dispose();
      jointMeshes.forEach((m) => (m.material as THREE.Material).dispose());
      boneMeshes.forEach((b) => (b.mesh.material as THREE.Material).dispose());
      if (gridRef.current) {
        gridRef.current.geometry.dispose();
      }
      sceneRef.current = null;
      gridRef.current = null;
    };
  }, []);

  const resetCamera = () => {
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.set(0, 0.25, 2.35);
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    }
  };

  const exerciseLabel = EXERCISES[exerciseId].label;

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs dark:border-zinc-800 dark:bg-[#18181B]">
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200/80 bg-slate-50/80 px-4 py-3 dark:border-zinc-800 dark:bg-[#121216]">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-500/10 text-orange-600 dark:bg-cyan-500/15 dark:text-cyan-400">
            <Box className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xs font-bold text-slate-900 sm:text-sm dark:text-zinc-100">
                3B Canlı İskelet Modeli (33 Nokta)
              </h2>
              <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                {exerciseLabel}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              Sürükleyerek döndürün, kaydırarak yakınlaşın; kamera verisiyle eş zamanlı güncellenir.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
              isAnalyzing && poseDetected
                ? "border-blue-200 bg-blue-50 text-blue-700 dark:border-cyan-500/40 dark:bg-cyan-500/10 dark:text-cyan-300"
                : "border-slate-200 bg-white text-slate-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isAnalyzing && poseDetected
                  ? "bg-orange-500 dark:bg-cyan-400 animate-pulse"
                  : "bg-slate-400"
              }`}
            />
            <span>
              {isAnalyzing && poseDetected ? "Canlı Eşzamanlı" : "Beklemede"}
            </span>
          </span>

          <button
            type="button"
            onClick={resetCamera}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Açıyı Sıfırla</span>
          </button>
        </div>
      </div>

      <div className="relative h-[280px] w-full bg-slate-100 sm:h-[320px] dark:bg-[#0d121a]">
        <div ref={mountRef} className="h-full w-full" />

        {webglError && (
          <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-xs text-slate-600 dark:text-zinc-300">
            Bu tarayıcıda 3B WebGL görünümü başlatılamadı; 2B kamera iskeleti çalışmaya devam ediyor.
          </div>
        )}

        {!webglError && (!isAnalyzing || !poseDetected) && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
            <span className="rounded-full border border-orange-200 bg-white/90 px-3 py-1 font-mono text-[11px] font-bold text-orange-600 shadow-2xs dark:border-cyan-500/30 dark:bg-zinc-900/90 dark:text-cyan-400">
              3B İSKELET HAZIR
            </span>
            <p className="mt-2 max-w-sm text-xs leading-relaxed text-slate-600 dark:text-zinc-300">
              Kamerayı başlattığınızda MediaPipe tarafından algılanan 33 eklem noktası burada
              gerçek zamanlı 3 boyutlu olarak çizilir.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
