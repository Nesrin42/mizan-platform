"use client";

import { memo, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Box, RotateCcw } from "lucide-react";
import {
  POSE_INDEX,
  VISIBLE_SKELETON_CONNECTIONS,
  VISIBLE_SKELETON_JOINT_INDICES,
} from "@/lib/biomechanics";
import { EXERCISES } from "@/lib/exercises";
import type { ExerciseId, PoseLandmark, ThemeMode } from "@/lib/types";

export interface LiveSkeleton3DPayload {
  landmarks: PoseLandmark[];
  worldLandmarks?: PoseLandmark[];
  referenceLandmarks?: PoseLandmark[];
  mirror: boolean;
  activeSide: "left" | "right";
  hasWarning: boolean;
}

interface Skeleton3DViewerProps {
  exerciseId: ExerciseId;
  theme: ThemeMode;
  isAnalyzing: boolean;
  poseDetected: boolean;
  title?: string;
  referenceLabel?: string;
  subscribeLivePose: (
    listener: (payload: LiveSkeleton3DPayload | null) => void
  ) => () => void;
}

const LIGHT_BG = new THREE.Color("#f1f5f9");
const DARK_BG = new THREE.Color("#0d121a");

function fillHighlightMask(
  mask: Uint8Array,
  exerciseId: ExerciseId,
  side: "left" | "right"
): void {
  mask.fill(0);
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
    mask[shoulder] = 1;
    mask[elbow] = 1;
    mask[wrist] = 1;
    mask[hip] = 1;
    mask[ankle] = 1;
  } else if (exerciseId === "situp") {
    mask[shoulder] = 1;
    mask[hip] = 1;
    mask[knee] = 1;
    mask[ankle] = 1;
  } else if (exerciseId === "plank") {
    mask[shoulder] = 1;
    mask[elbow] = 1;
    mask[hip] = 1;
    mask[knee] = 1;
    mask[ankle] = 1;
  } else {
    mask[shoulder] = 1;
    mask[elbow] = 1;
    mask[wrist] = 1;
    mask[hip] = 1;
    mask[knee] = 1;
  }
}

interface SharedMaterials {
  head: THREE.MeshStandardMaterial;
  baseJoint: THREE.MeshStandardMaterial;
  activeJoint: THREE.MeshStandardMaterial;
  warningJoint: THREE.MeshStandardMaterial;
  baseBone: THREE.MeshStandardMaterial;
  activeBone: THREE.MeshStandardMaterial;
  warningBone: THREE.MeshStandardMaterial;
  refJoint: THREE.MeshStandardMaterial;
  refBone: THREE.MeshStandardMaterial;
}

function syncMaterialPalette(mats: SharedMaterials, mode: ThemeMode): void {
  const isDark = mode === "dark";
  mats.head.color.setHex(isDark ? 0xf8fafc : 0x0f172a);
  mats.baseJoint.color.setHex(isDark ? 0x38bdf8 : 0x3b82f6);
  mats.activeJoint.color.setHex(isDark ? 0x22d3ee : 0x1d4ed8);
  mats.warningJoint.color.setHex(isDark ? 0xf59e0b : 0xf97316);
  mats.baseBone.color.setHex(isDark ? 0x94a3b8 : 0x64748b);
  mats.activeBone.color.setHex(isDark ? 0x22d3ee : 0x1d4ed8);
  mats.warningBone.color.setHex(isDark ? 0xf59e0b : 0xf97316);
  mats.refJoint.color.setHex(isDark ? 0x34d399 : 0x059669);
  mats.refBone.color.setHex(isDark ? 0x10b981 : 0x10b981);
}

