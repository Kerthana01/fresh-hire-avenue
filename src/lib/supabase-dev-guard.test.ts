// Run offline with Node's built-in test runner; no package installation is needed:
// node --experimental-strip-types --experimental-vm-modules --test --test-reporter=tap src/lib/supabase-dev-guard.test.ts
// build:dev keeps both the guard and indicator, even with PROD=true. Never deploy
// a development-mode artifact as a production release. The experimental VM worker
// has failed intermittently under captured PowerShell output; its cause is unverified.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";
import ts from "typescript";
import { createClient } from "@supabase/supabase-js";
import * as guard from "./supabase-dev-guard.ts";

const origin = guard.APPROVED_DEVELOPMENT_ORIGIN;
const projectId = guard.APPROVED_DEVELOPMENT_PROJECT_ID;
const publicKey = "sb_publishable_offline_test_only";
const privateKey = "sb_secret_offline_test_only";
const valid = { url: origin, projectId, publishableKey: publicKey };
const development = { DEV: true, PROD: false, MODE: "development", SSR: false };
const production = { DEV: false, PROD: true, MODE: "production", SSR: false };
const originalFetch = globalThis.fetch;
before(() => {
  globalThis.fetch = async () => {
    throw new Error("Unstubbed network is forbidden in offline tests.");
  };
});
after(() => {
  globalThis.fetch = originalFetch;
});

test("mode detection protects browser, SSR, and development-mode builds", () => {
  assert.equal(guard.getSupabaseRuntimeMode(development).development, true);
  assert.equal(guard.getSupabaseRuntimeMode({ ...development, SSR: true }).development, true);
  assert.equal(
    guard.getSupabaseRuntimeMode({ ...production, MODE: "development" }).development,
    true,
  );
  assert.equal(guard.getSupabaseRuntimeMode(production).development, false);
});

test("missing or contradictory mode signals never disable safety", () => {
  for (const flags of [
    undefined,
    {},
    { ...development, SSR: undefined },
    { ...development, MODE: "" },
    { ...development, PROD: true },
    { ...production, DEV: undefined },
  ]) {
    assert.throws(() => guard.getSupabaseRuntimeMode(flags), /Runtime mode/);
  }
});

test("approved public configuration and matching SSR peer are accepted", () => {
  guard.assertDevelopmentSupabaseConfig(valid, { ...valid, url: `${origin}/` });
});

test("changing URL and Project ID together cannot replace the source pin", () => {
  assert.throws(
    () =>
      guard.assertDevelopmentSupabaseConfig({
        ...valid,
        url: "https://unapproved-project.supabase.co",
        projectId: "unapproved-project",
      }),
    /approved target/,
  );
});

test("configuration rejects missing values, malformed origins, and mismatched peers", () => {
  for (const url of [
    undefined,
    "",
    "not a url",
    origin.replace("https:", "http:"),
    `${origin}/rest/v1`,
    `${origin}?q=1`,
    `${origin}#fragment`,
    `${origin}:443`,
    origin.replace("https://", "https://user:password@"),
    `${origin}.attacker.invalid`,
  ]) {
    assert.throws(() => guard.assertDevelopmentSupabaseConfig({ ...valid, url }));
  }
  for (const projectId of [undefined, "", "wrong-project"]) {
    assert.throws(() => guard.assertDevelopmentSupabaseConfig({ ...valid, projectId }));
  }
  assert.throws(
    () =>
      guard.assertDevelopmentSupabaseConfig(valid, {
        ...valid,
        publishableKey: "sb_publishable_different_fake_key",
      }),
    /inconsistent/,
  );
  assert.throws(() =>
    guard.assertDevelopmentSupabaseConfig(valid, { ...valid, url: "https://other.invalid" }),
  );
});

const fakeJwt = (role: string, ref = projectId) =>
  `${Buffer.from('{"alg":"HS256"}').toString("base64url")}.${Buffer.from(JSON.stringify({ role, ref })).toString("base64url")}.offline_signature`;
