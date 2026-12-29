// /api/dashboard – numbers for the home screen, for a chosen period
// (last 24 hours, 7 / 14 / 30 days or a year).
//   summary – the whole studio: jobs, money, overdue jobs   (reports.view)
//   mine    – the logged-in person's own work               (jobs.view)
import { and, asc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requirePermission } from "../auth.js";
import { db } from "../db/index.js";
import { jobEvents, jobs, JOB_STATUSES } from "../db/schema.js";
import { OPEN_STATUSES, selectJobs, shape, total } from "./jobs.js";

const HOUR = 60 * 60 * 1000;
const RANGES = { "24h": 24 * HOUR, "7d": 7 * 24 * HOUR, "14d": 14 * 24 * HOUR, "30d": 30 * 24 * HOUR, "1y": 365 * 24 * HOUR } as const;
const rangeQuery = z.object({ range: z.enum(Object.keys(RANGES) as [keyof typeof RANGES]).default("7d") });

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
