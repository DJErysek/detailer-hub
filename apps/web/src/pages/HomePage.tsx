// Home screen (dashboard) with a summary for a chosen period.
//   with reports.view (the owner): the whole studio – jobs, money, overdue jobs
//   everyone else: their own work – open jobs, what they finished, what's next
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { api, JOB_STATUSES, type JobStatus, type JobSummary } from "../api";
import { useAuth, useCan } from "../auth";
import { JobList } from "../components/JobList";
import { TrendChart, type TrendPoint, type TrendUnit } from "../components/TrendChart";
import { useFormat } from "../format";
import { useLiveEvents } from "../live";

const RANGES = ["24h", "7d", "14d", "30d", "1y"] as const;
type Range = (typeof RANGES)[number];

type Summary = {
  created: number;
  createdValue: number;
  byStatus: Record<JobStatus, number>;
  open: number;
  revenue: number;
  pickedUp: number;
  overdueCount: number;
  overdue: JobSummary[];
};

type Mine = {
  open: number;
  inProgress: number;
  markedDone: number;
  handedOver: number;
  overdueCount: number;
  overdue: JobSummary[];
  upcoming: JobSummary[];
};

// Colours of the status bar – the same as the status badges.
const BAR_COLORS: Record<JobStatus, string> = {
  new: "bg-sky-500",
  in_progress: "bg-amber-500",
  done: "bg-emerald-500",
  picked_up: "bg-slate-500",
  cancelled: "bg-red-500",
};

// Loads `/api/dashboard/<what>` for the period and reloads it when any job changes.
// The time zone lets the server split the chart into this studio's own hours and days.
const TIME_ZONE = encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone);

function useDashboard<T>(what: "summary" | "mine" | "trend", range: Range) {
  const [data, setData] = useState<T | null>(null);
  const load = useCallback(() => api<T>(`/dashboard/${what}?range=${range}&tz=${TIME_ZONE}`).then(setData), [what, range]);
  useEffect(() => {
    load();
  }, [load]);
  useLiveEvents((e) => {
    if (e.type === "job" || e.type === "reconnected") load();
  });
  return data;
}

export function HomePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const can = useCan();
  // The chosen period is remembered on this device.
  const [range, setRange] = useState<Range>(() => {
    const saved = localStorage.getItem("dashboard.range");
    return RANGES.includes(saved as Range) ? (saved as Range) : "7d";
  });
  if (!user) return null;

  function choose(r: Range) {
    setRange(r);
    localStorage.setItem("dashboard.range", r);
  }

  const showSummary = can("reports.view");
  const showMine = !showSummary && can("jobs.view");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-4">
        <div className="mr-auto">
          <h1 className="text-2xl font-semibold">{t("home.hello", { name: user.firstName })}</h1>
          {(showSummary || showMine) && <p className="mt-1 text-sm text-muted">{t(`dashboard.period.${range}`)}</p>}
        </div>
        {(showSummary || showMine) && (
          // Period switch: one row of buttons, the chosen one highlighted.
          <div role="group" aria-label={t("dashboard.periodLabel")} className="flex w-full rounded-xl border border-border bg-surface p-1 sm:w-auto">
            {RANGES.map((r) => (
              <button
                key={r}
                aria-pressed={r === range}
                onClick={() => choose(r)}
                className={`flex-1 rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors sm:flex-none ${
                  r === range ? "bg-accent text-slate-950" : "text-muted hover:text-slate-100"
                }`}
              >
                {t(`dashboard.range.${r}`)}
              </button>
            ))}
          </div>
        )}
      </div>

      {showSummary && <OwnerSummary range={range} />}
      {showMine && <MySummary range={range} />}

      {/* What this person may do – comes from their role. */}
      <section className="card">
        <p className="text-sm text-muted">{t("home.yourRole")}</p>
        <p className="mb-4 font-semibold">{user.isOwner ? t("roles.owner") : user.roleName}</p>
        <p className="mb-2 text-sm text-muted">{t("home.youCan")}</p>
        {user.permissions.length > 0 ? (
          <ul className="flex flex-wrap gap-2">
            {user.permissions.map((p) => (
              <li key={p} className="rounded-full border border-border px-3 py-1 text-xs">
                {t(`permissions.${p}`)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm">{t("home.noPermissions")}</p>
        )}
      </section>
    </div>
  );
}

// The whole studio (owner).
function OwnerSummary({ range }: { range: Range }) {
  const { t } = useTranslation();
  const format = useFormat();
  const data = useDashboard<Summary>("summary", range);
  if (!data) return <p className="text-muted">{t("common.loading")}</p>;

  const counted = data.created - data.byStatus.cancelled; // jobs that bring money
  const average = counted > 0 ? Math.round(data.createdValue / counted) : 0;

  return (
    <>
      <Overdue count={data.overdueCount} jobs={data.overdue} />

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("dashboard.jobs")}</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tile label={t("dashboard.created")} value={data.created} />
          <Tile label={t("dashboard.open")} value={data.open} hint={t("dashboard.openHint")} accent="text-amber-300" />
          <Tile label={t("dashboard.closed")} value={data.byStatus.picked_up} hint={t("dashboard.closedHint")} accent="text-emerald-300" />
          <Tile label={t("dashboard.cancelled")} value={data.byStatus.cancelled} accent="text-red-300" />
        </div>
        <StatusBar byStatus={data.byStatus} />
      </section>

      <Trend range={range} />

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("dashboard.money")}</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <Tile
            label={t("dashboard.revenue")}
            value={format.money(data.revenue)}
            hint={t("dashboard.revenueHint", { count: data.pickedUp })}
            accent="text-emerald-300"
          />
          <Tile label={t("dashboard.createdValue")} value={format.money(data.createdValue)} hint={t("dashboard.createdValueHint")} />
          <Tile label={t("dashboard.average")} value={format.money(average)} hint={t("dashboard.averageHint")} />
        </div>
      </section>
    </>
  );
}