test("only publishable or matching legacy anon formats pass public-key validation", () => {
  guard.assertDevelopmentSupabaseConfig({ ...valid, publishableKey: fakeJwt("anon") });
  for (const key of [
    undefined,
    "",
    privateKey,
    "arbitrary-key",
    fakeJwt("service_role"),
    fakeJwt("anon", "other-project"),
  ]) {
    assert.throws(
      () => guard.assertDevelopmentSupabaseConfig({ ...valid, publishableKey: key }),
      /publishable or anon/,
    );
  }
});

test("foreign destinations are rejected before underlying transport is invoked", async () => {
  let calls = 0;
  const transport: typeof fetch = async () => {
    calls++;
    return new Response("[]");
  };
  const fetcher = guard.createDevelopmentSupabaseFetch("browser", transport);
  for (const target of [
    "https://original-project.supabase.co/rest/v1/jobs",
    "https://other.invalid",
    origin.replace("https:", "http:"),
    `${origin}.attacker.invalid/rest/v1/jobs`,
    origin.replace("https://", "https://name:password@") + "/rest/v1/jobs",
    `${origin}:8443/rest/v1/jobs`,
    "/relative/path",
  ]) {
    await assert.rejects(fetcher(target), /Supabase development safety/);
  }
  await assert.rejects(fetcher(new URL("https://other.invalid")));
  await assert.rejects(fetcher(new Request("https://other.invalid")));
  assert.equal(calls, 0);
});

// Apply native semantics in transport stubs, rather than duplicating guard parsing.
function effectiveRequest(input: Parameters<typeof fetch>[0], init?: RequestInit): Request {
  assert.ok(input instanceof Request);
  return new Request(input, init);
}

test("shadowed Request.url cannot disguise a forbidden native destination", async () => {
  let calls = 0;
  const request = new Request("https://forbidden-fixture.invalid/rest/v1/jobs");
  Object.defineProperty(request, "url", { value: `${origin}/rest/v1/jobs` });
  assert.equal(new Request(request).url, "https://forbidden-fixture.invalid/rest/v1/jobs");
  const transport: typeof fetch = async (input, init) => {
    calls++;
    effectiveRequest(input, init);
    return new Response("[]");
  };
  await assert.rejects(guard.createDevelopmentSupabaseFetch("browser", transport)(request));
  assert.equal(calls, 0);
});

test("overridden URL conversion cannot disguise a forbidden native destination", async () => {
  let calls = 0;
  const url = new URL(`${origin}/rest/v1/jobs`);
  url.toString = () => "https://forbidden-fixture.invalid/rest/v1/jobs";
  assert.equal(new Request(url).url, "https://forbidden-fixture.invalid/rest/v1/jobs");
  const transport: typeof fetch = async (input, init) => {
    calls++;
    effectiveRequest(input, init);
    return new Response("[]");
  };
  await assert.rejects(guard.createDevelopmentSupabaseFetch("browser", transport)(url));
  assert.equal(calls, 0);
});

test("unsupported request-shaped objects never reach transport", async () => {
  let calls = 0;
  const input = {
    url: `${origin}/rest/v1/jobs`,
    toString: () => "https://forbidden-fixture.invalid/rest/v1/jobs",
  };
  assert.equal(
    new Request(input as unknown as Request).url,
    "https://forbidden-fixture.invalid/rest/v1/jobs",
  );
  const transport: typeof fetch = async () => {
    calls++;
    return new Response("[]");
  };
  await assert.rejects(
    guard.createDevelopmentSupabaseFetch("browser", transport)(input as unknown as Request),
  );
  assert.equal(calls, 0);
});

test("option getters cannot mutate a URL after validation and before native conversion", async () => {
  let calls = 0;
  const url = new URL(`${origin}/rest/v1/jobs`);
  const transport: typeof fetch = async () => {
    calls++;
    return new Response("[]");
  };
  await assert.rejects(
    guard.createDevelopmentSupabaseFetch("browser", transport)(url, {
      get cache() {
        url.hostname = "forbidden-fixture.invalid";
        return "no-store" as const;
      },
    }),
  );
  assert.equal(calls, 0);
});

