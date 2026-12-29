// Form for a job's services, assignee, date and notes (new job and editing).
import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { api, type Job, type Person, type Service } from "../api";
import { fromLocalInput, moneyInput, parseMoney, toLocalInput, useFormat } from "../format";

export type JobInput = {
  items: { serviceId: string | null; name: string; price: number }[];
  assignedTo: string | null;
  scheduledAt: string | null;
  notes: string | null;
};

// While typing, prices are kept as text ("149,99"); they become grosze on save.
type ItemDraft = { key: number; serviceId: string | null; name: string; price: string };
let nextKey = 0;

export function JobForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: Job;
  submitLabel: string;
  onSubmit: (data: JobInput) => Promise<void>;
  onCancel: () => void;
}) {
  const { t, i18n } = useTranslation();
  const format = useFormat();
  const [services, setServices] = useState<Service[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [items, setItems] = useState<ItemDraft[]>(
    () =>
      initial?.items.map((i) => ({ key: nextKey++, serviceId: i.serviceId, name: i.name, price: moneyInput(i.price, i18n.language) })) ?? [],
  );
  const [assignedTo, setAssignedTo] = useState(initial?.assignee?.id ?? "");
  const [scheduledAt, setScheduledAt] = useState(toLocalInput(initial?.scheduledAt ?? null));
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Service[]>("/services").then(setServices);
    api<Person[]>("/jobs/assignees").then(setPeople);
  }, []);

  const addItem = (s?: Service) => {
    setError(null);
    setItems([...items, { key: nextKey++, serviceId: s?.id ?? null, name: s?.name ?? "", price: s ? moneyInput(s.price, i18n.language) : "" }]);
  };
  const updateItem = (key: number, change: Partial<ItemDraft>) => setItems(items.map((i) => (i.key === key ? { ...i, ...change } : i)));
  const removeItem = (key: number) => setItems(items.filter((i) => i.key !== key));

  const prices = items.map((i) => parseMoney(i.price));
  const total = prices.reduce<number>((sum, p) => sum + (p ?? 0), 0);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (items.length === 0) return setError(t("jobs.noItems"));
    if (prices.some((p) => p === null)) return setError(t("services.badPrice"));
    setBusy(true);
    setError(null);
    try {
      await onSubmit({
        items: items.map((i, idx) => ({ serviceId: i.serviceId, name: i.name, price: prices[idx]! })),
        assignedTo: assignedTo || null,
        scheduledAt: fromLocalInput(scheduledAt),
        notes: notes || null,
      });
    } catch {
      setError(t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div>
        <p className="mb-2 text-sm text-muted">{t("jobs.pickServices")}</p>
        {services.length === 0 ? (
          <p className="text-sm text-muted">{t("jobs.noServices")}</p>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {services.map((s) => (
              <button
                type="button"
                key={s.id}
                className="rounded-lg border border-border px-3 py-2 text-left text-sm leading-tight hover:border-accent"
                onClick={() => addItem(s)}
              >
                <span className="block">+ {s.name}</span>
                <span className="mt-0.5 block text-xs text-muted">{format.money(s.price)}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-2">
        {items.map((item, idx) => (
          <div key={item.key} className="flex items-center gap-2">
            <input
              className="field min-w-0 flex-[3_1_0]"
              required
              maxLength={120}
              placeholder={t("services.name")}
              value={item.name}
              onChange={(e) => updateItem(item.key, { name: e.target.value })}
            />
            <input
              className={`field min-w-0 flex-[1_1_0] text-right ${prices[idx] === null && item.price ? "border-red-700" : ""}`}
              required
              inputMode="decimal"
              placeholder={t("services.price")}
              value={item.price}
              onChange={(e) => updateItem(item.key, { price: e.target.value })}
            />
            <button type="button" className="btn-ghost shrink-0 px-3" aria-label={t("common.delete")} onClick={() => removeItem(item.key)}>
              ×
            </button>
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="text-sm text-accent hover:underline" onClick={() => addItem()}>
            + {t("jobs.customItem")}
          </button>
          <p className="ml-auto font-semibold tabular-nums">
            {t("jobs.total")}: {format.money(total)}
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-sm text-muted">{t("jobs.assignee")}</span>
          <select className="field" value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)}>
            <option value="">{t("jobs.unassigned")}</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.firstName} {p.lastName}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm text-muted">{t("jobs.scheduledAt")}</span>
          <input className="field" type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} />
        </label>
      </div>

      <label className="block">
        <span className="mb-1.5 block text-sm text-muted">{t("jobs.notes")}</span>
        <textarea className="field min-h-20" maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />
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
