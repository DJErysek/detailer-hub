// /api/jobs – work orders: which car, which services, who does it, and the status.
//   jobs.view   – see jobs          jobs.create – create jobs
//   jobs.edit   – change services, assignee, date and status
//   jobs.delete – delete jobs
import { and, asc, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { requirePermission } from "../auth.js";
import { db } from "../db/index.js";
import { clients, JOB_STATUSES, jobEvents, jobItems, jobs, services, users, vehicles } from "../db/schema.js";
import { publish } from "../live.js";
import { deleteFiles } from "../storage.js";
import { photoFilesOfJob } from "./photos.js";
import { moneySchema } from "./services.js";

const idParams = z.object({ id: z.uuid() });

const itemBody = z.object({
  serviceId: z.uuid().nullish(),
  name: z.string().trim().min(1).max(120),
  price: moneySchema,
});

const jobFields = {
  items: z.array(itemBody).min(1).max(50),
  assignedTo: z.uuid().nullish().transform((v) => v ?? null),
  scheduledAt: z.iso
    .datetime({ offset: true })
    .nullish()
    .transform((v) => (v ? new Date(v) : null)),
  notes: z
    .string()
    .trim()
    .max(2000)
    .nullish()
    .transform((v) => v || null),
};
const createBody = z.object({ vehicleId: z.uuid(), ...jobFields });
const updateBody = z.object(jobFields);
const statusBody = z.object({ status: z.enum(JOB_STATUSES) });

// "open" = everything that is not finished yet.
export const OPEN_STATUSES = ["new", "in_progress", "done"] as const;
const listQuery = z.object({
  status: z.enum([...JOB_STATUSES, "open"]).optional(),
  clientId: z.uuid().optional(),
  q: z.string().trim().max(100).optional(),
});

// Sum of the job's items, calculated by the database.
export const total = sql<number>`(select coalesce(sum(${jobItems.price}), 0) from ${jobItems} where ${jobItems.jobId} = ${jobs.id})::int`;

// One query that returns a job together with its car, client and assignee.
export function selectJobs(where?: SQL) {
  return db
    .select({
      id: jobs.id,
      number: jobs.number,
      status: jobs.status,
      scheduledAt: jobs.scheduledAt,
      notes: jobs.notes,
      createdAt: jobs.createdAt,
      updatedAt: jobs.updatedAt,
      total,
      vehicle: { id: vehicles.id, make: vehicles.make, model: vehicles.model, plate: vehicles.plate, color: vehicles.color },
      client: { id: clients.id, name: clients.name, phone: clients.phone },
      assignedTo: jobs.assignedTo,
      assigneeFirstName: users.firstName,
      assigneeLastName: users.lastName,
    })
    .from(jobs)
    .innerJoin(vehicles, eq(jobs.vehicleId, vehicles.id))
    .innerJoin(clients, eq(vehicles.clientId, clients.id))
    .leftJoin(users, eq(jobs.assignedTo, users.id))
    .where(where);
}

type JobRow = Awaited<ReturnType<typeof selectJobs>>[number];
export function shape({ assigneeFirstName, assigneeLastName, ...job }: JobRow) {
  return {
    ...job,
    assignee: job.assignedTo ? { id: job.assignedTo, firstName: assigneeFirstName!, lastName: assigneeLastName! } : null,
  };
}

// The history is sent only to people with the jobs.history permission.
async function loadJob(id: string, request: FastifyRequest) {
  const [row] = await selectJobs(eq(jobs.id, id));
  if (!row) return null;
  const items = await db.select().from(jobItems).where(eq(jobItems.jobId, id)).orderBy(asc(jobItems.position));
  const history = request.permissions!.includes("jobs.history") ? await loadHistory(id) : null;
  const [{ shareToken }] = await db.select({ shareToken: jobs.shareToken }).from(jobs).where(eq(jobs.id, id));
  return { ...shape(row), items, history, shareToken };
}

// Who created the job and who changed its status to what – oldest first.
async function loadHistory(jobId: string) {
  const rows = await db
    .select({
      id: jobEvents.id,
      type: jobEvents.type,
      status: jobEvents.status,
      createdAt: jobEvents.createdAt,
      firstName: users.firstName,
      lastName: users.lastName,
    })
    .from(jobEvents)
    .leftJoin(users, eq(jobEvents.userId, users.id))
    .where(eq(jobEvents.jobId, jobId))
    .orderBy(asc(jobEvents.createdAt));
  return rows.map(({ firstName, lastName, ...event }) => ({
    ...event,
    // null when the account was deleted (or for very old entries)
    user: firstName ? { firstName, lastName: lastName! } : null,
  }));
}

// The assignee must be an existing, active account.
async function assigneeOk(userId: string | null) {
  if (!userId) return true;
  const [user] = await db.select({ active: users.active }).from(users).where(eq(users.id, userId));
  return Boolean(user?.active);
}

// Links to the price list are kept only if that service still exists.
async function cleanItems(items: z.infer<typeof itemBody>[]) {
  const ids = items.map((i) => i.serviceId).filter((v): v is string => Boolean(v));
  const existing = ids.length
    ? new Set((await db.select({ id: services.id }).from(services).where(inArray(services.id, ids))).map((s) => s.id))
    : new Set<string>();
  return items.map((item, position) => ({
    name: item.name,
    price: item.price,
    serviceId: item.serviceId && existing.has(item.serviceId) ? item.serviceId : null,
    position,
  }));
}

export async function jobRoutes(app: FastifyInstance) {
  app.get("/api/jobs", { preHandler: requirePermission("jobs.view") }, async (request) => {
    const { status, clientId, q } = listQuery.parse(request.query);
    const filters: SQL[] = [];
    if (status === "open") filters.push(inArray(jobs.status, [...OPEN_STATUSES]));
    else if (status) filters.push(eq(jobs.status, status));
    if (clientId) filters.push(eq(clients.id, clientId));
    if (q) {
      const pattern = `%${q.replace(/^#/, "")}%`;
      filters.push(
        or(
          ilike(clients.name, pattern),
          ilike(vehicles.plate, pattern),
          ilike(sql`${vehicles.make} || ' ' || ${vehicles.model}`, pattern),
          ilike(sql`${jobs.number}::text`, pattern),
        )!,
      );
    }
    const rows = await selectJobs(and(...filters))
      .orderBy(desc(jobs.createdAt))
      .limit(200);
    return rows.map(shape);
  });

  app.get("/api/jobs/:id", { preHandler: requirePermission("jobs.view") }, async (request, reply) => {
    const { id } = idParams.parse(request.params);
    const job = await loadJob(id, request);
    if (!job) return reply.code(404).send({ error: "not_found" });
    return job;
  });

  // People a job can be assigned to.
  app.get("/api/jobs/assignees", { preHandler: requirePermission("jobs.create", "jobs.edit") }, () =>
    db
      .select({ id: users.id, firstName: users.firstName, lastName: users.lastName })
      .from(users)
      .where(eq(users.active, true))
      .orderBy(asc(users.firstName), asc(users.lastName)),
  );

  app.post("/api/jobs", { preHandler: requirePermission("jobs.create") }, async (request, reply) => {
    const { items, ...body } = createBody.parse(request.body);
    const [vehicle] = await db.select({ id: vehicles.id }).from(vehicles).where(eq(vehicles.id, body.vehicleId));
    if (!vehicle) return reply.code(400).send({ error: "vehicle_not_found" });
    if (!(await assigneeOk(body.assignedTo))) return reply.code(400).send({ error: "assignee_not_found" });
    const rows = await cleanItems(items);

    // A transaction: either the job and all its items are saved, or nothing is.
    const id = await db.transaction(async (tx) => {
      const [job] = await tx
        .insert(jobs)
        .values({ ...body, createdBy: request.currentUser!.id })
        .returning({ id: jobs.id });
      await tx.insert(jobItems).values(rows.map((r) => ({ ...r, jobId: job.id })));
      await tx.insert(jobEvents).values({ jobId: job.id, userId: request.currentUser!.id, type: "created" });
      return job.id;
    });
    publish({ type: "job", id });
    return reply.code(201).send(await loadJob(id, request));
  });

  app.put("/api/jobs/:id", { preHandler: requirePermission("jobs.edit") }, async (request, reply) => {
    const { id } = idParams.parse(request.params);
    const { items, ...body } = updateBody.parse(request.body);
    if (!(await assigneeOk(body.assignedTo))) return reply.code(400).send({ error: "assignee_not_found" });
    const rows = await cleanItems(items);

    const found = await db.transaction(async (tx) => {
      const [job] = await tx
        .update(jobs)
        .set({ ...body, updatedAt: new Date() })
        .where(eq(jobs.id, id))
        .returning({ id: jobs.id });
      if (!job) return false;
      // Simplest correct way to update a list: remove the old items, insert the new ones.
      await tx.delete(jobItems).where(eq(jobItems.jobId, id));
      await tx.insert(jobItems).values(rows.map((r) => ({ ...r, jobId: id })));
      return true;
    });
    if (!found) return reply.code(404).send({ error: "not_found" });
    publish({ type: "job", id });
    return loadJob(id, request);
  });

  app.patch("/api/jobs/:id/status", { preHandler: requirePermission("jobs.edit") }, async (request, reply) => {
    const { id } = idParams.parse(request.params);
    const { status } = statusBody.parse(request.body);
    // The change and its history entry are saved together (or not at all).
    const found = await db.transaction(async (tx) => {
      // FOR UPDATE locks the row, so two people changing the status at the same
      // moment are handled one after the other and both get a correct entry.
      const [old] = await tx.select({ status: jobs.status }).from(jobs).where(eq(jobs.id, id)).for("update");
      if (!old) return false;
      if (old.status === status) return true; // nothing changed – nothing to record
      await tx.update(jobs).set({ status, updatedAt: new Date() }).where(eq(jobs.id, id));
      await tx.insert(jobEvents).values({ jobId: id, userId: request.currentUser!.id, type: "status", status });
      return true;
    });
    if (!found) return reply.code(404).send({ error: "not_found" });
    publish({ type: "job", id });
    return loadJob(id, request);
  });

  app.delete("/api/jobs/:id", { preHandler: requirePermission("jobs.delete") }, async (request, reply) => {
    const { id } = idParams.parse(request.params);
    const files = await photoFilesOfJob(id);
    // Photo rows disappear with the job (ON DELETE CASCADE); the files we remove ourselves.
    const [deleted] = await db.delete(jobs).where(eq(jobs.id, id)).returning({ id: jobs.id });
    if (!deleted) return reply.code(404).send({ error: "not_found" });
    await deleteFiles(files);
    publish({ type: "job", id });
    return reply.code(204).send();
  });
}
