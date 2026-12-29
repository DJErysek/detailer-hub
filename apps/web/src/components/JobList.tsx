// Status badge and a list of jobs – used on the jobs page and on a client's page.
import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import type { JobStatus, JobSummary } from "../api";
import { useFormat } from "../format";
import { vehicleLabel } from "./VehicleForm";

const STATUS_COLORS: Record<JobStatus, string> = {
  new: "border-sky-800 bg-sky-950 text-sky-300",
  in_progress: "border-amber-800 bg-amber-950 text-amber-300",
  done: "border-emerald-800 bg-emerald-950 text-emerald-300",
  picked_up: "border-border bg-bg text-muted",
  cancelled: "border-red-900 bg-red-950 text-red-300",
};

export function StatusBadge({ status }: { status: JobStatus }) {
  const { t } = useTranslation();
  return (
    <span className={`inline-block shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_COLORS[status]}`}>
      {t(`jobs.status.${status}`)}
    </span>
  );
}

export function JobList({ jobs, showClient = true }: { jobs: JobSummary[]; showClient?: boolean }) {
  const { t } = useTranslation();
  const format = useFormat();
  return (
    // vt-list / vt-item + --vt-name: used by the search animation (index.css, "View transitions").
    <ul className="vt-list divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
      {jobs.map((job) => (
        <li key={job.id} className="vt-item" style={{ "--vt-name": `job-${job.id}` } as CSSProperties}>
          <Link to={`/jobs/${job.id}`} className="block px-4 py-3 hover:bg-bg/40">
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted">#{job.number}</span>
              <StatusBadge status={job.status} />
              <span className="ml-auto shrink-0 font-medium tabular-nums">{format.money(job.total)}</span>
            </div>
            <p className="mt-1 truncate font-medium">
              {vehicleLabel(job.vehicle)}
              {showClient && <span className="font-normal text-muted"> · {job.client.name}</span>}
            </p>
            <p className="truncate text-sm text-muted">
              {[
                job.scheduledAt ? format.dateTime(job.scheduledAt) : format.date(job.createdAt),
                job.assignee ? `${job.assignee.firstName} ${job.assignee.lastName}` : t("jobs.unassigned"),
              ].join(" · ")}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
