// Form for adding or editing a client. Used on the list and on the client page.
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import type { Client } from "../api";

export type ClientInput = { name: string; phone: string; email: string; notes: string };

export function ClientForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: Partial<Client>;
  submitLabel: string;
  onSubmit: (data: ClientInput) => Promise<void>;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [form, setForm] = useState<ClientInput>({
    name: initial?.name ?? "",
    phone: initial?.phone ?? "",
    email: initial?.email ?? "",
    notes: initial?.notes ?? "",
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onSubmit(form);
    } catch {
      setError(t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  const set = (key: keyof ClientInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [key]: e.target.value });

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block">
        <span className="mb-1.5 block text-sm text-muted">{t("clients.name")}</span>
        <input className="field" required maxLength={120} value={form.name} onChange={set("name")} placeholder={t("clients.namePlaceholder")} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-sm text-muted">{t("clients.phone")}</span>
          <input className="field" type="tel" autoComplete="off" maxLength={40} value={form.phone} onChange={set("phone")} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm text-muted">{t("clients.email")}</span>
          <input className="field" type="email" autoComplete="off" maxLength={200} value={form.email} onChange={set("email")} />
        </label>
      </div>
      <label className="block">
        <span className="mb-1.5 block text-sm text-muted">{t("clients.notes")}</span>
        <textarea className="field min-h-20" maxLength={2000} value={form.notes} onChange={set("notes")} />
      </label>
      {error && <p className="text-sm text-red-400">{error}</p>}
      <div className="flex gap-2">
        <button className="btn" disabled={busy}>
          {submitLabel}
        </button>
        <button type="button" className="btn-ghost" onClick={onCancel}>
          {t("common.cancel")}
        </button>
      </div>
    </form>
  );
}
