import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Pause, Play, RotateCcw } from "lucide-react";
import { MEDIAPIPE_POSE_CONNECTIONS, SPORTS_MAP } from "../lib/sports";
import type { PoseFrame, SportKey } from "../types/mizan";

interface Skeleton3DViewerProps {
  frames: PoseFrame[];
  liveFrame?: PoseFrame | null;
  sport: SportKey;
}

const SPEED_OPTIONS = [0.25, 0.5, 1, 1.5] as const;

export function Skeleton3DViewer({
  frames,
  liveFrame,
  sport,
}: Skeleton3DViewerProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [speed, setSpeed] = useState<number>(1);
  const [frameIndex, setFrameIndex] = useState(0);

  const isPlayingRef = useRef(isPlaying);
  const speedRef = useRef(speed);
  const framesRef = useRef(frames);
  const liveFrameRef = useRef(liveFrame);
  const sportRef = useRef(sport);
  const playbackCursorRef = useRef(0);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  useEffect(() => {
    framesRef.current = frames;
    playbackCursorRef.current = 0;
    setFrameIndex(0);
  }, [frames]);

  useEffect(() => {
    liveFrameRef.current = liveFrame;
  }, [liveFrame]);

  useEffect(() => {
    sportRef.current = sport;
  }, [sport]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 480;
    const height = container.clientHeight || 340;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#0d121a");

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.set(0, 0.35, 2.35);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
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
    const grid = new THREE.GridHelper(3, 14, 0x10b981, 0x1f2937);
    grid.position.y = -0.85;
    scene.add(grid);

    const ambient = new THREE.AmbientLight(0xffffff, 0.85);
    scene.add(ambient);
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.9);
    dirLight.position.set(2, 4, 3);
    scene.add(dirLight);

    // 33 eklem küresi oluştur
    const jointMeshes: THREE.Mesh[] = [];
    const sphereGeo = new THREE.SphereGeometry(0.025, 16, 16);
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
    const boneCylGeo = new THREE.CylinderGeometry(0.011, 0.011, 1, 8);
    const boneMeshes: Array<{
      mesh: THREE.Mesh;
      a: number;
      b: number;
    }> = MEDIAPIPE_POSE_CONNECTIONS.map(([a, b]) => {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        roughness: 0.45,
      });
      const mesh = new THREE.Mesh(boneCylGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      return { mesh, a, b };
    });

    const upVec = new THREE.Vector3(0, 1, 0);
    const dirVec = new THREE.Vector3();
    const midVec = new THREE.Vector3();

    const applyPoseToScene = (frame: PoseFrame | null | undefined) => {
      if (!frame || frame.landmarks.length < 33) {
        jointMeshes.forEach((m) => {
          m.visible = false;
        });
        boneMeshes.forEach((b) => {
          b.mesh.visible = false;
        });
        return;
      }

      const lm = frame.landmarks;
      // Kalça merkezini (23 & 24) sahne merkezine al
      const hipX = ((lm[23]?.x ?? 0.5) + (lm[24]?.x ?? 0.5)) * 0.5;
      const hipY = ((lm[23]?.y ?? 0.5) + (lm[24]?.y ?? 0.5)) * 0.5;
      const hipZ = ((lm[23]?.z ?? 0) + (lm[24]?.z ?? 0)) * 0.5;

      const activeSpec = SPORTS_MAP[sportRef.current];
      const highlightSet = new Set<number>([
        ...activeSpec.leftJoints,
        ...activeSpec.rightJoints,
      ]);

      const coords: THREE.Vector3[] = [];
      for (let i = 0; i < 33; i++) {
        const pt = lm[i];
        const pos = new THREE.Vector3(
          (pt.x - hipX) * 1.8,
          -(pt.y - hipY) * 1.8,
          -(pt.z - hipZ) * 1.4,
        );
        coords.push(pos);

        const mesh = jointMeshes[i];
        mesh.position.copy(pos);
        mesh.visible = (pt.visibility ?? 1) > 0.2;
        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (highlightSet.has(i)) {
          mat.color.setHex(0x10b981);
          mesh.scale.setScalar(1.3);
        } else {
          mat.color.setHex(i === 0 ? 0xf8fafc : 0x38bdf8);
          mesh.scale.setScalar(i === 0 ? 1.6 : 0.9);
        }
      }

      boneMeshes.forEach(({ mesh, a, b }) => {
        const va = coords[a];
        const vb = coords[b];
        const visA = (lm[a]?.visibility ?? 1) > 0.2;
        const visB = (lm[b]?.visibility ?? 1) > 0.2;
        if (!va || !vb || !visA || !visB) {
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
        mat.color.setHex(isActiveBone ? 0x10b981 : 0x94a3b8);
      });
    };

    let raf = 0;
    let lastTime = performance.now();

    const animate = (now: number) => {
      raf = requestAnimationFrame(animate);
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      if (liveFrameRef.current) {
        applyPoseToScene(liveFrameRef.current);
      } else if (framesRef.current.length > 0) {
        const list = framesRef.current;
        if (isPlayingRef.current && list.length > 1) {
          playbackCursorRef.current =
            (playbackCursorRef.current + dt * 30 * speedRef.current) % list.length;
          const idx = Math.floor(playbackCursorRef.current);
          setFrameIndex(idx);
          applyPoseToScene(list[idx]);
        } else {
          const idx = Math.min(
            Math.floor(playbackCursorRef.current),
            list.length - 1,
          );
          applyPoseToScene(list[idx]);
        }
      } else {
        applyPoseToScene(null);
      }

      controls.update();
      renderer.render(scene, camera);
    };

    raf = requestAnimationFrame(animate);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 480;
      const h = container.clientHeight || 340;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", handleResize);
      controls.dispose();
      renderer.dispose();
      sphereGeo.dispose();
      boneCylGeo.dispose();
    };
  }, []);

  const resetCamera = () => {
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.set(0, 0.35, 2.35);
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    }
  };

  const hasRecorded = !liveFrame && frames.length > 0;

  return (
    <div
      className="flex flex-col overflow-hidden rounded-2xl border"
      style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5"
        style={{ backgroundColor: "var(--muted)", borderColor: "var(--border)" }}
      >
        <div>
          <span className="font-mono-tech text-[11px] font-bold" style={{ color: "var(--emerald-dark)" }}>
            THREE.JS · 33 NOKTALI 3B İSKELET MODELİ
          </span>
          <p className="text-xs" style={{ color: "var(--ink-3)" }}>
            Sürükleyerek döndürün, kaydırarak yakınlaşın.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {hasRecorded && (
            <>
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold"
                style={{
                  backgroundColor: "var(--surface)",
                  borderColor: "var(--border)",
                  color: "var(--ink)",
                }}
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {isPlaying ? "Durdur" : "Oynat"}
              </button>

              <div
                className="inline-flex items-center rounded-lg border p-0.5"
                style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
              >
                {SPEED_OPTIONS.map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setSpeed(sp)}
                    className="rounded px-2 py-0.5 font-mono-tech text-[11px] font-bold"
                    style={{
                      backgroundColor: speed === sp ? "var(--emerald)" : "transparent",
                      color: speed === sp ? "#fff" : "var(--ink-2)",
                    }}
                  >
                    {sp}x
                  </button>
                ))}
              </div>
            </>
          )}

          <button
            type="button"
            onClick={resetCamera}
            title="Açıyı Sıfırla"
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              color: "var(--ink-2)",
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Sıfırla
          </button>
        </div>
      </div>

      <div className="relative h-[320px] w-full bg-[#0d121a]">
        <div ref={mountRef} className="h-full w-full" />
        {!liveFrame && frames.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
            <span className="font-mono-tech rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-emerald-400">
              3B İSKELET HAZIR
            </span>
            <p className="mt-2 max-w-xs text-xs text-slate-300">
              Kamerayı açtığınızda veya video yüklediğinizde 33 eklem noktası burada gerçek zamanlı 3 boyutlu modele dönüşür.
            </p>
          </div>
        )}
      </div>

      {hasRecorded && (
        <div
          className="flex items-center gap-3 border-t px-4 py-2"
          style={{ borderColor: "var(--border)", backgroundColor: "var(--elevated)" }}
        >
          <span className="font-mono-tech text-[11px]" style={{ color: "var(--ink-3)" }}>
            Kare {frameIndex + 1}/{frames.length}
          </span>
          <input
            type="range"
            min={0}
            max={Math.max(0, frames.length - 1)}
            value={frameIndex}
            onChange={(e) => {
              const next = Number(e.target.value);
              setIsPlaying(false);
              playbackCursorRef.current = next;
              setFrameIndex(next);
            }}
            className="h-1.5 flex-1 accent-emerald-600"
          />
        </div>
      )}
    </div>
  );
}
