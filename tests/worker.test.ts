import { fixture } from "./db";
import { test } from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const worker = (await import(pathToFileURL(resolve("worker/index.mjs")).href))
  .default;
const here = "https://ember.test";
const headers = { "oai-authenticated-user-id": "test-only-visitor" };
const remote = { EMBER_ADMIN_ORIGIN: "https://gateway.example.invalid" };
test("Student password is bound to the private visitor and limited", async () => {
  const DB = fixture();
  const send = async (
    action: string,
    password = "test-password-example",
    id = "test",
  ) =>
    (
      await worker.fetch(
        new Request(here + "/api/site/" + action, {
          method: "POST",
          headers: {
            "oai-authenticated-user-id": id,
            Origin: here,
            "X-Ember": "1",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ email: "test@example.invalid", password }),
        }),
        { DB },
      )
    ).status;
  assert.equal(await send("login", undefined, ""), 401);
  assert.equal(await send("register"), 200);
  assert.equal(await send("register"), 403);
  assert.equal(await send("login", "wrong-password"), 403);
  assert.equal(await send("login", undefined, "other"), 403);
  assert.equal(await send("login"), 200);
  for (let i = 0; i < 8; i++) await send("login");
  assert.equal(await send("login"), 429);
});
test("Site access never grants owner privileges", async () => {
  const forged = {
    ...headers,
    Authorization: "Bearer synthetic",
    Cookie: "role=admin",
    "x-admin": "true",
  };
  for (const path of [
    "admin/overview",
    "admin/overview?owner=true",
    "admin/users/export",
    "admin/resources",
    "auth/login",
    "auth/signup",
    "ADMIN/overview",
  ]) {
    const res = await worker.fetch(
      new Request(here + "/api/" + path, { headers: forged }),
      {},
    );
    assert.equal(res.status, 403);
  }
  const config = await worker.fetch(
    new Request(here + "/api/config", { headers }),
    {},
  );
  assert.equal((await config.json()).admin, false);
});
test("Only explicitly allowed methods and same-origin owner submissions can reach the gateway", async (t) => {
  const proxy = t.mock.method(globalThis, "fetch", async () =>
    Response.json({}),
  );
  for (const [route, method, origin, body] of [
    ["auth/login", "POST", "https://other.test", '{"owner":true}'],
    ["auth/login", "POST", here, '{"owner":false}'],
    ["auth/signup", "POST", here, "{}"],
    ["admin/users", "GET", here, undefined],
    ["admin/resources", "GET", here, undefined],
    ["admin/overview?query=1", "GET", here, undefined],
    ["admin/overview", "DELETE", here, "{}"],
  ] as const) {
    const res = await worker.fetch(
      new Request(here + "/api/" + route, {
        headers: {
          ...headers,
          Origin: origin,
          "X-Ember": "1",
          "Content-Type": "application/json",
        },
        method,
        body,
      }),
      remote,
    );
    assert.ok([403, 405].includes(res.status));
  }
  assert.equal(proxy.mock.callCount(), 0);
});
test("Forward only the owner cookie and reject unsafe cookie attributes", async (t) => {
  const cookie = "__Host-ember=" + "a".repeat(48);
  const url = here + "/api/admin/overview";
  const send = () =>
    worker.fetch(
      new Request(url, {
        headers: {
          ...headers,
          Authorization: "Bearer test",
          Cookie: "unrelated=test; " + cookie,
        },
      }),
      remote,
    );
  let checked = false;
  const proxy = t.mock.method(
    globalThis,
    "fetch",
    async (input: string, opts: RequestInit) => {
      assert.equal(input, remote.EMBER_ADMIN_ORIGIN + "/api/admin/overview");
      const h = new Headers(opts.headers);
      assert.equal(h.get("Cookie"), cookie);
      assert.equal(h.get("Authorization"), null);
      assert.equal(h.get("oai-authenticated-user-id"), null);
      checked = true;
      return Response.json(
        { users: 3 },
        { headers: { "Set-Cookie": cookie + "; Path=/" } },
      );
    },
  );
  const res = await send();
  assert.equal(res.status, 200);
  assert.equal(checked, true);
  assert.equal(res.headers.get("Set-Cookie"), null);
  assert.equal(res.headers.get("Cache-Control"), "no-store");
  const secure = cookie + "; HttpOnly; Path=/; SameSite=strict; Secure";
  proxy.mock.mockImplementationOnce(async () =>
    Response.json({ users: 3 }, { headers: { "Set-Cookie": secure } }),
  );
  const next = await send();
  assert.equal(next.headers.get("Set-Cookie"), secure);
});
