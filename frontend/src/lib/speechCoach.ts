let lastSpokenAt = 0;

export function speakTurkish(
  message: string,
  positive = true,
  force = false,
  enabled = true,
): void {
  if (!enabled) return;
  const now = Date.now();
  if (!force && now - lastSpokenAt < 2300) return;
  lastSpokenAt = now;

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (AudioCtx) {
      const ac = new AudioCtx();
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "sine";
      osc.frequency.value = positive ? 720 : 280;
      gain.gain.setValueAtTime(0.11, ac.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.24);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + 0.24);
    }
  } catch {
    // Ses bağlamı engellenirse sessiz devam et
  }

  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(message);
    utter.lang = "tr-TR";
    utter.rate = 1.05;
    window.speechSynthesis.speak(utter);
  }
}
