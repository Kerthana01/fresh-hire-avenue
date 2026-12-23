// Synthetic HTTP exchanges only: real provider calls are forbidden in this suite.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";
import ts from "typescript";

const previousFetch = globalThis.fetch;
let accidentalNetwork = 0;
globalThis.fetch = () => {
  accidentalNetwork++;
  throw new Error("Offline contact test.");
};
after(() => {
  globalThis.fetch = previousFetch;
  assert.equal(accidentalNetwork, 0);
});
async function load(path, dependencies = {}) {
  const context = createContext({
    Request,
    Response,
    Headers,
    URL,
    AbortSignal,
    AbortController,
    TextDecoder,
    TextEncoder,
    crypto: globalThis.crypto,
    setTimeout,
    clearTimeout,
  });
  const module = new SourceTextModule(
    ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    {
      context,
      initializeImportMeta: (meta) => {
        meta.env = { DEV: true, PROD: false, MODE: "development" };
      },
    },
  );
  await module.link((name) => {
    const values = dependencies[name];
    assert.ok(values, "Unexpected offline dependency: " + name);
    return new SyntheticModule(
      Object.keys(values),
      function () {
        for (const [key, value] of Object.entries(values)) this.setExport(key, value);
      },
      { context },
    );
  });
  await module.evaluate();
  return module.namespace;
}
const model = await load("./contact.ts");
const server = await load("./contact-delivery.server.ts", { "./contact": model });
const client = await load("./contact-delivery-http.ts", { "./contact": model });
const plain = (value) => JSON.parse(JSON.stringify(value));
const draft = () => ({
  topic: "general",
  name: "Fictional Reader",
  email: "reader@example.invalid",
  subject: "Synthetic test",
  message: "Fictional contact enquiry. No real customer details.",
});
const id = (n = 1) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
function request({
  payload = {},
  method = "POST",
  headers = {},
  url = "http://127.0.0.1:8080/api/contact",
  raw,
} = {}) {
  return new Request(url, {
    method,
    headers: { Origin: "http://127.0.0.1:8080", "Content-Type": "application/json", ...headers },
    ...(method === "POST"
      ? { body: raw ?? JSON.stringify({ ...draft(), website: "", requestId: id(), ...payload }) }
      : {}),
  });
}
function fixture({
  config = { enabled: true, formId: "offline123" },
  environment = { DEV: true, PROD: false, MODE: "development" },
  response,
} = {}) {
  const calls = [],
    clock = { value: 1000000 };
  const handler = server.createContactHandler({
    config: () => config,
    environment,
    now: () => clock.value,
    fetcher: async (url, init) => {
      calls.push({ url, init });
      return response
        ? response(url, init)
        : Response.json({ ok: true, next: "/thanks?language=en" });
    },
  });
  return { calls, clock, handler };
}

test("missing configuration keeps the live adapter off and exposes no form ID", async () => {
  for (const config of [
    { enabled: false, formId: "offline123" },
    { enabled: true, formId: "" },
    { enabled: true, formId: "https://evil.invalid" },
  ]) {
    const f = fixture({ config });
    assert.deepEqual(await (await f.handler(request({ method: "GET" }))).json(), {
      enabled: false,
    });
    assert.equal((await f.handler(request())).status, 503);
    assert.equal(f.calls.length, 0);
  }
});

test("approved local form configuration never enables production delivery", async () => {
  assert.ok(Object.isFrozen(server.contactDeliveryConfig));
  assert.equal(server.contactDeliveryConfig.formId, "maejlbnw");
  assert.equal(server.contactDeliveryConfig.enabled, true);
  const f = fixture({
    config: server.contactDeliveryConfig,
    environment: { DEV: false, PROD: true, MODE: "production" },
  });
  assert.equal((await f.handler(request({ method: "GET" }))).status, 404);
  assert.equal((await f.handler(request())).status, 404);
  assert.equal(f.calls.length, 0);
});

test("production, other hosts, ports, noncanonical paths and query strings never reach Formspree", async () => {
  for (const environment of [
    { DEV: false, PROD: true, MODE: "production" },
    { DEV: true, PROD: true, MODE: "development" },
    { DEV: true, PROD: false, MODE: "unknown" },
  ]) {
    const f = fixture({ environment });
    assert.equal((await f.handler(request())).status, 404);
    assert.equal(f.calls.length, 0);
  }
  for (const url of [
    "https://careeralerts.co.in/api/contact",
    "http://localhost:8080/api/contact",
    "http://127.0.0.1:8081/api/contact",
    "http://127.0.0.1:8080/api/contact/",
    "http://127.0.0.1:8080/api/contact?message=private",
  ]) {
    const f = fixture();
    assert.equal((await f.handler(request({ url }))).status, 404);
    assert.equal(f.calls.length, 0);
  }
});

