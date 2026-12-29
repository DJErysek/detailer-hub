// Server entry point: sets up Fastify, plugins and routes.
import fastifyCookie from "@fastify/cookie";
import fastifyJwt from "@fastify/jwt";
import Fastify from "fastify";
import { ZodError } from "zod";
import { ensureDefaultOwner, SESSION_COOKIE } from "./auth.js";
import { runMigrations } from "./db/migrate.js";
import { env } from "./env.js";
import { authRoutes } from "./routes/auth.js";
import { clientRoutes } from "./routes/clients.js";
import { jobRoutes } from "./routes/jobs.js";
import { roleRoutes } from "./routes/roles.js";
import { serviceRoutes } from "./routes/services.js";
import { userRoutes } from "./routes/users.js";

const app = Fastify({ logger: true });

await app.register(fastifyCookie);
await app.register(fastifyJwt, {
  secret: env.jwtSecret,
  cookie: { cookieName: SESSION_COOKIE, signed: false },
});

// Invalid input (rejected by a zod schema) becomes a clear 400 response.
app.setErrorHandler((error, _request, reply) => {
  if (error instanceof ZodError) {
    return reply.code(400).send({ error: "validation", issues: error.issues });
  }
  app.log.error(error);
  return reply.code(500).send({ error: "internal" });
});

app.get("/api/health", async () => ({ ok: true }));
await app.register(authRoutes);
await app.register(userRoutes);
await app.register(roleRoutes);
await app.register(clientRoutes);
await app.register(serviceRoutes);
await app.register(jobRoutes);

await runMigrations((msg) => app.log.info(msg));
await ensureDefaultOwner((msg) => app.log.warn(msg));
await app.listen({ port: env.port, host: "0.0.0.0" });
