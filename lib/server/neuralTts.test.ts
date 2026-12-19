import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearServerTtsMemoryCache,
  formatTtsRatePercent,
  resolveTurkishNeuralVoice,
  synthesizeTurkishSpeech,
} from "./neuralTts";

describe("neuralTts", () => {
  afterEach(() => {
    clearServerTtsMemoryCache();
  });

  it("Türkçe nöral ses adlarını güvenli şekilde eşler", () => {
    expect(resolveTurkishNeuralVoice(undefined)).toBe("tr-TR-AhmetNeural");
    expect(resolveTurkishNeuralVoice("alloy")).toBe("tr-TR-AhmetNeural");
    expect(resolveTurkishNeuralVoice("tr-TR-EmelNeural")).toBe("tr-TR-EmelNeural");
    expect(resolveTurkishNeuralVoice("emel")).toBe("tr-TR-EmelNeural");
    expect(resolveTurkishNeuralVoice("unknown-voice")).toBe("tr-TR-AhmetNeural");
  });

  it("konuşma hızını güvenli SSML yüzde aralığına dönüştürür", () => {
    expect(formatTtsRatePercent(1.0)).toBe("+0%");
    expect(formatTtsRatePercent(1.2)).toBe("+20%");
    expect(formatTtsRatePercent(0.5)).toBe("-25%");
    expect(formatTtsRatePercent(2.0)).toBe("+45%");
  });

  it("aynı metin ve ses için bellek önbelleğini ve eşzamanlı tekilleştirmeyi kullanır", async () => {
    const mockSynth = vi.fn(async ({ text }: { text: string }) =>
      Buffer.from(`mp3:${text}`)
    );

    const [first, second] = await Promise.all([
      synthesizeTurkishSpeech(
        { text: "Harika tekrar!", voice: "tr-TR-AhmetNeural", rate: 1.0 },
        { synthesizer: mockSynth, skipDiskCache: true }
      ),
      synthesizeTurkishSpeech(
        { text: "Harika tekrar!", voice: "tr-TR-AhmetNeural", rate: 1.0 },
        { synthesizer: mockSynth, skipDiskCache: true }
      ),
    ]);

    expect(mockSynth).toHaveBeenCalledTimes(1);
    expect(first.audio.toString()).toBe("mp3:Harika tekrar!");
    expect(second.audio.toString()).toBe("mp3:Harika tekrar!");

    const third = await synthesizeTurkishSpeech(
      { text: "Harika tekrar!", voice: "tr-TR-AhmetNeural", rate: 1.0 },
      { synthesizer: mockSynth, skipDiskCache: true }
    );
    expect(third.cacheStatus).toBe("HIT-MEM");
    expect(mockSynth).toHaveBeenCalledTimes(1);
  });
});
