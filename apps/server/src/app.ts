// Builds the Fastify app with all plugins and routes, without starting it.
// index.ts starts it for real; the tests (../test) call it and send requests
// with app.inject(), which needs no open port.
import fastifyCookie from "@fastify/cookie";
import fastifyJwt from "@fastify/jwt";
import fastifyMultipart from "@fastify/multipart";
import Fastify, { type FastifyServerOptions } from "fastify";
import { ZodError } from "zod";
import { SESSION_COOKIE } from "./auth.js";
import { env } from "./env.js";
import { liveRoutes } from "./live.js";
import { dashboardRoutes } from "./routes/dashboard.js";
import { authRoutes } from "./routes/auth.js";
import { clientRoutes } from "./routes/clients.js";
import { intakeRoutes } from "./routes/intake.js";
import { jobRoutes } from "./routes/jobs.js";
import { photoRoutes } from "./routes/photos.js";
import { roleRoutes } from "./routes/roles.js";
import { serviceRoutes } from "./routes/services.js";
import { shareRoutes } from "./routes/share.js";
import { userRoutes } from "./routes/users.js";

export async function buildApp({ logger = true }: { logger?: FastifyServerOptions["logger"] } = {}) {
  const app = Fastify({ logger });

  await app.register(fastifyCookie);
  await app.register(fastifyJwt, {
    secret: env.jwtSecret,
    cookie: { cookieName: SESSION_COOKIE, signed: false },
  });
  // File uploads (photos). Limits protect the server from huge or endless uploads.
  await app.register(fastifyMultipart, {
    limits: { fileSize: 10 * 1024 * 1024, files: 2, fields: 5 },
  });

  // Invalid input (rejected by a zod schema) becomes a clear 400 response.
  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof ZodError) {
      return reply.code(400).send({ error: "validation", issues: error.issues });
    }
    // Errors caused by the request itself (bad JSON, file too large…) keep their 4xx code.
    const status = (error as { statusCode?: number }).statusCode;
    if (status && status >= 400 && status < 500) {
      return reply.code(status).send({ error: (error as { code?: string }).code ?? "bad_request" });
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
  await app.register(photoRoutes);
  await app.register(intakeRoutes);
  await app.register(shareRoutes);
  await app.register(liveRoutes);
  await app.register(dashboardRoutes);

  return app;
}
