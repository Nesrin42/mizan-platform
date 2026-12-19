/**
 * MİZAN Türkçe Sesli Koçluk Servisi
 * - Birincil katman: Ücretsiz Nöral Türkçe TTS (/api/tts - AhmetNeural / EmelNeural)
 * - İstemci tarafında ObjectURL LRU önbelleği (sıfır gecikmeli tekrar oynatma)
 * - Çevrimdışı veya ağ/oynatma hatasında otomatik window.speechSynthesis yedeği
 * - speechSynthesis desteklenmiyorsa Web Audio API ile hafif işitsel uyarı
 */

import type { TurkishNeuralVoice } from "@/lib/server/neuralTts";

export interface SpeechSpeakOptions {
  rate?: number;
  pitch?: number;
  force?: boolean;
  voice?: TurkishNeuralVoice;
}

export type ToneKind = "rep" | "warning" | "success";

const CLIENT_CACHE_LIMIT = 64;
const NEURAL_RETRY_COOLDOWN_MS = 30_000;

export class TurkishSpeechService {
  private lastSpokenText = "";
  private lastSpokenAt = 0;
  private preferredVoice: SpeechSynthesisVoice | null = null;
  private neuralVoice: TurkishNeuralVoice = "tr-TR-AhmetNeural";
  private audioCtx: AudioContext | null = null;
  private activeAudio: HTMLAudioElement | null = null;
  private activeAbortController: AbortController | null = null;
  private playbackGeneration = 0;
  private neuralUnavailableUntil = 0;
  private readonly audioUrlCache = new Map<string, string>();
  private readonly inflightAudio = new Map<string, Promise<string | null>>();

