export interface SpeechSpeakOptions {
  rate?: number;
  force?: boolean;
  category?: string;
  minCategoryIntervalMs?: number;
  toneKind?: "rep" | "warning" | "milestone" | "success";
}

function inferSpeechCategory(message: string): string {
  const lower = message.toLocaleLowerCase("tr-TR");
  if (lower.includes("boyun")) return "neck_pull";
  if (lower.includes("yorgunluk")) return "fatigue";
  if (lower.includes("simetri")) return "shoulder_symmetry";
  if (lower.includes("bel") || lower.includes("kalça")) return "torso_alignment";
  if (lower.includes("omuz")) return "shoulder_alignment";
  if (lower.includes("destek eli")) return "support_hand";
  if (lower.includes("erken bırakış")) return "early_release";
  if (lower.includes("yarım") || lower.includes("eksik")) return "incomplete_rep";
  if (lower.includes("diz açısı")) return "knee_angle";
  if (lower.includes("kadraj")) return "out_of_frame";
  if (lower.includes("yarı yol") || lower.includes("son 5") || lower.includes("hedef")) {
    return "milestone";
  }
  if (lower.includes("sayıldı") || lower.includes("algılandı")) return "rep_event";
  return lower.slice(0, 32);
}

function inferToneKind(
  message: string
): "rep" | "warning" | "milestone" | "success" {
  const lower = message.toLocaleLowerCase("tr-TR");
  if (
    lower.includes("yarı yol") ||
    lower.includes("son 5") ||
    lower.includes("hedef") ||
    lower === "3" ||
    lower === "2" ||
    lower === "1"
  ) {
    return "milestone";
  }
  if (
    lower.includes("düşürme") ||
    lower.includes("eksik") ||
    lower.includes("yarım") ||
    lower.includes("çekme") ||
    lower.includes("yorgunluk") ||
    lower.includes("bozuldu") ||
    lower.includes("kesildi")
  ) {
    return "warning";
  }
  if (lower.includes("tamamlandı") || lower.includes("başarılı")) {
    return "success";
  }
  return "rep";
}

class TurkishSpeechService {
  private lastSpokenAt = 0;
  private lastMessage = "";
  private enabled = true;
  private readonly minGlobalIntervalMs = 2400;
  private readonly defaultCategoryIntervalMs = 7500;
  private categoryTimestamps = new Map<string, number>();
  private audioCtx: AudioContext | null = null;

  public isSupported(): boolean {
    return typeof window !== "undefined" && "speechSynthesis" in window;
  }

  public hasTurkishVoice(): boolean {
    if (!this.isSupported()) return false;
    try {
      const voices = window.speechSynthesis.getVoices();
      if (voices.length === 0) return true; // Ses listesi henüz yüklenmediyse varsayılan TTS denenir
      return voices.some((v) => v.lang.toLowerCase().startsWith("tr"));
    } catch {
      return false;
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(next: boolean): void {
    this.enabled = next;
    if (!next) {
      this.cancel();
    }
  }

  public resetCooldowns(): void {
    this.lastSpokenAt = 0;
    this.lastMessage = "";
    this.categoryTimestamps.clear();
  }

  /**
   * Türkçe TTS desteklenmeyen veya ses paketi olmayan cihazlar için
   * Web Audio API tabanlı hafif akustik geri bildirim (sonifikasyon) yedeği üretir.
   */
  public playToneFeedback(
    kind: "rep" | "warning" | "milestone" | "success" = "rep"
  ): boolean {
    if (!this.enabled || typeof window === "undefined") return false;
    try {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtor) return false;

      if (!this.audioCtx) {
        this.audioCtx = new AudioCtor();
      }
      if (this.audioCtx.state === "suspended") {
        void this.audioCtx.resume().catch(() => {});
      }

      const ctx = this.audioCtx;
      const now = ctx.currentTime;

      const scheduleNote = (
        freq: number,
        offsetSec: number,
        durSec: number,
        type: OscillatorType,
        gainPeak: number
      ) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now + offsetSec);
        gain.gain.setValueAtTime(0.0001, now + offsetSec);
        gain.gain.exponentialRampToValueAtTime(gainPeak, now + offsetSec + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + offsetSec + durSec);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + offsetSec);
        osc.stop(now + offsetSec + durSec + 0.02);
      };

