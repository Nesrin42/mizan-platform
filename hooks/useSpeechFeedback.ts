"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { speechService } from "@/services/speechService";

const emptySubscribe = () => () => {};

export function useSpeechFeedback(initialEnabled = true, speechRate = 1.0) {
  const [voiceEnabled, setVoiceEnabled] = useState(initialEnabled);
  const isSupported = useSyncExternalStore(
    emptySubscribe,
    () => speechService.isSupported(),
    () => false
  );

  useEffect(() => {
    return () => {
      speechService.cancel();
    };
  }, []);

  const announce = useCallback(
    (message: string, force = false) => {
      if (!voiceEnabled) return false;
      return speechService.speak(message, { rate: speechRate, force });
    },
    [voiceEnabled, speechRate]
  );

  const toggleVoice = useCallback(() => {
    setVoiceEnabled((prev) => {
      const next = !prev;
      if (!next) {
        speechService.cancel();
      } else {
        speechService.speak("Sesli koçluk geri bildirimi etkinleştirildi.", {
          rate: speechRate,
          force: true,
        });
      }
      return next;
    });
  }, [speechRate]);

  return {
    voiceEnabled,
    isSupported,
    toggleVoice,
    announce,
    cancelSpeech: () => speechService.cancel(),
  };
}