  constructor() {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      this.pickTurkishVoice();
      if (typeof window.speechSynthesis.addEventListener === "function") {
        window.speechSynthesis.addEventListener("voiceschanged", () => {
          this.pickTurkishVoice();
        });
      }
    }
  }

  private pickTurkishVoice(): void {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return;

    this.preferredVoice =
      voices.find(
        (v) =>
          v.lang.toLowerCase().startsWith("tr") &&
          /google|microsoft|neural|natural|yelda|cem|tolga|emel|ahmet/i.test(
            v.name
          )
      ) ??
      voices.find((v) => v.lang.toLowerCase().startsWith("tr")) ??
      voices.find((v) => v.default) ??
      null;
  }

  public setNeuralVoice(voice: TurkishNeuralVoice): void {
    this.neuralVoice = voice;
  }

  public isSupported(): boolean {
    if (typeof window === "undefined") return false;
    return (
      typeof Audio !== "undefined" ||
      "speechSynthesis" in window ||
      "AudioContext" in window ||
      "webkitAudioContext" in window
    );
  }

  public clearCache(): void {
    for (const url of this.audioUrlCache.values()) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Yoksay
      }
    }
    this.audioUrlCache.clear();
    this.inflightAudio.clear();
  }

  public cancel(): void {
    this.playbackGeneration += 1;
    if (this.activeAbortController) {
      this.activeAbortController.abort();
      this.activeAbortController = null;
    }
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.src = "";
      } catch {
        // Yoksay
      }
      this.activeAudio = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }

  public stop(): void {
    this.cancel();
  }

  public playToneFeedback(kind: ToneKind = "rep"): boolean {
    if (typeof window === "undefined") return false;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return false;

    try {
      if (!this.audioCtx) {
        this.audioCtx = new AudioCtx();
      }
      if (this.audioCtx.state === "suspended") {
        void this.audioCtx.resume();
      }

      const now = this.audioCtx.currentTime;
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();

      if (kind === "warning") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(330, now);
        osc.frequency.exponentialRampToValueAtTime(240, now + 0.14);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      } else if (kind === "success") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(587.33, now);
        osc.frequency.setValueAtTime(880, now + 0.08);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      } else {
        osc.type = "sine";
        osc.frequency.setValueAtTime(660, now);
        gain.gain.setValueAtTime(0.07, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      }

      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.23);
      return true;
    } catch {
      return false;
    }
  }

  private getToneKind(text: string): ToneKind {
    if (
      /kalça|omuz|hiza|düzelt|dikkat|yavaş|yarı|kaydı|düştü/i.test(text)
    ) {
      return "warning";
    }
    if (/tebrik|harika|tamamlandı|rekor/i.test(text)) {
      return "success";
    }
    return "rep";
  }

  private speakWithBrowserSynthesis(
    cleanText: string,
    options?: SpeechSpeakOptions
  ): boolean {
    const toneKind = this.getToneKind(cleanText);
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return this.playToneFeedback(toneKind);
    }

    try {
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.lang = "tr-TR";
      utterance.rate = Math.max(0.75, Math.min(1.45, options?.rate ?? 1.0));
      utterance.pitch = options?.pitch ?? 1.0;

      if (!this.preferredVoice) {
        this.pickTurkishVoice();
      }
      if (this.preferredVoice) {
        utterance.voice = this.preferredVoice;
      }

      utterance.onerror = () => {
        this.playToneFeedback(toneKind);
      };

      window.speechSynthesis.speak(utterance);
      return true;
    } catch {
      return this.playToneFeedback(toneKind);
    }
  }

  private getCacheKey(text: string, voice: TurkishNeuralVoice, rate: number): string {
    const rateBucket = Math.round(Math.max(0.75, Math.min(1.45, rate)) * 20) / 20;
    return `${voice}|${rateBucket.toFixed(2)}|${text}`;
  }

  private setAudioCache(key: string, url: string): void {
    if (this.audioUrlCache.has(key)) {
      this.audioUrlCache.delete(key);
    }
    while (this.audioUrlCache.size >= CLIENT_CACHE_LIMIT) {
      const oldest = this.audioUrlCache.keys().next().value;
      if (!oldest) break;
      const oldUrl = this.audioUrlCache.get(oldest);
      this.audioUrlCache.delete(oldest);
      if (oldUrl) {
        try {
          URL.revokeObjectURL(oldUrl);
        } catch {
          // Yoksay
        }
      }
    }
    this.audioUrlCache.set(key, url);
  }

  private playAudioUrl(
    url: string,
    generation: number,
    cleanText: string,
    options?: SpeechSpeakOptions
  ): boolean {
    if (typeof Audio === "undefined") {
      return this.speakWithBrowserSynthesis(cleanText, options);
    }

    try {
      const audio = new Audio(url);
      this.activeAudio = audio;
      audio.onended = () => {
        if (this.activeAudio === audio) {
          this.activeAudio = null;
        }
      };
      audio.onerror = () => {
        if (this.activeAudio === audio) {
          this.activeAudio = null;
        }
        if (this.playbackGeneration === generation) {
          this.speakWithBrowserSynthesis(cleanText, options);
        }
      };

      const playResult = audio.play();
      if (playResult && typeof playResult.catch === "function") {
        void playResult.catch(() => {
          if (this.activeAudio === audio) {
            this.activeAudio = null;
          }
          if (this.playbackGeneration === generation) {
            this.speakWithBrowserSynthesis(cleanText, options);
          }
        });
      }
      return true;
    } catch {
      return this.speakWithBrowserSynthesis(cleanText, options);
    }
  }

  private fetchNeuralAudioUrl(
    key: string,
    text: string,
    voice: TurkishNeuralVoice,
    rate: number,
    signal: AbortSignal
  ): Promise<string | null> {
    const existing = this.inflightAudio.get(key);
    if (existing) return existing;

    const promise = (async (): Promise<string | null> => {
      try {
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, voice, rate }),
          signal,
        });

        if (!res.ok) {
          if (res.status >= 500) {
            this.neuralUnavailableUntil = Date.now() + NEURAL_RETRY_COOLDOWN_MS;
          }
          return null;
        }

        const blob = await res.blob();
        if (!blob || blob.size === 0 || typeof URL?.createObjectURL !== "function") {
          return null;
        }

        const objectUrl = URL.createObjectURL(blob);
        this.setAudioCache(key, objectUrl);
        return objectUrl;
      } catch (err) {
        if ((err as { name?: string })?.name !== "AbortError") {
          this.neuralUnavailableUntil = Date.now() + NEURAL_RETRY_COOLDOWN_MS;
        }
        return null;
      } finally {
        this.inflightAudio.delete(key);
      }
    })();

    this.inflightAudio.set(key, promise);
    return promise;
  }

  public speak(text: string, options?: SpeechSpeakOptions): boolean {
    const cleanText = text.trim();
    if (!cleanText || typeof window === "undefined") return false;

    const now = Date.now();
    const force = options?.force ?? false;

    // Aynı mesajı art arda spamlamayı önle
    if (!force && cleanText === this.lastSpokenText && now - this.lastSpokenAt < 2800) {
      return false;
    }

    // Kısa aralıkla farklı mesajların birbirini kesmesini azalt
    if (!force && now - this.lastSpokenAt < 1100) {
      return false;
    }

    this.lastSpokenText = cleanText;
    this.lastSpokenAt = now;

    // Önceki sesi durdur
    this.cancel();
    const generation = this.playbackGeneration;

    const rate = Math.max(0.75, Math.min(1.45, options?.rate ?? 1.0));
    const voice = options?.voice ?? this.neuralVoice;
    const cacheKey = this.getCacheKey(cleanText, voice, rate);

    // 1) İstemci önbelleğinde varsa anında çal
    const cachedUrl = this.audioUrlCache.get(cacheKey);
    if (cachedUrl && typeof Audio !== "undefined") {
      // LRU tazelemesi
      this.audioUrlCache.delete(cacheKey);
      this.audioUrlCache.set(cacheKey, cachedUrl);
      return this.playAudioUrl(cachedUrl, generation, cleanText, options);
    }

    // 2) Çevrimdışıysa veya nöral uç geçici devre dışıysa tarayıcı sentezine düş
    const isOffline =
      typeof navigator !== "undefined" && navigator.onLine === false;
    if (
      isOffline ||
      now < this.neuralUnavailableUntil ||
      typeof fetch === "undefined" ||
      typeof Audio === "undefined"
    ) {
      return this.speakWithBrowserSynthesis(cleanText, options);
    }

    // 3) Ücretsiz nöral Türkçe TTS (/api/tts) çağır, hata olursa speechSynthesis yedeğine düş
    const controller = new AbortController();
    this.activeAbortController = controller;

    void this.fetchNeuralAudioUrl(
      cacheKey,
      cleanText,
      voice,
      rate,
      controller.signal
    ).then((url) => {
      if (this.activeAbortController === controller) {
        this.activeAbortController = null;
      }
      if (this.playbackGeneration !== generation) {
        return;
      }
      if (url) {
        this.playAudioUrl(url, generation, cleanText, options);
      } else {
        this.speakWithBrowserSynthesis(cleanText, options);
      }
    });

    return true;
  }
}

export const speechService = new TurkishSpeechService();
