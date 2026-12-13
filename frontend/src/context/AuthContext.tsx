import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { api, getStoredToken, setStoredToken } from "../lib/api";
import type { Athlete, SportKey, User } from "../types/mizan";

interface AuthContextValue {
  user: User | null;
  athletes: Athlete[];
  activeAthleteId: number | null;
  activeAthlete: Athlete | null;
  loading: boolean;
  needsOnboarding: boolean;
  audioEnabled: boolean;
  setAudioEnabled: (val: boolean) => void;
  setActiveAthleteId: (id: number | null) => void;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    email: string;
    full_name: string;
    password: string;
    role: "coach" | "athlete";
    interests: SportKey[];
  }) => Promise<void>;
  logout: () => void;
  updateInterests: (interests: SportKey[]) => Promise<void>;
  completeOnboarding: (interests: SportKey[]) => Promise<void>;
  refreshAthletes: () => Promise<Athlete[]>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const onboardKey = (userId: number) => `mizan_onboarded_v1_${userId}`;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [athletes, setAthletes] = useState<Athlete[]>([]);
  const [activeAthleteId, setActiveAthleteId] = useState<number | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [needsOnboarding, setNeedsOnboarding] = useState<boolean>(false);
  const [audioEnabled, setAudioEnabled] = useState<boolean>(true);

  const refreshAthletes = useCallback(async () => {
    const list = await api.listAthletes();
    setAthletes(list);
    setActiveAthleteId((prev) => {
      if (prev && list.some((a) => a.id === prev)) return prev;
      return list[0]?.id ?? null;
    });
    return list;
  }, []);

  const hydrateSession = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const me = await api.me();
      setUser(me);
      setNeedsOnboarding(localStorage.getItem(onboardKey(me.id)) !== "1");
      await refreshAthletes();
    } catch {
      setStoredToken(null);
      setUser(null);
      setAthletes([]);
    } finally {
      setLoading(false);
    }
  }, [refreshAthletes]);

  useEffect(() => {
    void hydrateSession();
  }, [hydrateSession]);

  const login = async (email: string, password: string) => {
    const res = await api.login({ email, password });
    setStoredToken(res.access_token);
    setUser(res.user);
    setNeedsOnboarding(localStorage.getItem(onboardKey(res.user.id)) !== "1");
    await refreshAthletes();
  };

  const register = async (payload: {
    email: string;
    full_name: string;
    password: string;
    role: "coach" | "athlete";
    interests: SportKey[];
  }) => {
    const res = await api.register(payload);
    setStoredToken(res.access_token);
    setUser(res.user);
    // İlk kayıt sonrası ilgi alanı seçim adımına yönlendir
    setNeedsOnboarding(true);
    await refreshAthletes();
  };

  const logout = () => {
    setStoredToken(null);
    setUser(null);
    setAthletes([]);
    setActiveAthleteId(null);
    setNeedsOnboarding(false);
  };

  const updateInterests = async (interests: SportKey[]) => {
    const updated = await api.updateInterests(interests);
    setUser(updated);
  };

  const completeOnboarding = async (interests: SportKey[]) => {
    const updated = await api.updateInterests(interests);
    localStorage.setItem(onboardKey(updated.id), "1");
    setUser(updated);
    setNeedsOnboarding(false);
  };

  const activeAthlete =
    athletes.find((a) => a.id === activeAthleteId) ?? athletes[0] ?? null;

  return (
    <AuthContext.Provider
      value={{
        user,
        athletes,
        activeAthleteId,
        activeAthlete,
        loading,
        needsOnboarding,
        audioEnabled,
        setAudioEnabled,
        setActiveAthleteId,
        login,
        register,
        logout,
        updateInterests,
        completeOnboarding,
        refreshAthletes,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth AuthProvider içinde kullanılmalıdır.");
  return ctx;
}
