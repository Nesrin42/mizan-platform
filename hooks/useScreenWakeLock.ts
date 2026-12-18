"use client";

import { useEffect, useRef, useState } from "react";

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener: (type: "release", listener: () => void) => void;
  removeEventListener: (type: "release", listener: () => void) => void;
}

/**
 * Canlı analiz sırasında mobil ve tablet ekranlarının uyku moduna geçmesini engeller.
 * Sekme arka plana alındığında serbest bırakır, görünür olduğunda yeniden talep eder.
 */
export function useScreenWakeLock(enabled: boolean) {
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);
  const [isActive, setIsActive] = useState(false);

  const isSupported =
    typeof navigator !== "undefined" && "wakeLock" in navigator;

  useEffect(() => {
    if (!enabled) {
      if (sentinelRef.current && !sentinelRef.current.released) {
        void sentinelRef.current.release().catch(() => {});
      }
      sentinelRef.current = null;
      const t = window.setTimeout(() => setIsActive(false), 0);
      return () => window.clearTimeout(t);
    }

    let cancelled = false;

    const requestLock = async () => {
      if (
        cancelled ||
        typeof navigator === "undefined" ||
        typeof document === "undefined" ||
        document.visibilityState !== "visible"
      ) {
        return;
      }

      const navWithWakeLock = navigator as Navigator & {
        wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinelLike> };
      };
      if (!navWithWakeLock.wakeLock) return;

      try {
        if (sentinelRef.current && !sentinelRef.current.released) {
          return;
        }
        const sentinel = await navWithWakeLock.wakeLock.request("screen");
        if (cancelled) {
          await sentinel.release().catch(() => {});
          return;
        }
        sentinelRef.current = sentinel;
        setIsActive(true);

        const onRelease = () => {
          sentinelRef.current = null;
          if (!cancelled) {
            setIsActive(false);
          }
        };
        sentinel.addEventListener("release", onRelease);
      } catch {
        if (!cancelled) {
          setIsActive(false);
        }
      }
    };

    const releaseLock = () => {
      if (sentinelRef.current && !sentinelRef.current.released) {
        void sentinelRef.current.release().catch(() => {});
      }
      sentinelRef.current = null;
      if (!cancelled) {
        setIsActive(false);
      }
    };

    void requestLock();

    const handleVisibilityChange = () => {
      if (typeof document === "undefined") return;
      if (document.visibilityState === "visible" && enabled && !cancelled) {
        void requestLock();
      } else {
        releaseLock();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (sentinelRef.current && !sentinelRef.current.released) {
        void sentinelRef.current.release().catch(() => {});
      }
      sentinelRef.current = null;
      setIsActive(false);
    };
  }, [enabled]);

  return {
    isSupported,
    isActive,
  };
}
