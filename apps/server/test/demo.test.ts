// The public demo (DEMO_MODE=1): one-click logins, read-only accounts,
// a rebuild from demo data – and a rebuild that refuses to wipe real data.
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

process.env.DEMO_MODE = "1"; // read when the app is loaded below
const { pool, startApp, stopApp } = await import("./helpers.js");
const { DEMO_SHARE_TOKEN, resetDemo } = await import("../src/demo.js");

let app: Awaited<ReturnType<typeof startApp>>;

before(async () => {
  app = await startApp(); // a normal fresh install: the "admin" account exists
});
after(() => stopApp(app));

async function demoLogin(as: string) {
  const res = await app.inject({ method: "POST", url: "/api/auth/demo", payload: { as } });
  const session = res.cookies.find((c) => c.name === "session");
  return { res, cookies: { session: session?.value ?? "" } };
}

describe("demo mode", () => {
  it("refuses to wipe a database that has accounts and was not made by the demo", async () => {
    await assert.rejects(resetDemo(), /Refusing to wipe/);
    const { rows } = await pool.query("SELECT username FROM users");
    assert.deepEqual(rows.map((r) => r.username), ["admin"], "nothing was deleted");
  });

  it("builds the demo studio on an empty database, and again on its own data", async () => {
    await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
    await resetDemo();
    await resetDemo(); // second time: the database is the demo's own, so it may be wiped
    const { rows } = await pool.query("SELECT count(*)::int AS jobs FROM jobs");
    assert.ok(rows[0].jobs > 10);
  });

  it("tells the app it is a demo", async () => {
    const res = await app.inject({ method: "GET", url: "/api/config" });
    assert.deepEqual(res.json(), { demo: true, demoShareToken: DEMO_SHARE_TOKEN });
  });

  it("logs in with one click, without a password", async () => {
    const owner = await demoLogin("owner");
    const me = await app.inject({ method: "GET", url: "/api/auth/me", cookies: owner.cookies });
    assert.equal(me.json().isOwner, true);
    assert.equal(me.json().mustChangePassword, false);

    const employee = await demoLogin("employee");
    const team = await app.inject({ method: "GET", url: "/api/users", cookies: employee.cookies });
    assert.equal(team.statusCode, 403, "an employee is still just an employee");

    assert.equal((await demoLogin("admin")).res.statusCode, 400, "only the listed demo accounts");
  });

  it("keeps accounts, roles and passwords read-only", async () => {
    const { cookies } = await demoLogin("owner");
    const tries = [
      { method: "POST", url: "/api/users", payload: { firstName: "X", lastName: "Y", username: "xyz", isOwner: true } },
      { method: "POST", url: "/api/roles", payload: { name: "Nowa", permissions: [] } },
      { method: "POST", url: "/api/auth/change-password", payload: { password: "abcdefgh1", passwordRepeat: "abcdefgh1" } },
    ] as const;
    for (const t of tries) {
      const res = await app.inject({ ...t, cookies });
      assert.equal(res.statusCode, 403, t.url);
      assert.equal(res.json().error, "demo_readonly", t.url);
    }
    // Everything else works as usual.
    const team = await app.inject({ method: "GET", url: "/api/users", cookies });
    assert.equal(team.statusCode, 200);
  });

  it("has a showcase job with photos, a signed protocol and a client link", async () => {
    const status = await app.inject({ method: "GET", url: `/api/public/status/${DEMO_SHARE_TOKEN}` });
    assert.equal(status.statusCode, 200);
    assert.equal(status.json().protocolSigned, true);
    const pdf = await app.inject({ method: "GET", url: `/api/public/status/${DEMO_SHARE_TOKEN}/protocol.pdf` });
    assert.equal(pdf.headers["content-type"], "application/pdf");
    const { rows } = await pool.query("SELECT count(*)::int AS n FROM job_photos");
    assert.equal(rows[0].n, 3);
  });
});
