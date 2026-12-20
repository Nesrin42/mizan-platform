"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import {
  ALL_EXERCISE_IDS,
  DEFAULT_PROFILE,
  hasCompletedBranchOnboarding,
  isDemoModeEnabled,
  loadAthleteProfile,
  loadCompletedPlanIds,
  loadPreferredBranches,
  loadWorkoutSessions,
  markBranchOnboardingCompleted,
  saveAthleteProfile,
  saveCompletedPlanIds,
  savePreferredBranches,
  saveWorkoutSessions,
  setDemoModeEnabled,
} from "@/lib/storage";
import type {
  AthleteProfile,
  ExerciseId,
  WorkoutSession,
} from "@/lib/types";
import { useWorkspaceAuth } from "./useWorkspaceAuth";

export interface CompletedAssignmentNotice {
  id: string;
  title: string;
  exerciseId: ExerciseId;
  exerciseLabel: string;
  autoMatched: boolean;
}

const DATA_EVENT = "mizan-data-change";
const AUTH_EVENT = "mizan-auth-change";

function subscribeData(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(DATA_EVENT, cb);
  window.addEventListener(AUTH_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(DATA_EVENT, cb);
    window.removeEventListener(AUTH_EVENT, cb);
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

const EMPTY_SESSIONS: WorkoutSession[] = [];
let cachedSessionsKey: string | null = null;
let cachedSessionsArr: WorkoutSession[] = EMPTY_SESSIONS;

function getSessionsSnapshot(): WorkoutSession[] {
  if (typeof window === "undefined") return EMPTY_SESSIONS;
  const raw = window.localStorage.getItem("mizan_workout_sessions_v2");
  const key = `${raw ?? ""}|demo:${isDemoModeEnabled() ? "1" : "0"}`;
  if (key === cachedSessionsKey) return cachedSessionsArr;
  cachedSessionsKey = key;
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

let cachedBranchesRaw: string | null = null;
let cachedBranchesArr: ExerciseId[] = ALL_EXERCISE_IDS;

function getPreferredBranchesSnapshot(): ExerciseId[] {
  if (typeof window === "undefined") return ALL_EXERCISE_IDS;
  const raw = window.localStorage.getItem("mizan_preferred_branches_v1");
  if (raw === cachedBranchesRaw) return cachedBranchesArr;
  cachedBranchesRaw = raw;
  cachedBranchesArr = loadPreferredBranches();
  return cachedBranchesArr;
}

function getNeedsOnboardingSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  return !hasCompletedBranchOnboarding();
}

const EMPTY_SERVER_SESSIONS: WorkoutSession[] = [];
let cachedServerKey: string | null = null;
let cachedServerSessions: WorkoutSession[] = EMPTY_SERVER_SESSIONS;
let inflightOrgKey: string | null = null;
let inflightSessionsFetch: Promise<void> | null = null;

function getServerSessionsSnapshot(): WorkoutSession[] {
  return cachedServerSessions;
}

async function refreshServerSessions(orgKey: string) {
  if (inflightSessionsFetch && inflightOrgKey === orgKey) {
    return inflightSessionsFetch;
  }
  inflightOrgKey = orgKey;
  const task = (async () => {
    try {
      const res = await fetch("/api/sessions", { cache: "no-store" });
      if (res.ok && inflightOrgKey === orgKey) {
        const json = (await res.json()) as { sessions?: WorkoutSession[] };
        if (Array.isArray(json.sessions)) {
          cachedServerKey = orgKey;
          cachedServerSessions = [...json.sessions];
          window.dispatchEvent(new Event(DATA_EVENT));
        }
      }
    } catch {
      // Çevrimdışı durumda mevcut anlık veri korunur
    } finally {
      if (inflightOrgKey === orgKey) {
        inflightSessionsFetch = null;
      }
    }
  })();
  inflightSessionsFetch = task;
  return task;
}

export function useMizanData() {
  const { authenticated, user, organization } = useWorkspaceAuth();
  const orgKey =
    authenticated && organization && user
      ? `${organization.id}:${user.id}`
      : null;

  useEffect(() => {
    if (!orgKey) {
      if (cachedServerKey !== null) {
        cachedServerKey = null;
        cachedServerSessions = EMPTY_SERVER_SESSIONS;
        inflightOrgKey = null;
        window.dispatchEvent(new Event(DATA_EVENT));
      }
      return;
    }
    if (cachedServerKey !== orgKey) {
      void refreshServerSessions(orgKey);
    }
  }, [orgKey]);

  const profile = useSyncExternalStore(
    subscribeData,
    getProfileSnapshot,
    () => DEFAULT_PROFILE
  );

  const localSessions = useSyncExternalStore(
    subscribeData,
    getSessionsSnapshot,
    () => EMPTY_SESSIONS
  );

  const serverSessions = useSyncExternalStore(
    subscribeData,
    getServerSessionsSnapshot,
    () => EMPTY_SERVER_SESSIONS
  );

  const sessions = orgKey
    ? cachedServerKey === orgKey
      ? serverSessions
      : EMPTY_SERVER_SESSIONS
    : localSessions;

  const completedPlanIds = useSyncExternalStore(
    subscribeData,
    getPlanSnapshot,
    () => EMPTY_PLAN_IDS
  );

  const preferredBranches = useSyncExternalStore(
    subscribeData,
    getPreferredBranchesSnapshot,
    () => ALL_EXERCISE_IDS
  );

  const needsBranchOnboarding = useSyncExternalStore(
    subscribeData,
    getNeedsOnboardingSnapshot,
    () => false
  );

  const updateProfile = useCallback((updated: AthleteProfile) => {
    saveAthleteProfile(updated);
    cachedProfileRaw = null;
    window.dispatchEvent(new Event(DATA_EVENT));
  }, []);

  const addSession = useCallback(
    async (
      session: WorkoutSession
    ): Promise<{
      session: WorkoutSession;
      completedAssignment?: CompletedAssignmentNotice;
    } | null> => {
      if (orgKey) {
        if (!cachedServerSessions.some((s) => s.id === session.id)) {
          cachedServerSessions = [...cachedServerSessions, session];
          window.dispatchEvent(new Event(DATA_EVENT));
        }
        try {
          const res = await fetch("/api/sessions", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(session),
          });
          if (res.ok) {
            const json = (await res.json()) as {
              session?: WorkoutSession;
              completedAssignment?: CompletedAssignmentNotice;
            };
            await refreshServerSessions(orgKey);
            return {
              session: json.session ?? session,
              completedAssignment: json.completedAssignment,
            };
          }
        } catch {
          // Ağ hatasında yerel anlık önbellek korunur
        }
        return null;
      }

      const current = loadWorkoutSessions();
      const updated = current.some((s) => s.id === session.id)
        ? current
        : [...current, session];
      saveWorkoutSessions(updated);
      cachedSessionsKey = null;
      window.dispatchEvent(new Event(DATA_EVENT));
      return null;
    },
    [orgKey]
  );

  const clearSessions = useCallback(() => {
    if (orgKey) {
      const ids = cachedServerSessions.map((s) => s.id);
      cachedServerSessions = [];
      window.dispatchEvent(new Event(DATA_EVENT));
      void Promise.all(
        ids.map((id) => fetch(`/api/sessions/${encodeURIComponent(id)}`, { method: "DELETE" }))
      ).then(() => refreshServerSessions(orgKey));
      return;
    }

    saveWorkoutSessions([]);
    cachedSessionsKey = null;
    window.dispatchEvent(new Event(DATA_EVENT));
  }, [orgKey]);

  const deleteSession = useCallback(
    (id: string) => {
      if (orgKey) {
        cachedServerSessions = cachedServerSessions.filter((item) => item.id !== id);
        window.dispatchEvent(new Event(DATA_EVENT));
        void fetch(`/api/sessions/${encodeURIComponent(id)}`, {
          method: "DELETE",
        }).then(() => refreshServerSessions(orgKey));
        return;
      }

      const current = loadWorkoutSessions();
      const updated = current.filter((item) => item.id !== id);
      saveWorkoutSessions(updated);
      cachedSessionsKey = null;
      window.dispatchEvent(new Event(DATA_EVENT));
    },
    [orgKey]
  );

  const setDemoMode = useCallback((enabled: boolean) => {
    setDemoModeEnabled(enabled);
    cachedSessionsKey = null;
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

  const updatePreferredBranches = useCallback((branches: ExerciseId[]) => {
    savePreferredBranches(branches);
    cachedBranchesRaw = null;
    window.dispatchEvent(new Event(DATA_EVENT));
  }, []);

  const completeBranchOnboarding = useCallback((branches: ExerciseId[]) => {
    savePreferredBranches(branches);
    markBranchOnboardingCompleted();
    cachedBranchesRaw = null;
    window.dispatchEvent(new Event(DATA_EVENT));
  }, []);

  return {
    profile,
    sessions,
    completedPlanIds,
    preferredBranches,
    needsBranchOnboarding,
    updateProfile,
    addSession,
    clearSessions,
    deleteSession,
    setDemoMode,
    togglePlanCompleted,
    updatePreferredBranches,
    completeBranchOnboarding,
  };
}
