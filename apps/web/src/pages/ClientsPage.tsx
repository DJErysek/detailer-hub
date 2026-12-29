// List of clients with search (name, phone, email or plate).
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";
import { api, type Client } from "../api";
import { useCan } from "../auth";
import { ClientForm } from "../components/ClientForm";
import { vehicleLabel } from "../components/VehicleForm";

export function ClientsPage() {
  const { t } = useTranslation();
  const can = useCan();
  const navigate = useNavigate();
  const [clients, setClients] = useState<Client[] | null>(null);
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);

  // Search 250 ms after the user stops typing, not on every key press.
  useEffect(() => {
    const timer = setTimeout(() => {
      api<Client[]>(`/clients${query ? `?q=${encodeURIComponent(query)}` : ""}`).then(setClients);
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-semibold">{t("clients.title")}</h1>
        {can("clients.manage") && !adding && (
          <button className="btn" onClick={() => setAdding(true)}>
            + {t("clients.add")}
          </button>
        )}
      </div>

      {adding && (
        <section className="card">
          <h2 className="mb-4 font-semibold">{t("clients.add")}</h2>
          <ClientForm
            submitLabel={t("clients.create")}
            onCancel={() => setAdding(false)}
            onSubmit={async (data) => {
              const created = await api<Client>("/clients", { method: "POST", body: data });
              // Go straight to the new client to add their car.
              navigate(`/clients/${created.id}`);
            }}
          />
        </section>
      )}

      <input
        className="field"
        type="search"
        placeholder={t("clients.search")}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      {clients === null ? (
        <p className="text-muted">{t("common.loading")}</p>
      ) : clients.length === 0 ? (
        <p className="text-muted">{query ? t("clients.noResults") : t("clients.empty")}</p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
          {clients.map((c) => (
            <li key={c.id}>
              <Link to={`/clients/${c.id}`} className="flex flex-col gap-2 px-4 py-3 hover:bg-bg/40 sm:flex-row sm:items-center sm:gap-4">
                {/* On phones the cars go under the name, on wider screens to the right. */}
                <div className="w-full min-w-0 sm:flex-1">
                  <p className="truncate font-medium">{c.name}</p>
                  <p className="truncate text-sm text-muted">{[c.phone, c.email].filter(Boolean).join(" · ") || "—"}</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {c.vehicles.map((v) => (
                    <span key={v.id} className="rounded-full border border-border px-2.5 py-0.5 text-xs text-muted">
                      {vehicleLabel(v)}
                    </span>
                  ))}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
