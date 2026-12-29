// Shown after the first login with the default "admin" account.
// The owner must set their own name, login and password before going on.
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { api, ApiError, STARTER_PASSWORD, USERNAME_PATTERN, type SessionUser } from "../api";
import { useAuth } from "../auth";
import { AuthLayout } from "../components/AuthLayout";

export function CompleteProfilePage() {
  const { t } = useTranslation();
  const { setUser, logout } = useAuth();
  const [form, setForm] = useState({ firstName: "", lastName: "", username: "", password: "", passwordRepeat: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    // Checked here for a quick message; the server checks again.
    if (form.password !== form.passwordRepeat) return setError(t("profile.passwordsDiffer"));
    if (form.password === STARTER_PASSWORD) return setError(t("profile.starterPassword"));

    setBusy(true);
    try {
      setUser(await api<SessionUser>("/auth/complete-profile", { method: "POST", body: form }));
    } catch (err) {
      setError(err instanceof ApiError && err.code === "username_taken" ? t("team.usernameTaken") : t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  const field = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value }),
  });

  return (
    <AuthLayout title={t("profile.title")} intro={t("profile.intro")}>
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <label className="block min-w-0">
            <span className="mb-1.5 block text-sm text-muted">{t("common.firstName")}</span>
            <input className="field" required autoComplete="given-name" {...field("firstName")} />
          </label>
          <label className="block min-w-0">
            <span className="mb-1.5 block text-sm text-muted">{t("common.lastName")}</span>
            <input className="field" required autoComplete="family-name" {...field("lastName")} />
          </label>
        </div>
        <label className="block">
          <span className="mb-1.5 block text-sm text-muted">{t("common.username")}</span>
          <input
            className="field"
            required
            pattern={USERNAME_PATTERN}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            {...field("username")}
          />
          <span className="mt-1 block text-xs text-muted">{t("common.usernameHint")}</span>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm text-muted">{t("profile.newPassword")}</span>
          <input className="field" type="password" required minLength={8} autoComplete="new-password" {...field("password")} />
          <span className="mt-1 block text-xs text-muted">{t("common.passwordHint")}</span>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm text-muted">{t("profile.repeatPassword")}</span>
          <input className="field" type="password" required minLength={8} autoComplete="new-password" {...field("passwordRepeat")} />
        </label>
        {error && <p className="text-sm text-red-400">{error}</p>}
        <button className="btn w-full" disabled={busy}>
          {t("profile.submit")}
        </button>
        <button type="button" className="w-full text-sm text-muted hover:text-slate-100" onClick={logout}>
          {t("common.logout")}
        </button>
      </form>
    </AuthLayout>
  );
}
