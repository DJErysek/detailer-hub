// Decides which screen to show: login, completing the profile,
// choosing an own password, or the app itself.
import { useTranslation } from "react-i18next";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { useAuth, useCan } from "./auth";
import { AppLayout } from "./components/AppLayout";
import { ChangePasswordPage } from "./pages/ChangePasswordPage";
import { ClientPage } from "./pages/ClientPage";
import { ClientsPage } from "./pages/ClientsPage";
import { CompleteProfilePage } from "./pages/CompleteProfilePage";
import { HomePage } from "./pages/HomePage";
import { JobPage } from "./pages/JobPage";
import { JobsPage } from "./pages/JobsPage";
import { LoginPage } from "./pages/LoginPage";
import { NewJobPage } from "./pages/NewJobPage";
import { PublicStatusPage } from "./pages/PublicStatusPage";
import { RolesPage } from "./pages/RolesPage";
import { ServicesPage } from "./pages/ServicesPage";
import { TeamPage } from "./pages/TeamPage";

export function App() {
  const { t } = useTranslation();
  const { user, loading } = useAuth();
  const can = useCan();

  // The client's status link works without logging in.
  const shared = window.location.pathname.match(/^\/s\/([A-Za-z0-9_-]+)\/?$/);
  if (shared) return <PublicStatusPage token={shared[1]} />;

  if (loading) {
    return <p className="p-8 text-muted">{t("common.loading")}</p>;
  }
  if (!user) return <LoginPage />;
  if (user.mustCompleteProfile) return <CompleteProfilePage />;
  if (user.mustChangePassword) return <ChangePasswordPage />;

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<HomePage />} />
          {can("clients.view") && (
            <>
              <Route path="clients" element={<ClientsPage />} />
              <Route path="clients/:id" element={<ClientPage />} />
            </>
          )}
          {can("jobs.view") && <Route path="jobs" element={<JobsPage />} />}
          {can("jobs.view") && <Route path="jobs/:id" element={<JobPage />} />}
          {can("jobs.create") && can("clients.view") && <Route path="jobs/new" element={<NewJobPage />} />}
          {can("services.manage") && <Route path="services" element={<ServicesPage />} />}
          {user.isOwner && <Route path="team" element={<TeamPage />} />}
          {user.isOwner && <Route path="roles" element={<RolesPage />} />}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
