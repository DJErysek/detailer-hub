// /api/clients and /api/vehicles – the studio's clients and their cars.
// Viewing needs "clients.view", adding/editing/deleting needs "clients.manage".
import { asc, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requirePermission } from "../auth.js";
import { db } from "../db/index.js";
import { clients, jobs, vehicles, type Vehicle } from "../db/schema.js";

const canView = requirePermission("clients.view");
const canManage = requirePermission("clients.manage");

// Optional text: trimmed, and an empty field is stored as "no value" (null).
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => v || null);

const clientBody = z.object({
  name: z.string().trim().min(1).max(120),
  phone: optionalText(40),
  email: z
    .union([z.literal(""), z.email().max(200)])
    .nullish()
    .transform((v) => v?.toLowerCase() || null),
  notes: optionalText(2000),
});

const currentYear = new Date().getFullYear();
const vehicleBody = z.object({
  make: z.string().trim().min(1).max(60),
  model: z.string().trim().min(1).max(60),
  // "wa 12345" -> "WA 12345"
  plate: optionalText(20).transform((v) => v?.toUpperCase().replace(/\s+/g, " ") ?? null),
  color: optionalText(40),
  year: z.number().int().min(1900).max(currentYear + 1).nullish().transform((v) => v ?? null),
  notes: optionalText(2000),
});

const idParams = z.object({ id: z.uuid() });
const listQuery = z.object({ q: z.string().trim().max(100).optional() });

async function vehiclesOf(clientIds: string[]) {
  if (clientIds.length === 0) return new Map<string, Vehicle[]>();
  const rows = await db.select().from(vehicles).where(inArray(vehicles.clientId, clientIds)).orderBy(asc(vehicles.createdAt));
  const map = new Map<string, Vehicle[]>();
  for (const v of rows) map.set(v.clientId, [...(map.get(v.clientId) ?? []), v]);
  return map;
}

// Is there any job for the vehicles matching `where`?
async function hasJobs(where: SQL) {
  const [row] = await db.select({ id: jobs.id }).from(jobs).innerJoin(vehicles, eq(jobs.vehicleId, vehicles.id)).where(where).limit(1);
  return Boolean(row);
}

export async function clientRoutes(app: FastifyInstance) {
  // List with search: by name, phone, email or a vehicle's plate.
  app.get("/api/clients", { preHandler: canView }, async (request) => {
    const { q } = listQuery.parse(request.query);
    const pattern = q ? `%${q}%` : null;
    const rows = await db
      .select()
      .from(clients)
      .where(
        pattern
          ? or(
              ilike(clients.name, pattern),
              ilike(clients.phone, pattern),
              ilike(clients.email, pattern),
              sql`exists (select 1 from ${vehicles} where ${vehicles.clientId} = ${clients.id} and ${vehicles.plate} ilike ${pattern})`,
            )
          : undefined,
      )
      .orderBy(desc(clients.createdAt))
      .limit(200);
    const byClient = await vehiclesOf(rows.map((c) => c.id));
    return rows.map((c) => ({ ...c, vehicles: byClient.get(c.id) ?? [] }));
  });

  app.get("/api/clients/:id", { preHandler: canView }, async (request, reply) => {
    const { id } = idParams.parse(request.params);
    const [client] = await db.select().from(clients).where(eq(clients.id, id));
    if (!client) return reply.code(404).send({ error: "not_found" });
    const byClient = await vehiclesOf([id]);
    return { ...client, vehicles: byClient.get(id) ?? [] };
  });

  app.post("/api/clients", { preHandler: canManage }, async (request, reply) => {
    const body = clientBody.parse(request.body);
    const [client] = await db.insert(clients).values(body).returning();
    return reply.code(201).send({ ...client, vehicles: [] });
  });

  app.put("/api/clients/:id", { preHandler: canManage }, async (request, reply) => {
    const { id } = idParams.parse(request.params);
    const body = clientBody.parse(request.body);
    const [client] = await db.update(clients).set(body).where(eq(clients.id, id)).returning();
    if (!client) return reply.code(404).send({ error: "not_found" });
    return client;
  });

  // Also deletes the client's vehicles (ON DELETE CASCADE in the database).
  // Not allowed while any of their cars has jobs – the history must stay.
  app.delete("/api/clients/:id", { preHandler: canManage }, async (request, reply) => {
    const { id } = idParams.parse(request.params);
    if (await hasJobs(eq(vehicles.clientId, id))) return reply.code(409).send({ error: "has_jobs" });
    const [deleted] = await db.delete(clients).where(eq(clients.id, id)).returning({ id: clients.id });
    if (!deleted) return reply.code(404).send({ error: "not_found" });
    return reply.code(204).send();
  });

  app.post("/api/clients/:id/vehicles", { preHandler: canManage }, async (request, reply) => {
    const { id } = idParams.parse(request.params);
    const body = vehicleBody.parse(request.body);
    const [client] = await db.select({ id: clients.id }).from(clients).where(eq(clients.id, id));
    if (!client) return reply.code(404).send({ error: "not_found" });
    const [vehicle] = await db
      .insert(vehicles)
      .values({ ...body, clientId: id })
      .returning();
    return reply.code(201).send(vehicle);
  });

  app.put("/api/vehicles/:id", { preHandler: canManage }, async (request, reply) => {
    const { id } = idParams.parse(request.params);
    const body = vehicleBody.parse(request.body);
    const [vehicle] = await db.update(vehicles).set(body).where(eq(vehicles.id, id)).returning();
    if (!vehicle) return reply.code(404).send({ error: "not_found" });
    return vehicle;
  });

  app.delete("/api/vehicles/:id", { preHandler: canManage }, async (request, reply) => {
    const { id } = idParams.parse(request.params);
    if (await hasJobs(eq(vehicles.id, id))) return reply.code(409).send({ error: "has_jobs" });
    const [deleted] = await db.delete(vehicles).where(eq(vehicles.id, id)).returning({ id: vehicles.id });
    if (!deleted) return reply.code(404).send({ error: "not_found" });
    return reply.code(204).send();
  });
}