test("cross-origin requests and unsupported methods/content types fail before transport", async () => {
  for (const options of [
    { headers: { Origin: "https://evil.invalid" } },
    { headers: { "Sec-Fetch-Site": "cross-site" } },
    { headers: { "Content-Type": "text/plain" } },
    { method: "DELETE" },
  ]) {
    const f = fixture();
    const result = await f.handler(request(options));
    assert.ok([403, 405, 415].includes(result.status));
    assert.equal(f.calls.length, 0);
  }
});

test("untrusted payload types, unknown fields, header controls and invalid references are rejected", async () => {
  for (const payload of [
    { name: null },
    { email: {} },
    { topic: "unknown" },
    { subject: "bad\r\nBcc:unapproved" },
    { message: "a".repeat(2001) },
    { requestId: "not-a-uuid" },
    { to: "other@example.invalid" },
    { website: null },
  ]) {
    const f = fixture();
    assert.equal((await f.handler(request({ payload }))).status, 422);
    assert.equal(f.calls.length, 0);
  }
});

test("malformed JSON and oversized streamed or declared bodies cannot reach the provider", async () => {
  for (const options of [
    { raw: "{" },
    { raw: "x".repeat(16385) },
    { headers: { "Content-Length": "100000" } },
  ]) {
    const f = fixture();
    assert.ok([400, 413].includes((await f.handler(request(options))).status));
    assert.equal(f.calls.length, 0);
  }
});

test("honeypot rejects spam without a false receipt or a provider call", async () => {
  const f = fixture(),
    response = await f.handler(request({ payload: { website: "https://spam.invalid" } }));
  assert.equal(response.status, 422);
  assert.equal((await response.json()).outcome, "spam");
  assert.equal(f.calls.length, 0);
});

test("confirmed provider acceptance uses only the configured endpoint and sanitized fixed headers", async () => {
  const f = fixture();
  const response = await f.handler(
    request({
      headers: { Authorization: "Bearer SYNTHETIC_PRIVATE_MARKER", Cookie: "private=marker" },
    }),
  );
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.outcome, "received");
  assert.match(body.message, /Gmail inbox delivery is not confirmed/);
  assert.doesNotMatch(JSON.stringify(body), /reader@example|Fictional Reader|PRIVATE_MARKER/);
  assert.equal(f.calls.length, 1);
  const call = f.calls[0];
  assert.equal(call.url, "https://formspree.io/f/offline123");
  assert.equal(call.init.redirect, "error");
  assert.equal(call.init.credentials, "omit");
  assert.equal(call.init.headers.Authorization, undefined);
  assert.equal(call.init.headers.Cookie, undefined);
  const sent = JSON.parse(call.init.body);
  assert.equal(sent.email, draft().email);
  assert.equal(sent.message, draft().message);
  assert.equal(sent.request_reference, id());
  assert.equal(sent._gotcha, "");
  assert.equal(sent.to, undefined);
  assert.ok(call.init.signal instanceof AbortSignal);
});

test("all API outcomes are no-store, noindex and exclude cross-origin response grants", async () => {
  const f = fixture();
  for (const response of [
    await f.handler(request({ method: "GET" })),
    await f.handler(request()),
  ]) {
    assert.equal(response.headers.get("Cache-Control"), "private, no-store");
    assert.equal(response.headers.get("X-Robots-Tag"), "noindex, nofollow");
    assert.equal(response.headers.get("Referrer-Policy"), "no-referrer");
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), null);
    assert.match(response.headers.get("Content-Security-Policy"), /default-src 'none'/);
  }
});

test("unrecognized success bodies and HTML cannot trigger a received message", async () => {
  for (const response of [
    () => Response.json({ ok: false }),
    () => Response.json({ success: true }),
    () => new Response("<html>Sign in</html>", { headers: { "Content-Type": "text/html" } }),
    () => Response.json({ ok: true, extra: "a".repeat(9000) }),
  ]) {
    const f = fixture({ response });
    const result = await f.handler(request());
    assert.equal((await result.json()).outcome, "uncertain");
  }
});