function Skeleton3DViewerImpl({
  exerciseId,
  theme,
  isAnalyzing,
  poseDetected,
  title,
  referenceLabel,
  subscribeLivePose,
}: Skeleton3DViewerProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState(false);
  const [hasSnapshot, setHasSnapshot] = useState(false);
  const [hasReferenceOverlay, setHasReferenceOverlay] = useState(false);

  const exerciseRef = useRef(exerciseId);
  const themeRef = useRef(theme);
  const livePayloadRef = useRef<LiveSkeleton3DPayload | null>(null);
  const hasSnapshotRef = useRef(false);
  const hasReferenceRef = useRef(false);
  const poseDirtyRef = useRef(false);
  const needsRenderRef = useRef(true);
  const highlightMaskRef = useRef(new Uint8Array(33));
  const lastHighlightKeyRef = useRef("");

  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const lightGridRef = useRef<THREE.GridHelper | null>(null);
  const darkGridRef = useRef<THREE.GridHelper | null>(null);
  const materialsRef = useRef<SharedMaterials | null>(null);

  useEffect(() => {
    exerciseRef.current = exerciseId;
    lastHighlightKeyRef.current = "";
    poseDirtyRef.current = true;
    needsRenderRef.current = true;
  }, [exerciseId]);

  useEffect(() => {
    themeRef.current = theme;
    if (sceneRef.current) {
      sceneRef.current.background = theme === "dark" ? DARK_BG : LIGHT_BG;
    }
    if (lightGridRef.current && darkGridRef.current) {
      lightGridRef.current.visible = theme !== "dark";
      darkGridRef.current.visible = theme === "dark";
    }
    if (materialsRef.current) {
      syncMaterialPalette(materialsRef.current, theme);
    }
    needsRenderRef.current = true;
  }, [theme]);

  useEffect(() => {
    return subscribeLivePose((payload) => {
      livePayloadRef.current = payload;
      poseDirtyRef.current = true;
      needsRenderRef.current = true;
      const nextHas = payload !== null;
      if (hasSnapshotRef.current !== nextHas) {
        hasSnapshotRef.current = nextHas;
        setHasSnapshot(nextHas);
      }
      const nextHasRef = Boolean(
        payload?.referenceLandmarks && payload.referenceLandmarks.length >= 33
      );
      if (hasReferenceRef.current !== nextHasRef) {
        hasReferenceRef.current = nextHasRef;
        setHasReferenceOverlay(nextHasRef);
      }
    });
  }, [subscribeLivePose]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 300;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch {
      queueMicrotask(() => setWebglError(true));
      return;
    }

    const scene = new THREE.Scene();
    scene.background = themeRef.current === "dark" ? DARK_BG : LIGHT_BG;
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.set(0, 0.25, 2.35);
    cameraRef.current = camera;

    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(0, 0, 0);
    const onControlsChange = () => {
      needsRenderRef.current = true;
    };
    controls.addEventListener("change", onControlsChange);
    controlsRef.current = controls;

    // Açık ve koyu tema ızgaralarını tek seferde oluştur (tema değişiminde rebuild yok)
    const lightGrid = new THREE.GridHelper(3, 14, 0x1d4ed8, 0xcbd5e1);
    lightGrid.position.y = -0.85;
    lightGrid.visible = themeRef.current !== "dark";
    scene.add(lightGrid);
    lightGridRef.current = lightGrid;

    const darkGrid = new THREE.GridHelper(3, 14, 0x22d3ee, 0x1f2937);
    darkGrid.position.y = -0.85;
    darkGrid.visible = themeRef.current === "dark";
    scene.add(darkGrid);
    darkGridRef.current = darkGrid;

    const ambient = new THREE.AmbientLight(0xffffff, 0.9);
    scene.add(ambient);
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.85);
    dirLight.position.set(2, 4, 3);
    scene.add(dirLight);

    // 7 paylaşımlı materyal (68 ayrı materyal yerine WebGL state değişimini en aza indirir)
    const mats: SharedMaterials = {
      head: new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.1 }),
      baseJoint: new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.1 }),
      activeJoint: new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.12 }),
      warningJoint: new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.12 }),
      baseBone: new THREE.MeshStandardMaterial({ roughness: 0.45 }),
      activeBone: new THREE.MeshStandardMaterial({ roughness: 0.4 }),
      warningBone: new THREE.MeshStandardMaterial({ roughness: 0.4 }),
      refJoint: new THREE.MeshStandardMaterial({
        roughness: 0.4,
        transparent: true,
        opacity: 0.65,
      }),
      refBone: new THREE.MeshStandardMaterial({
        roughness: 0.45,
        transparent: true,
        opacity: 0.52,
      }),
    };
    syncMaterialPalette(mats, themeRef.current);
    materialsRef.current = mats;

    // Tekil geometri + yeniden kullanılan mesh havuzu
    const sphereGeo = new THREE.SphereGeometry(0.024, 12, 10);
    const jointMeshes: THREE.Mesh[] = new Array(33);
    const refJointMeshes: THREE.Mesh[] = new Array(33);
    for (let i = 0; i < 33; i++) {
      const mesh = new THREE.Mesh(
        sphereGeo,
        i === 0 ? mats.head : mats.baseJoint
      );
      mesh.visible = false;
      scene.add(mesh);
      jointMeshes[i] = mesh;

      const refMesh = new THREE.Mesh(sphereGeo, mats.refJoint);
      refMesh.visible = false;
      scene.add(refMesh);
      refJointMeshes[i] = refMesh;
    }

    const boneCylGeo = new THREE.CylinderGeometry(0.01, 0.01, 1, 6);
    const boneMeshes: Array<{ mesh: THREE.Mesh; a: number; b: number }> =
      VISIBLE_SKELETON_CONNECTIONS.map((conn) => {
        const mesh = new THREE.Mesh(boneCylGeo, mats.baseBone);
        mesh.visible = false;
        scene.add(mesh);
        return { mesh, a: conn.start, b: conn.end };
      });
    const refBoneMeshes: Array<{ mesh: THREE.Mesh; a: number; b: number }> =
      VISIBLE_SKELETON_CONNECTIONS.map((conn) => {
        const mesh = new THREE.Mesh(boneCylGeo, mats.refBone);
        mesh.visible = false;
        scene.add(mesh);
        return { mesh, a: conn.start, b: conn.end };
      });

    // Kare başına 0 bellek tahsisi için önceden ayrılmış vektör havuzu
    const coords: THREE.Vector3[] = Array.from(
      { length: 33 },
      () => new THREE.Vector3()
    );
    const refCoords: THREE.Vector3[] = Array.from(
      { length: 33 },
      () => new THREE.Vector3()
    );
    const upVec = new THREE.Vector3(0, 1, 0);
    const dirVec = new THREE.Vector3();
    const midVec = new THREE.Vector3();
    const visibilityFlags = new Uint8Array(33);
    const refVisibilityFlags = new Uint8Array(33);

    const hideReferenceSkeleton = () => {
      for (let i = 0; i < 33; i++) {
        refJointMeshes[i].visible = false;
      }
      for (let i = 0; i < refBoneMeshes.length; i++) {
        refBoneMeshes[i].mesh.visible = false;
      }
    };

    const hideSkeleton = () => {
      for (let i = 0; i < 33; i++) {
        jointMeshes[i].visible = false;
      }
      for (let i = 0; i < boneMeshes.length; i++) {
        boneMeshes[i].mesh.visible = false;
      }
      hideReferenceSkeleton();
    };

    const applyPoseToScene = (payload: LiveSkeleton3DPayload | null) => {
      if (!payload) {
        hideSkeleton();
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
        hideSkeleton();
        return;
      }

      const hipL = lm[23];
      const hipR = lm[24];
      const hipX = ((hipL?.x ?? 0.5) + (hipR?.x ?? 0.5)) * 0.5;
      const hipY = ((hipL?.y ?? 0.5) + (hipR?.y ?? 0.5)) * 0.5;
      const hipZ = ((hipL?.z ?? 0) + (hipR?.z ?? 0)) * 0.5;

      const scaleXY = useWorld ? 1.25 : 1.8;
      const scaleZ = useWorld ? 1.25 : 1.4;
      const mirrorSign = payload.mirror ? -1 : 1;

      const highlightKey = `${exerciseRef.current}:${payload.activeSide}`;
      if (lastHighlightKeyRef.current !== highlightKey) {
        lastHighlightKeyRef.current = highlightKey;
        fillHighlightMask(
          highlightMaskRef.current,
          exerciseRef.current,
          payload.activeSide
        );
      }
      const mask = highlightMaskRef.current;
      const activeJointMat = payload.hasWarning
        ? mats.warningJoint
        : mats.activeJoint;
      const activeBoneMat = payload.hasWarning
        ? mats.warningBone
        : mats.activeBone;

      for (let i = 0; i < 33; i++) {
        const mesh = jointMeshes[i];
        if (!VISIBLE_SKELETON_JOINT_INDICES.has(i)) {
          visibilityFlags[i] = 0;
          mesh.visible = false;
          continue;
        }
        const pt = lm[i];
        const vis = payload.landmarks[i]?.visibility ?? pt.visibility ?? 1;
        const visible = vis > 0.2;
        visibilityFlags[i] = visible ? 1 : 0;

        if (!visible) {
          mesh.visible = false;
          continue;
        }

        const pos = coords[i];
        pos.set(
          (pt.x - hipX) * scaleXY * mirrorSign,
          -(pt.y - hipY) * scaleXY,
          -((pt.z ?? 0) - hipZ) * scaleZ
        );

        mesh.position.copy(pos);
        mesh.visible = true;

        if (mask[i] === 1) {
          if (mesh.material !== activeJointMat) mesh.material = activeJointMat;
          mesh.scale.setScalar(1.3);
        } else {
          const targetMat = i === 0 ? mats.head : mats.baseJoint;
          if (mesh.material !== targetMat) mesh.material = targetMat;
          mesh.scale.setScalar(i === 0 ? 1.55 : 0.9);
        }
      }

      for (let i = 0; i < boneMeshes.length; i++) {
        const { mesh, a, b } = boneMeshes[i];
        if (visibilityFlags[a] === 0 || visibilityFlags[b] === 0) {
          mesh.visible = false;
          continue;
        }
        const va = coords[a];
        const vb = coords[b];
        dirVec.subVectors(vb, va);
        const len = dirVec.length();
        if (len < 0.001) {
          mesh.visible = false;
          continue;
        }

        mesh.visible = true;
        midVec.addVectors(va, vb).multiplyScalar(0.5);
        mesh.position.copy(midVec);
        mesh.scale.set(1, len, 1);
        mesh.quaternion.setFromUnitVectors(upVec, dirVec.divideScalar(len));

        const targetMat =
          mask[a] === 1 && mask[b] === 1 ? activeBoneMat : mats.baseBone;
        if (mesh.material !== targetMat) mesh.material = targetMat;
      }

      // Referans / kalibrasyon iskeleti varsa ikinci renkle (yeşil) kalça merkezli örtüştür
      const refLm = payload.referenceLandmarks;
      if (!refLm || refLm.length < 33) {
        hideReferenceSkeleton();
        return;
      }

      const rHipL = refLm[23];
      const rHipR = refLm[24];
      const rHipX = ((rHipL?.x ?? 0.5) + (rHipR?.x ?? 0.5)) * 0.5;
      const rHipY = ((rHipL?.y ?? 0.5) + (rHipR?.y ?? 0.5)) * 0.5;
      const rHipZ = ((rHipL?.z ?? 0) + (rHipR?.z ?? 0)) * 0.5;

      for (let i = 0; i < 33; i++) {
        const mesh = refJointMeshes[i];
        if (!VISIBLE_SKELETON_JOINT_INDICES.has(i)) {
          refVisibilityFlags[i] = 0;
          mesh.visible = false;
          continue;
        }
        const pt = refLm[i];
        const vis = pt?.visibility ?? 1;
        const visible = vis > 0.2;
        refVisibilityFlags[i] = visible ? 1 : 0;

        if (!visible) {
          mesh.visible = false;
          continue;
        }

        const pos = refCoords[i];
        pos.set(
          (pt.x - rHipX) * scaleXY * mirrorSign,
          -(pt.y - rHipY) * scaleXY,
          -((pt.z ?? 0) - rHipZ) * scaleZ
        );
        mesh.position.copy(pos);
        mesh.visible = true;
        mesh.scale.setScalar(mask[i] === 1 ? 1.15 : 0.8);
      }

      for (let i = 0; i < refBoneMeshes.length; i++) {
        const { mesh, a, b } = refBoneMeshes[i];
        if (refVisibilityFlags[a] === 0 || refVisibilityFlags[b] === 0) {
          mesh.visible = false;
          continue;
        }
        const va = refCoords[a];
        const vb = refCoords[b];
        dirVec.subVectors(vb, va);
        const len = dirVec.length();
        if (len < 0.001) {
          mesh.visible = false;
          continue;
        }
        mesh.visible = true;
        midVec.addVectors(va, vb).multiplyScalar(0.5);
        mesh.position.copy(midVec);
        mesh.scale.set(0.85, len, 0.85);
        mesh.quaternion.setFromUnitVectors(upVec, dirVec.divideScalar(len));
      }
    };

    let rafId = 0;
    let disposed = false;

    const animate = () => {
      if (disposed) return;
      rafId = requestAnimationFrame(animate);

      if (poseDirtyRef.current) {
        poseDirtyRef.current = false;
        applyPoseToScene(livePayloadRef.current);
        needsRenderRef.current = true;
      }

      const controlsMoved = controls.update();
      if (needsRenderRef.current || controlsMoved) {
        needsRenderRef.current = false;
        renderer.render(scene, camera);
      }
    };

    // İlk boş sahneyi bir kez çiz, ardından yalnızca ihtiyaç anında render et
    renderer.render(scene, camera);
    needsRenderRef.current = false;
    rafId = requestAnimationFrame(animate);

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 300;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      needsRenderRef.current = true;
    };

    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(handleResize)
        : null;
    observer?.observe(container);
    window.addEventListener("resize", handleResize);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener("resize", handleResize);
      controls.removeEventListener("change", onControlsChange);
      controls.dispose();
      renderer.dispose();
      sphereGeo.dispose();
      boneCylGeo.dispose();
      lightGrid.geometry.dispose();
      (lightGrid.material as THREE.Material).dispose();
      darkGrid.geometry.dispose();
      (darkGrid.material as THREE.Material).dispose();
      Object.values(mats).forEach((m) => m.dispose());
      sceneRef.current = null;
      lightGridRef.current = null;
      darkGridRef.current = null;
      materialsRef.current = null;
      controlsRef.current = null;
      cameraRef.current = null;
    };
  }, []);

  const resetCamera = () => {
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.set(0, 0.25, 2.35);
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
      needsRenderRef.current = true;
    }
  };

  const exerciseLabel = EXERCISES[exerciseId].label;

  return (
    <section className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-zinc-800 dark:bg-[#18181B]">
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-zinc-800 dark:bg-[#121216]">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-blue-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-blue-400">
            <Box className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xs font-bold text-slate-900 sm:text-sm dark:text-zinc-100">
                {title || "3B Canlı İskelet Modeli (33 Nokta)"}
              </h2>
              <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                {exerciseLabel}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              Sürükleyerek döndürün, kaydırarak yakınlaşın; kamera veya video verisiyle eş zamanlı güncellenir.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold ${
              isAnalyzing && poseDetected
                ? "border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300"
                : "border-slate-200 bg-white text-slate-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isAnalyzing && poseDetected
                  ? "bg-blue-700 dark:bg-blue-400"
                  : "bg-slate-400"
              }`}
            />
            <span>
              {isAnalyzing && poseDetected
                ? "Canlı Eşzamanlı"
                : isAnalyzing && hasSnapshot
                ? "Kadraj Dışı • Son Poz"
                : hasSnapshot
                ? "Son İskelet Korunuyor"
                : "Beklemede"}
            </span>
          </span>

          <button
            type="button"
            onClick={resetCamera}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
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
            Bu tarayıcıda 3B WebGL görünümü başlatılamadı; 2B iskelet çizimi çalışmaya devam ediyor.
          </div>
        )}

        {!webglError && isAnalyzing && !poseDetected && hasSnapshot && (
          <div className="pointer-events-none absolute top-3 left-3 z-10 rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-[11px] font-medium text-amber-900 dark:border-amber-500/40 dark:bg-zinc-900 dark:text-amber-300">
            Kişi algılanmadı — son geçerli 3B poz korunuyor.
          </div>
        )}

        {!webglError && !isAnalyzing && hasSnapshot && (
          <div className="pointer-events-none absolute top-3 left-3 z-10 rounded-md border border-blue-200 bg-blue-50/95 px-3 py-1.5 text-[11px] font-medium text-blue-900 dark:border-blue-800 dark:bg-zinc-900/95 dark:text-blue-200">
            Analiz durduruldu — son iskelet modeli korunuyor.
          </div>
        )}

        {!webglError && hasReferenceOverlay && (
          <div className="pointer-events-none absolute right-3 bottom-3 z-10 flex flex-wrap items-center gap-3 rounded-md border border-slate-200 bg-white/90 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:border-zinc-700 dark:bg-zinc-900/90 dark:text-zinc-200">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-blue-600 dark:bg-sky-400" />
              <span>Kayıtlı Oturum</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
              <span>{referenceLabel || "Referans İskelet"}</span>
            </span>
          </div>
        )}

        {!webglError && !hasSnapshot && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
            <span className="rounded-md border border-slate-200 bg-white px-3 py-1 font-mono text-[11px] font-bold text-blue-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-blue-400">
              3B İSKELET HAZIR
            </span>
            <p className="mt-2 max-w-sm text-xs leading-relaxed text-slate-600 dark:text-zinc-300">
              Analizi başlattığınızda MediaPipe tarafından algılanan 33 eklem noktası burada
              gerçek zamanlı 3 boyutlu olarak çizilir.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

export const Skeleton3DViewer = memo(Skeleton3DViewerImpl);
