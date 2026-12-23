// Retained implementation coverage: real guarded transport and handler/repository, synthetic HTTP only.
// The live entry point is disabled; deactivation.test.mjs checks that separate master gate.
import assert from "node:assert/strict";
import { test } from "node:test";
import { load, A, fakeTransport, submission } from "./test-support.mjs";
const origin = "https://vaaotbjrtndrtijfsfqs.supabase.co";
const publicKey = "sb_publishable_offline_test_only";
const flags = {
  DEV: true,
  PROD: false,
  MODE: "development",
  SSR: true,
  VITE_SUPABASE_URL: origin,
  VITE_SUPABASE_PROJECT_ID: "vaaotbjrtndrtijfsfqs",
  VITE_SUPABASE_PUBLISHABLE_KEY: publicKey,
};
async function fixture(file = "database.server.ts", serverEnv = {}, env = flags, backend) {
  const calls = [];
  const module = await load(file, {
    env,
    append:
      file === "handlers.server.ts"
        ? "\nexport { developmentOrderHandler as retainedHandler };"
        : "",
    globals: {
      process: { env: serverEnv },
      AbortSignal,
      TextDecoder,
      setTimeout,
      clearTimeout,
      fetch: async (request) => {
        calls.push(request);
        if (backend) return backend(request);
        return request.url.includes("/auth/v1/user")
          ? Response.json({ id: A, email_confirmed_at: "2026-12-01T00:00:00Z" })
          : Response.json([]);
      },
    },
  });
  return { module, calls };
}
test("read-only Auth and My Orders work without server-only environment variables or service secret", async () => {
  const { module, calls } = await fixture();
  const transport = module.orderTransport();
  assert.equal((await transport.verify("synthetic-customer-token")).id, A);
  const response = await transport.request(
    "customer_service_orders?select=id",
    {},
    "synthetic-customer-token",
  );
  assert.equal(response.status, 200);
  assert.equal(calls.length, 2);
  for (const request of calls) {
    assert.equal(new URL(request.url).origin, origin);
    assert.equal(request.headers.get("apikey"), publicKey);
    assert.equal(request.headers.get("Authorization"), "Bearer synthetic-customer-token");
    assert.equal(request.method, "GET");
  }
});
test("privileged lookup and creation fail closed without a service secret; no public-key fallback", async () => {
  const { module, calls } = await fixture();
  const transport = module.orderTransport();
  for (const init of [{}, { method: "POST", body: "{}" }])
    await assert.rejects(transport.request("service_orders?select=id", init), /unavailable/);
  assert.equal(calls.length, 0);
});
test("configured service credential is never sent for customer Auth or RLS reads", async () => {
  const { module, calls } = await fixture("database.server.ts", {
    SUPABASE_SECRET_KEY: "sb_secret_synthetic_test_only",
  });
  const transport = module.orderTransport();
  await transport.verify("synthetic-customer-token");
  await transport.request("customer_service_orders?select=id", {}, "synthetic-customer-token");
  assert.ok(
    calls.every(
      (r) =>
        r.headers.get("apikey") === publicKey &&
        !r.headers.get("Authorization").includes("sb_secret"),
    ),
  );
});
for (const [field, value] of Object.entries({
  SUPABASE_URL: "https://different-project.invalid",
  SUPABASE_PROJECT_ID: "different-project",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_different",
}))
  test("explicit conflicting server setting is rejected: " + field, async () => {
    const { module, calls } = await fixture("database.server.ts", { [field]: value });
    assert.throws(() => module.orderTransport(), /development safety/i);
    assert.equal(calls.length, 0);
  });
