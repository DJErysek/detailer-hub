// Login helpers: password hashing, session cookie and route guards.
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { db } from "./db/index.js";
import { roles, users, type Role, type User } from "./db/schema.js";
import { env } from "./env.js";
import { PERMISSIONS, type Permission } from "./permissions.js";

export const SESSION_COOKIE = "session";
const SESSION_DAYS = 7;

// What we store inside the signed token (kept small on purpose).
declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: { sub: string };
    user: { sub: string };
  }
}

declare module "fastify" {
  interface FastifyRequest {
    currentUser?: User;
    currentRole?: Role | null;
    permissions?: Permission[];
  }
}

// Login rules: 3–32 characters, letters, digits, dot, dash, underscore.
// Stored lowercase so "Jan" and "jan" are the same account.
export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._-]{3,32}$/);

export const nameSchema = z.string().trim().min(1).max(60);
export const passwordSchema = z.string().min(8).max(200);

// Starter password for every new account and after a password reset.
// It is public knowledge (this is open source), so whoever logs in with
// it is forced to choose their own password before doing anything else.
export const STARTER_PASSWORD = "a1234567890";

// The account created automatically on a fresh install. Besides the
// password, the owner must also replace its name and login.
export const DEFAULT_OWNER_USERNAME = "admin";

// A new password: typed twice, and different from the starter one.
export const newPasswordSchema = z
  .object({ password: passwordSchema, passwordRepeat: z.string() })
  .refine((b) => b.password === b.passwordRepeat, { message: "passwords_differ", path: ["passwordRepeat"] })
  .refine((b) => b.password !== STARTER_PASSWORD, { message: "starter_password", path: ["password"] });

export async function ensureDefaultOwner(log: (msg: string) => void) {
  const [anyUser] = await db.select({ id: users.id }).from(users).limit(1);
  if (anyUser) return;
  await db.insert(users).values({
    firstName: "Admin",
    lastName: "",
    username: DEFAULT_OWNER_USERNAME,
    passwordHash: await hashPassword(STARTER_PASSWORD),
    isOwner: true,
    mustCompleteProfile: true,
  });
  log(`No accounts found – created default owner "${DEFAULT_OWNER_USERNAME}". Log in and set your own login and password.`);
}

export function hashPassword(password: string) {
  return bcrypt.hash(password, 12);
}

export function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

export async function startSession(reply: FastifyReply, user: User) {
  const token = await reply.jwtSign({ sub: user.id }, { expiresIn: `${SESSION_DAYS}d` });
  reply.setCookie(SESSION_COOKIE, token, {
    path: "/",
    httpOnly: true, // JavaScript in the browser cannot read it
    sameSite: "lax",
    secure: env.isProduction,
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export function endSession(reply: FastifyReply) {
  reply.clearCookie(SESSION_COOKIE, { path: "/" });
}

// Strips the password hash before a user is sent to the browser.
export function publicUser(user: User) {
  const { passwordHash: _hash, ...rest } = user;
  return rest;
}

// What a person may do: owners get everything, everyone else gets
// exactly the permissions of their role.
export function permissionsOf(user: User, role: Role | null): Permission[] {
  if (user.isOwner) return [...PERMISSIONS];
  return (role?.permissions ?? []).filter((p): p is Permission => (PERMISSIONS as readonly string[]).includes(p));
}

// Everything the browser needs to know about the logged-in person.
export async function sessionInfo(userId: string) {
  const [row] = await db.select().from(users).leftJoin(roles, eq(users.roleId, roles.id)).where(eq(users.id, userId));
  return {
    ...publicUser(row.users),
    roleName: row.roles?.name ?? null,
    permissions: permissionsOf(row.users, row.roles),
  };
}

// Route guard: logged-in, active users get through, even if they still
// have to complete their profile. Only used by the few routes needed
// to do that (who am I, complete profile, log out).
export async function requireSession(request: FastifyRequest, reply: FastifyReply) {
  try {
    const { sub } = await request.jwtVerify<{ sub: string }>();
    const [row] = await db.select().from(users).leftJoin(roles, eq(users.roleId, roles.id)).where(eq(users.id, sub));
    if (!row || !row.users.active) {
      return reply.code(401).send({ error: "unauthorized" });
    }
    request.currentUser = row.users;
    request.currentRole = row.roles;
    request.permissions = permissionsOf(row.users, row.roles);
  } catch {
    return reply.code(401).send({ error: "unauthorized" });
  }
}

// Route guard for everything else: the profile must be completed and
// the starter password replaced first.
export async function requireUser(request: FastifyRequest, reply: FastifyReply) {
  await requireSession(request, reply);
  if (reply.sent) return;
  if (request.currentUser!.mustCompleteProfile) {
    return reply.code(403).send({ error: "profile_incomplete" });
  }
  if (request.currentUser!.mustChangePassword) {
    return reply.code(403).send({ error: "password_change_required" });
  }
}

// Route guard: only owners get through (managing accounts and roles).
export async function requireOwner(request: FastifyRequest, reply: FastifyReply) {
  await requireUser(request, reply);
  if (reply.sent) return;
  if (!request.currentUser!.isOwner) {
    return reply.code(403).send({ error: "forbidden" });
  }
}

// Route guard factory for features, e.g.
//   app.get("/api/jobs", { preHandler: requirePermission("jobs.view") }, ...)
// With several permissions, having any one of them is enough.
export function requirePermission(...allowed: [Permission, ...Permission[]]) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    await requireUser(request, reply);
    if (reply.sent) return;
    if (!allowed.some((p) => request.permissions!.includes(p))) {
      return reply.code(403).send({ error: "forbidden", permission: allowed.join("|") });
    }
  };
}
