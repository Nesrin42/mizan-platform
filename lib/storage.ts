import type {
  AthleteProfile,
  ExerciseId,
  ThemeMode,
  WorkoutSession,
} from "./types";

const PROFILE_STORAGE_KEY = "mizan_athlete_profile_v2";
const SESSIONS_STORAGE_KEY = "mizan_workout_sessions_v2";
const COMPLETED_PLAN_KEY = "mizan_completed_plan_v2";
const THEME_STORAGE_KEY = "mizan_theme_mode_v1";
const PREFERRED_BRANCHES_KEY = "mizan_preferred_branches_v1";
const BRANCH_ONBOARDING_DONE_KEY = "mizan_branch_onboarding_done_v1";

export const ALL_EXERCISE_IDS: ExerciseId[] = [
  "pushup",
  "situp",
  "plank",
  "basketball_ft",
  "tennis_serve",
  "dart_throw",
];
const ALL_EXERCISE_SET = new Set<ExerciseId>(ALL_EXERCISE_IDS);

export const DEFAULT_PROFILE: AthleteProfile = {
  name: "Sporcu",
  age: 18,
  heightCm: 175,
  weightKg: 70,
  primaryBranch: "basketball_ft",
  level: "Orta Seviye",
  speechRate: 1.0,
  mirrorCamera: true,
  weeklySessionGoal: 6,
  weeklyRepsGoal: 90,
};

export const INITIAL_SESSIONS: WorkoutSession[] = [
  {
    id: "sess-1",
    dateIso: "2026-12-05T09:30:00",
    exerciseId: "pushup",
    exerciseLabel: "Şınav",
    reps: 14,
    formScore: 76,
    durationSeconds: 185,
    avgPrimaryAngle: 86,
    notes: "Son 3 tekrarda bel hizasında hafif düşüş gözlendi.",
  },
  {
    id: "sess-2",
    dateIso: "2026-12-06T18:15:00",
    exerciseId: "situp",
    exerciseLabel: "Mekik",
    reps: 16,
    formScore: 79,
    durationSeconds: 160,
    avgPrimaryAngle: 47,
    notes: "Diz açısı sabit kaldı, boyun hizası dengeli.",
  },
  {
    id: "sess-3",
    dateIso: "2026-12-07T11:00:00",
    exerciseId: "plank",
    exerciseLabel: "Statik Duruş (Plank)",
    reps: 3,
    formScore: 83,
    durationSeconds: 150,
    avgPrimaryAngle: 174,
    notes: "Omurga hizası 45 saniye boyunca korundu.",
  },
  {
    id: "sess-4",
    dateIso: "2026-12-08T17:40:00",
    exerciseId: "basketball_ft",
    exerciseLabel: "Basketbol Serbest Atış",
    reps: 15,
    formScore: 81,
    durationSeconds: 240,
    avgPrimaryAngle: 92,
    notes: "Bilek takibi tutarlı; diz yüklemesi ikinci yarıda iyileşti.",
  },
  {
    id: "sess-5",
    dateIso: "2026-12-09T19:05:00",
    exerciseId: "tennis_serve",
    exerciseLabel: "Tenis Servisi",
    reps: 12,
    formScore: 84,
    durationSeconds: 220,
    avgPrimaryAngle: 164,
    notes: "Temas anında dirsek uzanımı 160° üzerinde gerçekleşti.",
  },
  {
    id: "sess-6",
    dateIso: "2026-12-10T10:20:00",
    exerciseId: "dart_throw",
    exerciseLabel: "Dart Atışı",
    reps: 20,
    formScore: 88,
    durationSeconds: 210,
    avgPrimaryAngle: 91,
    notes: "Omuz sabitliği yüksek, gövde dengesi kararlı.",
  },
];

export function loadStoredTheme(): ThemeMode {
  if (typeof window === "undefined") return "light";
  try {
    const val = window.localStorage.getItem(THEME_STORAGE_KEY);
    return val === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export function saveStoredTheme(theme: ThemeMode): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Depolama erişim hatasında sessizce devam et
  }
}

export function loadAthleteProfile(): AthleteProfile {
  if (typeof window === "undefined") return DEFAULT_PROFILE;
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return DEFAULT_PROFILE;
    return { ...DEFAULT_PROFILE, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PROFILE;
  }
}

export function saveAthleteProfile(profile: AthleteProfile): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Sessizce geç
  }
}

const DEMO_MODE_STORAGE_KEY = "mizan_demo_mode_v1";

export function isDemoModeEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(DEMO_MODE_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setDemoModeEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (enabled) {
      window.localStorage.setItem(DEMO_MODE_STORAGE_KEY, "1");
    } else {
      window.localStorage.removeItem(DEMO_MODE_STORAGE_KEY);
    }
  } catch {
    // Depolama doluysa yoksay
  }
}

export function loadWorkoutSessions(): WorkoutSession[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(SESSIONS_STORAGE_KEY);
    if (!raw) {
      return isDemoModeEnabled() ? INITIAL_SESSIONS : [];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed
      : isDemoModeEnabled()
      ? INITIAL_SESSIONS
      : [];
  } catch {
    return isDemoModeEnabled() ? INITIAL_SESSIONS : [];
  }
}

export function saveWorkoutSessions(sessions: WorkoutSession[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(sessions));
  } catch {
    // Kota aşımında yalnızca son 2 oturumun 3B tekrar karelerini tutarak güvenli kayıt dene
    try {
      const compacted = sessions.map((s, idx) =>
        idx < 2 ? s : { ...s, skeletonFrames: undefined }
      );
      window.localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(compacted));
    } catch {
      // Depolama erişim hatasında sessizce geç
    }
  }
}

export function loadCompletedPlanIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(COMPLETED_PLAN_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCompletedPlanIds(ids: string[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(COMPLETED_PLAN_KEY, JSON.stringify(ids));
  } catch {
    // Sessizce geç
  }
}

export function loadPreferredBranches(): ExerciseId[] {
  if (typeof window === "undefined") return ALL_EXERCISE_IDS;
  try {
    const raw = window.localStorage.getItem(PREFERRED_BRANCHES_KEY);
    if (!raw) return ALL_EXERCISE_IDS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return ALL_EXERCISE_IDS;
    const valid = parsed.filter(
      (id): id is ExerciseId =>
        typeof id === "string" && ALL_EXERCISE_SET.has(id as ExerciseId)
    );
    const deduped = Array.from(new Set(valid));
    return deduped.length > 0 ? deduped : ALL_EXERCISE_IDS;
  } catch {
    return ALL_EXERCISE_IDS;
  }
}

export function savePreferredBranches(branches: ExerciseId[]): ExerciseId[] {
  const valid = Array.from(
    new Set(branches.filter((id) => ALL_EXERCISE_SET.has(id)))
  );
  const ensured: ExerciseId[] = valid.length > 0 ? valid : ["basketball_ft"];
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        PREFERRED_BRANCHES_KEY,
        JSON.stringify(ensured)
      );
    } catch {
      // Depolama erişim hatasında sessizce geç
    }
  }
  return ensured;
}

export function hasCompletedBranchOnboarding(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(BRANCH_ONBOARDING_DONE_KEY) === "1";
  } catch {
    return true;
  }
}

export function markBranchOnboardingCompleted(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(BRANCH_ONBOARDING_DONE_KEY, "1");
  } catch {
    // Sessizce geç
  }
}
