// One client: contact buttons, details and their vehicles.
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router";
import { api, ApiError, type Client, type JobSummary, type Vehicle } from "../api";
import { BackLink } from "../components/BackLink";
import { useDialog } from "../components/Dialog";
import { useCan } from "../auth";
import { ClientForm } from "../components/ClientForm";
import { JobList } from "../components/JobList";
import { useLiveEvents } from "../live";
import { VehicleForm, vehicleLabel } from "../components/VehicleForm";

export function ClientPage() {
  const { id } = useParams();
  const { t } = useTranslation();
  const can = useCan();
  const navigate = useNavigate();
  const dialog = useDialog();
  const [client, setClient] = useState<Client | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [editing, setEditing] = useState(false);
  const [addingVehicle, setAddingVehicle] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<string | null>(null);
  const canManage = can("clients.manage");

  const [jobs, setJobs] = useState<JobSummary[] | null>(null);
  const canViewJobs = can("jobs.view");
  // A job of this client changed on another device → reload the list.
  useLiveEvents((e) => {
    if (canViewJobs && e.type !== "photos") api<JobSummary[]>(`/jobs?clientId=${id}`).then(setJobs);
  });

  useEffect(() => {
    api<Client>(`/clients/${id}`)
      .then(setClient)
      .catch(() => setNotFound(true));
    if (canViewJobs) api<JobSummary[]>(`/jobs?clientId=${id}`).then(setJobs);
  }, [id, canViewJobs]);

  if (notFound) return <p className="text-muted">{t("clients.notFound")}</p>;
  if (!client) return <p className="text-muted">{t("common.loading")}</p>;

  // A client or car with jobs cannot be deleted – the server says "has_jobs".
  const explain = (err: unknown) =>
    dialog.alert(err instanceof ApiError && err.code === "has_jobs" ? t("clients.hasJobs") : t("errors.generic"));

  async function deleteClient() {
    if (!(await dialog.confirm({ message: t("clients.confirmDelete", { name: client!.name }), confirmLabel: t("common.delete") }))) return;
    try {
      await api(`/clients/${client!.id}`, { method: "DELETE" });
      navigate("/clients");
    } catch (err) {
      explain(err);
    }
  }

  async function deleteVehicle(v: Vehicle) {
    if (!(await dialog.confirm({ message: t("vehicles.confirmDelete", { name: vehicleLabel(v) }), confirmLabel: t("common.delete") }))) return;
    try {
      await api(`/vehicles/${v.id}`, { method: "DELETE" });
      setClient({ ...client!, vehicles: client!.vehicles.filter((x) => x.id !== v.id) });
    } catch (err) {
      explain(err);
    }
  }

  // Phone numbers for links: keep only digits and a leading +.
  const tel = client.phone?.replace(/[^\d+]/g, "");

  return (
    <div className="space-y-6">
      <div>
        <BackLink to="/clients">{t("clients.back")}</BackLink>
      </div>

      <section className="card space-y-4">
        {editing ? (
          <ClientForm
            initial={client}
            submitLabel={t("common.save")}
            onCancel={() => setEditing(false)}
            onSubmit={async (data) => {
              const saved = await api<Client>(`/clients/${client.id}`, { method: "PUT", body: data });
              setClient({ ...client, ...saved });
              setEditing(false);
            }}
          />
        ) : (
          <>
            <div className="flex flex-wrap items-start gap-3">
              <div className="mr-auto min-w-0">
                <h1 className="break-words text-2xl font-semibold">{client.name}</h1>
                <p className="mt-1 text-sm text-muted">{[client.phone, client.email].filter(Boolean).join(" · ") || t("clients.noContact")}</p>
              </div>
              {canManage && (
                <div className="flex gap-2">
                  <button className="btn-ghost" onClick={() => setEditing(true)}>
                    {t("common.edit")}
                  </button>
                  <button className="btn-ghost hover:border-red-800 hover:text-red-400" onClick={deleteClient}>
                    {t("common.delete")}
                  </button>
                </div>
              )}
            </div>

            {/* Contact: on a phone these open the dialer, SMS app or mail app. */}
            {(tel || client.email) && (
              <div className="flex flex-wrap gap-2">
                {tel && (
                  <a className="btn" href={`tel:${tel}`}>
                    {t("clients.call")}
                  </a>
                )}
                {tel && (
                  <a className="btn-ghost" href={`sms:${tel}`}>
                    {t("clients.sms")}
                  </a>
                )}
                {client.email && (
                  <a className="btn-ghost" href={`mailto:${client.email}`}>
                    {t("clients.sendEmail")}
                  </a>
                )}
              </div>
            )}

            {client.notes && <p className="whitespace-pre-wrap rounded-lg bg-bg px-4 py-3 text-sm">{client.notes}</p>}
          </>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-center gap-3">
          <h2 className="mr-auto text-lg font-semibold">{t("vehicles.title")}</h2>
          {canManage && !addingVehicle && (
            <button className="btn-ghost" onClick={() => setAddingVehicle(true)}>
              + {t("vehicles.add")}
            </button>
          )}
        </div>

        {addingVehicle && (
          <div className="card">
            <VehicleForm
              submitLabel={t("vehicles.add")}
              onCancel={() => setAddingVehicle(false)}
              onSubmit={async (data) => {
                const created = await api<Vehicle>(`/clients/${client.id}/vehicles`, { method: "POST", body: data });
                setClient({ ...client, vehicles: [...client.vehicles, created] });
                setAddingVehicle(false);
              }}
            />
          </div>
        )}

        {client.vehicles.length === 0 && !addingVehicle && <p className="text-sm text-muted">{t("vehicles.empty")}</p>}

        <ul className="grid gap-3 sm:grid-cols-2">
          {client.vehicles.map((v) => (
            <li key={v.id} className="card">
              {editingVehicle === v.id ? (
                <VehicleForm
                  initial={v}
                  submitLabel={t("common.save")}
                  onCancel={() => setEditingVehicle(null)}
                  onSubmit={async (data) => {
                    const saved = await api<Vehicle>(`/vehicles/${v.id}`, { method: "PUT", body: data });
                    setClient({ ...client, vehicles: client.vehicles.map((x) => (x.id === v.id ? saved : x)) });
                    setEditingVehicle(null);
                  }}
                />
              ) : (
                <>
                  <p className="font-semibold">
                    {v.make} {v.model}
                  </p>
                  {v.plate && <p className="mt-1 inline-block rounded border border-border px-2 py-0.5 font-mono text-sm tracking-wider">{v.plate}</p>}
                  <p className="mt-2 text-sm text-muted">{[v.color, v.year].filter(Boolean).join(" · ")}</p>
                  {v.notes && <p className="mt-2 text-sm">{v.notes}</p>}
                  {(canManage || can("jobs.create")) && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {can("jobs.create") && (
                        <Link className="btn" to={`/jobs/new?client=${client.id}&vehicle=${v.id}`}>
                          + {t("jobs.new")}
                        </Link>
                      )}
                    </div>
                  )}
                  {canManage && (
                    <div className="mt-2 flex gap-2">
                      <button className="btn-ghost" onClick={() => setEditingVehicle(v.id)}>
                        {t("common.edit")}
                      </button>
                      <button className="btn-ghost hover:border-red-800 hover:text-red-400" onClick={() => deleteVehicle(v)}>
                        {t("common.delete")}
                      </button>
                    </div>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      </section>

      {can("jobs.view") && jobs && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">{t("jobs.title")}</h2>
          {jobs.length === 0 ? <p className="text-sm text-muted">{t("jobs.noneForClient")}</p> : <JobList jobs={jobs} showClient={false} />}
        </section>
      )}
    </div>
  );
}
