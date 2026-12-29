// Decides which screen to show: login, completing the profile,
// choosing an own password, or the app itself.
import { useTranslation } from "react-i18next";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { useAuth } from "./auth";
import { AppLayout } from "./components/AppLayout";
import { ChangePasswordPage } from "./pages/ChangePasswordPage";
import { ClientPage } from "./pages/ClientPage";
import { ClientsPage } from "./pages/ClientsPage";
import { CompleteProfilePage } from "./pages/CompleteProfilePage";
import { HomePage } from "./pages/HomePage";
import { LoginPage } from "./pages/LoginPage";
import { RolesPage } from "./pages/RolesPage";
import { TeamPage } from "./pages/TeamPage";

export function App() {
  const { t } = useTranslation();
  const { user, loading } = useAuth();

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
          {user.permissions.includes("clients.view") && (
            <>
              <Route path="clients" element={<ClientsPage />} />
              <Route path="clients/:id" element={<ClientPage />} />
            </>
          )}
          {user.isOwner && <Route path="team" element={<TeamPage />} />}
          {user.isOwner && <Route path="roles" element={<RolesPage />} />}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
