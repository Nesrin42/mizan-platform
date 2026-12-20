"use client";

import { useCallback, useEffect, useState } from "react";
import type { MemberUser, Organization, PlanTier, UserRole } from "@/lib/types";

export interface DemoAccountSummary {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  title?: string;
  organizationId: string;
  organizationName: string;
}

export interface WorkspaceAuthState {
  loading: boolean;
  authenticated: boolean;
  user: MemberUser | null;
  organization: Organization | null;
  demoAccounts: DemoAccountSummary[];
  isPlatformAdmin: boolean;
}

const AUTH_EVENT = "mizan-auth-change";

const INITIAL_AUTH_STATE: WorkspaceAuthState = {
  loading: true,
  authenticated: false,
  user: null,
  organization: null,
  demoAccounts: [],
  isPlatformAdmin: false,
};

let sharedAuthState: WorkspaceAuthState = { ...INITIAL_AUTH_STATE };

let inflightFetch: Promise<WorkspaceAuthState> | null = null;

async function fetchAuthSession(): Promise<WorkspaceAuthState> {
  if (inflightFetch) return inflightFetch;
  inflightFetch = (async () => {
    try {
      const res = await fetch("/api/auth/session", { cache: "no-store" });
      if (!res.ok) {
        sharedAuthState = {
          loading: false,
          authenticated: false,
          user: null,
          organization: null,
          demoAccounts: [],
          isPlatformAdmin: false,
        };
      } else {
        const json = (await res.json()) as {
          authenticated?: boolean;
          user?: MemberUser | null;
          organization?: Organization | null;
          demoAccounts?: DemoAccountSummary[];
          isPlatformAdmin?: boolean;
        };
        sharedAuthState = {
          loading: false,
          authenticated: Boolean(json.authenticated),
          user: json.user ?? null,
          organization: json.organization ?? null,
          demoAccounts: Array.isArray(json.demoAccounts) ? json.demoAccounts : [],
          isPlatformAdmin: Boolean(json.authenticated && json.isPlatformAdmin),
        };
      }
    } catch {
      sharedAuthState = {
        ...sharedAuthState,
        loading: false,
      };
    } finally {
      inflightFetch = null;
    }
    return sharedAuthState;
  })();
  return inflightFetch;
}

function notifyAuthListeners() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(AUTH_EVENT));
  }
}

export function useWorkspaceAuth() {
  const [state, setState] = useState<WorkspaceAuthState>(INITIAL_AUTH_STATE);

  const refresh = useCallback(async () => {
    const next = await fetchAuthSession();
    setState(next);
    notifyAuthListeners();
    return next;
  }, []);

  useEffect(() => {
    let active = true;
    const t = window.setTimeout(() => {
      if (!active) return;
      if (!sharedAuthState.loading) {
        setState({ ...sharedAuthState });
      }
      void fetchAuthSession().then((next) => {
        if (active) setState(next);
      });
    }, 0);

    const onChange = () => {
      setState({ ...sharedAuthState });
    };
    window.addEventListener(AUTH_EVENT, onChange);
    return () => {
      active = false;
      window.clearTimeout(t);
      window.removeEventListener(AUTH_EVENT, onChange);
    };
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        return { ok: false as const, error: json.error || "Giriş başarısız." };
      }
      await refresh();
      window.dispatchEvent(new Event("mizan-data-change"));
      return { ok: true as const };
    },
    [refresh]
  );

  const registerOrg = useCallback(
    async (input: {
      organizationName: string;
      sector: "clubs" | "clinics" | "studios" | "labs";
      planTier: PlanTier;
      adminName: string;
      email: string;
      password: string;
    }) => {
      const res = await fetch("/api/auth/register-org", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        return {
          ok: false as const,
          error: json.error || "Kurum kaydı oluşturulamadı.",
        };
      }
      await refresh();
      window.dispatchEvent(new Event("mizan-data-change"));
      return { ok: true as const };
    },
    [refresh]
  );

  const switchDemoAccount = useCallback(
    async (userId: string) => {
      const res = await fetch("/api/auth/demo-switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        return {
          ok: false as const,
          error: json.error || "Demo geçişi başarısız.",
        };
      }
      await refresh();
      window.dispatchEvent(new Event("mizan-data-change"));
      return { ok: true as const };
    },
    [refresh]
  );

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    sharedAuthState = {
      ...sharedAuthState,
      loading: false,
      authenticated: false,
      user: null,
      organization: null,
      demoAccounts: [],
    };
    setState(sharedAuthState);
    notifyAuthListeners();
    window.dispatchEvent(new Event("mizan-data-change"));
  }, []);

  return {
    ...state,
    refresh,
    login,
    registerOrg,
    switchDemoAccount,
    logout,
  };
}
