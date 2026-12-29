// /api/users – the owner manages accounts: create, edit, turn on/off,
// reset the password and delete.
import { asc, eq } from "drizzle-orm";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { hashPassword, nameSchema, publicUser, requireOwner, STARTER_PASSWORD, usernameSchema } from "../auth.js";
import { db } from "../db/index.js";
import { roles, users } from "../db/schema.js";

// Who someone is in the studio: an owner, or an employee with a role.
// Owners need no role; everyone else must have one.
const accessFields = {
  isOwner: z.boolean().default(false),
  roleId: z.uuid().nullable().default(null),
};

// No password here: every new account gets the starter password
// and its owner must replace it right after the first login.
const createBody = z.object({
  firstName: nameSchema,
  lastName: nameSchema,
  username: usernameSchema,
  ...accessFields,
});

const updateBody = z.object({
  firstName: nameSchema.optional(),
  lastName: nameSchema.optional(),
  active: z.boolean().optional(),
  isOwner: accessFields.isOwner.optional(),
  roleId: accessFields.roleId.optional(),
});

const idParams = z.object({ id: z.uuid() });

// Owners do not need a role (an owner's old role is cleared);
// employees need one that exists. Returns an error code or null.
async function checkAccess(access: { isOwner: boolean; roleId: string | null }) {
  if (access.isOwner) {
    access.roleId = null;
    return null;
  }
  if (!access.roleId) return "role_required";
  const [role] = await db.select({ id: roles.id }).from(roles).where(eq(roles.id, access.roleId));
  return role ? null : "role_not_found";
}

// The owner cannot lock themselves out by changing their own account here.
function targetId(request: FastifyRequest, reply: FastifyReply) {
  const { id } = idParams.parse(request.params);
  if (id === request.currentUser!.id) {
    reply.code(400).send({ error: "cannot_change_self" });
    return null;
  }
  return id;
}

export async function userRoutes(app: FastifyInstance) {
  // Every route in this file is owner-only.
  app.addHook("preHandler", requireOwner);

  app.get("/api/users", async () => {
    const rows = await db.select().from(users).orderBy(asc(users.createdAt));
    return rows.map(publicUser);
  });

  app.post("/api/users", async (request, reply) => {
    const body = createBody.parse(request.body);
    const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.username, body.username));
    if (existing) {
      return reply.code(409).send({ error: "username_taken" });
    }
    const accessError = await checkAccess(body);
    if (accessError) return reply.code(400).send({ error: accessError });
    const [user] = await db
      .insert(users)
      .values({
        ...body,
        passwordHash: await hashPassword(STARTER_PASSWORD),
        mustChangePassword: true,
      })
      .returning();
    return reply.code(201).send(publicUser(user));
  });

  app.patch("/api/users/:id", async (request, reply) => {
    const id = targetId(request, reply);
    if (!id) return;
    const body = updateBody.parse(request.body);
    const [current] = await db.select().from(users).where(eq(users.id, id));
    if (!current) return reply.code(404).send({ error: "not_found" });

    // Changing the role or owner status: check the combination that results.
    if (body.isOwner !== undefined || body.roleId !== undefined) {
      const access = { isOwner: body.isOwner ?? current.isOwner, roleId: body.roleId ?? current.roleId };
      const accessError = await checkAccess(access);
      if (accessError) return reply.code(400).send({ error: accessError });
      Object.assign(body, access);
    }

    const [user] = await db.update(users).set(body).where(eq(users.id, id)).returning();
    return publicUser(user);
  });

  // Back to the starter password; the user must choose a new one at next login.
  app.post("/api/users/:id/reset-password", async (request, reply) => {
    const id = targetId(request, reply);
    if (!id) return;
    const [user] = await db
      .update(users)
      .set({ passwordHash: await hashPassword(STARTER_PASSWORD), mustChangePassword: true })
      .where(eq(users.id, id))
      .returning();
    if (!user) return reply.code(404).send({ error: "not_found" });
    return publicUser(user);
  });

  app.delete("/api/users/:id", async (request, reply) => {
    const id = targetId(request, reply);
    if (!id) return;
    const [deleted] = await db.delete(users).where(eq(users.id, id)).returning({ id: users.id });
    if (!deleted) return reply.code(404).send({ error: "not_found" });
    return reply.code(204).send();
  });
}
