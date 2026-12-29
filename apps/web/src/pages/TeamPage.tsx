// Owner-only: create accounts, change their role, reset passwords,
// turn accounts on/off, delete them.
import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { api, ApiError, STARTER_PASSWORD, USERNAME_PATTERN, type Role, type User } from "../api";
import { useDialog } from "../components/Dialog";
import { fullName, useAuth } from "../auth";

// One <select> covers both cases: "owner" or the id of a role.
const OWNER = "owner";
const accessValue = (u: Pick<User, "isOwner" | "roleId">) => (u.isOwner ? OWNER : (u.roleId ?? ""));
const accessBody = (value: string) => (value === OWNER ? { isOwner: true, roleId: null } : { isOwner: false, roleId: value });

const EMPTY_FORM = { firstName: "", lastName: "", username: "", access: "" };

export function TeamPage() {
  const { t } = useTranslation();
  const dialog = useDialog();
  const { user: me } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);
  // Green message shown after creating an account or resetting a password.
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    api<User[]>("/users").then(setUsers);
    api<Role[]>("/roles").then((list) => {
      setRoles(list);
      // Pre-select the first role for new accounts.
      setForm((f) => ({ ...f, access: f.access || list[0]?.id || OWNER }));
    });
  }, []);

  const replaceUser = (updated: User) => setUsers((list) => list.map((x) => (x.id === updated.id ? updated : x)));
  const roleName = (u: User) => (u.isOwner ? t("roles.owner") : (roles.find((r) => r.id === u.roleId)?.name ?? "?"));

  async function addUser(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const { access, ...rest } = form;
    try {
      const created = await api<User>("/users", { method: "POST", body: { ...rest, ...accessBody(access) } });
      setUsers([...users, created]);
      setForm({ ...EMPTY_FORM, access });
      setNotice(t("team.created", { username: created.username, password: STARTER_PASSWORD }));
    } catch (err) {
      setError(err instanceof ApiError && err.code === "username_taken" ? t("team.usernameTaken") : t("errors.generic"));
    }
  }

  async function changeAccess(u: User, value: string) {
    replaceUser(await api<User>(`/users/${u.id}`, { method: "PATCH", body: accessBody(value) }));
  }

  async function toggleActive(u: User) {
    replaceUser(await api<User>(`/users/${u.id}`, { method: "PATCH", body: { active: !u.active } }));
  }

  async function resetPassword(u: User) {
    if (!(await dialog.confirm({ message: t("team.confirmReset", { name: fullName(u) }), confirmLabel: t("team.resetPassword"), danger: false }))) return;
    replaceUser(await api<User>(`/users/${u.id}/reset-password`, { method: "POST" }));
    setNotice(t("team.wasReset", { username: u.username, password: STARTER_PASSWORD }));
  }

  async function deleteUser(u: User) {
    if (!(await dialog.confirm({ message: t("team.confirmDelete", { name: fullName(u) }), confirmLabel: t("common.delete") }))) return;
    await api(`/users/${u.id}`, { method: "DELETE" });
    setUsers((list) => list.filter((x) => x.id !== u.id));
    setNotice(null);
  }

  function status(u: User) {
    if (!u.active) return t("team.inactive");
    if (u.mustChangePassword) return t("team.waitingForPassword");
    return roleName(u);
  }

  const accessOptions = (
    <>
      {roles.map((r) => (
        <option key={r.id} value={r.id}>
          {r.name}
        </option>
      ))}
      <option value={OWNER}>{t("roles.owner")}</option>
    </>
  );

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_320px]">
      {/* min-w-0 lets long names shorten with "…" instead of stretching the page */}
      <section className="min-w-0">
        <h1 className="mb-4 text-2xl font-semibold">{t("team.title")}</h1>
        {notice && (
          <p className="mb-4 rounded-lg border border-emerald-800 bg-emerald-950/50 px-4 py-3 text-sm text-emerald-300">{notice}</p>
        )}
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
          {users.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
              <div className="grid size-9 shrink-0 place-items-center rounded-full bg-bg text-sm font-semibold text-accent">
                {u.firstName.charAt(0).toUpperCase()}
                {u.lastName.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className={`truncate font-medium ${u.active ? "" : "text-muted line-through"}`}>{fullName(u)}</p>
                <p className={`truncate text-sm ${u.active && u.mustChangePassword ? "text-amber-400" : "text-muted"}`}>
                  @{u.username} · {status(u)}
                </p>
              </div>
              {u.id !== me?.id && (
                // The controls drop to their own row under the name.
                <div className="flex w-full flex-wrap gap-2 pl-12">
                  <select
                    className="btn-ghost bg-bg"
                    aria-label={t("team.role")}
                    value={accessValue(u)}
                    onChange={(e) => changeAccess(u, e.target.value)}
                  >
                    {accessOptions}
                  </select>
                  <button className="btn-ghost" onClick={() => resetPassword(u)}>
                    {t("team.resetPassword")}
                  </button>
                  <button className="btn-ghost" onClick={() => toggleActive(u)}>
                    {u.active ? t("team.deactivate") : t("team.activate")}
                  </button>
                  <button className="btn-ghost hover:border-red-800 hover:text-red-400" onClick={() => deleteUser(u)}>
                    {t("team.delete")}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>

      <form onSubmit={addUser} className="card h-fit space-y-4">
        <h2 className="font-semibold">{t("team.add")}</h2>
        <div className="grid grid-cols-2 gap-3">
          <input className="field min-w-0" placeholder={t("common.firstName")} required value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
          <input className="field min-w-0" placeholder={t("common.lastName")} required value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
        </div>
        <div>
          <input
            className="field"
            placeholder={t("common.username")}
            required
            pattern={USERNAME_PATTERN}
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            value={form.username}
            onChange={(e) => setForm({ ...form, username: e.target.value })}
          />
          <span className="mt-1 block text-xs text-muted">{t("common.usernameHint")}</span>
        </div>
        <div>
          <label className="block">
            <span className="mb-1.5 block text-sm text-muted">{t("team.role")}</span>
            <select className="field" required value={form.access} onChange={(e) => setForm({ ...form, access: e.target.value })}>
              {accessOptions}
            </select>
          </label>
          <Link to="/roles" className="mt-1 block text-xs text-accent hover:underline">
            {t("team.manageRoles")}
          </Link>
        </div>
        <p className="text-xs text-muted">{t("team.starterInfo", { password: STARTER_PASSWORD })}</p>
        {error && <p className="text-sm text-red-400">{error}</p>}
        <button className="btn w-full">{t("team.add")}</button>
      </form>
    </div>
  );
}
