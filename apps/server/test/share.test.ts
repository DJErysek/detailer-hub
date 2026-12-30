// The status link for the client: works without logging in, shows only
// what the client should see, and stops working once turned off.
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createJob, createUser, SIGNATURE, startApp, stopApp, type TestApp } from "./helpers.js";

let app: TestApp;
let owner: Record<string, string>;
let job: { id: string; number: number };
let token: string;

before(async () => {
  app = await startApp();
  ({ cookie: owner } = await createUser(app, { username: "owner", isOwner: true }));
  job = await createJob(app, owner);
});
after(() => stopApp(app));

const publicStatus = (t: string) => app.inject({ method: "GET", url: `/api/public/status/${t}` });

describe("client status link", () => {
  it("is long and random, and stays the same when asked for again", async () => {
    const first = await app.inject({ method: "POST", url: `/api/jobs/${job.id}/share`, cookies: owner });
    assert.equal(first.statusCode, 200);
    token = first.json().token;
    assert.match(token, /^[A-Za-z0-9_-]{32}$/);
    const second = await app.inject({ method: "POST", url: `/api/jobs/${job.id}/share`, cookies: owner });
    assert.equal(second.json().token, token);
  });

  it("opens without logging in and shows the car, services and progress", async () => {
    const res = await publicStatus(token); // no cookie
    assert.equal(res.statusCode, 200);
    assert.equal(res.headers["cache-control"], "no-store");
    const data = res.json();
    assert.equal(data.status, "new");
    assert.equal(data.vehicle.plate, "TE 12345");
    assert.equal(data.total, 45000);
    assert.equal(data.items.length, 2);
  });

  it("does not show anything meant only for the studio", async () => {
    const body = (await publicStatus(token)).body;
    for (const secret of ["Anna Testowa", "500 600 700", "Notatka tylko dla warsztatu", job.id, "owner"]) {
      assert.ok(!body.includes(secret), `leaks "${secret}"`);
    }
    const data = JSON.parse(body);
    assert.equal(data.number, undefined, "no job number");
    assert.equal(data.client, undefined);
  });

  it("follows status changes", async () => {
    await app.inject({ method: "PATCH", url: `/api/jobs/${job.id}/status`, cookies: owner, payload: { status: "in_progress" } });
    const data = (await publicStatus(token)).json();
    assert.equal(data.status, "in_progress");
    assert.equal(data.events.at(-1).status, "in_progress");
    assert.deepEqual(Object.keys(data.events.at(-1)).sort(), ["at", "status"], "no names of employees");
  });

  it("gives the protocol only once it is signed", async () => {
    const pdf = () => app.inject({ method: "GET", url: `/api/public/status/${token}/protocol.pdf` });
    assert.equal((await pdf()).statusCode, 404);

    await app.inject({ method: "PUT", url: `/api/jobs/${job.id}/intake`, cookies: owner, payload: { mileage: 90000, fuel: 3 } });
    await app.inject({ method: "PUT", url: `/api/jobs/${job.id}/intake/signature`, cookies: owner, payload: { image: SIGNATURE } });
    const res = await pdf();
    assert.equal(res.statusCode, 200);
    assert.equal(res.headers["content-type"], "application/pdf");
  });

  it("answers 404 for made-up links", async () => {
    assert.equal((await publicStatus("A".repeat(32))).statusCode, 404);
    assert.equal((await publicStatus("short")).statusCode, 404);
    assert.equal((await publicStatus("' OR 1=1 --")).statusCode, 404);
  });

  it("can only be made by someone with jobs.edit", async () => {
    const { cookie } = await createUser(app, { username: "viewer", permissions: ["jobs.view"] });
    const res = await app.inject({ method: "POST", url: `/api/jobs/${job.id}/share`, cookies: cookie });
    assert.equal(res.statusCode, 403);
  });

  it("stops working when turned off, and a new one has a new address", async () => {
    const off = await app.inject({ method: "DELETE", url: `/api/jobs/${job.id}/share`, cookies: owner });
    assert.ok(off.statusCode < 300);
    assert.equal((await publicStatus(token)).statusCode, 404);

    const again = await app.inject({ method: "POST", url: `/api/jobs/${job.id}/share`, cookies: owner });
    assert.notEqual(again.json().token, token);
  });
});
