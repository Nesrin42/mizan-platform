import type {
  AnalysisReport,
  AnalysisReportSummary,
  Athlete,
  PoseFrame,
  SportKey,
  TokenResponse,
  User,
} from "../types/mizan";

export const API_BASE_URL =
  import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8000";

const TOKEN_STORAGE_KEY = "mizan_jwt_token";

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function formatErrorDetail(detail: unknown): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    const msgs = detail.map((item) => {
      if (typeof item === "object" && item !== null && "msg" in item) {
        return String((item as { msg: unknown }).msg);
      }
      return String(item);
    });
    return msgs.join(" ");
  }
  return "Sunucu isteği sırasında bir hata oluştu.";
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  requireAuth = true,
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  if (requireAuth) {
    const token = getStoredToken();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError(
      0,
      `Arka yüz sunucusuna (${API_BASE_URL}) bağlanılamadı. Uvicorn sunucusunun çalıştığından emin olun.`,
    );
  }

  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const data = await res.json();
      if (data?.detail) {
        message = formatErrorDetail(data.detail);
      }
    } catch {
      // JSON gövdesi yoksa varsayılan mesajı koru
    }
    throw new ApiError(res.status, message);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return (await res.json()) as T;
}

export const api = {
  health: () => request<{ status: string }>("/api/health", {}, false),

  register: (payload: {
    email: string;
    full_name: string;
    password: string;
    role: "coach" | "athlete";
    interests: SportKey[];
  }) =>
    request<TokenResponse>(
      "/api/auth/register",
      { method: "POST", body: JSON.stringify(payload) },
      false,
    ),

  login: (payload: { email: string; password: string }) =>
    request<TokenResponse>(
      "/api/auth/login",
      { method: "POST", body: JSON.stringify(payload) },
      false,
    ),

  me: () => request<User>("/api/auth/me"),

  updateInterests: (interests: SportKey[]) =>
    request<User>("/api/auth/interests", {
      method: "PUT",
      body: JSON.stringify({ interests }),
    }),

  listAthletes: () => request<Athlete[]>("/api/athletes"),

  createAthlete: (payload: {
    name: string;
    branch: string;
    default_sport: SportKey;
    meta: string;
    target_accuracy?: number;
  }) =>
    request<Athlete>("/api/athletes", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateAthlete: (
    athleteId: number,
    payload: Partial<{
      name: string;
      branch: string;
      default_sport: SportKey;
      meta: string;
      target_accuracy: number;
    }>,
  ) =>
    request<Athlete>(`/api/athletes/${athleteId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  deleteAthlete: (athleteId: number) =>
    request<void>(`/api/athletes/${athleteId}`, { method: "DELETE" }),

  analyzeMovement: (payload: {
    athlete_id: number;
    sport: SportKey;
    side?: "auto" | "left" | "right";
    use_personal_reference?: boolean;
    frames: PoseFrame[];
  }) =>
    request<AnalysisReport>("/api/analyze", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listReports: (athleteId?: number, sport?: SportKey) => {
    const params = new URLSearchParams();
    if (athleteId) params.set("athlete_id", String(athleteId));
    if (sport) params.set("sport", sport);
    const qs = params.toString();
    return request<AnalysisReportSummary[]>(`/api/reports${qs ? `?${qs}` : ""}`);
  },

  getReport: (reportId: number) =>
    request<AnalysisReport>(`/api/reports/${reportId}`),

  deleteReport: (reportId: number) =>
    request<void>(`/api/reports/${reportId}`, { method: "DELETE" }),

  downloadReportFile: async (reportId: number, kind: "pdf" | "csv") => {
    const token = getStoredToken();
    const res = await fetch(`${API_BASE_URL}/api/reports/${reportId}/${kind}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      let msg = `İndirme hatası (HTTP ${res.status})`;
      try {
        const err = await res.json();
        if (err?.detail) msg = formatErrorDetail(err.detail);
      } catch {
        // yoksay
      }
      throw new ApiError(res.status, msg);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `MIZAN_Rapor_${reportId}.${kind}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