type TrendData = {
  unit: TrendUnit;
  points: TrendPoint[];
  ranking: { userId: string; firstName: string; lastName: string; closed: number; markedDone: number }[];
};

// Jobs over time (chart) and who closes the most jobs (ranking).
function Trend({ range }: { range: Range }) {
  const { t } = useTranslation();
  const data = useDashboard<TrendData>("trend", range);
  if (!data) return null;
  const best = Math.max(...data.ranking.map((r) => r.closed), 1);

  return (
    <>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("dashboard.overTime")}</h2>
        <div className="card p-4">
          <TrendChart points={data.points} unit={data.unit} />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("dashboard.ranking")}</h2>
        <div className="card p-4">
          <p className="mb-3 text-xs text-muted">{t("dashboard.rankingHint")}</p>
          {data.ranking.length === 0 ? (
            <p className="text-sm text-muted">{t("dashboard.rankingEmpty")}</p>
          ) : (
            <ol className="space-y-3">
              {data.ranking.map((r, i) => (
                <li key={r.userId} className="grid grid-cols-[1.5rem_minmax(0,9rem)_1fr] items-center gap-3 text-sm sm:grid-cols-[1.5rem_12rem_1fr]">
                  <span className="text-right text-muted tabular-nums">{i + 1}.</span>
                  <span className="truncate font-medium">
                    {r.firstName} {r.lastName}
                  </span>
                  <span className="flex min-w-0 items-center gap-2">
                    {/* Bar length = jobs closed, compared with the best person */}
                    <span
                      className="h-2.5 shrink-0 rounded-r bg-[#338ced]"
                      style={{ width: `calc(${(r.closed / best) * 100}% - 4.5rem)`, minWidth: r.closed ? 4 : 0 }}
                    />
                    <span className="font-semibold tabular-nums">{r.closed}</span>
                    <span className="truncate text-xs text-muted">{t("dashboard.rankingDone", { count: r.markedDone })}</span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </section>
    </>
  );
}

// The logged-in person's own work (employees).
function MySummary({ range }: { range: Range }) {
  const { t } = useTranslation();
  const data = useDashboard<Mine>("mine", range);
  if (!data) return <p className="text-muted">{t("common.loading")}</p>;

  return (
    <>
      <Overdue count={data.overdueCount} jobs={data.overdue} mine />

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("dashboard.myWork")}</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tile label={t("dashboard.myOpen")} value={data.open} hint={t("dashboard.now")} />
          <Tile label={t("dashboard.myInProgress")} value={data.inProgress} hint={t("dashboard.now")} accent="text-amber-300" />
          <Tile label={t("dashboard.markedDone")} value={data.markedDone} hint={t(`dashboard.range.${range}`)} accent="text-emerald-300" />
          <Tile label={t("dashboard.handedOver")} value={data.handedOver} hint={t(`dashboard.range.${range}`)} />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("dashboard.upcoming")}</h2>
        {data.upcoming.length > 0 ? <JobList jobs={data.upcoming} /> : <p className="text-sm text-muted">{t("dashboard.nothingUpcoming")}</p>}
      </section>
    </>
  );
}

// One number with its label, e.g. "Created · 12".
function Tile({ label, value, hint, accent = "" }: { label: string; value: ReactNode; hint?: string; accent?: string }) {
  return (
    <div className="card p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${accent}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

// Jobs still not closed more than 24 hours after the agreed date.
function Overdue({ count, jobs, mine = false }: { count: number; jobs: JobSummary[]; mine?: boolean }) {
  const { t } = useTranslation();
  if (count === 0) return null;
  return (
    <section className="space-y-3 rounded-2xl border border-red-900/70 bg-red-950/30 p-4">
      <div className="flex gap-3">
        <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-red-400">
          <path
            fillRule="evenodd"
            d="M8.49 2.87a1.75 1.75 0 0 1 3.02 0l6.28 10.88A1.75 1.75 0 0 1 16.28 16.4H3.72a1.75 1.75 0 0 1-1.51-2.63L8.49 2.87ZM10 6.5a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 10 6.5Zm0 7.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
            clipRule="evenodd"
          />
        </svg>
        <div>
          <p className="font-semibold text-red-300">{t(mine ? "dashboard.myOverdueTitle" : "dashboard.overdueTitle", { count })}</p>
          <p className="text-sm text-muted">{t("dashboard.overdueHint")}</p>
        </div>
      </div>
      <JobList jobs={jobs} />
    </section>
  );
}

// Jobs created in the period, split by status, as one coloured bar with a legend.
function StatusBar({ byStatus }: { byStatus: Record<JobStatus, number> }) {
  const { t } = useTranslation();
  const all = JOB_STATUSES.reduce((sum, s) => sum + byStatus[s], 0);
  if (all === 0) return <p className="text-sm text-muted">{t("dashboard.noJobs")}</p>;
  return (
    <div className="card space-y-3 p-4">
      <div className="flex h-3 overflow-hidden rounded-full bg-bg">
        {JOB_STATUSES.filter((s) => byStatus[s] > 0).map((s) => (
          <div key={s} className={BAR_COLORS[s]} style={{ width: `${(byStatus[s] / all) * 100}%` }} title={`${t(`jobs.status.${s}`)}: ${byStatus[s]}`} />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        {JOB_STATUSES.map((s) => (
          <li key={s} className="flex items-center gap-1.5">
            <span className={`size-2.5 rounded-full ${BAR_COLORS[s]}`} />
            {t(`jobs.status.${s}`)} <span className="font-medium text-slate-200 tabular-nums">{byStatus[s]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
