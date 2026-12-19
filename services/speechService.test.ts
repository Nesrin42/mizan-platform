import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TurkishSpeechService } from "./speechService";

describe("TurkishSpeechService", () => {
  const originalWindow = globalThis.window;
  const originalNavigator = globalThis.navigator;
  const originalFetch = globalThis.fetch;
  const originalAudio = globalThis.Audio;
  const originalUtterance = globalThis.SpeechSynthesisUtterance;
  const originalCreateObjectURL = globalThis.URL.createObjectURL;
  const originalRevokeObjectURL = globalThis.URL.revokeObjectURL;

  beforeEach(() => {
    const mockWindow = {
      speechSynthesis: {
        getVoices: () => [],
        speak: vi.fn(),
        cancel: vi.fn(),
        addEventListener: vi.fn(),
      },
    } as unknown as Window & typeof globalThis;

    Object.defineProperty(globalThis, "window", {
      value: mockWindow,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, "navigator", {
      value: { onLine: true },
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, "SpeechSynthesisUtterance", {
      value: class MockUtterance {
        text: string;
        lang = "";
        rate = 1;
        pitch = 1;
        voice: SpeechSynthesisVoice | null = null;
        onerror: (() => void) | null = null;
        constructor(text: string) {
          this.text = text;
        }
      },
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, "URL", {
      value: {
        ...URL,
        createObjectURL: vi.fn(() => "blob:mock-tts-1"),
        revokeObjectURL: vi.fn(),
      },
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    Object.defineProperty(globalThis, "window", {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, "navigator", {
      value: originalNavigator,
      configurable: true,
      writable: true,
    });
    globalThis.fetch = originalFetch;
    globalThis.Audio = originalAudio;
    globalThis.SpeechSynthesisUtterance = originalUtterance;
    globalThis.URL.createObjectURL = originalCreateObjectURL;
    globalThis.URL.revokeObjectURL = originalRevokeObjectURL;
  });

  it("nöral TTS yanıtını çalar ve ikinci çağrıda istemci önbelleğinden tekrarlar", async () => {
    const playSpy = vi.fn().mockResolvedValue(undefined);
    globalThis.Audio = vi.fn(function MockAudio() {
      return {
        play: playSpy,
        pause: vi.fn(),
        src: "",
        onended: null,
        onerror: null,
      };
    }) as unknown as typeof Audio;

    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      blob: async () => new Blob(["fake-mp3"], { type: "audio/mpeg" }),
    });
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    const svc = new TurkishSpeechService();
    expect(svc.speak("Harika tekrar!", { force: true })).toBe(true);

    await vi.waitFor(() => {
      expect(playSpy).toHaveBeenCalledTimes(1);
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // İkinci çağrı: fetch tekrar çağrılmadan önbellekten oynatılmalı
    expect(svc.speak("Harika tekrar!", { force: true })).toBe(true);
    expect(playSpy).toHaveBeenCalledTimes(2);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("ağ hatasında otomatik olarak window.speechSynthesis yedeğine düşer", async () => {
    globalThis.Audio = vi.fn(function MockAudio() {
      return {
        play: vi.fn().mockResolvedValue(undefined),
        pause: vi.fn(),
        src: "",
        onended: null,
        onerror: null,
      };
    }) as unknown as typeof Audio;

    globalThis.fetch = vi
      .fn()
      .mockRejectedValue(new Error("Offline")) as unknown as typeof fetch;

    const svc = new TurkishSpeechService();
    expect(svc.speak("Kalçanı düz tut", { force: true })).toBe(true);

    await vi.waitFor(() => {
      expect(window.speechSynthesis.speak).toHaveBeenCalledTimes(1);
    });
  });
});
