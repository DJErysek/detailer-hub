// /api/dashboard – numbers for the home screen, for a chosen period
// (last 24 hours, 7 / 14 / 30 days or a year).
//   summary – the whole studio: jobs, money, overdue jobs   (reports.view)
//   mine    – the logged-in person's own work               (jobs.view)
import { and, asc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requirePermission } from "../auth.js";
import { db } from "../db/index.js";
import { jobEvents, jobs, JOB_STATUSES, users } from "../db/schema.js";
import { OPEN_STATUSES, selectJobs, shape, total } from "./jobs.js";

const HOUR = 60 * 60 * 1000;
const RANGES = { "24h": 24 * HOUR, "7d": 7 * 24 * HOUR, "14d": 14 * 24 * HOUR, "30d": 30 * 24 * HOUR, "1y": 365 * 24 * HOUR } as const;
const rangeQuery = z.object({ range: z.enum(Object.keys(RANGES) as [keyof typeof RANGES]).default("7d") });

// Chart slots per period: 24 hours, 7 / 14 / 30 days, or 12 months.
const BUCKETS = {
  "24h": { unit: "hour", count: 24 },
  "7d": { unit: "day", count: 7 },
  "14d": { unit: "day", count: 14 },
  "30d": { unit: "day", count: 30 },
  "1y": { unit: "month", count: 12 },
} as const;
const trendQuery = rangeQuery.extend({ tz: z.string().max(64).default("Europe/Warsaw") });

// Start of the period: now minus its length.
const periodStart = (range: keyof typeof RANGES) => new Date(Date.now() - RANGES[range]);

// Not closed and more than 24 hours past the agreed date.
const overdue = and(inArray(jobs.status, [...OPEN_STATUSES]), lt(jobs.scheduledAt, sql`now() - interval '24 hours'`))!;

// When a job was picked up: the last "picked up" entry in its history.
// Jobs picked up before the history existed fall back to their last change.
const pickedUpAt = sql`coalesce(
  (select max(${jobEvents.createdAt}) from ${jobEvents} where ${jobEvents.jobId} = ${jobs.id} and ${jobEvents.status} = 'picked_up'),
  ${jobs.updatedAt}
)`;

