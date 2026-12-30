// The vehicle intake protocol: mileage and fuel are needed to sign,
// and a signed protocol can no longer be changed – by the API or in the database.
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createJob, createUser, pool, SIGNATURE, startApp, stopApp, type TestApp } from "./helpers.js";

let app: TestApp;
let owner: Record<string, string>;
let jobId: string;

before(async () => {
  app = await startApp();
  ({ cookie: owner } = await createUser(app, { username: "owner", isOwner: true }));
  ({ id: jobId } = await createJob(app, owner));
});
after(() => stopApp(app));

const saveIntake = (payload: object) =>
  app.inject({ method: "PUT", url: `/api/jobs/${jobId}/intake`, cookies: owner, payload });
const sign = () =>
  app.inject({ method: "PUT", url: `/api/jobs/${jobId}/intake/signature`, cookies: owner, payload: { image: SIGNATURE } });

describe("intake protocol", () => {
  it("cannot be signed without mileage and fuel level", async () => {
    let res = await sign();
    assert.equal(res.statusCode, 400);
    assert.equal(res.json().error, "intake_incomplete");

    await saveIntake({ mileage: 120500 });
    res = await sign();
    assert.equal(res.json().error, "intake_incomplete", "fuel is still missing");
  });

  it("rejects a signature that is not a PNG image", async () => {
    await saveIntake({ mileage: 120500, fuel: 2 });
    const res = await app.inject({
      method: "PUT",
      url: `/api/jobs/${jobId}/intake/signature`,
      cookies: owner,
      payload: { image: "data:image/png;base64," + Buffer.from("<script>").toString("base64") },
    });
    assert.equal(res.statusCode, 400);
  });

  it("is signed once mileage and fuel are filled in", async () => {
    await saveIntake({ mileage: 120500, fuel: 2, damage: "Rysa na drzwiach", items: "Fotelik" });
    const res = await sign();
    assert.equal(res.statusCode, 200);
    assert.ok(res.json().signedAt);
  });

  it("cannot be changed or signed again after signing", async () => {
    const change = await saveIntake({ mileage: 1, fuel: 4 });
    assert.equal(change.statusCode, 409);
    assert.equal(change.json().error, "protocol_signed");
    assert.equal((await sign()).statusCode, 409);

    const saved = await app.inject({ method: "GET", url: `/api/jobs/${jobId}/intake`, cookies: owner });
    assert.equal(saved.json().mileage, 120500, "nothing was changed");
  });

  it("is locked in the database itself, too", async () => {
    // Even a direct UPDATE (a bug or a manual query) is stopped by the trigger.
    await assert.rejects(pool.query("UPDATE job_intakes SET mileage = 1 WHERE job_id = $1", [jobId]), /signed/i);
  });

  it("can be downloaded as a PDF", async () => {
    const res = await app.inject({ method: "GET", url: `/api/jobs/${jobId}/protocol.pdf?download=1`, cookies: owner });
    assert.equal(res.statusCode, 200);
    assert.equal(res.headers["content-type"], "application/pdf");
    assert.match(String(res.headers["content-disposition"]), /^attachment; filename="protokol-TE12345-\d{4}-\d{2}-\d{2}\.pdf"$/);
    assert.equal(res.rawPayload.subarray(0, 5).toString(), "%PDF-");
  });

  it("needs jobs.edit to fill in", async () => {
    const { cookie } = await createUser(app, { username: "viewer", permissions: ["jobs.view"] });
    const res = await app.inject({ method: "PUT", url: `/api/jobs/${jobId}/intake`, cookies: cookie, payload: { mileage: 5 } });
    assert.equal(res.statusCode, 403);
  });
});
