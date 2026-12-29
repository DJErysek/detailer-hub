// One job: car and client, status, services with the total, who does it and when.
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router";
import { api, JOB_STATUSES, type Job, type JobStatus } from "../api";
import { BackLink } from "../components/BackLink";
import { useCan } from "../auth";
import { JobForm } from "../components/JobForm";
import { StatusBadge } from "../components/JobList";
import { JobPhotos } from "../components/JobPhotos";
import { vehicleLabel } from "../components/VehicleForm";
import { useFormat } from "../format";

// The usual next step, offered as the big button.
const NEXT_STATUS: Partial<Record<JobStatus, JobStatus>> = { new: "in_progress", in_progress: "done", done: "picked_up" };

export function JobPage() {
  const { id } = useParams();
  const { t } = useTranslation();
  const can = useCan();
  const format = useFormat();
  const navigate = useNavigate();
  const [job, setJob] = useState<Job | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    api<Job>(`/jobs/${id}`)
      .then(setJob)
      .catch(() => setNotFound(true));
  }, [id]);

  if (notFound) return <p className="text-muted">{t("jobs.notFound")}</p>;
  if (!job) return <p className="text-muted">{t("common.loading")}</p>;

  const canEdit = can("jobs.edit");
  const next = NEXT_STATUS[job.status];
  const setStatus = async (status: JobStatus) => setJob(await api<Job>(`/jobs/${job.id}/status`, { method: "PATCH", body: { status } }));

  async function remove() {
    if (!window.confirm(t("jobs.confirmDelete", { number: job!.number }))) return;
    await api(`/jobs/${job!.id}`, { method: "DELETE" });
    navigate("/jobs", { replace: true });
  }

  const tel = job.client.phone?.replace(/[^\d+]/g, "");

  return (
    <div className="space-y-5">
      <div>
        <BackLink to="/jobs">{t("jobs.back")}</BackLink>
      </div>

      <section className="card space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">
            {t("jobs.job")} #{job.number}
          </h1>
          <StatusBadge status={job.status} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="mr-auto min-w-0">
            <p className="font-medium">{vehicleLabel(job.vehicle)}</p>
            <p className="text-sm text-muted">
              {can("clients.view") ? (
                <Link className="hover:text-slate-100 hover:underline" to={`/clients/${job.client.id}`}>
                  {job.client.name}
                </Link>
              ) : (
                job.client.name
              )}
              {job.client.phone && ` · ${job.client.phone}`}
            </p>
          </div>
          {tel && (
            <a className="btn-ghost" href={`tel:${tel}`}>
              {t("clients.call")}
            </a>
          )}
        </div>

        {canEdit && (
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
            {next && (
              <button className="btn" onClick={() => setStatus(next)}>
                {t(`jobs.moveTo.${next}`)}
              </button>
            )}
            <label className="ml-auto flex items-center gap-2 text-sm text-muted">
              {t("jobs.statusLabel")}
              <select className="field w-auto py-1.5" value={job.status} onChange={(e) => setStatus(e.target.value as JobStatus)}>
                {JOB_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {t(`jobs.status.${s}`)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </section>

      <section className="card">
        {editing ? (
          <JobForm
            initial={job}
            submitLabel={t("common.save")}
            onCancel={() => setEditing(false)}
            onSubmit={async (data) => {
              setJob(await api<Job>(`/jobs/${job.id}`, { method: "PUT", body: data }));
              setEditing(false);
            }}
          />
        ) : (
          <div className="space-y-4">
            <ul className="divide-y divide-border">
              {job.items.map((item) => (
                <li key={item.id} className="flex gap-4 py-2">
                  <span className="min-w-0 flex-1 break-words">{item.name}</span>
                  <span className="shrink-0 tabular-nums">{format.money(item.price)}</span>
                </li>
              ))}
              <li className="flex gap-4 pt-3 font-semibold">
                <span className="flex-1">{t("jobs.total")}</span>
                <span className="tabular-nums">{format.money(job.total)}</span>
              </li>
            </ul>

            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted">{t("jobs.assignee")}</dt>
                <dd>{job.assignee ? `${job.assignee.firstName} ${job.assignee.lastName}` : t("jobs.unassigned")}</dd>
              </div>
              <div>
                <dt className="text-muted">{t("jobs.scheduledAt")}</dt>
                <dd>{job.scheduledAt ? format.dateTime(job.scheduledAt) : "—"}</dd>
              </div>
            </dl>

            {job.notes && <p className="whitespace-pre-wrap rounded-lg bg-bg px-4 py-3 text-sm">{job.notes}</p>}

            {(canEdit || can("jobs.delete")) && (
              <div className="flex gap-2">
                {canEdit && (
                  <button className="btn-ghost" onClick={() => setEditing(true)}>
                    {t("common.edit")}
                  </button>
                )}
                {can("jobs.delete") && (
                  <button className="btn-ghost hover:border-red-800 hover:text-red-400" onClick={remove}>
                    {t("common.delete")}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      <JobPhotos jobId={job.id} canUpload={can("photos.upload")} />
    </div>
  );
}
