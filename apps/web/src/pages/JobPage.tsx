// One job: car and client, status, services with the total, who does it and when.
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router";
import { api, JOB_STATUSES, type Job, type JobEvent, type JobStatus } from "../api";
import { BackLink } from "../components/BackLink";
import { useDialog } from "../components/Dialog";
import { useCan } from "../auth";
import { JobForm } from "../components/JobForm";
import { JobIntake } from "../components/JobIntake";
import { StatusBadge } from "../components/JobList";
import { JobPhotos } from "../components/JobPhotos";
import { ShareLink } from "../components/ShareLink";
import { vehicleLabel } from "../components/VehicleForm";
import { useFormat } from "../format";
import { useLiveEvents } from "../live";
import type { Photo } from "../photos";

// The usual next step, offered as the big button.
const NEXT_STATUS: Partial<Record<JobStatus, JobStatus>> = { new: "in_progress", in_progress: "done", done: "picked_up" };

export function JobPage() {
  const { id } = useParams();
  const { t } = useTranslation();
  const can = useCan();
  const format = useFormat();
  const navigate = useNavigate();
  const dialog = useDialog();
  const [job, setJob] = useState<Job | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [editing, setEditing] = useState(false);

  const load = () =>
    api<Job>(`/jobs/${id}`)
      .then(setJob)
      .catch(() => setNotFound(true));

  useEffect(() => {
    load();
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Changed on another device → show the new version (deleted → "not found").
  useLiveEvents((e) => {
    if ((e.type === "job" && e.id === id) || e.type === "reconnected") load();
  });

  if (notFound) return <p className="text-muted">{t("jobs.notFound")}</p>;
  if (!job) return <p className="text-muted">{t("common.loading")}</p>;

  const canEdit = can("jobs.edit");
  const next = NEXT_STATUS[job.status];
  const saveStatus = async (status: JobStatus) => setJob(await api<Job>(`/jobs/${job.id}/status`, { method: "PATCH", body: { status } }));

  // Before "ready for pickup": every "before" photo should have its "after" photo.
  // If some are missing, ask – go back and take them, or mark it ready anyway.
  async function setStatus(status: JobStatus) {
    if (status === "done" && job!.status !== "done") {
      const photos = await api<Photo[]>(`/jobs/${job!.id}/photos`);
      const missing = photos.filter((b) => b.kind === "before" && !photos.some((a) => a.beforeId === b.id)).length;
      if (missing > 0) {
        const anyway = await dialog.confirm({
          message: t("jobs.missingAfter", { count: missing }),
          confirmLabel: t("jobs.markReadyAnyway"),
          cancelLabel: t("jobs.goTakePhotos"),
          danger: false,
        });
        if (!anyway) {
          document.getElementById("photos")?.scrollIntoView({ behavior: "smooth" });
          return;
        }
      }
    }
    await saveStatus(status);
  }

  // Wrong car, client didn't come… Only open jobs can be cancelled.
  const canCancel = canEdit && (job.status === "new" || job.status === "in_progress" || job.status === "done");
  async function cancel() {
    if (!(await dialog.confirm({ message: t("jobs.confirmCancel", { number: job!.number }), confirmLabel: t("jobs.cancel") }))) return;
    await saveStatus("cancelled");
  }

  async function remove() {
    if (!(await dialog.confirm({ message: t("jobs.confirmDelete", { number: job!.number }), confirmLabel: t("common.delete") }))) return;
    await api(`/jobs/${job!.id}`, { method: "DELETE" });
    navigate("/jobs", { replace: true });
  }

  const tel = job.client.phone?.replace(/[^\d+]/g, "");

  // Ready for pickup → a ready-made text message for the client.
  // The link only opens the phone's own SMS app with the text filled in:
  // the message goes from the studio's phone, nothing is sent by the server.
  let readySmsLink: string | null = null;
  if (tel && job.status === "done") {
    const { make, model, plate } = job.vehicle;
    const car = plate ? `${make} ${model} (${plate})` : `${make} ${model}`;
    const text = t("jobs.readySms", { car, total: format.money(job.total) });
    // iPhones expect "sms:123&body=…", everyone else "sms:123?body=…".
    const separator = /iPhone|iPad|iPod/.test(navigator.userAgent) ? "&" : "?";
    readySmsLink = `sms:${tel}${separator}body=${encodeURIComponent(text)}`;
  }

  return (
    <div className="space-y-5">
      <div>
        <BackLink to="/jobs">{t("jobs.back")}</BackLink>
      </div>

      <section className="card space-y-4">
        {/* Title and status on the left (they may wrap on a phone),
            the cancel button always in the top right corner. */}
        <div className="flex items-start gap-3">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="text-2xl font-semibold">
              {t("jobs.job")} #{job.number}
            </h1>
            <StatusBadge status={job.status} />
          </div>
          {canCancel && (
            <button className="btn-ghost shrink-0 hover:border-red-800 hover:text-red-400" onClick={cancel}>
              {t("jobs.cancel")}
            </button>
          )}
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

        {readySmsLink && (
          <div className="space-y-1.5 rounded-xl border border-emerald-800/60 bg-emerald-950/40 p-3">
            <a className="btn w-full gap-2 bg-emerald-500 sm:w-auto" href={readySmsLink}>
              <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="size-5">
                <path
                  fillRule="evenodd"
                  d="M10 2c-4.42 0-8 2.91-8 6.5 0 1.86.97 3.54 2.52 4.72-.1 1.1-.5 2.13-1.2 2.97a.5.5 0 0 0 .44.81c1.73-.13 3.18-.74 4.24-1.55.64.13 1.31.2 2 .2 4.42 0 8-2.91 8-6.5S14.42 2 10 2Z"
                  clipRule="evenodd"
                />
              </svg>
              {t("jobs.notifySms")}
            </a>
            <p className="text-xs text-muted">{t("jobs.notifySmsHint")}</p>
          </div>
        )}

        {canEdit && (
          // Phone: the button and the status picker one under the other, both full width.
          // Wider screens: side by side, the picker on the right.
          <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center">
            {next && (
              <button className="btn w-full sm:w-auto" onClick={() => setStatus(next)}>
                {t(`jobs.moveTo.${next}`)}
              </button>
            )}
            <label className="flex items-center gap-2 text-sm text-muted sm:ml-auto">
              {t("jobs.statusLabel")}
              <select className="field flex-1 py-1.5 sm:w-auto sm:flex-none" value={job.status} onChange={(e) => setStatus(e.target.value as JobStatus)}>
                {JOB_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {t(`jobs.status.${s}`)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        <ShareLink job={job} canEdit={canEdit} onChange={load} />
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

      <JobIntake jobId={job.id} canEdit={canEdit} />

      <JobPhotos jobId={job.id} canUpload={can("photos.upload")} />

      {/* Only with the jobs.history permission – without it the server sends null. */}
      {job.history && <JobHistory history={job.history} />}
    </div>
  );
}

// Who created the job and who changed its status – newest on top.
function JobHistory({ history }: { history: JobEvent[] }) {
  const { t } = useTranslation();
  const format = useFormat();
  const newest = history.at(-1);
  return (
    <section className="card space-y-4">
      <h2 className="text-lg font-semibold">{t("jobs.history.title")}</h2>
      <ol className="relative space-y-4 border-l border-border pl-5">
        {[...history].reverse().map((event) => (
          <li key={event.id} className="relative">
            {/* A dot on the line; the newest one is highlighted. */}
            <span
              className={`absolute top-1.5 -left-[25px] size-2.5 rounded-full ring-4 ring-surface ${event === newest ? "bg-accent" : "bg-slate-600"}`}
            />
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {event.type === "created" ? (
                <span className="font-medium">{t("jobs.history.created")}</span>
              ) : (
                <>
                  <span className="font-medium">{t("jobs.history.statusChanged")}</span>
                  <StatusBadge status={event.status!} />
                </>
              )}
            </div>
            <p className="mt-0.5 text-xs text-muted">
              {event.user ? `${event.user.firstName} ${event.user.lastName}` : t("jobs.history.unknownUser")} · {format.dateTime(event.createdAt)}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
