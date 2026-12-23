import assert from "node:assert/strict";
import { test } from "node:test";
import { load, submission, fakeTransport, owner, A, B, production } from "./test-support.mjs";
const { serverCatalogue } = await load("catalogue.server.ts");
const offerings = serverCatalogue();
const mod = await load("handlers.server.ts");
const origin = "http://127.0.0.1:8080";
let clock = Date.now();
function harness(enabled = true, t = fakeTransport(), m = mod) {
  let initialized = 0;
  clock += 61000;
  return {
    t,
    get initialized() {
      return initialized;
    },
    handler: m.createOrderHandler({
      transport: () => {
        initialized++;
        return t;
      },
      enabled: () => enabled,
      now: () => clock,
    }),
  };
}
function req(path = "", options = {}) {
  return new Request(origin + "/api/service-orders" + path, {
    headers: { Authorization: "Bearer synthetic-A", ...options.headers },
    ...options,
    ...(options.headers ? { headers: options.headers } : {}),
  });
}
function post(body = submission(offerings[0]), headers = {}) {
  return req("", {
    method: "POST",
    headers: {
      Authorization: "Bearer synthetic-A",
      Origin: origin,
      "Content-Type": "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
  });
}
test("disabled write gate refuses creation without initializing privileged transport", async () => {
  const h = harness(false);
  const r = await h.handler(post());
  assert.equal(r.status, 503);
  assert.equal(h.initialized, 0);
  assert.equal(h.t.records.size, 0);
});
test("verified development account can create and receive sanitized confirmed receipt", async () => {
  const h = harness();
  const r = await h.handler(post());
  assert.equal(r.status, 200);
  const data = await r.json();
  assert.equal(data.confirmed, true);
  assert.equal(data.order.paymentState, "unpaid");
  assert.doesNotMatch(
    JSON.stringify(data),
    /alex|invalid|contact_email|customer_user_id|synthetic-A/i,
  );
});
for (const id of [null, "unknown", "33333333-3333-4333-8333-333333333333"])
  test("reject non-approved authenticated identity " + id, async () => {
    const t = fakeTransport();
    t.verify = async () => ({ id, email_confirmed_at: owner().verifiedAt });
    const h = harness(true, t);
    assert.equal((await h.handler(post())).status, 401);
    assert.equal(t.records.size, 0);
  });
for (const confirmed of [null, "", false, "bad-date"])
  test("reject unconfirmed account " + confirmed, async () => {
    const t = fakeTransport();
    t.verify = async () => ({ id: A, email_confirmed_at: confirmed });
    const h = harness(true, t);
    assert.equal((await h.handler(post())).status, 401);
    assert.equal(t.records.size, 0);
  });
for (const header of [null, "", "Basic synthetic", "Bearer ", "Bearer a b"])
  test("reject missing or malformed authorization " + header, async () => {
    const h = harness();
    const headers = { Origin: origin, "Content-Type": "application/json" };
    if (header !== null) headers.Authorization = header;
    assert.equal((await h.handler(req("", { method: "POST", headers, body: "{}" }))).status, 401);
    assert.equal(h.t.records.size, 0);
  });
for (const foreign of ["http://localhost:8080", "https://outside.invalid", "null", ""])
  test("reject foreign/missing POST origin " + foreign, async () => {
    const h = harness();
    assert.equal((await h.handler(post(undefined, { Origin: foreign }))).status, 403);
    assert.equal(h.initialized, 0);
  });
test("reject cross-site GET before auth or catalogue access", async () => {
  const h = harness();
  assert.equal(
    (
      await h.handler(
        req("/catalogue", {
          headers: { Authorization: "Bearer synthetic-A", "Sec-Fetch-Site": "cross-site" },
        }),
      )
    ).status,
    403,
  );
  assert.equal(h.initialized, 0);
});
test("reject incorrect content type before auth or body processing", async () => {
  const h = harness();
  assert.equal((await h.handler(post(undefined, { "Content-Type": "text/plain" }))).status, 415);
  assert.equal(h.initialized, 0);
});
test("reject invalid JSON, oversized bodies and forged pricing without inserting", async () => {
  for (const body of [
    "{",
    JSON.stringify({ ...submission(offerings[0]), requirements: "x".repeat(17000) }),
    JSON.stringify({ ...submission(offerings[0]), price: 1 }),
  ]) {
    const h = harness();
    const r = await h.handler(
      req("", {
        method: "POST",
        headers: {
          Authorization: "Bearer synthetic-A",
          Origin: origin,
          "Content-Type": "application/json",
        },
        body,
      }),
    );
    assert.ok([400, 413].includes(r.status));
    assert.equal(h.t.records.size, 0);
  }
});
test("API never echoes unexpected exception details", async () => {
  const t = fakeTransport();
  t.verify = async () => {
    throw Error("PRIVATE_TOKEN_CANDIDATE_DETAILS");
  };
  const h = harness(true, t);
  const r = await h.handler(post());
  assert.equal(r.status, 503);
  assert.doesNotMatch(await r.text(), /PRIVATE_TOKEN|CANDIDATE_DETAILS|stack/);
  assert.equal(t.records.size, 0);
});
test("auth-bound safe owner lists remain separate in both directions", async () => {
  const h = harness();
  await h.handler(post());
  const a = await h.handler(req());
  const b = await h.handler(req("", { headers: { Authorization: "Bearer synthetic-B" } }));
  assert.equal((await a.json()).orders.length, 1);
  assert.equal((await b.json()).orders.length, 0);
});
test("catalogue response supplies server snapshot and separate write availability", async () => {
  const h = harness(false);
  const r = await h.handler(req("/catalogue"));
  const d = await r.json();
  assert.equal(d.offerings.length, 6);
  assert.equal(d.creationEnabled, false);
  assert.equal(h.t.records.size, 0);
});
test("private API uses no-store/noindex and no cross-origin grant", async () => {
  const h = harness();
  const r = await h.handler(req());
  assert.equal(r.headers.get("Cache-Control"), "private, no-store");
  assert.equal(r.headers.get("X-Robots-Tag"), "noindex, nofollow");
  assert.equal(r.headers.get("Access-Control-Allow-Origin"), null);
});
test("production and foreign-host requests cannot initialize transport", async () => {
  const prod = await load("handlers.server.ts", { env: production });
  const h = harness(true, fakeTransport(), prod);
  assert.equal((await h.handler(post())).status, 404);
  assert.equal(h.initialized, 0);
  const local = harness();
  assert.equal(
    (await local.handler(new Request("https://careeralerts.co.in/api/service-orders"))).status,
    404,
  );
  assert.equal(local.initialized, 0);
});
test("unknown API paths and personal query strings are refused", async () => {
  for (const path of ["/arbitrary", "?email=fictional", "/catalogue?offering=private"]) {
    const h = harness();
    assert.equal((await h.handler(req(path))).status, 404);
    assert.equal(h.initialized, 0);
  }
});
test("mutation methods outside GET/POST are denied", async () => {
  for (const method of ["PUT", "PATCH", "DELETE", "OPTIONS"]) {
    const h = harness();
    const r = await h.handler(req("", { method }));
    assert.equal(r.status, 405);
    assert.equal(h.initialized, 0);
  }
});
test("per-user bounded development rate limit stops repeated mutation submissions", async () => {
  const h = harness();
  for (let i = 0; i < 10; i++) assert.equal((await h.handler(post())).status, 200);
  assert.equal((await h.handler(post())).status, 429);
  assert.equal(h.t.records.size, 1);
});
