/**
 * Tarayıcı window.speechSynthesis API'si üzerinden Türkçe sesli koçluk bildirim servisi.
 */

class TurkishSpeechService {
  private lastSpokenAt = 0;
  private lastMessage = "";

  public isSupported(): boolean {
    return typeof window !== "undefined" && "speechSynthesis" in window;
  }

  public speak(
    message: string,
    options?: { rate?: number; minIntervalMs?: number; force?: boolean }
  ): boolean {
    if (!this.isSupported() || !message.trim()) return false;

    const now = Date.now();
    const minInterval = options?.minIntervalMs ?? 3200;

    if (!options?.force) {
      if (now - this.lastSpokenAt < minInterval) return false;
      if (message === this.lastMessage && now - this.lastSpokenAt < 8000) return false;
    }

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(message);
      utterance.lang = "tr-TR";
      utterance.rate = options?.rate ?? 1.0;
      utterance.pitch = 1.0;

      const voices = window.speechSynthesis.getVoices();
      const turkishVoice = voices.find((v) =>
        v.lang.toLowerCase().startsWith("tr")
      );
      if (turkishVoice) {
        utterance.voice = turkishVoice;
      }

      window.speechSynthesis.speak(utterance);
      this.lastSpokenAt = now;
      this.lastMessage = message;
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
      // Ses iptali sırasında hata oluşursa yoksay
    }
  }
}

export const speechService = new TurkishSpeechService();
