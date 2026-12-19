import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";

export type TurkishNeuralVoice = "tr-TR-AhmetNeural" | "tr-TR-EmelNeural";

export const DEFAULT_TURKISH_VOICE: TurkishNeuralVoice = "tr-TR-AhmetNeural";
export const MAX_TTS_TEXT_LENGTH = 400;
const MEMORY_CACHE_LIMIT = 128;
const DISK_CACHE_DIR = path.join(os.tmpdir(), "mizan-tts-cache");

export interface TtsSynthesisResult {
  audio: Buffer;
  voice: TurkishNeuralVoice;
  ratePercent: string;
  cacheStatus: "HIT-MEM" | "HIT-DISK" | "MISS";
}

export type TtsSynthesizerFn = (params: {
  text: string;
  voice: TurkishNeuralVoice;
  ratePercent: string;
}) => Promise<Buffer>;

const memoryCache = new Map<string, Buffer>();
const inflightRequests = new Map<string, Promise<Buffer>>();

export function resolveTurkishNeuralVoice(raw?: string): TurkishNeuralVoice {
  const normalized = (raw ?? "").trim().toLowerCase();
  if (
    normalized === "tr-tr-emelneural" ||
    normalized === "emel" ||
    normalized === "nova" ||
    normalized === "shimmer" ||
    normalized === "female"
  ) {
    return "tr-TR-EmelNeural";
  }
  return "tr-TR-AhmetNeural";
}

export function formatTtsRatePercent(rawRate?: number): string {
  const num = typeof rawRate === "number" && Number.isFinite(rawRate) ? rawRate : 1;
  const clamped = Math.max(0.75, Math.min(1.45, num));
  const deltaPercent = Math.round((clamped - 1) * 100);
  return deltaPercent >= 0 ? `+${deltaPercent}%` : `${deltaPercent}%`;
}

export function buildTtsCacheKey(
  text: string,
  voice: TurkishNeuralVoice,
  ratePercent: string
): string {
  return createHash("sha256")
    .update(`${voice}|${ratePercent}|${text}`)
    .digest("hex");
}

function getFromMemoryCache(key: string): Buffer | null {
  const hit = memoryCache.get(key);
  if (!hit) return null;
  // LRU tazelemesi
  memoryCache.delete(key);
  memoryCache.set(key, hit);
  return hit;
}

function setMemoryCache(key: string, audio: Buffer): void {
  if (memoryCache.has(key)) {
    memoryCache.delete(key);
  }
  while (memoryCache.size >= MEMORY_CACHE_LIMIT) {
    const oldestKey = memoryCache.keys().next().value;
    if (!oldestKey) break;
    memoryCache.delete(oldestKey);
  }
  memoryCache.set(key, audio);
}

async function readDiskCache(key: string): Promise<Buffer | null> {
  try {
    const filePath = path.join(DISK_CACHE_DIR, `${key}.mp3`);
    const data = await fs.promises.readFile(filePath);
    return data.length > 0 ? data : null;
  } catch {
    return null;
  }
}

async function writeDiskCache(key: string, audio: Buffer): Promise<void> {
  try {
    await fs.promises.mkdir(DISK_CACHE_DIR, { recursive: true });
    const filePath = path.join(DISK_CACHE_DIR, `${key}.mp3`);
    await fs.promises.writeFile(filePath, audio);
  } catch {
    // Salt okunur ortamda disk önbelleği zorunlu değildir
  }
}

async function defaultEdgeSynthesize({
  text,
  voice,
  ratePercent,
}: {
  text: string;
  voice: TurkishNeuralVoice;
  ratePercent: string;
}): Promise<Buffer> {
  const tts = new MsEdgeTTS({
    connectionTimeoutMs: 4500,
    synthesisTimeoutMs: 6500,
  });

  try {
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3, {
      voiceLocale: "tr-TR",
      sentenceBoundaryEnabled: false,
      wordBoundaryEnabled: false,
    });

    const { audioStream } = tts.toStream(text, { rate: ratePercent });
    const chunks: Buffer[] = [];
    for await (const chunk of audioStream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }

    const audio = Buffer.concat(chunks);
    if (audio.length === 0) {
      throw new Error("Empty neural TTS audio stream");
    }
    return audio;
  } finally {
    try {
      tts.close();
    } catch {
      // Kapanış hatalarını yoksay
    }
  }
}

export function clearServerTtsMemoryCache(): void {
  memoryCache.clear();
  inflightRequests.clear();
}

export async function synthesizeTurkishSpeech(
  input: { text: string; voice?: string; rate?: number },
  options?: { synthesizer?: TtsSynthesizerFn; skipDiskCache?: boolean }
): Promise<TtsSynthesisResult> {
  const cleanText = input.text.trim().slice(0, MAX_TTS_TEXT_LENGTH);
  const voice = resolveTurkishNeuralVoice(input.voice);
  const ratePercent = formatTtsRatePercent(input.rate);
  const cacheKey = buildTtsCacheKey(cleanText, voice, ratePercent);

  const memHit = getFromMemoryCache(cacheKey);
  if (memHit) {
    return {
      audio: memHit,
      voice,
      ratePercent,
      cacheStatus: "HIT-MEM",
    };
  }

  if (!options?.skipDiskCache) {
    const diskHit = await readDiskCache(cacheKey);
    if (diskHit) {
      setMemoryCache(cacheKey, diskHit);
      return {
        audio: diskHit,
        voice,
        ratePercent,
        cacheStatus: "HIT-DISK",
      };
    }
  }

  let promise = inflightRequests.get(cacheKey);
  if (!promise) {
    const synth = options?.synthesizer ?? defaultEdgeSynthesize;
    promise = synth({ text: cleanText, voice, ratePercent }).finally(() => {
      inflightRequests.delete(cacheKey);
    });
    inflightRequests.set(cacheKey, promise);
  }

  const audio = await promise;
  setMemoryCache(cacheKey, audio);
  if (!options?.skipDiskCache) {
    void writeDiskCache(cacheKey, audio);
  }

  return {
    audio,
    voice,
    ratePercent,
    cacheStatus: "MISS",
  };
}