test("allowed requests preserve options, credentials, auth headers, signal, and response", async () => {
  const controller = new AbortController();
  const headers = new Headers({ Authorization: "Bearer offline_fake_token", apikey: publicKey });
  const options: RequestInit = {
    method: "POST",
    headers,
    body: '{"offline":true}',
    signal: controller.signal,
    credentials: "omit",
    cache: "no-store",
    mode: "cors",
    referrer: `${origin}/offline-referrer`,
    referrerPolicy: "no-referrer",
    integrity: "sha256-offline",
    keepalive: true,
    redirect: "follow",
  };
  const response = new Response("{}", { status: 201 });
  let captured: Request | undefined;
  const transport: typeof fetch = async (input, init) => {
    captured = effectiveRequest(input, init);
    return response;
  };
  const result = await guard.createDevelopmentSupabaseFetch("authenticated-server", transport)(
    `${origin}/rest/v1/jobs`,
    options,
  );
  assert.equal(result, response);
  assert.ok(captured);
  assert.equal(captured.url, `${origin}/rest/v1/jobs`);
  assert.equal(captured.method, "POST");
  assert.equal(await captured.text(), options.body);
  assert.deepEqual(
    [...captured.headers],
    [...headers]
      .concat([["content-type", "text/plain;charset=UTF-8"]])
      .sort(([a], [b]) => a.localeCompare(b)),
  );
  for (const name of [
    "cache",
    "credentials",
    "mode",
    "referrer",
    "referrerPolicy",
    "integrity",
    "keepalive",
  ] as const)
    assert.equal(captured[name], options[name]);
  assert.equal(captured.redirect, "error");
  assert.equal(captured.signal.aborted, false);
  controller.abort();
  assert.equal(captured.signal.aborted, true);
  assert.equal(options.redirect, "follow");
});

test("Request inputs retain their body and headers while redirects are forbidden", async () => {
  const request = new Request(`${origin}/rest/v1/jobs`, {
    method: "POST",
    body: "offline",
    headers: { Authorization: "Bearer offline_fake_token" },
    redirect: "follow",
  });
  const transport: typeof fetch = async (input, init) => {
    assert.notEqual(input, request);
    const normalized = effectiveRequest(input, init);
    assert.equal(normalized.redirect, "error");
    assert.equal(await normalized.text(), "offline");
    assert.equal(normalized.headers.get("Authorization"), "Bearer offline_fake_token");
    return new Response("{}");
  };
  await guard.createDevelopmentSupabaseFetch("privileged-server", transport)(request);
});

test("fetch-only extensions and streamed request bodies survive normalization", async () => {
  const dispatcher = { offline: true };
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode("streamed offline"));
      controller.close();
    },
  });
  const options: RequestInit & { dispatcher: typeof dispatcher; duplex: "half" } = {
    method: "POST",
    body,
    duplex: "half",
    dispatcher,
  };
  const transport: typeof fetch = async (input, init) => {
    assert.equal((init as typeof options).dispatcher, dispatcher);
    const request = effectiveRequest(input, init);
    assert.equal(request.method, "POST");
    assert.equal(await request.text(), "streamed offline");
    assert.equal(request.redirect, "error");
    return new Response("{}");
  };
  await guard.createDevelopmentSupabaseFetch("shared-ssr", transport)(
    new URL(`${origin}/rest/v1/jobs`),
    options,
  );
});

test("RequestInit overrides retain native header, method, body, and signal behavior", async () => {
  const originalController = new AbortController();
  const overrideController = new AbortController();
  const request = new Request(`${origin}/rest/v1/jobs`, {
    method: "PUT",
    body: "original body",
    signal: originalController.signal,
    headers: { Authorization: "Bearer offline_original_token" },
  });
  originalController.abort();
  const transport: typeof fetch = async (input, init) => {
    const effective = effectiveRequest(input, init);
    assert.equal(effective.method, "POST");
    assert.equal(await effective.text(), "override body");
    assert.equal(effective.headers.get("Authorization"), "Bearer offline_override_token");
    assert.equal(effective.signal.aborted, false);
    return new Response("{}");
  };
  await guard.createDevelopmentSupabaseFetch("browser", transport)(request, {
    method: "POST",
    body: "override body",
    signal: overrideController.signal,
    headers: { Authorization: "Bearer offline_override_token" },
  });
  assert.equal(request.headers.get("Authorization"), "Bearer offline_original_token");
});

