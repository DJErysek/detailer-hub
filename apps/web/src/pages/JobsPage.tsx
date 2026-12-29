// All jobs, filtered by status, with search.
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { api, JOB_STATUSES, type JobSummary } from "../api";
import { useCan } from "../auth";
import { JobList } from "../components/JobList";
import { useLiveEvents } from "../live";

const FILTERS = ["open", ...JOB_STATUSES, "all"] as const;
type Filter = (typeof FILTERS)[number];

export function JobsPage() {
  const { t } = useTranslation();
  const can = useCan();
  // Remember the chosen filter while the app is open.
  const [filter, setFilter] = useState<Filter>(() => (sessionStorage.getItem("jobsFilter") as Filter) ?? "open");
  const [query, setQuery] = useState("");
  const [jobs, setJobs] = useState<JobSummary[] | null>(null);
  // Bumped when a job changes on another device → the list reloads.
  const [version, setVersion] = useState(0);
  useLiveEvents((e) => {
    if (e.type !== "photos") setVersion((v) => v + 1);
  });

  useEffect(() => {
    sessionStorage.setItem("jobsFilter", filter);
    const params = new URLSearchParams();
    if (filter !== "all") params.set("status", filter);
    if (query) params.set("q", query);
    const timer = setTimeout(() => api<JobSummary[]>(`/jobs?${params}`).then(setJobs), 250);
    return () => clearTimeout(timer);
  }, [filter, query, version]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-semibold">{t("jobs.title")}</h1>
        {can("jobs.create") && can("clients.view") && (
          <Link className="btn" to="/jobs/new">
            + {t("jobs.new")}
          </Link>
        )}
      </div>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {FILTERS.map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`shrink-0 rounded-full border px-3 py-1 text-sm ${
              filter === f ? "border-accent bg-accent text-bg" : "border-border text-muted hover:text-slate-100"
            }`}
          >
            {f === "open" || f === "all" ? t(`jobs.filter.${f}`) : t(`jobs.status.${f}`)}
          </button>
        ))}
      </div>

      <input className="field" type="search" placeholder={t("jobs.search")} value={query} onChange={(e) => setQuery(e.target.value)} />

      {jobs === null ? (
        <p className="text-muted">{t("common.loading")}</p>
      ) : jobs.length === 0 ? (
        <p className="text-muted">{t("jobs.empty")}</p>
      ) : (
        <JobList jobs={jobs} />
      )}
    </div>
  );
}
