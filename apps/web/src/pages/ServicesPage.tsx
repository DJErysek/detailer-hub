// Price list: services the studio offers, with their prices.
import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { api, ApiError, type Service } from "../api";
import { useDialog } from "../components/Dialog";
import { moneyInput, parseMoney, useFormat } from "../format";

function ServiceForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: Service;
  submitLabel: string;
  onSubmit: (data: { name: string; price: number }) => Promise<void>;
  onCancel?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [name, setName] = useState(initial?.name ?? "");
  const [price, setPrice] = useState(initial ? moneyInput(initial.price, i18n.language) : "");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const cents = parseMoney(price);
    if (cents === null) return setError(t("services.badPrice"));
    setError(null);
    try {
      await onSubmit({ name, price: cents });
      if (!initial) {
        setName("");
        setPrice("");
      }
    } catch (err) {
      setError(err instanceof ApiError && err.code === "name_taken" ? t("services.nameTaken") : t("errors.generic"));
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-start gap-2">
      <input
        className="field min-w-0 flex-[3_1_12rem]"
        required
        maxLength={120}
        placeholder={t("services.name")}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <input
        className="field min-w-0 flex-[1_1_6rem]"
        required
        inputMode="decimal"
        placeholder={t("services.price")}
        value={price}
        onChange={(e) => setPrice(e.target.value)}
      />
      <div className="flex gap-2">
        <button className="btn">{submitLabel}</button>
        {onCancel && (
          <button type="button" className="btn-ghost" onClick={onCancel}>
            {t("common.cancel")}
          </button>
        )}
      </div>
      {error && <p className="w-full text-sm text-red-400">{error}</p>}
    </form>
  );
}

export function ServicesPage() {
  const { t } = useTranslation();
  const dialog = useDialog();
  const format = useFormat();
  const [services, setServices] = useState<Service[] | null>(null);
  const [editing, setEditing] = useState<string | null>(null);

  const load = () => api<Service[]>("/services").then(setServices);
  useEffect(() => {
    load();
  }, []);

  async function remove(s: Service) {
    if (!(await dialog.confirm({ message: t("services.confirmDelete", { name: s.name }), confirmLabel: t("common.delete") }))) return;
    await api(`/services/${s.id}`, { method: "DELETE" });
    load();
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">{t("services.title")}</h1>
        <p className="mt-1 text-sm text-muted">{t("services.intro")}</p>
      </div>

      <section className="card">
        <h2 className="mb-3 font-semibold">{t("services.add")}</h2>
        <ServiceForm
          submitLabel={t("services.add")}
          onSubmit={async (data) => {
            await api("/services", { method: "POST", body: data });
            await load();
          }}
        />
      </section>

      {services === null ? (
        <p className="text-muted">{t("common.loading")}</p>
      ) : services.length === 0 ? (
        <p className="text-muted">{t("services.empty")}</p>
      ) : (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-surface">
          {services.map((s) => (
            <li key={s.id} className="px-4 py-3">
              {editing === s.id ? (
                <ServiceForm
                  initial={s}
                  submitLabel={t("common.save")}
                  onCancel={() => setEditing(null)}
                  onSubmit={async (data) => {
                    await api(`/services/${s.id}`, { method: "PUT", body: data });
                    setEditing(null);
                    await load();
                  }}
                />
              ) : (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <p className="min-w-0 flex-1 break-words font-medium">{s.name}</p>
                  <p className="shrink-0 tabular-nums">{format.money(s.price)}</p>
                  <div className="flex shrink-0 gap-2">
                    <button className="btn-ghost" onClick={() => setEditing(s.id)}>
                      {t("common.edit")}
                    </button>
                    <button className="btn-ghost hover:border-red-800 hover:text-red-400" onClick={() => remove(s)}>
                      {t("common.delete")}
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