test("production and invalid browser destination cannot initialize the transport", async () => {
  for (const env of [
    { ...flags, DEV: false, PROD: true, MODE: "production" },
    { ...flags, VITE_SUPABASE_URL: "https://different-project.invalid" },
  ]) {
    const { module, calls } = await fixture("database.server.ts", {}, env);
    assert.throws(() => module.orderTransport());
    assert.equal(calls.length, 0);
  }
});
test("complete authenticated My Orders handler returns a real empty summary through the public-key RLS transport", async () => {
  const { module, calls } = await fixture("handlers.server.ts");
  const result = await module.retainedHandler(
    new Request("http://127.0.0.1:8080/api/service-orders", {
      headers: { Authorization: "Bearer synthetic-customer-token" },
    }),
  );
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), { orders: [], hasMore: false });
  assert.equal(calls.length, 2);
  assert.match(calls[1].url, /\/rest\/v1\/customer_service_orders\?/);
  assert.equal(result.headers.get("Cache-Control"), "private, no-store");
});
test("creation remains unavailable even with its flag enabled if the private credential is absent", async () => {
  const { module, calls } = await fixture("handlers.server.ts", {
    SERVICE_ORDER_CREATION_ENABLED: "true",
  });
  const catalogue = await module.retainedHandler(
    new Request("http://127.0.0.1:8080/api/service-orders/catalogue", {
      headers: { Authorization: "Bearer synthetic-customer-token" },
    }),
  );
  assert.equal((await catalogue.json()).creationEnabled, false);
  const before = calls.length;
  const response = await module.retainedHandler(
    new Request("http://127.0.0.1:8080/api/service-orders", {
      method: "POST",
      headers: {
        Origin: "http://127.0.0.1:8080",
        "Content-Type": "application/json",
        Authorization: "Bearer synthetic-customer-token",
      },
      body: "{}",
    }),
  );
  assert.equal(response.status, 503);
  assert.equal(calls.length, before);
});

test("modern server secret uses apikey only for privileged lookup and INSERT", async () => {
  const secret = "sb_secret_synthetic_test_only";
  const { module, calls } = await fixture("database.server.ts", { SUPABASE_SECRET_KEY: secret });
  const transport = module.orderTransport();
  await transport.request("service_orders?select=id");
  await transport.request("service_orders?select=id", { method: "POST", body: "{}" });
  assert.equal(calls.length, 2);
  for (const request of calls) {
    assert.equal(new URL(request.url).origin, origin);
    assert.equal(request.headers.get("apikey"), secret);
    assert.equal(request.headers.has("Authorization"), false);
    assert.equal(request.cache, "no-store");
    assert.equal(request.redirect, "error");
  }
  assert.equal(calls[1].headers.get("Prefer"), "return=representation");
});

for (const secret of [
  "",
  "sb_publishable_not_a_secret",
  "legacy.jwt.key",
  "sb_secret_bad\nheader",
  "sb_secret_" + "x".repeat(256),
])
  test(
    "invalid or legacy credential cannot open the write gate: " +
      JSON.stringify(secret.slice(0, 22)),
    async () => {
      const { module, calls } = await fixture("handlers.server.ts", {
        SUPABASE_SECRET_KEY: secret,
        SUPABASE_SERVICE_ROLE_KEY: "legacy.exposed.value",
        SERVICE_ORDER_CREATION_ENABLED: "true",
      });
      const response = await module.retainedHandler(
        new Request("http://127.0.0.1:8080/api/service-orders", {
          method: "POST",
          headers: {
            Origin: "http://127.0.0.1:8080",
            "Content-Type": "application/json",
            Authorization: "Bearer synthetic-customer-token",
          },
          body: "{}",
        }),
      );
      assert.equal(response.status, 503);
      assert.equal(calls.length, 0);
    },
  );

test("exposed legacy service-role environment is never used as a fallback", async () => {
  const { module, calls } = await fixture("database.server.ts", {
    SUPABASE_SERVICE_ROLE_KEY: "legacy.exposed.value",
  });
  assert.equal(module.hasOrderServerSecret(), false);
  await assert.rejects(module.orderTransport().request("service_orders?select=id"), /unavailable/);
  assert.equal(calls.length, 0);
});

test("a modern secret alone never enables creation without the explicit write flag", async () => {
  const { module, calls } = await fixture("handlers.server.ts", {
    SUPABASE_SECRET_KEY: "sb_secret_synthetic_test_only",
  });
  const response = await module.retainedHandler(
    new Request("http://127.0.0.1:8080/api/service-orders", {
      method: "POST",
      headers: {
        Origin: "http://127.0.0.1:8080",
        "Content-Type": "application/json",
        Authorization: "Bearer synthetic-customer-token",
      },
      body: "{}",
    }),
  );
  assert.equal(response.status, 503);
  assert.equal(calls.length, 0);
});

