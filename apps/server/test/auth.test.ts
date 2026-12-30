// Logging in, the first start with the default "admin" account,
// and new accounts that must replace the starter password.
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { startApp, stopApp, type TestApp } from "./helpers.js";

const STARTER = "a1234567890";
let app: TestApp;

before(async () => {
  app = await startApp();
});
after(() => stopApp(app));

// Logs in and returns the session cookie (or the failed response).
async function login(username: string, password: string) {
  const res = await app.inject({ method: "POST", url: "/api/auth/login", payload: { username, password } });
  const session = res.cookies.find((c) => c.name === "session");
  const cookies: Record<string, string> = session ? { session: session.value } : {};
  return { res, cookies };
}

describe("login", () => {
  it("rejects a wrong password and an unknown login with the same answer", async () => {
    const wrongPassword = await login("admin", "wrong-password");
    const unknownUser = await login("nobody", "wrong-password");
    assert.equal(wrongPassword.res.statusCode, 401);
    assert.equal(unknownUser.res.statusCode, 401);
    // The same error, so nobody can find out which logins exist.
    assert.deepEqual(wrongPassword.res.json(), unknownUser.res.json());
  });

  it("keeps the session in an httpOnly cookie", async () => {
    const { res } = await login("admin", STARTER);
    assert.equal(res.statusCode, 200);
    const cookie = res.cookies.find((c) => c.name === "session");
    assert.ok(cookie, "session cookie set");
    assert.equal(cookie.httpOnly, true);
  });

  it("stops guessing passwords after 10 tries", async () => {
    for (let i = 0; i < 10; i++) {
      assert.equal((await login("guess-me", `password-${i}`)).res.statusCode, 401);
    }
    const blocked = await login("guess-me", "password-10");
    assert.equal(blocked.res.statusCode, 429);
    assert.equal(blocked.res.json().error, "too_many_attempts");
    // Other logins are not blocked by it.
    assert.equal((await login("someone-else", "x")).res.statusCode, 401);
  });

  it("refuses requests without a session", async () => {
    const res = await app.inject({ method: "GET", url: "/api/jobs" });
    assert.equal(res.statusCode, 401);
  });

  it("refuses a forged session", async () => {
    const res = await app.inject({ method: "GET", url: "/api/auth/me", cookies: { session: "not-a-real-token" } });
    assert.equal(res.statusCode, 401);
  });
});

describe("first start with the default admin account", () => {
  let cookies: Record<string, string>;

  before(async () => {
    ({ cookies } = await login("admin", STARTER));
  });

  it("must complete the profile before using the app", async () => {
    const me = await app.inject({ method: "GET", url: "/api/auth/me", cookies });
    assert.equal(me.json().mustCompleteProfile, true);
    const clients = await app.inject({ method: "GET", url: "/api/clients", cookies });
    assert.equal(clients.statusCode, 403);
    assert.equal(clients.json().error, "profile_incomplete");
  });

  it("cannot keep the starter password", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/complete-profile",
      cookies,
      payload: { firstName: "Ewa", lastName: "Nowak", username: "enowak", password: STARTER, passwordRepeat: STARTER },
    });
    assert.equal(res.statusCode, 400);
  });

  it("logs in with the new login and password afterwards", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/complete-profile",
      cookies,
      payload: { firstName: "Ewa", lastName: "Nowak", username: "enowak", password: "nowe-haslo-123", passwordRepeat: "nowe-haslo-123" },
    });
    assert.equal(res.statusCode, 200);

    assert.equal((await login("admin", STARTER)).res.statusCode, 401, "the old login is gone");
    const fresh = await login("enowak", "nowe-haslo-123");
    assert.equal(fresh.res.statusCode, 200);
    const clients = await app.inject({ method: "GET", url: "/api/clients", cookies: fresh.cookies });
    assert.equal(clients.statusCode, 200);
  });
});

describe("accounts made by the owner", () => {
  let owner: Record<string, string>;

  before(async () => {
    ({ cookies: owner } = await login("enowak", "nowe-haslo-123"));
  });

  it("need a role (or to be owners)", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/users",
      cookies: owner,
      payload: { firstName: "Jan", lastName: "Kowal", username: "jkowal" },
    });
    assert.equal(res.statusCode, 400);
    assert.equal(res.json().error, "role_required");
  });

  it("start with the starter password, which must be changed first", async () => {
    const role = await app.inject({
      method: "POST",
      url: "/api/roles",
      cookies: owner,
      payload: { name: "Myjnia", permissions: ["jobs.view"] },
    });
    assert.equal(role.statusCode, 201);
    const created = await app.inject({
      method: "POST",
      url: "/api/users",
      cookies: owner,
      payload: { firstName: "Jan", lastName: "Kowal", username: "jkowal", roleId: role.json().id },
    });
    assert.equal(created.statusCode, 201);
    assert.equal("passwordHash" in created.json(), false, "the password hash never leaves the server");

    const { cookies } = await login("jkowal", STARTER);
    const blocked = await app.inject({ method: "GET", url: "/api/jobs", cookies });
    assert.equal(blocked.json().error, "password_change_required");

    const changed = await app.inject({
      method: "POST",
      url: "/api/auth/change-password",
      cookies,
      payload: { password: "haslo-jana-1", passwordRepeat: "haslo-jana-1" },
    });
    assert.equal(changed.statusCode, 200);
  });

  it("cannot log in once deactivated", async () => {
    const { cookies } = await login("jkowal", "haslo-jana-1");
    const list = await app.inject({ method: "GET", url: "/api/users", cookies: owner });
    const jan = list.json().find((u: { username: string }) => u.username === "jkowal");

    await app.inject({ method: "PATCH", url: `/api/users/${jan.id}`, cookies: owner, payload: { active: false } });

    assert.equal((await login("jkowal", "haslo-jana-1")).res.statusCode, 401);
    // A session opened before is cut off too.
    const me = await app.inject({ method: "GET", url: "/api/auth/me", cookies });
    assert.equal(me.statusCode, 401);
  });
});
