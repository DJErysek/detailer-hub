// /api/roles – the owner creates roles and decides what each role may do.
// Permissions belong to the role: changing a role changes it for
// everyone who has that role.
import { and, asc, count, eq, ne } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireOwner } from "../auth.js";
import { db } from "../db/index.js";
import { roles, users } from "../db/schema.js";
import { PERMISSIONS } from "../permissions.js";

const roleBody = z.object({
  name: z.string().trim().min(1).max(40),
  // Unknown permissions are rejected; duplicates are removed.
  permissions: z.array(z.enum(PERMISSIONS)).transform((list) => [...new Set(list)]),
});

const idParams = z.object({ id: z.uuid() });

async function nameTaken(name: string, exceptId?: string) {
  const sameName = eq(roles.name, name);
  const [row] = await db
    .select({ id: roles.id })
    .from(roles)
    .where(exceptId ? and(sameName, ne(roles.id, exceptId)) : sameName);
  return Boolean(row);
}

export async function roleRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireOwner);

  // The list of permissions the owner can tick, so the UI never gets out of sync.
  app.get("/api/permissions", async () => PERMISSIONS);

  app.get("/api/roles", async () => {
    return db
      .select({
        id: roles.id,
        name: roles.name,
        permissions: roles.permissions,
        userCount: count(users.id),
      })
      .from(roles)
      .leftJoin(users, eq(users.roleId, roles.id))
      .groupBy(roles.id)
      .orderBy(asc(roles.createdAt));
  });

  app.post("/api/roles", async (request, reply) => {
    const body = roleBody.parse(request.body);
    if (await nameTaken(body.name)) return reply.code(409).send({ error: "name_taken" });
    const [role] = await db.insert(roles).values(body).returning();
    return reply.code(201).send({ ...role, userCount: 0 });
  });

  app.put("/api/roles/:id", async (request, reply) => {
    const { id } = idParams.parse(request.params);
    const body = roleBody.parse(request.body);
    if (await nameTaken(body.name, id)) return reply.code(409).send({ error: "name_taken" });
    const [role] = await db.update(roles).set(body).where(eq(roles.id, id)).returning();
    if (!role) return reply.code(404).send({ error: "not_found" });
    return role;
  });

  // A role that someone still has cannot be deleted – move them to another role first.
  app.delete("/api/roles/:id", async (request, reply) => {
    const { id } = idParams.parse(request.params);
    const [{ value: inUse }] = await db.select({ value: count() }).from(users).where(eq(users.roleId, id));
    if (inUse > 0) return reply.code(409).send({ error: "role_in_use" });
    const [deleted] = await db.delete(roles).where(eq(roles.id, id)).returning({ id: roles.id });
    if (!deleted) return reply.code(404).send({ error: "not_found" });
    return reply.code(204).send();
  });
}
