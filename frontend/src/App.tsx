import type { ReactElement } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Navbar } from "./components/Navbar";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ThemeProvider } from "./context/ThemeContext";
import { AnalysisPage } from "./pages/AnalysisPage";
import { AuthPage } from "./pages/AuthPage";
import { LandingPage } from "./pages/LandingPage";
import { OnboardingPage } from "./pages/OnboardingPage";
import { ReportsPage } from "./pages/ReportsPage";
import { SettingsPage } from "./pages/SettingsPage";

function ProtectedRoute({
  children,
  allowOnboarding = false,
}: {
  children: ReactElement;
  allowOnboarding?: boolean;
}) {
  const { user, loading, needsOnboarding } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <div className="p-12 text-center text-sm" style={{ color: "var(--ink-3)" }}>
        Oturum kontrol ediliyor...
      </div>
    );
  }
  if (!user) {
    return <Navigate to={`/auth${location.search}`} replace />;
  }
  if (needsOnboarding && !allowOnboarding) {
    return <Navigate to={`/onboarding${location.search}`} replace />;
  }
  return children;
}

function AuthRouteGuard() {
  const { user } = useAuth();
  const location = useLocation();
  if (user) {
    return <Navigate to={`/analysis${location.search}`} replace />;
  }
  return <AuthPage />;
}

function AppRoutes() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/auth" element={<AuthRouteGuard />} />
          <Route
            path="/onboarding"
            element={
              <ProtectedRoute allowOnboarding>
                <OnboardingPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/analysis"
            element={
              <ProtectedRoute>
                <AnalysisPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports"
            element={
              <ProtectedRoute>
                <ReportsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/settings"
            element={
              <ProtectedRoute>
                <SettingsPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <footer className="border-t py-5 text-xs" style={{ borderColor: "var(--border)", color: "var(--ink-3)" }}>
        <div className="mx-auto flex max-w-[1260px] flex-wrap justify-between gap-2 px-5">
          <div>
            <strong style={{ color: "var(--ink)" }}>MİZAN</strong> — Yapay Zekâ Tabanlı Spor Biyomekaniği Platformu
          </div>
          <div>MediaPipe Pose Landmarker · Three.js · Recharts · FastAPI</div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
