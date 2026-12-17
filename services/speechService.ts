export interface SpeechSpeakOptions {
  rate?: number;
  force?: boolean;
  category?: string;
  minCategoryIntervalMs?: number;
}

function inferSpeechCategory(message: string): string {
  const lower = message.toLocaleLowerCase("tr-TR");
  if (lower.includes("boyun")) return "neck_pull";
  if (lower.includes("bel") || lower.includes("kalça")) return "torso_alignment";
  if (lower.includes("omuz")) return "shoulder_alignment";
  if (lower.includes("destek eli")) return "support_hand";
  if (lower.includes("erken bırakış")) return "early_release";
  if (lower.includes("yarım") || lower.includes("eksik")) return "incomplete_rep";
  if (lower.includes("diz açısı")) return "knee_angle";
  if (lower.includes("kadraj")) return "out_of_frame";
  if (lower.includes("sayıldı") || lower.includes("algılandı")) return "rep_event";
  return lower.slice(0, 32);
}

class TurkishSpeechService {
  private lastSpokenAt = 0;
  private lastMessage = "";
  private enabled = true;
  private readonly minGlobalIntervalMs = 2400;
  private readonly defaultCategoryIntervalMs = 7500;
  private categoryTimestamps = new Map<string, number>();

  public isSupported(): boolean {
    return typeof window !== "undefined" && "speechSynthesis" in window;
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

  public speak(text: string, options?: SpeechSpeakOptions): boolean {
    if (!this.enabled || !this.isSupported()) {
      return false;
    }

    const cleanText = text.trim();
    if (!cleanText) return false;

    const now = Date.now();
    const category = options?.category ?? inferSpeechCategory(cleanText);
    const categoryCooldown =
      options?.minCategoryIntervalMs ??
      (category === "rep_event" ? 1800 : this.defaultCategoryIntervalMs);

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

    try {
      if (window.speechSynthesis.speaking) {
        if (!options?.force) {
          return false;
        }
        window.speechSynthesis.cancel();
      }

      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.lang = "tr-TR";
      utterance.rate = Math.min(1.5, Math.max(0.7, options?.rate ?? 1.02));
      utterance.pitch = 1.0;

      const voices = window.speechSynthesis.getVoices();
      const trVoice = voices.find((v) =>
        v.lang.toLowerCase().startsWith("tr")
      );
      if (trVoice) {
        utterance.voice = trVoice;
      }

      this.lastSpokenAt = now;
      this.lastMessage = cleanText;
      this.categoryTimestamps.set(category, now);
      window.speechSynthesis.speak(utterance);
      return true;
    } catch {
      return false;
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
