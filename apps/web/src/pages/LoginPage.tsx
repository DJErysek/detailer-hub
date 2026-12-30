import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { api, ApiError, type SessionUser } from "../api";
import { useAuth } from "../auth";
import { AuthLayout } from "../components/AuthLayout";
import { useAppConfig } from "../config";

type DemoRole = "owner" | "lead" | "employee";

export function LoginPage() {
  const { t } = useTranslation();
  const { setUser } = useAuth();
  const config = useAppConfig();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function showError(err: unknown) {
    if (err instanceof ApiError && err.status === 401) setError(t("login.invalid"));
    else if (err instanceof ApiError && err.status === 429) setError(t("login.tooMany"));
    else setError(t("errors.generic"));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setUser(await api<SessionUser>("/auth/login", { method: "POST", body: { username, password } }));
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
    }
  }

  // Public demo: log in with one click, no password.
  async function enterDemo(as: DemoRole) {
    setBusy(true);
    setError(null);
    try {
      await api("/auth/demo", { method: "POST", body: { as } });
      setUser(await api<SessionUser>("/auth/me"));
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
    }
  }

  if (config?.demo) {
    return (
      <AuthLayout title={t("demo.title")} intro={t("demo.intro")}>
        <div className="space-y-3">
          {(["owner", "lead", "employee"] as const).map((role, i) => (
            <button key={role} className={`${i === 0 ? "btn" : "btn-ghost"} w-full flex-col !items-start text-left`} disabled={busy} onClick={() => enterDemo(role)}>
              <span className="font-semibold">{t(`demo.as.${role}`)}</span>
              <span className={`text-xs font-normal ${i === 0 ? "opacity-80" : "text-muted"}`}>{t(`demo.hint.${role}`)}</span>
            </button>
          ))}
          {error && <p className="text-sm text-red-400">{error}</p>}
          <p className="pt-1 text-xs text-muted">{t("demo.banner")}</p>
        </div>
      </AuthLayout>
    );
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