test("provider spam challenges remain required and never become fake accepted submissions", async () => {
  const f = fixture({ response: () => Response.json({ ok: true, next: "/captcha" }) });
  assert.equal((await (await f.handler(request())).json()).outcome, "spam");
});

test("provider errors, quota failures and transport exceptions are sanitized accurately", async () => {
  for (const [status, expected] of [
    [400, "unavailable"],
    [403, "unavailable"],
    [404, "unavailable"],
    [429, "rate"],
    [500, "uncertain"],
  ]) {
    const f = fixture({
      response: () => Response.json({ error: "PRIVATE_PROVIDER_MARKER" }, { status }),
    });
    const result = await (await f.handler(request())).json();
    assert.equal(result.outcome, expected);
    assert.doesNotMatch(JSON.stringify(result), /PRIVATE_PROVIDER_MARKER/);
  }
  const f = fixture({
    response: () => {
      throw Error("PRIVATE_TRANSPORT_MARKER");
    },
  });
  const result = await (await f.handler(request())).json();
  assert.equal(result.outcome, "uncertain");
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE_TRANSPORT_MARKER/);
});

test("concurrent duplicates share one provider call and changed payloads cannot reuse its reference", async () => {
  let complete;
  const f = fixture({
    response: () =>
      new Promise((resolve) => {
        complete = resolve;
      }),
  });
  const first = f.handler(request()),
    second = f.handler(request());
  while (!complete) await new Promise((resolve) => setImmediate(resolve));
  assert.equal(f.calls.length, 1);
  complete(Response.json({ ok: true }));
  assert.deepEqual(
    (await Promise.all([first, second])).map((item) => item.status),
    [200, 200],
  );
  const conflict = await f.handler(request({ payload: { message: "Different fictional text" } }));
  assert.equal(conflict.status, 409);
  assert.equal(f.calls.length, 1);
});

test("an ambiguous outcome is cached without automatically retrying the gateway", async () => {
  const f = fixture({
    response: () => {
      throw Error("Uncertain network outcome");
    },
  });
  for (let attempt = 0; attempt < 2; attempt++)
    assert.equal((await (await f.handler(request())).json()).outcome, "uncertain");
  assert.equal(f.calls.length, 1);
});

test("per-process throttling bounds unique development submissions and expires predictably", async () => {
  const f = fixture();
  for (let n = 1; n <= 5; n++)
    assert.equal((await f.handler(request({ payload: { requestId: id(n) } }))).status, 200);
  const limited = await f.handler(request({ payload: { requestId: id(6) } }));
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get("Retry-After"), "60");
  assert.equal(f.calls.length, 5);
  f.clock.value += 60001;
  assert.equal((await f.handler(request({ payload: { requestId: id(6) } }))).status, 200);
});

test("client availability checks send no contact data or authentication cookies", async () => {
  let called;
  const result = await client.contactDeliveryAvailable(
    new AbortController().signal,
    async (url, init) => {
      called = { url, init };
      return Response.json({ enabled: true });
    },
  );
  assert.equal(result, true);
  assert.equal(called.url, "/api/contact");
  assert.equal(called.init.credentials, "omit");
  assert.equal(called.init.body, undefined);
  assert.equal(
    await client.contactDeliveryAvailable(new AbortController().signal, async () => {
      throw Error("network");
    }),
    false,
  );
});

test("client submits JSON only to its own API and refuses forged or raw provider messages", async () => {
  let called;
  const result = await client.sendContactDraft(draft(), "", id(), async (url, init) => {
    called = { url, init };
    return Response.json({ outcome: "received", message: "PRIVATE_UNTRUSTED_TEXT" });
  });
  assert.equal(called.url, "/api/contact");
  assert.equal(called.init.credentials, "omit");
  assert.equal(called.init.redirect, "error");
  assert.deepEqual(JSON.parse(called.init.body), { ...draft(), website: "", requestId: id() });
  assert.equal(result.outcome, "received");
  assert.equal(result.message, model.CONTACT_DELIVERY_MESSAGES.received);
  const forged = await client.sendContactDraft(draft(), "", id(), async () =>
    Response.json({ outcome: "received" }, { status: 500 }),
  );
  assert.equal(forged.outcome, "uncertain");
  assert.deepEqual(
    plain(
      await client.sendContactDraft(draft(), "", id(), async () => {
        throw Error("PRIVATE_FAILURE");
      }),
    ),
    { outcome: "uncertain", message: model.CONTACT_DELIVERY_MESSAGES.uncertain },
  );
});
