"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  DEFAULT_PROFILE,
  INITIAL_SESSIONS,
  loadAthleteProfile,
  loadCompletedPlanIds,
  loadWorkoutSessions,
  saveAthleteProfile,
  saveCompletedPlanIds,
  saveWorkoutSessions,
} from "@/lib/storage";
import type { AthleteProfile, WorkoutSession } from "@/lib/types";

const DATA_EVENT = "mizan-data-change";

function subscribeData(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(DATA_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(DATA_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

// useSyncExternalStore anlık görüntüleri için referans eşitliği koruması
let cachedProfileRaw: string | null = null;
let cachedProfileObj: AthleteProfile = DEFAULT_PROFILE;

function getProfileSnapshot(): AthleteProfile {
  if (typeof window === "undefined") return DEFAULT_PROFILE;
  const raw = window.localStorage.getItem("mizan_athlete_profile_v2");
  if (raw === cachedProfileRaw) return cachedProfileObj;
  cachedProfileRaw = raw;
  cachedProfileObj = loadAthleteProfile();
  return cachedProfileObj;
}

let cachedSessionsRaw: string | null = null;
let cachedSessionsArr: WorkoutSession[] = INITIAL_SESSIONS;

function getSessionsSnapshot(): WorkoutSession[] {
  if (typeof window === "undefined") return INITIAL_SESSIONS;
  const raw = window.localStorage.getItem("mizan_workout_sessions_v2");
  if (raw === cachedSessionsRaw) return cachedSessionsArr;
  cachedSessionsRaw = raw;
  cachedSessionsArr = loadWorkoutSessions();
  return cachedSessionsArr;
}

let cachedPlanRaw: string | null = null;
let cachedPlanArr: string[] = [];
const EMPTY_PLAN_IDS: string[] = [];

function getPlanSnapshot(): string[] {
  if (typeof window === "undefined") return EMPTY_PLAN_IDS;
  const raw = window.localStorage.getItem("mizan_completed_plan_v2");
  if (raw === cachedPlanRaw) return cachedPlanArr;
  cachedPlanRaw = raw;
  cachedPlanArr = loadCompletedPlanIds();
  return cachedPlanArr;
}

export function useMizanData() {
  const profile = useSyncExternalStore(
    subscribeData,
    getProfileSnapshot,
    () => DEFAULT_PROFILE
  );

  const sessions = useSyncExternalStore(
    subscribeData,
    getSessionsSnapshot,
    () => INITIAL_SESSIONS
  );

  const completedPlanIds = useSyncExternalStore(
    subscribeData,
    getPlanSnapshot,
    () => EMPTY_PLAN_IDS
  );

  const updateProfile = useCallback((updated: AthleteProfile) => {
    saveAthleteProfile(updated);
    cachedProfileRaw = null;
    window.dispatchEvent(new Event(DATA_EVENT));
  }, []);

  const addSession = useCallback((session: WorkoutSession) => {
    const current = loadWorkoutSessions();
    const updated = [...current, session];
    saveWorkoutSessions(updated);
    cachedSessionsRaw = null;
    window.dispatchEvent(new Event(DATA_EVENT));
  }, []);

  const clearSessions = useCallback(() => {
    saveWorkoutSessions([]);
    cachedSessionsRaw = null;
    window.dispatchEvent(new Event(DATA_EVENT));
  }, []);

  const deleteSession = useCallback((id: string) => {
    const current = loadWorkoutSessions();
    const updated = current.filter((item) => item.id !== id);
    saveWorkoutSessions(updated);
    cachedSessionsRaw = null;
    window.dispatchEvent(new Event(DATA_EVENT));
  }, []);

  const togglePlanCompleted = useCallback((id: string) => {
    const current = loadCompletedPlanIds();
    const exists = current.includes(id);
    const updated = exists
      ? current.filter((item) => item !== id)
      : [...current, id];
    saveCompletedPlanIds(updated);
    cachedPlanRaw = null;
    window.dispatchEvent(new Event(DATA_EVENT));
  }, []);

  return {
    profile,
    sessions,
    completedPlanIds,
    updateProfile,
    addSession,
    clearSessions,
    deleteSession,
    togglePlanCompleted,
  };
}
