"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import {
  Skeleton3DViewer,
  type LiveSkeleton3DPayload,
} from "@/components/Skeleton3DViewer";
import { useTheme } from "@/components/ThemeProvider";
import type { PoseLandmark, RecordedSkeletonFrame, WorkoutSession } from "@/lib/types";

interface Replay3DViewerProps {
  session: WorkoutSession;
}

function toLandmarks33(frame: RecordedSkeletonFrame): PoseLandmark[] {
  return frame.joints.map(([x, y, z]) => ({
    x,
    y,
    z,
    visibility: 0.99,
  }));
}

function formatMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60)
    .toString()
    .padStart(2, "0");
  const s = (totalSec % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

export function Replay3DViewer({ session }: Replay3DViewerProps) {
  const { theme } = useTheme();
  const frames = useMemo(() => session.skeletonFrames ?? [], [session.skeletonFrames]);

  const [frameIdx, setFrameIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<0.25 | 0.5 | 1>(1);

  const listenersRef = useRef<Set<(payload: LiveSkeleton3DPayload | null) => void>>(
    new Set()
  );

  const emitFrame = useCallback(
    (idx: number) => {
      const f = frames[idx];
      const payload: LiveSkeleton3DPayload | null = f
        ? {
            landmarks: toLandmarks33(f),
            worldLandmarks: toLandmarks33(f),
            mirror: false,
            activeSide: f.activeSide ?? session.activeSide ?? "right",
            hasWarning: Boolean(f.hasWarning),
          }
        : null;
      listenersRef.current.forEach((cb) => cb(payload));
    },
    [frames, session.activeSide]
  );

  const subscribeReplayPose = useCallback(
    (listener: (payload: LiveSkeleton3DPayload | null) => void) => {
      listenersRef.current.add(listener);
      // Başlangıç karesini hemen ilet
      if (frames.length > 0) {
        const f = frames[0];
        listener({
          landmarks: toLandmarks33(f),
          worldLandmarks: toLandmarks33(f),
          mirror: false,
          activeSide: f.activeSide ?? session.activeSide ?? "right",
          hasWarning: Boolean(f.hasWarning),
        });
      } else {
        listener(null);
      }
      return () => {
        listenersRef.current.delete(listener);
      };
    },
    [frames, session.activeSide]
  );

  // Seçili oturum değiştiğinde kareyi sıfırla
  useEffect(() => {
    const t = window.setTimeout(() => {
      setIsPlaying(false);
      setFrameIdx(0);
      emitFrame(0);
    }, 0);
    return () => window.clearTimeout(t);
  }, [emitFrame, session.id]);

  // Seçili kare değiştiğinde 3B görüntüleyiciyi güncelle
  useEffect(() => {
    if (frames.length > 0) {
      emitFrame(Math.min(frameIdx, frames.length - 1));
    }
  }, [emitFrame, frameIdx, frames.length]);

  // Oynatma zamanlayıcısı (0.25x / 0.5x / 1x destekli)
  useEffect(() => {
    if (!isPlaying || frames.length < 2) return;

    const current = frames[frameIdx];
    const next = frames[frameIdx + 1];
    if (!next) {
      const tEnd = window.setTimeout(() => setIsPlaying(false), 0);
      return () => window.clearTimeout(tEnd);
    }

    const rawDelta = Math.max(30, next.tMs - (current?.tMs ?? 0));
    const delayMs = Math.min(800, Math.round(rawDelta / speed));
    const timer = window.setTimeout(() => {
      setFrameIdx((prev) => (prev + 1 < frames.length ? prev + 1 : prev));
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [frameIdx, frames, isPlaying, speed]);

  if (frames.length < 2) {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-zinc-800 dark:bg-[#121216] dark:text-zinc-400">
        Bu oturum için örneklenmiş 3B eklem zaman serisi kaydedilmemiştir; canlı veya yerel video analizi ile yeni bir oturum kaydedildiğinde burada zaman çubuklu 3B tekrar oynatıcı açılır.
      </div>
    );
  }

  const clampedIdx = Math.min(frameIdx, frames.length - 1);
  const currentFrame = frames[clampedIdx];
  const baselineFrame = frames[0];
  const totalMs = frames[frames.length - 1]?.tMs ?? 0;
  const baselineScore = baselineFrame?.formScore;
  const currentScore = currentFrame?.formScore;
  const scoreDiff =
    typeof baselineScore === "number" && typeof currentScore === "number"
      ? currentScore - baselineScore
      : null;

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-zinc-800 dark:bg-[#121216]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-bold text-slate-900 dark:text-zinc-100">
            Oturum Sonrası 3B Karşılaştırmalı Tekrar ({frames.length} kare)
          </h4>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400">
            Başlangıç karesi ile seçili an arasındaki form puanını yavaş çekimde inceleyin.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
          {typeof baselineScore === "number" && (
            <span className="rounded border border-slate-200 bg-white px-2 py-0.5 text-slate-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
              Başlangıç: {baselineScore}p
            </span>
          )}
          {typeof currentScore === "number" && (
            <span
              className={`rounded border px-2 py-0.5 font-bold ${
                currentFrame?.hasWarning
                  ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-300"
                  : "border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300"
              }`}
            >
              Anlık: {currentScore}p
              {scoreDiff !== null &&
                ` (${scoreDiff >= 0 ? `+${scoreDiff}` : scoreDiff})`}
            </span>
          )}
        </div>
      </div>

      <Skeleton3DViewer
        exerciseId={session.exerciseId}
        theme={theme}
        isAnalyzing={isPlaying}
        poseDetected={true}
        subscribeLivePose={subscribeReplayPose}
      />

      {/* Zaman Çubuğu & Oynatma Hızı Kontrolleri */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-md border border-slate-200 bg-white px-3 py-2 dark:border-zinc-800 dark:bg-zinc-900">
        <button
          type="button"
          onClick={() => {
            if (clampedIdx >= frames.length - 1) {
              setFrameIdx(0);
            }
            setIsPlaying((p) => !p);
          }}
          className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600"
        >
          {isPlaying ? (
            <>
              <Pause className="h-3.5 w-3.5" />
              <span>Duraklat</span>
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Oynat</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setIsPlaying(false);
            setFrameIdx(0);
          }}
          title="Başa Sar"
          className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 p-1.5 text-slate-600 hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        <input
          type="range"
          aria-label="3B tekrar zaman çubuğu"
          min={0}
          max={frames.length - 1}
          value={clampedIdx}
          onChange={(e) => {
            setIsPlaying(false);
            setFrameIdx(Number(e.target.value));
          }}
          className="h-1.5 min-w-[140px] flex-1 cursor-pointer accent-blue-700 dark:accent-blue-500"
        />

        <span className="font-mono text-[11px] text-slate-600 dark:text-zinc-300">
          {formatMs(currentFrame?.tMs ?? 0)} / {formatMs(totalMs)} •{" "}
          {clampedIdx + 1}/{frames.length}
        </span>

        <div
          className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 p-0.5 dark:border-zinc-700 dark:bg-zinc-800"
          role="group"
          aria-label="3B tekrar oynatma hızı"
        >
          {([0.25, 0.5, 1] as const).map((rate) => (
            <button
              key={rate}
              type="button"
              onClick={() => setSpeed(rate)}
              className={`rounded px-2 py-0.5 font-mono text-[11px] font-semibold transition-colors ${
                speed === rate
                  ? "bg-blue-700 text-white dark:bg-blue-600"
                  : "text-slate-600 hover:text-slate-900 dark:text-zinc-400"
              }`}
            >
              {rate}x
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
