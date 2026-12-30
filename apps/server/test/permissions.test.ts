// Permissions come from roles: a user sees and does only what the role allows.
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createJob, createUser, startApp, stopApp, type TestApp } from "./helpers.js";

let app: TestApp;
let owner: Record<string, string>;

before(async () => {
  app = await startApp();
  ({ cookie: owner } = await createUser(app, { username: "owner", isOwner: true }));
});
after(() => stopApp(app));

describe("permissions", () => {
  it("a role without clients.view cannot see clients", async () => {
    const { cookie } = await createUser(app, { username: "washer", permissions: ["jobs.view"] });
    const res = await app.inject({ method: "GET", url: "/api/clients", cookies: cookie });
    assert.equal(res.statusCode, 403);
    assert.equal(res.json().error, "forbidden");
  });

  it("a role with clients.view can see them, but not change them", async () => {
    const { cookie } = await createUser(app, { username: "viewer", permissions: ["clients.view"] });
    assert.equal((await app.inject({ method: "GET", url: "/api/clients", cookies: cookie })).statusCode, 200);
    const add = await app.inject({ method: "POST", url: "/api/clients", cookies: cookie, payload: { name: "X" } });
    assert.equal(add.statusCode, 403);
  });

  it("only owners manage accounts and roles", async () => {
    const { cookie } = await createUser(app, { username: "manager", permissions: ["clients.manage", "jobs.edit", "reports.view"] });
    assert.equal((await app.inject({ method: "GET", url: "/api/users", cookies: cookie })).statusCode, 403);
    assert.equal((await app.inject({ method: "GET", url: "/api/roles", cookies: cookie })).statusCode, 403);
    assert.equal((await app.inject({ method: "GET", url: "/api/users", cookies: owner })).statusCode, 200);
  });

  it("roles cannot get made-up permissions", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/roles",
      cookies: owner,
      payload: { name: "Hacker", permissions: ["everything"] },
    });
    assert.equal(res.statusCode, 400);
  });

  it("job history needs its own permission", async () => {
    const job = await createJob(app, owner);
    const { cookie: worker } = await createUser(app, { username: "worker", permissions: ["jobs.view"] });
    const { cookie: boss } = await createUser(app, { username: "boss", permissions: ["jobs.view", "jobs.history"] });

    const seenByWorker = (await app.inject({ method: "GET", url: `/api/jobs/${job.id}`, cookies: worker })).json();
    const seenByBoss = (await app.inject({ method: "GET", url: `/api/jobs/${job.id}`, cookies: boss })).json();
    assert.equal(seenByWorker.history, null, "no history without jobs.history");
    assert.ok(seenByBoss.history.length > 0, "history with jobs.history");
  });

  it("deleting a job needs jobs.delete", async () => {
    const job = await createJob(app, owner);
    const { cookie } = await createUser(app, { username: "editor", permissions: ["jobs.view", "jobs.edit"] });
    const res = await app.inject({ method: "DELETE", url: `/api/jobs/${job.id}`, cookies: cookie });
    assert.equal(res.statusCode, 403);
    assert.equal((await app.inject({ method: "GET", url: `/api/jobs/${job.id}`, cookies: owner })).statusCode, 200);
  });

  it("bad input gets a clear 400, not a crash", async () => {
    const res = await app.inject({ method: "POST", url: "/api/clients", cookies: owner, payload: { name: "" } });
    assert.equal(res.statusCode, 400);
    assert.equal(res.json().error, "validation");
  });
});