      if (kind === "warning") {
        scheduleNote(320, 0, 0.14, "triangle", 0.07);
        scheduleNote(240, 0.14, 0.16, "triangle", 0.06);
      } else if (kind === "milestone") {
        scheduleNote(784, 0, 0.11, "sine", 0.08);
        scheduleNote(1046.5, 0.11, 0.16, "sine", 0.08);
      } else if (kind === "success") {
        scheduleNote(523.25, 0, 0.1, "sine", 0.07);
        scheduleNote(659.25, 0.09, 0.1, "sine", 0.07);
        scheduleNote(783.99, 0.18, 0.18, "sine", 0.08);
      } else {
        scheduleNote(660, 0, 0.09, "sine", 0.06);
        scheduleNote(880, 0.08, 0.12, "sine", 0.06);
      }
      return true;
    } catch {
      return false;
    }
  }

  public speak(text: string, options?: SpeechSpeakOptions): boolean {
    if (!this.enabled) {
      return false;
    }

    const cleanText = text.trim();
    if (!cleanText) return false;

    const now = Date.now();
    const category = options?.category ?? inferSpeechCategory(cleanText);
    const categoryCooldown =
      options?.minCategoryIntervalMs ??
      (category === "rep_event" || category === "milestone"
        ? 1500
        : this.defaultCategoryIntervalMs);

    const lastCatTime = this.categoryTimestamps.get(category) ?? 0;
    if (!options?.force) {
      if (now - this.lastSpokenAt < this.minGlobalIntervalMs) {
        return false;
      }
      if (now - lastCatTime < categoryCooldown) {
        return false;
      }
      if (
        cleanText === this.lastMessage &&
        now - this.lastSpokenAt < 9000
      ) {
        return false;
      }
    }

    const toneKind = options?.toneKind ?? inferToneKind(cleanText);

    if (!this.isSupported()) {
      this.lastSpokenAt = now;
      this.lastMessage = cleanText;
      this.categoryTimestamps.set(category, now);
      return this.playToneFeedback(toneKind);
    }

    try {
      if (window.speechSynthesis.speaking) {
        if (!options?.force) {
          return false;
        }
        window.speechSynthesis.cancel();
      }

      const voices = window.speechSynthesis.getVoices();
      const trVoice = voices.find((v) =>
        v.lang.toLowerCase().startsWith("tr")
      );

      // Türkçe ses paketi yüklü olmayan cihazlarda anında işitsel ton yedeğini de çal
      if (voices.length > 0 && !trVoice) {
        this.playToneFeedback(toneKind);
      }

      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.lang = "tr-TR";
      utterance.rate = Math.min(1.5, Math.max(0.7, options?.rate ?? 1.02));
      utterance.pitch = 1.0;
      if (trVoice) {
        utterance.voice = trVoice;
      }
      utterance.onerror = () => {
        this.playToneFeedback(toneKind);
      };

      this.lastSpokenAt = now;
      this.lastMessage = cleanText;
      this.categoryTimestamps.set(category, now);
      window.speechSynthesis.speak(utterance);
      return true;
    } catch {
      this.lastSpokenAt = now;
      this.lastMessage = cleanText;
      this.categoryTimestamps.set(category, now);
      return this.playToneFeedback(toneKind);
    }
  }

  public cancel(): void {
    if (!this.isSupported()) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Tarayıcı ortamında iptal desteklenmiyorsa sessizce yoksay
    }
  }

  public stop(): void {
    this.cancel();
  }
}

export const speechService = new TurkishSpeechService();
