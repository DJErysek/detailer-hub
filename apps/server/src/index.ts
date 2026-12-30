// Server entry point: prepares the database and the upload folder,
// then starts the app (built in app.ts) on the configured port.
import { buildApp } from "./app.js";
import { ensureDefaultOwner } from "./auth.js";
import { runMigrations } from "./db/migrate.js";
import { env } from "./env.js";
import { ensureUploadDir } from "./storage.js";

const app = await buildApp();
await ensureUploadDir();
await runMigrations((msg) => app.log.info(msg));
await ensureDefaultOwner((msg) => app.log.warn(msg));
await app.listen({ port: env.port, host: "0.0.0.0" });
