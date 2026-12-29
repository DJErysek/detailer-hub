// /api/services – the studio's price list.
// Anyone who creates or edits jobs can read it; only "services.manage" can change it.
import { asc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requirePermission } from "../auth.js";
import { db } from "../db/index.js";
import { services } from "../db/schema.js";

// Price in grosze / cents: 0 – 1 000 000.00
export const moneySchema = z.number().int().min(0).max(100_000_000);

const serviceBody = z.object({
  name: z.string().trim().min(1).max(120),
  price: moneySchema,
});
const idParams = z.object({ id: z.uuid() });

const canRead = requirePermission("services.manage", "jobs.create", "jobs.edit");
const canManage = requirePermission("services.manage");

async function nameTaken(name: string, exceptId?: string) {
  const [row] = await db.select({ id: services.id }).from(services).where(eq(services.name, name));
  return Boolean(row && row.id !== exceptId);
}

export async function serviceRoutes(app: FastifyInstance) {
  app.get("/api/services", { preHandler: canRead }, () => db.select().from(services).orderBy(asc(services.name)));

  app.post("/api/services", { preHandler: canManage }, async (request, reply) => {
    const body = serviceBody.parse(request.body);
    if (await nameTaken(body.name)) return reply.code(409).send({ error: "name_taken" });
    const [service] = await db.insert(services).values(body).returning();
    return reply.code(201).send(service);
  });

  app.put("/api/services/:id", { preHandler: canManage }, async (request, reply) => {
    const { id } = idParams.parse(request.params);
    const body = serviceBody.parse(request.body);
    if (await nameTaken(body.name, id)) return reply.code(409).send({ error: "name_taken" });
    const [service] = await db.update(services).set(body).where(eq(services.id, id)).returning();
    if (!service) return reply.code(404).send({ error: "not_found" });
    return service;
  });

  // Old jobs keep their copy of the name and price, so deleting is safe.
  app.delete("/api/services/:id", { preHandler: canManage }, async (request, reply) => {
    const { id } = idParams.parse(request.params);
    const [deleted] = await db.delete(services).where(eq(services.id, id)).returning({ id: services.id });
    if (!deleted) return reply.code(404).send({ error: "not_found" });
    return reply.code(204).send();
  });
}
