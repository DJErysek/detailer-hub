import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { api, ApiError, type SessionUser } from "../api";
import { useAuth } from "../auth";
import { AuthLayout } from "../components/AuthLayout";

export function LoginPage() {
  const { t } = useTranslation();
  const { setUser } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setUser(await api<SessionUser>("/auth/login", { method: "POST", body: { username, password } }));
    } catch (err) {
      setError(err instanceof ApiError && err.status === 401 ? t("login.invalid") : t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout title={t("login.title")}>
      <form onSubmit={onSubmit} className="space-y-4">
        <label className="block">
          <span className="mb-1.5 block text-sm text-muted">{t("common.username")}</span>
          <input
            className="field"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm text-muted">{t("common.password")}</span>
          <input className="field" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && <p className="text-sm text-red-400">{error}</p>}
        <button className="btn w-full" disabled={busy}>
          {t("login.submit")}
        </button>
      </form>
    </AuthLayout>
  );
}
