import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";
import {
  Activity,
  Camera,
  CheckCircle2,
  Send,
  Square,
  Trash2,
  Upload,
  Volume2,
} from "lucide-react";
import { AnalysisResultCard } from "../components/AnalysisResultCard";
import { Skeleton3DViewer } from "../components/Skeleton3DViewer";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import {
  calcJointAngle,
  createInitialRepTracker,
  evaluateLiveRep,
  pickBestSide,
} from "../lib/poseMath";
import { speakTurkish } from "../lib/speechCoach";
import { ALL_SPORT_KEYS, MEDIAPIPE_POSE_CONNECTIONS, SPORTS_MAP } from "../lib/sports";
import type { AnalysisReport, LandmarkPoint, PoseFrame, SportKey } from "../types/mizan";

export function AnalysisPage() {
  const {
    user,
    athletes,
    activeAthlete,
    activeAthleteId,
    setActiveAthleteId,
    audioEnabled,
    refreshAthletes,
  } = useAuth();

  const [searchParams] = useSearchParams();
  const sportParam = searchParams.get("sport");
  const requestedSport =
    sportParam && ALL_SPORT_KEYS.includes(sportParam as SportKey)
      ? (sportParam as SportKey)
      : null;

  const allowedSports: SportKey[] = useMemo(() => {
    const base = user?.interests?.length ? user.interests : ALL_SPORT_KEYS;
    if (requestedSport && !base.includes(requestedSport)) {
      return [requestedSport, ...base];
    }
    return base;
  }, [user?.interests, requestedSport]);

  const [sport, setSport] = useState<SportKey>(() => {
    if (requestedSport) return requestedSport;
    const def = activeAthlete?.default_sport;
    if (def && allowedSports.includes(def)) return def;
    return allowedSports[0];
  });

  useEffect(() => {
    if (requestedSport) {
      setSport(requestedSport);
    }
  }, [requestedSport]);

  useEffect(() => {
    if (!allowedSports.includes(sport)) {
      setSport(allowedSports[0]);
    }
  }, [allowedSports, sport]);

  const spec = SPORTS_MAP[sport];

  // Medya & MediaPipe durumları
  const [mediaMode, setMediaMode] = useState<"idle" | "camera" | "video">("idle");
  const [statusText, setStatusText] = useState(
    "Canlı kamerayı açın veya bir spor videosu yükleyerek 33 eklem analizini başlatın.",
  );
  const [statusLevel, setStatusLevel] = useState<"idle" | "live" | "warn" | "error">("idle");
  const [modelLoading, setModelLoading] = useState(false);

  // Canlı telemetri ve sayaç
  const [liveAngle, setLiveAngle] = useState<number | null>(null);
  const [correctReps, setCorrectReps] = useState(0);
  const [phaseLabel, setPhaseLabel] = useState("HAZIR");
  const [coachText, setCoachText] = useState(spec.guide);
  const [isRepError, setIsRepError] = useState(false);

  // Yakalanan kare tamponu ve Three.js / Backend entegrasyonu
  const [capturedFrames, setCapturedFrames] = useState<PoseFrame[]>([]);
  const [live3DFrame, setLive3DFrame] = useState<PoseFrame | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [report, setReport] = useState<AnalysisReport | null>(null);

  // Sporcu yoksa hızlı oluşturma
  const [quickAthName, setQuickAthName] = useState("");
  const [creatingAth, setCreatingAth] = useState(false);

  const webcamRef = useRef<HTMLVideoElement | null>(null);
  const videoFileRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const rafRef = useRef<number | null>(null);
  const framesBufferRef = useRef<PoseFrame[]>([]);
  const repTrackerRef = useRef(createInitialRepTracker());
  const sportRef = useRef(sport);
  const audioRef = useRef(audioEnabled);
  const sessionStartMsRef = useRef<number>(0);
  const lastCapturedTsRef = useRef<number>(-1);

  useEffect(() => {
    sportRef.current = sport;
    repTrackerRef.current = createInitialRepTracker();
    setCorrectReps(0);
    setPhaseLabel("HAZIR");
    setCoachText(SPORTS_MAP[sport].guide);
    setIsRepError(false);
  }, [sport]);

  useEffect(() => {
    audioRef.current = audioEnabled;
  }, [audioEnabled]);

  const stopMedia = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (webcamRef.current) {
      webcamRef.current.srcObject = null;
    }
    if (videoFileRef.current) {
      videoFileRef.current.pause();
    }
    setMediaMode("idle");
    setLive3DFrame(null);
    setCapturedFrames([...framesBufferRef.current]);
    setStatusLevel("idle");
    setStatusText(
      framesBufferRef.current.length > 0
        ? `Kayıt durduruldu (${framesBufferRef.current.length} kare yakalandı). Analiz için backend'e gönderebilirsiniz.`
        : "Medya durduruldu.",
    );
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const ensureLandmarker = async (): Promise<PoseLandmarker> => {
    if (landmarkerRef.current) return landmarkerRef.current;
    setModelLoading(true);
    setStatusLevel("warn");
    setStatusText("MediaPipe 33 eklem yapay zekâ modeli yükleniyor...");
    try {
      const vision = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm",
      );
      const lm = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
          delegate: "GPU",
        },
        runningMode: "VIDEO",
        numPoses: 1,
      });
      landmarkerRef.current = lm;
      return lm;
    } finally {
      setModelLoading(false);
    }
  };

  const startVisionLoop = async (videoEl: HTMLVideoElement, sourceType: "camera" | "video") => {
    let model: PoseLandmarker;
    try {
      model = await ensureLandmarker();
    } catch {
      setStatusLevel("error");
      setStatusText("MediaPipe modeli yüklenemedi. İnternet bağlantısını kontrol edin.");
      return;
    }

    setStatusLevel("live");
    setStatusText(
      sourceType === "camera"
        ? "Canlı kamera ve Türkçe sesli koç aktif · 33 eklem izleniyor"
        : "Video işleniyor · 33 eklem koordinatları çıkarılıyor...",
    );

    let lastVideoTime = -1;
    sessionStartMsRef.current = performance.now();
    lastCapturedTsRef.current = -1;

    const loop = () => {
      if (videoEl.paused || videoEl.ended) {
        if (sourceType === "video" && videoEl.ended) {
          stopMedia();
        }
        return;
      }

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (canvas && ctx) {
        const w = (canvas.width = videoEl.videoWidth || 640);
        const h = (canvas.height = videoEl.videoHeight || 480);
        ctx.clearRect(0, 0, w, h);

        if (videoEl.currentTime !== lastVideoTime) {
          lastVideoTime = videoEl.currentTime;
          const nowPerf = performance.now();
          const res = model.detectForVideo(videoEl, nowPerf);

          if (res.landmarks && res.landmarks[0]) {
            const rawLm = res.landmarks[0];
            const points: LandmarkPoint[] = rawLm.map((p) => ({
              x: Number(p.x.toFixed(5)),
              y: Number(p.y.toFixed(5)),
              z: Number((p.z ?? 0).toFixed(5)),
              visibility: Number((p.visibility ?? 0.9).toFixed(3)),
            }));

            // Zaman damgası kesin artan olmalı
            let tsMs =
              sourceType === "video"
                ? Math.round(videoEl.currentTime * 1000)
                : Math.round(nowPerf - sessionStartMsRef.current);
            if (tsMs <= lastCapturedTsRef.current) {
              tsMs = lastCapturedTsRef.current + 16;
            }
            lastCapturedTsRef.current = tsMs;

            const frameObj: PoseFrame = { timestamp_ms: tsMs, landmarks: points };
            framesBufferRef.current.push(frameObj);
            setLive3DFrame(frameObj);
            if (framesBufferRef.current.length % 5 === 0) {
              setCapturedFrames([...framesBufferRef.current]);
            }

            // 2B İskelet Çizimi
            ctx.strokeStyle = "rgba(148, 163, 184, 0.8)";
            ctx.lineWidth = 3;
            ctx.lineCap = "round";
            MEDIAPIPE_POSE_CONNECTIONS.forEach(([a, b]) => {
              const pa = points[a];
              const pb = points[b];
              if (pa && pb && pa.visibility > 0.4 && pb.visibility > 0.4) {
                ctx.beginPath();
                ctx.moveTo(pa.x * w, pa.y * h);
                ctx.lineTo(pb.x * w, pb.y * h);
                ctx.stroke();
              }
            });

            points.forEach((pt, idx) => {
              if (idx > 28 || pt.visibility <= 0.4) return;
              ctx.beginPath();
              ctx.arc(pt.x * w, pt.y * h, 4.5, 0, Math.PI * 2);
              ctx.fillStyle = "#38bdf8";
              ctx.fill();
            });

            // Aktif branş eklem üçlüsü ve canlı tekrar/sesli koç değerlendirmesi
            const curSport = sportRef.current;
            const curSpec = SPORTS_MAP[curSport];
            const { side, joints } = pickBestSide(points, curSport);
            const [iA, iB, iC] = joints;
            const pA = points[iA];
            const pB = points[iB];
            const pC = points[iC];

            if (pA && pB && pC && pA.visibility > 0.45 && pB.visibility > 0.45 && pC.visibility > 0.45) {
              const deg = calcJointAngle(pA, pB, pC);
              setLiveAngle(deg);

              const inBand = deg >= curSpec.minAngle && deg <= curSpec.maxAngle;
              const actCol = inBand ? "#10b981" : "#f59e0b";

              ctx.beginPath();
              ctx.moveTo(pA.x * w, pA.y * h);
              ctx.lineTo(pB.x * w, pB.y * h);
              ctx.lineTo(pC.x * w, pC.y * h);
              ctx.strokeStyle = actCol;
              ctx.lineWidth = 6;
              ctx.stroke();

              [pA, pB, pC].forEach((pt) => {
                ctx.beginPath();
                ctx.arc(pt.x * w, pt.y * h, 7, 0, Math.PI * 2);
                ctx.fillStyle = actCol;
                ctx.fill();
              });

              const evalOut = evaluateLiveRep(
                curSport,
                deg,
                points,
                side,
                repTrackerRef.current,
                nowPerf,
              );
              setPhaseLabel(evalOut.phaseLabel);
              setCoachText(evalOut.feedbackText);

              if (evalOut.event === "correct") {
                setIsRepError(false);
                setCorrectReps((prev) => {
                  const next = prev + 1;
                  speakTurkish(`${next}. doğru tekrar!`, true, true, audioRef.current);
                  return next;
                });
              } else if (evalOut.event === "wrong") {
                setIsRepError(true);
                speakTurkish(evalOut.feedbackText, false, true, audioRef.current);
              }
            }
          }
        }
      }

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
  };

  const handleStartCamera = async () => {
    setAnalysisError(null);
    stopMedia();
    framesBufferRef.current = [];
    setCapturedFrames([]);
    setReport(null);
    repTrackerRef.current = createInitialRepTracker();
    setCorrectReps(0);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
        audio: false,
      });
      streamRef.current = stream;
      const vid = webcamRef.current;
      if (!vid) return;
      vid.srcObject = stream;
      await vid.play();
      setMediaMode("camera");
      speakTurkish(`${spec.name} canlı koçluk başladı.`, true, true, audioEnabled);
      void startVisionLoop(vid, "camera");
    } catch (err) {
      setStatusLevel("error");
      setStatusText(
        err instanceof Error
          ? `Kamera başlatılamadı: ${err.message}`
          : "Kamera erişimi reddedildi.",
      );
    }
  };

  const handleVideoFileSelect = (file: File | undefined) => {
    if (!file) return;
    setAnalysisError(null);
    stopMedia();
    framesBufferRef.current = [];
    setCapturedFrames([]);
    setReport(null);
    repTrackerRef.current = createInitialRepTracker();
    setCorrectReps(0);

    const vid = videoFileRef.current;
    if (!vid) return;
    vid.src = URL.createObjectURL(file);
    setMediaMode("video");
    void vid.play().then(() => startVisionLoop(vid, "video"));
  };

  const handleRunBackendAnalysis = async () => {
    setAnalysisError(null);
    if (!activeAthleteId) {
      setAnalysisError("Lütfen önce bir sporcu profili seçin veya oluşturun.");
      return;
    }
    const framesToSend = framesBufferRef.current.length > 0 ? framesBufferRef.current : capturedFrames;
    setAnalyzing(true);
    try {
      const created = await api.analyzeMovement({
        athlete_id: activeAthleteId,
        sport,
        side: "auto",
        use_personal_reference: true,
        frames: framesToSend,
      });
      setReport(created);
      speakTurkish(
        `Analiz tamamlandı. Uyum skorunuz yüzde ${Math.round(created.alignment_score)}.`,
        created.alignment_score >= 75,
        true,
        audioEnabled,
      );
    } catch (err) {
      setAnalysisError(
        err instanceof Error ? err.message : "Biyomekanik analiz başarısız oldu.",
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleQuickCreateAthlete = async () => {
    if (quickAthName.trim().length < 2) return;
    setCreatingAth(true);
    try {
      const created = await api.createAthlete({
        name: quickAthName.trim(),
        branch: spec.shortName,
        default_sport: sport,
        meta: `${spec.shortName} Sporcusu`,
      });
      await refreshAthletes();
      setActiveAthleteId(created.id);
      setQuickAthName("");
    } finally {
      setCreatingAth(false);
    }
  };

  const currentDeviation =
    liveAngle !== null ? Math.abs(liveAngle - spec.idealAngle) : null;
  const liveAccuracy =
    currentDeviation !== null
      ? Math.max(12, Math.min(100, Math.round(100 - currentDeviation * 1.45)))
      : null;

  return (
    <div className="mx-auto max-w-[1260px] space-y-5 px-5 py-6">
      {/* Sporcu Seçim Şeridi */}
      <div
        className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border px-5 py-4"
        style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
      >
        <div className="flex flex-wrap items-center gap-3">
          <div
            className="grid h-11 w-11 place-items-center rounded-xl border font-display text-base font-extrabold"
            style={{
              backgroundColor: "var(--emerald-soft)",
              borderColor: "var(--emerald-b)",
              color: "var(--emerald-dark)",
            }}
          >
            {activeAthlete
              ? activeAthlete.name
                  .split(" ")
                  .map((p) => p[0])
                  .join("")
                  .slice(0, 2)
                  .toUpperCase()
              : "MZ"}
          </div>

          {athletes.length > 0 ? (
            <div>
              <select
                value={activeAthleteId ?? ""}
                onChange={(e) => setActiveAthleteId(Number(e.target.value))}
                className="font-display rounded-lg border px-3 py-1.5 text-sm font-bold outline-none"
                style={{
                  backgroundColor: "var(--elevated)",
                  borderColor: "var(--border-2)",
                  color: "var(--ink)",
                }}
              >
                {athletes.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.branch})
                  </option>
                ))}
              </select>
              <div className="mt-0.5 text-xs" style={{ color: "var(--ink-3)" }}>
                {activeAthlete?.meta || "Aktif Sporcu Profili"}
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={quickAthName}
                onChange={(e) => setQuickAthName(e.target.value)}
                placeholder="İlk sporcu adını girin..."
                className="rounded-lg border px-3 py-1.5 text-sm outline-none"
                style={{
                  backgroundColor: "var(--elevated)",
                  borderColor: "var(--border-2)",
                  color: "var(--ink)",
                }}
              />
              <button
                type="button"
                disabled={creatingAth}
                onClick={() => void handleQuickCreateAthlete()}
                className="rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
                style={{ backgroundColor: "var(--emerald)" }}
              >
                {creatingAth ? "Ekleniyor..." : "+ Sporcu Ekle"}
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono-tech text-xs" style={{ color: "var(--ink-3)" }}>
            Yakalanan Kare: <strong style={{ color: "var(--ink)" }}>{capturedFrames.length}</strong>
          </span>
          <Link
            to="/settings"
            className="rounded-lg border px-3 py-1.5 text-xs font-semibold"
            style={{
              backgroundColor: "var(--elevated)",
              borderColor: "var(--border)",
              color: "var(--ink-2)",
            }}
          >
            İlgi Alanları &amp; Profiller
          </Link>
        </div>
      </div>

      {/* Branş Seçimi (Sadece Kullanıcının Seçtiği İlgi Alanları) + Kamera/Video Kontrolleri */}
      <div
        className="overflow-hidden rounded-2xl border"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
          boxShadow: "var(--shadow)",
        }}
      >
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5"
          style={{ backgroundColor: "var(--muted)", borderColor: "var(--border)" }}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {allowedSports.map((key) => {
              const s = SPORTS_MAP[key];
              const active = key === sport;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSport(key)}
                  className="rounded-lg border px-3 py-1.5 text-xs font-semibold transition"
                  style={{
                    backgroundColor: active ? "var(--surface)" : "transparent",
                    borderColor: active ? "var(--border-2)" : "transparent",
                    color: active ? "var(--ink)" : "var(--ink-2)",
                  }}
                >
                  {s.shortName}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4,video/webm,video/quicktime"
              className="hidden"
              onChange={(e) => handleVideoFileSelect(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border-2)",
                color: "var(--ink)",
              }}
            >
              <Upload className="h-3.5 w-3.5" />
              Video Yükle (MP4)
            </button>

            <button
              type="button"
              disabled={modelLoading}
              onClick={() => void handleStartCamera()}
              className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white"
              style={{ backgroundColor: "var(--emerald)" }}
            >
              <Camera className="h-3.5 w-3.5" />
              Canlı Kamerayı Aç
            </button>

            <button
              type="button"
              disabled={mediaMode === "idle"}
              onClick={stopMedia}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold disabled:opacity-45"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border-2)",
                color: "var(--ink)",
              }}
            >
              <Square className="h-3.5 w-3.5" />
              Durdur
            </button>
          </div>
        </div>

        {/* Ana Stüdyo Alanı: Kamera/Video + Telemetri */}
        <div className="grid lg:grid-cols-[1.35fr_1fr]">
          <div className="space-y-3 border-b p-5 lg:border-b-0 lg:border-r" style={{ borderColor: "var(--border)" }}>
            <div
              className="flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs"
              style={{ backgroundColor: "var(--blue-soft)", borderColor: "rgba(56,189,248,0.3)" }}
            >
              <span style={{ color: "var(--ink)" }}>{spec.guide}</span>
              <span className="font-mono-tech shrink-0 text-[10.5px] font-bold" style={{ color: "var(--blue)" }}>
                MEDIAPIPE 33 NOKTA
              </span>
            </div>

            <div
              className="relative h-[380px] w-full overflow-hidden rounded-xl border"
              style={{ backgroundColor: "#090c10", borderColor: "var(--border)" }}
            >
              <video
                ref={webcamRef}
                autoPlay
                playsInline
                muted
                className={`absolute inset-0 h-full w-full -scale-x-100 object-cover ${
                  mediaMode === "camera" ? "block" : "hidden"
                }`}
              />
              <video
                ref={videoFileRef}
                playsInline
                controls
                className={`absolute inset-0 h-full w-full object-contain ${
                  mediaMode === "video" ? "block" : "hidden"
                }`}
              />
              <canvas
                ref={canvasRef}
                className={`pointer-events-none absolute inset-0 h-full w-full ${
                  mediaMode === "camera" ? "-scale-x-100 object-cover" : "object-contain"
                }`}
              />

              {mediaMode === "idle" && (
                <div className="flex h-full flex-col items-center justify-center p-6 text-center text-slate-300">
                  <Activity className="mb-3 h-10 w-10 text-emerald-400" />
                  <p className="text-sm font-semibold text-white">
                    Gerçek Zamanlı Kamera veya Video Bekleniyor
                  </p>
                  <p className="mt-1 max-w-md text-xs text-slate-400">
                    MİZAN simülasyon yerine gerçek MediaPipe Pose Landmarker verisi işler. Yukarıdan
                    kamerayı açın veya analiz etmek istediğiniz spor videosunu seçin.
                  </p>
                </div>
              )}
            </div>

            {/* Durum ve Backend Analize Gönderme Satırı */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs" style={{ color: "var(--ink-2)" }}>
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{
                    backgroundColor:
                      statusLevel === "live"
                        ? "var(--emerald)"
                        : statusLevel === "warn"
                          ? "var(--amber)"
                          : statusLevel === "error"
                            ? "var(--red)"
                            : "var(--blue)",
                  }}
                />
                <span>{statusText}</span>
              </div>

              <div className="flex items-center gap-2">
                {capturedFrames.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      framesBufferRef.current = [];
                      setCapturedFrames([]);
                      setLive3DFrame(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold"
                    style={{
                      backgroundColor: "var(--surface)",
                      borderColor: "var(--border)",
                      color: "var(--ink-3)",
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Temizle
                  </button>
                )}

                <button
                  type="button"
                  disabled={analyzing}
                  onClick={() => void handleRunBackendAnalysis()}
                  className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white transition hover:opacity-95 disabled:opacity-50"
                  style={{ backgroundColor: "var(--dark-btn)", color: "var(--dark-btn-ink)" }}
                >
                  <Send className="h-3.5 w-3.5" />
                  {analyzing
                    ? "FastAPI Analiz Ediyor..."
                    : `Biyomekanik Analiz Yap (${capturedFrames.length} Kare)`}
                </button>
              </div>
            </div>

            {analysisError && (
              <div
                className="rounded-xl border px-4 py-3 text-xs font-semibold"
                style={{
                  backgroundColor: "var(--red-soft)",
                  borderColor: "var(--red)",
                  color: "var(--red)",
                }}
              >
                {analysisError}
              </div>
            )}
          </div>

          {/* Sağ Telemetri ve Canlı Sesli Koç Sütunu */}
          <aside className="space-y-3 p-5" style={{ backgroundColor: "var(--elevated)" }}>
            <div
              className="flex items-center justify-between rounded-xl border-2 px-4 py-3.5"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: isRepError ? "var(--red)" : "var(--emerald)",
              }}
            >
              <div>
                <span className="font-mono-tech block text-[10.5px] font-bold" style={{ color: "var(--ink-3)" }}>
                  CANLI DOĞRU TEKRAR SAYACI
                </span>
                <span
                  className="text-xs font-semibold"
                  style={{ color: isRepError ? "var(--red)" : "var(--emerald-dark)" }}
                >
                  {phaseLabel}
                </span>
              </div>
              <div
                className="font-display text-4xl font-extrabold leading-none"
                style={{ color: isRepError ? "var(--red)" : "var(--emerald)" }}
              >
                {correctReps}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div
                className="rounded-xl border p-3.5"
                style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
              >
                <span className="font-mono-tech text-[10.5px] font-semibold" style={{ color: "var(--ink-3)" }}>
                  ÖLÇÜLEN AÇI
                </span>
                <div className="font-mono-tech mt-1 text-2xl font-bold" style={{ color: "var(--ink)" }}>
                  {liveAngle !== null ? `${liveAngle}°` : "--"}
                </div>
                <span className="text-[11px]" style={{ color: "var(--ink-3)" }}>
                  {spec.tripletLabel}
                </span>
              </div>

              <div
                className="rounded-xl border p-3.5"
                style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
              >
                <span className="font-mono-tech text-[10.5px] font-semibold" style={{ color: "var(--ink-3)" }}>
                  HEDEF ARALIK
                </span>
                <div className="font-mono-tech mt-1 text-xl font-bold" style={{ color: "var(--blue)" }}>
                  {spec.minAngle}°–{spec.maxAngle}°
                </div>
                <span className="text-[11px]" style={{ color: "var(--ink-3)" }}>
                  {spec.note}
                </span>
              </div>
            </div>

            {/* Anlık Açı Doğruluğu */}
            <div
              className="rounded-xl border p-3.5"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono-tech text-[10.5px] font-semibold" style={{ color: "var(--ink-3)" }}>
                  ANLIK FORM DOĞRULUĞU
                </span>
                <span className="font-mono-tech font-bold" style={{ color: "var(--emerald-dark)" }}>
                  {liveAccuracy !== null ? `%${liveAccuracy}` : "--"}
                </span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full" style={{ backgroundColor: "var(--border)" }}>
                <div
                  className="h-full transition-all"
                  style={{
                    width: `${liveAccuracy ?? 0}%`,
                    backgroundColor: "var(--emerald)",
                  }}
                />
              </div>
            </div>

            {/* Türkçe Sesli Koç */}
            <div
              className="rounded-xl border border-l-4 p-3.5"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
                borderLeftColor: isRepError ? "var(--red)" : "var(--emerald)",
              }}
            >
              <div className="mb-1.5 flex items-center justify-between">
                <span className="font-mono-tech text-[10.5px] font-bold" style={{ color: "var(--ink-3)" }}>
                  TÜRKÇE SESLİ KOÇ (WEB SPEECH API)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    speakTurkish(
                      "MİZAN Türkçe sesli koçluk ve tekrar sayacı aktif.",
                      true,
                      true,
                      true,
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold"
                  style={{ backgroundColor: "var(--blue-soft)", color: "var(--blue)" }}
                >
                  <Volume2 className="h-3 w-3" />
                  Test Et
                </button>
              </div>
              <p className="text-xs font-medium leading-relaxed" style={{ color: "var(--ink)" }}>
                {coachText}
              </p>
            </div>
          </aside>
        </div>
      </div>

      {/* Three.js 33 Noktalı 3 Boyutlu İskelet Oynatıcı */}
      <Skeleton3DViewer frames={capturedFrames} liveFrame={live3DFrame} sport={sport} />

      {/* Backend'den Gelen Gerçek Analiz Sonucu (Uyum Skoru, Çözülme Riski, SHAP, Recharts, PDF/CSV) */}
      {report && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: "var(--emerald-dark)" }}>
            <CheckCircle2 className="h-4 w-4" />
            Rapor SQLite veri deposuna kaydedildi.
          </div>
          <AnalysisResultCard report={report} athleteName={activeAthlete?.name} />
        </div>
      )}
    </div>
  );
}
