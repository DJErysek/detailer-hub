// Fills the database with a made-up studio, so the app can be tried out
// (or shown in screenshots) without typing everything in by hand.
//
//   npm run db:seed
//
// It only ADDS data and never deletes anything: existing accounts, clients
// and jobs stay as they are. Running it a second time does nothing.
// The data itself is in ../demo-data.ts.
import { ensureDefaultOwner, STARTER_PASSWORD } from "../auth.js";
import { db, pool } from "../db/index.js";
import { runMigrations } from "../db/migrate.js";
import { addDemoData, CLIENTS, EMPLOYEES, JOBS, SERVICES } from "../demo-data.js";

try {
  await runMigrations(() => {});
  await ensureDefaultOwner(() => {});
  if (await addDemoData()) {
    console.log(`Added: ${SERVICES.length} services, ${EMPLOYEES.length} employees, ${CLIENTS.length} clients, ${JOBS.length} jobs.`);
    console.log(`Employee logins: ${EMPLOYEES.map((e) => e.username).join(", ")} – starter password ${STARTER_PASSWORD}.`);
  } else {
    console.log("Demo data is already in the database – nothing to do.");
  }
} finally {
  await pool.end();
}