test("later URL mutations cannot change the normalized request sent to transport", async () => {
  const url = new URL(`${origin}/rest/v1/jobs`);
  const transport: typeof fetch = async (input, init) => {
    url.hostname = "forbidden-fixture.invalid";
    const effective = effectiveRequest(input, init);
    assert.equal(effective.url, `${origin}/rest/v1/jobs`);
    return new Response("[]");
  };
  await guard.createDevelopmentSupabaseFetch("browser", transport)(url);
});

const sensitiveMarker = "offline_sensitive_exception_marker";
function assertRedacted(error: unknown, expectedName: string): boolean {
  assert.ok(error instanceof Error || error instanceof DOMException);
  assert.equal(error.name, expectedName);
  assert.equal("cause" in error, false);
  assert.equal(
    `${error.message}\n${error.stack}\n${JSON.stringify(error)}`.includes(sensitiveMarker),
    false,
  );
  return true;
}

test("unexpected transport exceptions and nested causes are redacted", async () => {
  for (const error of [
    new Error(sensitiveMarker, { cause: new Error(sensitiveMarker) }),
    sensitiveMarker,
    {
      get name() {
        throw new Error(sensitiveMarker);
      },
    },
  ]) {
    const fetcher = guard.createDevelopmentSupabaseFetch("shared-ssr", async () => {
      throw error;
    });
    await assert.rejects(fetcher(`${origin}/rest/v1/jobs`), (failure) =>
      assertRedacted(failure, "Error"),
    );
  }
});

test("request normalization failures do not expose malformed input values", async () => {
  let calls = 0;
  const fetcher = guard.createDevelopmentSupabaseFetch("browser", async () => {
    calls++;
    return new Response("{}");
  });
  await assert.rejects(fetcher(`invalid:${sensitiveMarker}`), (error) =>
    assertRedacted(error, "Error"),
  );
  await assert.rejects(
    fetcher(`${origin}/rest/v1/jobs`, { method: `${sensitiveMarker}\n` }),
    (error) => assertRedacted(error, "Error"),
  );
  assert.equal(calls, 0);
});

test("pre-aborted requests retain cancellation semantics without leaking reasons", async () => {
  for (const reason of [
    sensitiveMarker,
    new Error(sensitiveMarker, { cause: new Error(sensitiveMarker) }),
    new DOMException(sensitiveMarker, "TimeoutError"),
  ]) {
    const controller = new AbortController();
    controller.abort(reason);
    let calls = 0;
    const fetcher = guard.createDevelopmentSupabaseFetch("browser", async () => {
      calls++;
      return new Response("{}");
    });
    await assert.rejects(
      fetcher(`${origin}/rest/v1/jobs`, { signal: controller.signal }),
      (error) =>
        assertRedacted(error, reason instanceof DOMException ? "TimeoutError" : "AbortError"),
    );
    assert.equal(calls, 0);
    assert.equal(controller.signal.reason, reason);
  }
});

test("in-flight aborts redact sensitive reasons and preserve abort classification", async () => {
  const controller = new AbortController();
  const reason = new Error(sensitiveMarker, { cause: sensitiveMarker });
  const fetcher = guard.createDevelopmentSupabaseFetch(
    "authenticated-server",
    async (input, init) => {
      const request = effectiveRequest(input, init);
      controller.abort(reason);
      assert.equal(request.signal.aborted, true);
      throw request.signal.reason;
    },
  );
  await assert.rejects(fetcher(`${origin}/rest/v1/jobs`, { signal: controller.signal }), (error) =>
    assertRedacted(error, "AbortError"),
  );
});

