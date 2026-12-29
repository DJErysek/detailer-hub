// Owner-only: create roles and choose what each role may do.
// Permissions belong to the role, so a change here applies to
// everyone who has that role.
import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { api, ApiError, type Role } from "../api";
import { useDialog } from "../components/Dialog";

type Draft = { id: string | null; name: string; permissions: string[] };
const NEW_ROLE: Draft = { id: null, name: "", permissions: [] };

export function RolesPage() {
  const { t } = useTranslation();
  const dialog = useDialog();
  const [roles, setRoles] = useState<Role[]>([]);
  const [allPermissions, setAllPermissions] = useState<string[]>([]);
  const [draft, setDraft] = useState<Draft>(NEW_ROLE);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    api<string[]>("/permissions").then(setAllPermissions);
    api<Role[]>("/roles").then((list) => {
      setRoles(list);
      if (list[0]) edit(list[0]);
    });
  }, []);

  function edit(role: Role) {
    setDraft({ id: role.id, name: role.name, permissions: role.permissions });
    setError(null);
    setNotice(null);
  }

  function toggle(permission: string) {
    const has = draft.permissions.includes(permission);
    setDraft({
      ...draft,
      permissions: has ? draft.permissions.filter((p) => p !== permission) : [...draft.permissions, permission],
    });
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const body = { name: draft.name, permissions: draft.permissions };
    try {
      if (draft.id) {
        const saved = await api<Role>(`/roles/${draft.id}`, { method: "PUT", body });
        setRoles(roles.map((r) => (r.id === saved.id ? { ...r, ...saved } : r)));
      } else {
        const created = await api<Role>("/roles", { method: "POST", body });
        setRoles([...roles, created]);
        setDraft({ id: created.id, name: created.name, permissions: created.permissions });
      }
      setNotice(t("roles.saved"));
    } catch (err) {
      setError(err instanceof ApiError && err.code === "name_taken" ? t("roles.nameTaken") : t("errors.generic"));
    }
  }

  async function remove(role: Role) {
    if (!(await dialog.confirm({ message: t("roles.confirmDelete", { name: role.name }), confirmLabel: t("common.delete") }))) return;
    try {
      await api(`/roles/${role.id}`, { method: "DELETE" });
      const rest = roles.filter((r) => r.id !== role.id);
      setRoles(rest);
      setDraft(rest[0] ? { id: rest[0].id, name: rest[0].name, permissions: rest[0].permissions } : NEW_ROLE);
      setNotice(null);
    } catch (err) {
      setError(err instanceof ApiError && err.code === "role_in_use" ? t("roles.inUse") : t("errors.generic"));
    }
  }

  const current = roles.find((r) => r.id === draft.id);

  return (
    <div className="grid gap-6 md:grid-cols-[260px_1fr]">
      <section className="min-w-0">
        <h1 className="mb-1 text-2xl font-semibold">{t("roles.title")}</h1>
        <p className="mb-4 text-sm text-muted">{t("roles.intro")}</p>
        <ul className="space-y-1">
          <li className="rounded-lg px-3 py-2 text-sm text-muted">
            {t("roles.owner")} · {t("roles.ownerInfo")}
          </li>
          {roles.map((r) => (
            <li key={r.id}>
              <button
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm ${
                  r.id === draft.id ? "bg-surface text-slate-100" : "text-muted hover:text-slate-100"
                }`}
                onClick={() => edit(r)}
              >
                <span className="truncate">{r.name}</span>
                <span className="text-xs">{t("roles.people", { count: r.userCount })}</span>
              </button>
            </li>
          ))}
        </ul>
        <button className="btn-ghost mt-3 w-full" onClick={() => setDraft(NEW_ROLE)}>
          + {t("roles.new")}
        </button>
      </section>

      <form onSubmit={save} className="card min-w-0 space-y-5">
        <label className="block">
          <span className="mb-1.5 block text-sm text-muted">{t("roles.name")}</span>
          <input className="field" required maxLength={40} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        </label>

        <fieldset>
          <legend className="mb-2 text-sm text-muted">{t("roles.permissions")}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {allPermissions.map((p) => (
              <label key={p} className="flex cursor-pointer items-start gap-3 rounded-lg border border-border px-3 py-2.5 hover:border-muted">
                <input type="checkbox" className="mt-0.5 size-4 accent-sky-400" checked={draft.permissions.includes(p)} onChange={() => toggle(p)} />
                <span className="text-sm">{t(`permissions.${p}`)}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {current && current.userCount > 0 && <p className="text-xs text-muted">{t("roles.affects", { count: current.userCount })}</p>}
        {notice && <p className="text-sm text-emerald-400">{notice}</p>}
        {error && <p className="text-sm text-red-400">{error}</p>}

        <div className="flex flex-wrap gap-2">
          <button className="btn">{draft.id ? t("common.save") : t("roles.create")}</button>
          {current && (
            <button type="button" className="btn-ghost hover:border-red-800 hover:text-red-400" onClick={() => remove(current)}>
              {t("roles.delete")}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
