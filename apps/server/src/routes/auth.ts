// /api/auth/* – logging in and out, completing the default account
// and replacing the starter password.
// There is no public sign-up: only the owner creates accounts (see users.ts).
import { and, eq, ne } from "drizzle-orm";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  endSession,
  hashPassword,
  nameSchema,
  newPasswordSchema,
  requireSession,
  sessionInfo,
  startSession,
  usernameSchema,
  verifyPassword,
} from "../auth.js";
import { db } from "../db/index.js";
import { users } from "../db/schema.js";

const loginBody = z.object({
  username: z.string().trim().toLowerCase(),
  password: z.string(),
});

// Password fields are checked separately by newPasswordSchema.
const completeProfileBody = z.object({
  firstName: nameSchema,
  lastName: nameSchema,
  username: usernameSchema,
});

// Used when the login does not exist, so a failed login always takes
// the same time and does not reveal which logins have accounts.
const DUMMY_HASH = await hashPassword("not-a-real-password");

export async function authRoutes(app: FastifyInstance) {
  // At most 10 tries per 15 minutes for one login from one address, so
  // passwords cannot be guessed by trying thousands of them.
  const loginLimit = {
    rateLimit: {
      max: 10,
      timeWindow: "15 minutes",
      hook: "preHandler" as const, // after the body is read, so the login is known
      keyGenerator: (request: FastifyRequest) => {
        const username = (request.body as { username?: unknown } | undefined)?.username;
        return `${request.ip}:${typeof username === "string" ? username.trim().toLowerCase() : ""}`;
      },
    },
  };

  app.post("/api/auth/login", { config: loginLimit }, async (request, reply) => {
    const body = loginBody.parse(request.body);
    const [user] = await db.select().from(users).where(eq(users.username, body.username));
    const ok = await verifyPassword(body.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok || !user.active) {
      return reply.code(401).send({ error: "invalid_credentials" });
    }
    await startSession(reply, user);
    return sessionInfo(user.id);
  });

  app.post("/api/auth/logout", async (_request, reply) => {
    endSession(reply);
    return { ok: true };
  });

  app.get("/api/auth/me", { preHandler: requireSession }, async (request) => {
    return sessionInfo(request.currentUser!.id);
  });

  // The default "admin" account replaces its name, login and password here.
  app.post("/api/auth/complete-profile", { preHandler: requireSession }, async (request, reply) => {
    const me = request.currentUser!;
    if (!me.mustCompleteProfile) {
      return reply.code(409).send({ error: "already_completed" });
    }
    const body = completeProfileBody.parse(request.body);
    const { password } = newPasswordSchema.parse(request.body);
    const [taken] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.username, body.username), ne(users.id, me.id)));
    if (taken) {
      return reply.code(409).send({ error: "username_taken" });
    }
    await db
      .update(users)
      .set({
        firstName: body.firstName,
        lastName: body.lastName,
        username: body.username,
        passwordHash: await hashPassword(password),
        mustCompleteProfile: false,
        mustChangePassword: false,
      })
      .where(eq(users.id, me.id));
    return sessionInfo(me.id);
  });

  // New accounts and reset accounts replace the starter password here.
  app.post("/api/auth/change-password", { preHandler: requireSession }, async (request, reply) => {
    const me = request.currentUser!;
    if (!me.mustChangePassword) {
      return reply.code(409).send({ error: "not_required" });
    }
    const { password } = newPasswordSchema.parse(request.body);
    await db
      .update(users)
      .set({ passwordHash: await hashPassword(password), mustChangePassword: false })
      .where(eq(users.id, me.id));
    return sessionInfo(me.id);
  });
}