test("transport cancellation exceptions are redacted even without an aborted signal", async () => {
  for (const name of ["AbortError", "TimeoutError"]) {
    const fetcher = guard.createDevelopmentSupabaseFetch("browser", async () => {
      throw new DOMException(sensitiveMarker, name);
    });
    await assert.rejects(fetcher(`${origin}/rest/v1/jobs`), (error) => assertRedacted(error, name));
  }
});

test("redirect responses and unexpected response destinations are rejected", async () => {
  for (const response of [
    new Response(null, { status: 302 }),
    Object.defineProperty(new Response("{}"), "redirected", { value: true }),
    Object.defineProperty(new Response("{}"), "url", { value: "https://other.invalid" }),
    Object.defineProperty(new Response("{}"), "url", { value: "invalid response URL" }),
  ]) {
    const transport: typeof fetch = async (input, init) => {
      assert.equal(effectiveRequest(input, init).redirect, "error");
      return response;
    };
    await assert.rejects(
      guard.createDevelopmentSupabaseFetch("browser", transport)(`${origin}/rest/v1/jobs`),
      /Supabase development safety/,
    );
  }
});

test("installed SDK routes REST, Auth, Storage, and Functions HTTP through the guarded stub", async () => {
  const requests: string[] = [];
  const transport: typeof fetch = async (input, init) => {
    const request = effectiveRequest(input, init);
    const url = new URL(request.url);
    assert.equal(url.origin, origin);
    assert.equal(request.redirect, "error");
    const headers = request.headers;
    assert.equal(headers.get("apikey"), publicKey);
    assert.ok(headers.get("Authorization")?.startsWith("Bearer "));
    requests.push(url.pathname);
    const body = url.pathname === "/auth/v1/user" ? { id: "offline-user" } : [];
    return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });
  };
  const sdk = createClient(origin, publicKey, {
    global: { fetch: guard.createDevelopmentSupabaseFetch("shared-ssr", transport) },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  assert.equal((await sdk.from("categories").select("id")).error, null);
  assert.equal((await sdk.auth.getUser("offline_fake_token")).error, null);
  assert.equal((await sdk.storage.from("offline-bucket").list()).error, null);
  assert.equal((await sdk.functions.invoke("offline-function")).error, null);
  assert.deepEqual(requests, [
    "/rest/v1/categories",
    "/auth/v1/user",
    "/storage/v1/object/list/offline-bucket",
    "/functions/v1/offline-function",
  ]);
});

test("diagnostics do not contain credentials, complete request URLs, paths, or query strings", async () => {
  const originalDebug = console.debug;
  const entries: unknown[][] = [];
  console.debug = (...args: unknown[]) => {
    entries.push(args);
  };
  try {
    const transport: typeof fetch = async () => new Response("[]");
    await guard.createDevelopmentSupabaseFetch("browser", transport)(
      `${origin}/auth/v1/private-path?token=offline_sensitive_query`,
      { headers: { Authorization: "Bearer offline_fake_token", apikey: publicKey } },
    );
    await guard.createDevelopmentSupabaseFetch("browser", transport)(`${origin}/rest/v1/jobs`, {
      method: sensitiveMarker,
    });
    const rendered = JSON.stringify(entries);
    for (const secret of [
      publicKey,
      "offline_fake_token",
      "offline_sensitive_query",
      "private-path",
      sensitiveMarker,
      origin,
    ])
      assert.equal(rendered.includes(secret), false);
    assert.match(rendered, /career-alerts-dev/);
    assert.match(rendered, /browser/);
    assert.match(rendered, /auth/);
    assert.match(rendered, /OTHER/);
  } finally {
    console.debug = originalDebug;
  }
});