async function completeFixture(extraEnvironment = {}) {
  const store = fakeTransport();
  const environment = {
    SUPABASE_SECRET_KEY: "sb_secret_synthetic_test_only",
    SERVICE_ORDER_CREATION_ENABLED: "true",
    SERVICE_ORDER_APPROVED_FIXTURE: "fresher-s1",
    ...extraEnvironment,
  };
  const { module, calls } = await fixture(
    "handlers.server.ts",
    environment,
    flags,
    async (request) => {
      const url = new URL(request.url);
      const token = request.headers.get("Authorization")?.slice(7);
      if (url.pathname === "/auth/v1/user") return Response.json(await store.verify(token));
      if (!token) {
        assert.equal(request.headers.get("apikey"), environment.SUPABASE_SECRET_KEY);
        assert.equal(request.headers.has("Authorization"), false);
      } else assert.equal(request.headers.get("apikey"), publicKey);
      const result = await store.request(
        url.pathname.slice("/rest/v1/".length) + url.search,
        {
          method: request.method,
          ...(request.method === "POST" ? { body: await request.text() } : {}),
        },
        token,
      );
      return Response.json(result.data, { status: result.status });
    },
  );
  const catalogue = await load("catalogue.server.ts");
  const offering = catalogue.serverCatalogue().find((o) => o.key === "resume-creation:fresher");
  const input = submission(offering, {
    name: "CA2 Test Customer",
    email: "ca2.fresher.s1@example.invalid",
    requirements: "Fictional resume creation test for a software fresher.",
  });
  const send = (body, account = "synthetic-A") =>
    module.retainedHandler(
      new Request("http://127.0.0.1:8080/api/service-orders", {
        method: "POST",
        headers: {
          Origin: "http://127.0.0.1:8080",
          "Content-Type": "application/json",
          Authorization: "Bearer " + account,
        },
        body: JSON.stringify(body),
      }),
    );
  return { module, calls, store, input, send };
}

test("complete modern-key handler confirms the ₹499 fixture by readback and isolates My Orders", async () => {
  const { module, store, input, send } = await completeFixture();
  const response = await send(input);
  assert.equal(response.status, 200);
  const receipt = await response.json();
  assert.equal(receipt.confirmed, true);
  assert.equal(receipt.order.basePaise, 49900);
  assert.equal(store.records.size, 1);
  assert.equal([...store.records.values()][0].customer_user_id, A);
  assert.equal(store.calls.filter((c) => c.method === "POST").length, 1);
  for (const [account, count] of [
    ["synthetic-A", 1],
    ["synthetic-B", 0],
  ]) {
    const result = await module.retainedHandler(
      new Request("http://127.0.0.1:8080/api/service-orders", {
        headers: { Authorization: "Bearer " + account },
      }),
    );
    assert.equal(result.status, 200);
    const data = await result.json();
    assert.equal(data.orders.length, count);
    if (count) assert.equal(data.orders[0].reference, receipt.order.reference);
  }
});

test("approved fixture catalogue enables A only while B retains owner-scoped reading", async () => {
  const { module, store } = await completeFixture();
  for (const [account, enabled] of [
    ["synthetic-A", true],
    ["synthetic-B", false],
  ]) {
    const response = await module.retainedHandler(
      new Request("http://127.0.0.1:8080/api/service-orders/catalogue", {
        headers: { Authorization: "Bearer " + account },
      }),
    );
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.creationEnabled, enabled);
    assert.equal(data.testAccountRequired, !enabled);
    assert.equal(data.testIdentity, account === "synthetic-A" ? "A" : "B");
    assert.equal(data.fixtureConfiguration, "approved");
  }
  assert.equal(store.records.size, 0);
});

test("invalid operator fixture configuration is distinguished from a wrong authenticated account", async () => {
  const { module, store } = await completeFixture({
    SERVICE_ORDER_APPROVED_FIXTURE: "unsupported",
  });
  const response = await module.retainedHandler(
    new Request("http://127.0.0.1:8080/api/service-orders/catalogue", {
      headers: { Authorization: "Bearer synthetic-A" },
    }),
  );
  const data = await response.json();
  assert.equal(data.testIdentity, "A");
  assert.equal(data.fixtureConfiguration, "invalid");
  assert.equal(data.creationEnabled, false);
  assert.equal(data.testAccountRequired, true);
  assert.equal(JSON.stringify(data).includes("unsupported"), false);
  assert.equal(store.records.size, 0);
});

for (const [name, changes, account] of [
  ["wrong account", {}, "synthetic-B"],
  ["different name", { name: "Other Fictional Customer" }, "synthetic-A"],
  ["different contact", { email: "other@example.invalid" }, "synthetic-A"],
  ["different requirements", { requirements: "Other fictional requirements." }, "synthetic-A"],
  ["different service", { offering: "resume-creation:experienced" }, "synthetic-A"],
])
  test("approved single-record gate rejects " + name + " before database mutations", async () => {
    const { store, input, send } = await completeFixture();
    const response = await send({ ...input, ...changes }, account);
    assert.equal(response.status, 400);
    assert.equal(store.records.size, 0);
    assert.equal(store.calls.length, 0);
  });
