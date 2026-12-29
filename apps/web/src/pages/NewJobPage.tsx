// New job in two steps: pick the client's car, then the services.
// Opened from a client's car (/jobs/new?client=…&vehicle=…) the first step is skipped.
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearchParams } from "react-router";
import { api, type Client, type Job } from "../api";
import { BackLink } from "../components/BackLink";
import { JobForm } from "../components/JobForm";
import { vehicleLabel } from "../components/VehicleForm";

export function NewJobPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const clientId = params.get("client");
  const vehicleId = params.get("vehicle");
  const [client, setClient] = useState<Client | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Client[]>([]);

  useEffect(() => {
    if (clientId) api<Client>(`/clients/${clientId}`).then(setClient);
    else setClient(null);
  }, [clientId]);

  useEffect(() => {
    if (clientId) return;
    const timer = setTimeout(() => api<Client[]>(`/clients${query ? `?q=${encodeURIComponent(query)}` : ""}`).then(setResults), 250);
    return () => clearTimeout(timer);
  }, [query, clientId]);

  const vehicle = client?.vehicles.find((v) => v.id === vehicleId);

  return (
    <div className="space-y-5">
      <div>
        <BackLink to="/jobs">{t("jobs.back")}</BackLink>
      </div>
      <h1 className="text-2xl font-semibold">{t("jobs.new")}</h1>

      {/* Step 1: which car? */}
      {!clientId && (
        <section className="card space-y-3">
          <h2 className="font-semibold">{t("jobs.pickClient")}</h2>
          <input className="field" type="search" autoFocus placeholder={t("clients.search")} value={query} onChange={(e) => setQuery(e.target.value)} />
          <ul className="divide-y divide-border">
            {results.map((c) => (
              <li key={c.id} className="py-2">
                <p className="font-medium">{c.name}</p>
                {c.vehicles.length === 0 ? (
                  <p className="text-sm text-muted">
                    {t("vehicles.empty")}{" "}
                    <Link className="text-accent hover:underline" to={`/clients/${c.id}`}>
                      {t("vehicles.add")} →
                    </Link>
                  </p>
                ) : (
                  <div className="mt-1 flex flex-wrap gap-2">
                    {c.vehicles.map((v) => (
                      <button key={v.id} className="btn-ghost text-sm" onClick={() => setParams({ client: c.id, vehicle: v.id })}>
                        {vehicleLabel(v)}
                      </button>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
          <Link className="inline-block text-sm text-accent hover:underline" to="/clients">
            + {t("jobs.newClient")}
          </Link>
        </section>
      )}

      {/* Step 2: services, assignee, date */}
      {client && vehicle && (
        <>
          <div className="card flex flex-wrap items-center gap-3">
            <div className="mr-auto min-w-0">
              <p className="font-semibold">{vehicleLabel(vehicle)}</p>
              <p className="text-sm text-muted">{client.name}</p>
            </div>
            <button className="btn-ghost" onClick={() => setParams({})}>
              {t("jobs.changeVehicle")}
            </button>
          </div>
          <section className="card">
            <JobForm
              submitLabel={t("jobs.create")}
              onCancel={() => navigate(-1)}
              onSubmit={async (data) => {
                const job = await api<Job>("/jobs", { method: "POST", body: { ...data, vehicleId: vehicle.id } });
                navigate(`/jobs/${job.id}`, { replace: true });
              }}
            />
          </section>
        </>
      )}
    </div>
  );
}