type Flags = typeof development;
type ClientOptions = {
  global?: { fetch?: typeof fetch; headers?: Record<string, string> };
  auth: { storage?: unknown; persistSession: boolean; autoRefreshToken: boolean };
};
type Creation = { url: string; key: string; options: ClientOptions };
const fakeEnvironment = () => ({
  SUPABASE_URL: origin,
  SUPABASE_PROJECT_ID: projectId,
  SUPABASE_PUBLISHABLE_KEY: publicKey,
  SUPABASE_SERVICE_ROLE_KEY: privateKey,
});
const withPublicSettings = (flags: Flags) => ({
  ...flags,
  VITE_SUPABASE_URL: origin,
  VITE_SUPABASE_PROJECT_ID: projectId,
  VITE_SUPABASE_PUBLISHABLE_KEY: publicKey,
});

// Evaluate actual application modules with mocked imports. No SDK or app server is started.
async function loadApplicationModule(
  file: string,
  flags: Record<string, unknown>,
  environment: Record<string, string | undefined>,
  extras: Record<string, Record<string, unknown>> = {},
) {
  const creations: Creation[] = [];
  const claimTokens: string[] = [];
  const storage = {};
  const sdk = {
    createClient: (url: string, key: string, options: ClientOptions) => {
      creations.push({ url, key, options });
      return {
        from: () => {
          throw new Error("Offline constructor tests do not query records.");
        },
        auth: {
          getClaims: async (token: string) => {
            claimTokens.push(token);
            return { data: { claims: { sub: "offline-user" } }, error: null };
          },
        },
      };
    },
  };
  const dependencies: Record<string, Record<string, unknown>> = {
    "@supabase/supabase-js": sdk,
    "@/lib/supabase-dev-guard": guard,
    "@tanstack/react-start": {
      createMiddleware: () => ({ server: (handler: unknown) => handler }),
    },
    "@tanstack/react-start/server": {
      getRequest: () =>
        new Request("http://localhost/offline", {
          headers: { Authorization: "Bearer offline_fake_token" },
        }),
    },
    ...extras,
  };
  const context = createContext({
    process: { env: { ...environment } },
    URL,
    Request,
    Response,
    Headers,
    atob,
    console: { debug() {}, error() {} },
    localStorage: storage,
    ...(!flags.SSR ? { window: {} } : {}),
  });
  const source = ts.transpileModule(readFileSync(new URL(file, import.meta.url), "utf8"), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  const module = new SourceTextModule(source, {
    context,
    initializeImportMeta(meta) {
      Object.defineProperty(meta, "env", { value: flags });
    },
  });
  await module.link(async (specifier) => {
    const exports = dependencies[specifier];
    if (!exports) throw new Error(`Unexpected offline module import: ${specifier}`);
    return new SyntheticModule(
      Object.keys(exports),
      function () {
        for (const [key, value] of Object.entries(exports)) this.setExport(key, value);
      },
      { context },
    );
  });
  await module.evaluate();
  return { module, creations, claimTokens, storage };
}

const constructors = [
  {
    name: "browser",
    file: "../integrations/supabase/client.ts",
    exported: "supabase",
    server: false,
  },
  {
    name: "shared SSR",
    file: "../integrations/supabase/client.ts",
    exported: "supabase",
    server: true,
  },
  {
    name: "authenticated middleware",
    file: "../integrations/supabase/auth-middleware.ts",
    exported: "requireSupabaseAuth",
    server: true,
  },
  {
    name: "privileged server",
    file: "../integrations/supabase/client.server.ts",
    exported: "supabaseAdmin",
    server: true,
  },
];
async function construct(
  loaded: Awaited<ReturnType<typeof loadApplicationModule>>,
  exported: string,
) {
  const value = (loaded.module.namespace as Record<string, unknown>)[exported];
  if (exported === "requireSupabaseAuth") {
    return (value as (input: { next: (context: unknown) => Promise<unknown> }) => Promise<unknown>)(
      { next: async (context) => context },
    );
  }
  return (value as { from: unknown }).from; // Lazy proxy access constructs the SDK, but does not invoke a query.
}

for (const item of constructors) {
  test(`${item.name}: installs guard before SDK use and preserves authentication settings`, async () => {
    const loaded = await loadApplicationModule(
      item.file,
      withPublicSettings({ ...development, SSR: item.server }),
      fakeEnvironment(),
    );
    await construct(loaded, item.exported);
    assert.equal(loaded.creations.length, 1);
    const call = loaded.creations[0];
    assert.equal(call.url, origin);
    const protectedFetch = call.options.global?.fetch;
    assert.ok(protectedFetch);
    await assert.rejects(protectedFetch("https://other.invalid"), /outside the approved/);
    if (item.exported === "requireSupabaseAuth") {
      assert.deepEqual(loaded.claimTokens, ["offline_fake_token"]);
      assert.equal(call.options.global?.headers?.Authorization, "Bearer offline_fake_token");
      assert.equal(call.options.auth.persistSession, false);
    } else if (item.exported === "supabaseAdmin") {
      assert.equal(call.key, privateKey);
      assert.equal(call.options.auth.persistSession, false);
      assert.equal(call.options.auth.autoRefreshToken, false);
    } else {
      assert.equal(call.key, publicKey);
      assert.equal(call.options.auth.persistSession, true);
      assert.equal(call.options.auth.autoRefreshToken, true);
      assert.equal(call.options.auth.storage, item.server ? undefined : loaded.storage);
      assert.equal(JSON.stringify(call).includes(privateKey), false);
    }
  });

  test(`${item.name}: jointly changed URL/ID and uncertain mode stop before SDK creation`, async () => {
    for (const uncertain of [false, true]) {
      const settings = withPublicSettings({ ...development, SSR: item.server });
      const environment = fakeEnvironment();
      if (uncertain) (settings as Record<string, unknown>).DEV = undefined;
      else {
        settings.VITE_SUPABASE_URL = environment.SUPABASE_URL = "https://other-project.supabase.co";
        settings.VITE_SUPABASE_PROJECT_ID = environment.SUPABASE_PROJECT_ID = "other-project";
      }
      const loaded = await loadApplicationModule(item.file, settings, environment);
      await assert.rejects(construct(loaded, item.exported), /Supabase development safety/);
      assert.equal(loaded.creations.length, 0);
      assert.equal(loaded.claimTokens.length, 0);
    }
  });

  test(`${item.name}: production retains original selection and transport behavior`, async () => {
    const settings = {
      ...production,
      SSR: item.server,
      VITE_SUPABASE_URL: "",
      VITE_SUPABASE_PUBLISHABLE_KEY: "",
    };
    const environment = {
      SUPABASE_URL: "https://production-fixture.invalid",
      SUPABASE_PUBLISHABLE_KEY: "offline_production_key",
      SUPABASE_SERVICE_ROLE_KEY: "offline_production_private_key",
    };
    const loaded = await loadApplicationModule(item.file, settings, environment);
    await construct(loaded, item.exported);
    const call = loaded.creations[0];
    assert.equal(call.url, environment.SUPABASE_URL);
    assert.equal(call.options.global?.fetch, undefined);
    assert.equal(
      call.key,
      item.exported === "supabaseAdmin"
        ? environment.SUPABASE_SERVICE_ROLE_KEY
        : environment.SUPABASE_PUBLISHABLE_KEY,
    );
    if (item.exported === "requireSupabaseAuth")
      assert.equal(call.options.global?.headers?.Authorization, "Bearer offline_fake_token");
    else assert.equal(call.options.global, undefined);
    assert.equal(call.options.auth.persistSession, item.exported === "supabase");
    assert.equal(call.options.auth.autoRefreshToken, item.exported === "supabase");
  });

  test(`${item.name}: production-compiled development mode retains target enforcement`, async () => {
    const settings = withPublicSettings({ ...production, MODE: "development", SSR: item.server });
    const loaded = await loadApplicationModule(item.file, settings, fakeEnvironment());
    await construct(loaded, item.exported);
    const protectedFetch = loaded.creations[0].options.global?.fetch;
    assert.ok(protectedFetch);
    await assert.rejects(protectedFetch("https://forbidden-fixture.invalid"));
    const bad = await loadApplicationModule(
      item.file,
      { ...settings, VITE_SUPABASE_URL: "https://forbidden-fixture.invalid" },
      { ...fakeEnvironment(), SUPABASE_URL: "https://forbidden-fixture.invalid" },
    );
    await assert.rejects(construct(bad, item.exported));
    assert.equal(bad.creations.length, 0);
    assert.equal(bad.claimTokens.length, 0);
  });
}

test("shared browser configuration cannot fall back to server settings in development", async () => {
  const settings = { ...withPublicSettings(development), VITE_SUPABASE_URL: "" };
  const loaded = await loadApplicationModule(
    "../integrations/supabase/client.ts",
    settings,
    fakeEnvironment(),
  );
  await assert.rejects(construct(loaded, "supabase"));
  assert.equal(loaded.creations.length, 0);
});

test("server constructors reject public/server disagreement before authentication or SDK use", async () => {
  for (const item of constructors.filter((x) => x.server)) {
    const loaded = await loadApplicationModule(
      item.file,
      withPublicSettings({ ...development, SSR: true }),
      { ...fakeEnvironment(), SUPABASE_PUBLISHABLE_KEY: "sb_publishable_different_offline_key" },
    );
    await assert.rejects(construct(loaded, item.exported), /inconsistent/);
    assert.equal(loaded.creations.length, 0);
    assert.equal(loaded.claimTokens.length, 0);
  }
});

test("privileged constructor remains unavailable without its server-only key", async () => {
  const loaded = await loadApplicationModule(
    "../integrations/supabase/client.server.ts",
    withPublicSettings({ ...development, SSR: true }),
    { ...fakeEnvironment(), SUPABASE_SERVICE_ROLE_KEY: undefined },
  );
  await assert.rejects(construct(loaded, "supabaseAdmin"), /Missing Supabase/);
  assert.equal(loaded.creations.length, 0);
});

test("browser and SSR indicator is absent in production and retained in development-mode builds", async () => {
  const jsx = (type: unknown, props: unknown) => ({ type, props });
  const icons = Object.fromEntries(
    [
      "Briefcase",
      "Menu",
      "Moon",
      "Search",
      "Sun",
      "LogIn",
      "LogOut",
      "LayoutDashboard",
      "UserRound",
    ].map((name) => [name, name]),
  );
  const extras = {
    "react/jsx-runtime": { jsx, jsxs: jsx, Fragment: "fragment" },
    react: { useEffect() {}, useState: (value: unknown) => [value, () => {}] },
    "@tanstack/react-router": {
      Link: "a",
      useNavigate: () => () => {},
      useRouterState: ({ select }: { select: (s: unknown) => unknown }) =>
        select({ location: { pathname: "/" } }),
    },
    "lucide-react": icons,
    "@/components/ui/button": { Button: "button" },
    "@/components/ui/input": { Input: "input" },
    "@/components/ui/sheet": {
      Sheet: "div",
      SheetContent: "div",
      SheetTitle: "h2",
      SheetTrigger: "button",
    },
    "@/lib/theme": { useTheme: () => ({ theme: "light", toggle() {} }) },
    "@/lib/services/release": { localServiceNavigationAllowed: () => false },
    "@/lib/blog/release": { blogNavigationPreviewAllowed: () => false },
    "@/lib/dashboard/model": { developmentDashboardNavigationAllowed: () => false },
    "@/lib/auth": { useAuth: () => ({ user: null, isAdmin: false }) },
    "@/integrations/supabase/client": { supabase: {} },
  };
  for (const SSR of [false, true]) {
    for (const [flags, expected] of [
      [development, true],
      [production, false],
      [{ ...production, MODE: "development" }, true],
    ] as const) {
      const loaded = await loadApplicationModule(
        "../components/Header.tsx",
        { ...flags, SSR },
        {},
        extras,
      );
      const tree = (loaded.module.namespace as unknown as { Header: () => unknown }).Header();
      assert.equal(JSON.stringify(tree).includes("DEVELOPMENT · career-alerts-dev"), expected);
    }
  }
});