export async function dashboardRoutes(app: FastifyInstance) {
  app.get("/api/dashboard/summary", { preHandler: requirePermission("reports.view") }, async (request) => {
    const { range } = rangeQuery.parse(request.query);
    const from = periodStart(range);

    // Jobs created in the period, counted and valued per status – one query.
    const rows = await db
      .select({ status: jobs.status, count: sql<number>`count(*)::int`, value: sql<number>`coalesce(sum(${total}), 0)::int` })
      .from(jobs)
      .where(gte(jobs.createdAt, from))
      .groupBy(jobs.status);
    const byStatus = Object.fromEntries(JOB_STATUSES.map((s) => [s, 0])) as Record<(typeof JOB_STATUSES)[number], number>;
    let created = 0;
    let createdValue = 0; // value of the new jobs, without cancelled ones
    for (const row of rows) {
      byStatus[row.status] = row.count;
      created += row.count;
      if (row.status !== "cancelled") createdValue += row.value;
    }

    // Money that came in: jobs whose car was picked up in the period.
    const [revenue] = await db
      .select({ count: sql<number>`count(*)::int`, value: sql<number>`coalesce(sum(${total}), 0)::int` })
      .from(jobs)
      .where(and(eq(jobs.status, "picked_up"), sql`${pickedUpAt} >= ${from.toISOString()}`));

    // Overdue jobs are a problem right now, whatever the period.
    const overdueJobs = await selectJobs(overdue).orderBy(asc(jobs.scheduledAt)).limit(20);
    const [overdueCount] = await db.select({ count: sql<number>`count(*)::int` }).from(jobs).where(overdue);

    return {
      range,
      from,
      created,
      createdValue,
      byStatus,
      open: byStatus.new + byStatus.in_progress + byStatus.done,
      revenue: revenue.value,
      pickedUp: revenue.count,
      overdueCount: overdueCount.count,
      overdue: overdueJobs.map(shape),
    };
  });

  // Chart data: for every hour (24 h), day (7–30 days) or month (year) –
  // how many jobs were created, finished (picked up) and cancelled in it,
  // and how many were open at its end. Plus the ranking of who closes jobs.
  app.get("/api/dashboard/trend", { preHandler: requirePermission("reports.view") }, async (request, reply) => {
    const { range, tz } = trendQuery.parse(request.query);
    // Days and months are counted in the studio's own time zone (sent by the browser).
    const known = await db.execute(sql`select 1 from pg_timezone_names where name = ${tz}`);
    if (known.rows.length === 0) return reply.code(400).send({ error: "bad_time_zone" });
    const { unit, count } = BUCKETS[range];
    const step = `1 ${unit}`;

    // One query does it all:
    //   b  – the time slots (generate_series makes one row per hour/day/month),
    //   ev – every job with the local time it was created, picked up or cancelled,
    //   then each slot counts the jobs whose moments fall into it.
    // The picked-up / cancelled moment comes from the history; older jobs use their last change.
    const result = await db.execute(sql`
      with b as (
        select gs as start, gs + ${step}::interval as finish
        from generate_series(
          date_trunc(${unit}, now() at time zone ${tz}) - ${count - 1}::int * ${step}::interval,
          date_trunc(${unit}, now() at time zone ${tz}),
          ${step}::interval
        ) gs
      ),
      ev as (
        select
          j.created_at at time zone ${tz} as created,
          case when j.status = 'picked_up' then coalesce(
            (select max(e.created_at) from job_events e where e.job_id = j.id and e.status = 'picked_up'), j.updated_at
          ) at time zone ${tz} end as finished,
          case when j.status = 'cancelled' then coalesce(
            (select max(e.created_at) from job_events e where e.job_id = j.id and e.status = 'cancelled'), j.updated_at
          ) at time zone ${tz} end as cancelled
        from jobs j
      )
      select
        to_char(b.start, 'YYYY-MM-DD"T"HH24:MI') as start,
        count(ev.created) filter (where ev.created >= b.start and ev.created < b.finish)::int as created,
        count(ev.created) filter (where ev.finished >= b.start and ev.finished < b.finish)::int as finished,
        count(ev.created) filter (where ev.cancelled >= b.start and ev.cancelled < b.finish)::int as cancelled,
        count(ev.created) filter (
          where ev.created < b.finish and coalesce(ev.finished, ev.cancelled, 'infinity') >= b.finish
        )::int as open
      from b left join ev on true
      group by b.start
      order by b.start
    `);

    // Ranking: who closed the most jobs (set them to "picked up") in the period,
    // and how many they marked as ready. Taken from the job history.
    const from = periodStart(range);
    const ranking = await db
      .select({
        userId: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        closed: sql<number>`count(*) filter (where ${jobEvents.status} = 'picked_up')::int`,
        markedDone: sql<number>`count(*) filter (where ${jobEvents.status} = 'done')::int`,
      })
      .from(jobEvents)
      .innerJoin(users, eq(jobEvents.userId, users.id))
      .where(and(gte(jobEvents.createdAt, from), inArray(jobEvents.status, ["done", "picked_up"])))
      .groupBy(users.id)
      .orderBy(sql`count(*) filter (where ${jobEvents.status} = 'picked_up') desc`, sql`count(*) filter (where ${jobEvents.status} = 'done') desc`)
      .limit(10);

    return { range, unit, points: result.rows, ranking };
  });

  app.get("/api/dashboard/mine", { preHandler: requirePermission("jobs.view") }, async (request) => {
    const { range } = rangeQuery.parse(request.query);
    const from = periodStart(range);
    const me = request.currentUser!.id;
    const mine = eq(jobs.assignedTo, me);

    // My open jobs, the ones with the nearest date first (no date at the end).
    const openJobs = await selectJobs(and(mine, inArray(jobs.status, [...OPEN_STATUSES])))
      .orderBy(sql`${jobs.scheduledAt} asc nulls last`)
      .limit(50);
    const now = Date.now();
    const overdueJobs = openJobs.filter((j) => j.scheduledAt && j.scheduledAt.getTime() < now - 24 * HOUR);

    // How many jobs I marked as ready / handed over in the period (from the history).
    const done = await db
      .select({ status: jobEvents.status, count: sql<number>`count(*)::int` })
      .from(jobEvents)
      .where(and(eq(jobEvents.userId, me), gte(jobEvents.createdAt, from), inArray(jobEvents.status, ["done", "picked_up"])))
      .groupBy(jobEvents.status);
    const count = (status: string) => done.find((d) => d.status === status)?.count ?? 0;

    return {
      range,
      from,
      open: openJobs.length,
      inProgress: openJobs.filter((j) => j.status === "in_progress").length,
      markedDone: count("done"),
      handedOver: count("picked_up"),
      overdueCount: overdueJobs.length,
      overdue: overdueJobs.map(shape),
      upcoming: openJobs.filter((j) => !overdueJobs.includes(j)).slice(0, 8).map(shape),
    };
  });
}
