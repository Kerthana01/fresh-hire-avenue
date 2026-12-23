import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import * as React from "react";
import * as jsx from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import { load, A, B, production, plain } from "./test-support.mjs";
import { loadBlog, development } from "../../blog/test-support.mjs";

const diagnostic = await load("identity-diagnostics.client.ts");
const page = new URL(
  "http://127.0.0.1:8080/career-services/checkout?offering=resume-creation%3Afresher",
);
const secret = "SYNTHETIC_TOKEN_MUST_NOT_BE_DISPLAYED";
function fixture({
  verified = A,
  cached = A,
  body = {},
  status = 200,
  mode = development,
  url = page,
} = {}) {
  const calls = [],
    auth = [];
  const client = {
    configuredOrigin: "https://vaaotbjrtndrtijfsfqs.supabase.co",
    auth: {
      getUser: async () => {
        auth.push("user");
        return { data: { user: verified ? { id: verified } : null }, error: null };
      },
      getSession: async () => {
        auth.push("session");
        return {
          data: { session: cached ? { user: { id: cached }, access_token: secret } : null },
        };
      },
    },
  };
  const controller = new AbortController();
  const options = {
    client,
    mode,
    page: url,
    signal: controller.signal,
    fetcher: async (path, init) => {
      calls.push({ path, init });
      return Response.json(
        {
          testIdentity: "A",
          fixtureConfiguration: "approved",
          testAccountRequired: false,
          creationEnabled: false,
          ignoredSensitiveField: secret,
          ...body,
        },
        { status },
      );
    },
  };
  return { options, client, calls, auth, controller };
}
function sanitized(result) {
  const json = JSON.stringify(result);
  for (const forbidden of [
    secret,
    A,
    B,
    "Bearer",
    "access_token",
    "ignoredSensitiveField",
    "SENSITIVE_INTERNAL_ERROR",
  ])
    assert.equal(json.includes(forbidden), false);
  assert.equal(result.mutationsAttempted, false);
}

test("same-page Account A identity check uses only a bounded owner-authenticated GET and returns safe labels", async () => {
  const f = fixture();
  const result = await diagnostic.checkCheckoutIdentity(f.options);
  assert.deepEqual(plain(result), {
    outcome: "IDENTITY_READBACK",
    stage: "CHECKOUT_SERVER",
    mutationsAttempted: false,
    verifiedAccount: "A",
    cachedAccount: "A",
    serverAccount: "A",
    fixtureConfiguration: "approved",
    accountRestricted: false,
    creationEnabled: false,
  });
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].path, "/api/service-orders/catalogue");
  const init = f.calls[0].init;
  assert.equal(init.method, "GET");
  assert.equal(init.cache, "no-store");
  assert.equal(init.redirect, "error");
  assert.equal(init.credentials, "omit");
  assert.equal(init.headers.Authorization, "Bearer " + secret);
  assert.equal(Object.hasOwn(init, "body"), false);
  assert.match(diagnostic.identityDiagnosticFinding(result), /gate is closed/);
  sanitized(result);
});

for (const [name, mode, url] of [
  ["production", production, page],
  ["foreign host", development, new URL("https://careeralerts.co.in/career-services/checkout")],
  ["localhost alias", development, new URL("http://localhost:8080/career-services/checkout")],
  ["another route", development, new URL("http://127.0.0.1:8080/auth")],
])
  test("diagnostic rejects " + name + " before reading any session", async () => {
    const f = fixture({ mode, url });
    const result = await diagnostic.checkCheckoutIdentity(f.options);
    assert.equal(result.outcome, "STOP_WRONG_DOCUMENT");
    assert.equal(f.auth.length, 0);
    assert.equal(f.calls.length, 0);
    sanitized(result);
  });

test("wrong SDK project stops before Auth and catalogue reads", async () => {
  const f = fixture();
  f.client.configuredOrigin = "https://other-project.invalid";
  const result = await diagnostic.checkCheckoutIdentity(f.options);
  assert.equal(result.outcome, "STOP_TARGET");
  assert.equal(f.auth.length, 0);
  assert.equal(f.calls.length, 0);
});

test("opening the diagnostic outside approved development checkout never imports Auth", async () => {
  let imports = 0;
  const guarded = await load("identity-diagnostics.client.ts", {
    dynamic() {
      imports++;
      throw Error("Forbidden import");
    },
  });
  await assert.rejects(guarded.openIdentityDiagnostic(production, page), /unavailable/);
  await assert.rejects(
    guarded.openIdentityDiagnostic(development, new URL("http://127.0.0.1:8080/")),
    /unavailable/,
  );
  assert.equal(imports, 0);
});

test("cached A and verified B are distinguished before using the cached access token", async () => {
  const f = fixture({ verified: B, cached: A });
  const result = await diagnostic.checkCheckoutIdentity(f.options);
  assert.equal(result.outcome, "AUTH_CACHE_MISMATCH");
  assert.equal(result.verifiedAccount, "B");
  assert.equal(result.cachedAccount, "A");
  assert.equal(f.calls.length, 0);
  sanitized(result);
});

