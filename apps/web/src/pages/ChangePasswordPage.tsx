// Shown after logging in with the starter password (new account or
// after the owner reset it). The user must choose their own password.
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { api, STARTER_PASSWORD, type SessionUser } from "../api";
import { useAuth } from "../auth";
import { AuthLayout } from "../components/AuthLayout";

export function ChangePasswordPage() {
  const { t } = useTranslation();
  const { user, setUser, logout } = useAuth();
  const [password, setPassword] = useState("");
  const [passwordRepeat, setPasswordRepeat] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    // Checked here for a quick message; the server checks again.
    if (password !== passwordRepeat) return setError(t("profile.passwordsDiffer"));
    if (password === STARTER_PASSWORD) return setError(t("profile.starterPassword"));

    setBusy(true);
    try {
      setUser(await api<SessionUser>("/auth/change-password", { method: "POST", body: { password, passwordRepeat } }));
    } catch {
      setError(t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout title={t("password.title")} intro={t("password.intro", { name: user?.firstName })}>
      <form onSubmit={onSubmit} className="space-y-4">
        {/* Hidden login field helps password managers save the right account. */}
        <input type="text" autoComplete="username" value={user?.username ?? ""} readOnly hidden />
        <label className="block">
          <span className="mb-1.5 block text-sm text-muted">{t("profile.newPassword")}</span>
          <input
            className="field"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <span className="mt-1 block text-xs text-muted">{t("common.passwordHint")}</span>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm text-muted">{t("profile.repeatPassword")}</span>
          <input
            className="field"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={passwordRepeat}
            onChange={(e) => setPasswordRepeat(e.target.value)}
          />
        </label>
        {error && <p className="text-sm text-red-400">{error}</p>}
        <button className="btn w-full" disabled={busy}>
          {t("password.submit")}
        </button>
        <button type="button" className="w-full text-sm text-muted hover:text-slate-100" onClick={logout}>
          {t("common.logout")}
        </button>
      </form>
    </AuthLayout>
  );
}
