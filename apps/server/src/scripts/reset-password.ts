// Emergency password reset, run from the terminal by whoever runs the server.
// For an owner who forgot their password and has no other owner to reset it.
//
//   npm run reset-password             -> lists all owner logins
//   npm run reset-password -- <login>  -> sets the starter password for <login>
//
// The account is also re-activated, and its owner must choose a new
// password right after logging in.
import { eq } from "drizzle-orm";
import { hashPassword, STARTER_PASSWORD } from "../auth.js";
import { pool, db } from "../db/index.js";
import { users } from "../db/schema.js";

const login = process.argv[2]?.trim().toLowerCase();

try {
  if (!login) {
    const owners = await db.select({ username: users.username, firstName: users.firstName, lastName: users.lastName }).from(users).where(eq(users.isOwner, true));
    console.log("Owner accounts:");
    for (const o of owners) console.log(`  ${o.username}  (${o.firstName} ${o.lastName})`);
    console.log("\nTo reset one of them, run:  npm run reset-password -- <login>");
  } else {
    const [user] = await db
      .update(users)
      .set({ passwordHash: await hashPassword(STARTER_PASSWORD), mustChangePassword: true, active: true })
      .where(eq(users.username, login))
      .returning({ username: users.username });
    if (!user) {
      console.error(`No account with login "${login}". Run without a login to list owners.`);
      process.exitCode = 1;
    } else {
      console.log(`Password for "${user.username}" is now: ${STARTER_PASSWORD}`);
      console.log("Log in with it – you will be asked to choose a new password.");
    }
  }
} finally {
  await pool.end();
}