test("a genuine B session is reported without relabelling it as A or modifying eligibility", async () => {
  const f = fixture({
    verified: B,
    cached: B,
    body: { testIdentity: "B", testAccountRequired: true },
  });
  const result = await diagnostic.checkCheckoutIdentity(f.options);
  assert.equal(result.serverAccount, "B");
  assert.match(diagnostic.identityDiagnosticFinding(result), /verified as Account B/);
  sanitized(result);
});

for (const [name, body, expected] of [
  [
    "server identity mismatch",
    { testIdentity: "B", testAccountRequired: true },
    /different accounts/,
  ],
  [
    "invalid fixture setting",
    { fixtureConfiguration: "invalid", testAccountRequired: true },
    /configuration is invalid/,
  ],
  ["eligibility flag mismatch", { testAccountRequired: true }, /eligibility flag disagrees/],
  ["missing server metadata", { testIdentity: undefined }, /server diagnostic is unavailable/],
  ["enabled test gate", { creationEnabled: true }, /submission enabled/],
])
  test("read-only UI finding distinguishes " + name, async () => {
    const result = await diagnostic.checkCheckoutIdentity(fixture({ body }).options);
    assert.match(diagnostic.identityDiagnosticFinding(result), expected);
    sanitized(result);
  });

test("signed-out and unrecognized accounts stop without accessing server diagnostics", async () => {
  for (const id of [null, "33333333-3333-4333-8333-333333333333"]) {
    const f = fixture({ verified: id, cached: id });
    const result = await diagnostic.checkCheckoutIdentity(f.options);
    assert.equal(result.outcome, "STOP_AUTH");
    assert.equal(f.calls.length, 0);
    sanitized(result);
  }
});

test("HTTP errors return only status, never response text", async () => {
  const f = fixture({ status: 403, body: { error: "SENSITIVE_INTERNAL_ERROR" } });
  const result = await diagnostic.checkCheckoutIdentity(f.options);
  assert.equal(result.outcome, "STOP_SERVER");
  assert.equal(result.httpStatus, 403);
  sanitized(result);
});

test("unexpected Auth exceptions are sanitized", async () => {
  const f = fixture();
  f.client.auth.getUser = async () => {
    throw Error("SENSITIVE_INTERNAL_ERROR");
  };
  const result = await diagnostic.checkCheckoutIdentity(f.options);
  assert.equal(result.outcome, "STOP_DIAGNOSTIC");
  assert.equal(result.stage, "VERIFIED_AUTH");
  sanitized(result);
});

test("an aborted check makes no Auth or HTTP requests", async () => {
  const f = fixture();
  f.controller.abort();
  const result = await diagnostic.checkCheckoutIdentity(f.options);
  assert.equal(result.outcome, "STOP_DIAGNOSTIC");
  assert.equal(f.auth.length, 0);
  assert.equal(f.calls.length, 0);
});

test("account-switch cancellation discards an outstanding Auth read", async () => {
  const f = fixture();
  f.client.auth.getUser = () => new Promise(() => {});
  const pending = diagnostic.checkCheckoutIdentity(f.options);
  f.controller.abort();
  const result = await pending;
  assert.equal(result.outcome, "STOP_DIAGNOSTIC");
  assert.equal(f.calls.length, 0);
  sanitized(result);
});

test("Auth verification has a bounded timeout with no unsafe fallback", async () => {
  const fast = await load("identity-diagnostics.client.ts", {
    globals: { setTimeout: (fn) => setTimeout(fn, 5), clearTimeout },
  });
  const f = fixture();
  f.client.auth.getUser = () => new Promise(() => {});
  const result = await fast.checkCheckoutIdentity(f.options);
  assert.equal(result.outcome, "STOP_DIAGNOSTIC");
  assert.equal(f.calls.length, 0);
  sanitized(result);
});

test("diagnostic panel performs no SSR session reads or requests and emits no private HTML", async () => {
  const module = await loadBlog("components/services/CheckoutIdentityDiagnostics.tsx", {
    env: development,
    definitions: { react: React, "react/jsx-runtime": jsx },
    dynamic() {
      throw Error("SSR must not import the Auth client");
    },
  });
  assert.equal(renderToStaticMarkup(React.createElement(module.CheckoutIdentityDiagnostics)), "");
});

test("temporary diagnostics have no persistence, reporting, order writes or configuration setters", () => {
  const code =
    readFileSync(new URL("./identity-diagnostics.client.ts", import.meta.url), "utf8") +
    readFileSync(
      new URL("../../../components/services/CheckoutIdentityDiagnostics.tsx", import.meta.url),
      "utf8",
    );
  assert.doesNotMatch(
    code,
    /localStorage|sessionStorage|indexedDB|console\.|sendBeacon|method:\s*["'](?:POST|PATCH|DELETE)|\.submit\(|signOut\(|setSession\(|SUPABASE_SECRET_KEY|SERVICE_ORDER_CREATION_ENABLED\s*=/,
  );
  assert.match(code, /pagehide/);
  assert.match(code, /onAuthStateChange/);
  assert.match(code, /generation/);
  assert.match(code, /controller\?\.abort/);
});
