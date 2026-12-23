import { advertisingDocuments } from "../advertising/test-support.mjs";
import { checkoutTestModules } from "../services/checkout-test-support.mjs";
// Actual wrapper/root modules, stubbed SSR entry only. No browser or network.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";
import { after, test } from "node:test";
import ts from "typescript";
const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
const originalFetch = globalThis.fetch;
let network = 0;
globalThis.fetch = () => {
  network++;
  throw Error("Privacy tests forbid network");
};
after(() => {
  globalThis.fetch = originalFetch;
  assert.equal(network, 0);
});
async function load(file, defs, { globals = {}, dynamic, append = "", dev = false } = {}) {
  defs = { ...checkoutTestModules, ...defs };
  const context = createContext(globals);
  async function synthetic(values) {
    const m = new SyntheticModule(
      Object.keys(values),
      function () {
        for (const [k, v] of Object.entries(values)) this.setExport(k, v);
      },
      { context },
    );
    await m.link(() => assert.fail("Unexpected import"));
    await m.evaluate();
    return m;
  }
  const m = new SourceTextModule(
    ts.transpileModule(read(file) + append, {
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
      },
    }).outputText,
    {
      context,
      initializeImportMeta: (meta) => {
        meta.env = { DEV: dev, PROD: !dev, MODE: dev ? "development" : "production" };
      },
      importModuleDynamically: async (name) => synthetic(await dynamic(name)),
    },
  );
  await m.link((name) => {
    assert.ok(defs[name], name);
    return synthetic(defs[name]);
  });
  await m.evaluate();
  return m.namespace;
}
async function server({ dev = false, fail = false, status = 200 } = {}) {
  const calls = [],
    logs = [];
  const m = await load(
    "../../server.ts",
    {
      "./lib/error-capture": { consumeLastCapturedError: () => Error("PRIVATE_DETAIL") },
      "./lib/error-page": { renderErrorPage: () => "ordinary" },
      "./lib/interview/release": { interviewIndexable: () => false },
      "./lib/advertising/documents": advertisingDocuments,
    },
    {
      dev,
      globals: {
        URL,
        Request,
        Response,
        Headers,
        console: { error: (...args) => logs.push(args) },
      },
      dynamic: async (name) => {
        assert.equal(name, "@tanstack/react-start/server-entry");
        return {
          default: {
            fetch(request) {
              calls.push(request);
              if (fail) throw Error("PRIVATE_DETAIL");
              return new Response(status === 500 ? "PRIVATE_DETAIL" : "static dashboard shell", {
                status,
              });
            },
          },
        };
      },
    },
  );
  return {
    calls,
    logs,
    request: (path = "/dashboard", method = "GET", origin = "http://127.0.0.1:8080") =>
      m.default.fetch(
        new Request(origin + path, {
          method,
          ...(!["GET", "HEAD"].includes(method) ? { body: "PRIVATE_DETAIL" } : {}),
        }),
        {},
        {},
      ),
  };
}
const paths = [
  "/dashboard",
  "/dashboard/saved-jobs",
  "/dashboard/applications",
  "/dashboard/profile",
  "/dashboard/tools",
];
for (const path of paths)
  test("production dashboard is locked and no-store: " + path, async () => {
    const f = await server();
    for (const method of ["GET", "HEAD"]) {
      const r = await f.request(path, method);
      assert.equal(r.status, 403);
      assert.equal(r.headers.get("Cache-Control"), "private, no-store");
      assert.equal(r.headers.get("X-Robots-Tag"), "noindex, nofollow");
      assert.match(r.headers.get("Content-Security-Policy"), /frame-ancestors 'none'/);
      assert.equal(
        r.headers.get("Content-Security-Policy").match(/connect-src ([^;]+)/)[1],
        "'self' ws://127.0.0.1:8080 https://vaaotbjrtndrtijfsfqs.supabase.co",
      );
      assert.doesNotMatch(
        r.headers.get("Content-Security-Policy"),
        /report-uri|report-to|unsafe-eval|https:\/\/\*|wss:/,
      );
    }
    assert.equal(f.calls.length, 0);
  });
test("local preview reaches only a static handler with protected headers", async () => {
  const f = await server({ dev: true });
  for (const path of paths) {
    const r = await f.request(path);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("Cache-Control"), "private, no-store");
    assert.equal(r.headers.get("Referrer-Policy"), "no-referrer");
    assert.equal(r.headers.get("X-Frame-Options"), "DENY");
  }
  assert.equal(f.calls.length, 5);
});
test("preview requires approved loopback and exact port", async () => {
  const f = await server({ dev: true });
  for (const origin of [
    "http://localhost:8080",
    "http://127.0.0.1:3000",
    "https://example.invalid",
  ]) {
    assert.equal((await f.request("/dashboard", "GET", origin)).status, 403);
  }
  assert.equal(f.calls.length, 0);
});
test("dashboard methods and query-bearing aliases cannot reach SSR", async () => {
  const f = await server({ dev: true });
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    assert.equal((await f.request("/dashboard", method)).status, 405);
  }
  for (const path of [
    "/DASHBOARD/profile",
    "/dashboard//profile",
    "/dashboard/profile/",
    "/dash%62oard/profile",
    "/dashboard?notes=PRIVATE_DETAIL",
  ]) {
    const r = await f.request(path);
    assert.equal(r.status, 303);
    assert.doesNotMatch(r.headers.get("Location"), /PRIVATE_DETAIL|\?/);
  }
  assert.equal(f.calls.length, 0);
});
test("dashboard SSR failures cannot leak details or enter ordinary error reporting", async () => {
  for (const options of [{ fail: true }, { status: 500 }]) {
    const f = await server({ dev: true, ...options }),
      r = await f.request();
    assert.equal(r.status, 500);
    assert.doesNotMatch(await r.text(), /PRIVATE_DETAIL/);
    assert.deepEqual(f.logs, []);
  }
});
const jsx = (type, props) => ({ type, props: props ?? {} });
const nodes = (n) =>
  !n || typeof n !== "object"
    ? []
    : Array.isArray(n)
      ? n.flatMap(nodes)
      : [n, ...nodes(n.props?.children)];
async function rootFixture(path, marker) {
  const effects = [],
    replacements = [],
    reports = [],
    imports = [];
  const defs = {
    "react/jsx-runtime": { jsx, jsxs: jsx },
    react: {
      useState: (init) => [typeof init === "function" ? init() : init, () => {}],
      useEffect: (fn) => effects.push(fn),
      lazy: (fn) => {
        imports.push(fn);
        return "lazy-shell";
      },
      Suspense: "suspense",
    },
    "@tanstack/react-query": { QueryClient: class {}, QueryClientProvider: "query" },
    "@tanstack/react-router": {
      Outlet: "outlet",
      Link: "link",
      useRouter: () => ({ invalidate() {} }),
      useRouterState: () => path,
      HeadContent: "head",
      Scripts: "scripts",
      createRootRouteWithContext: () => (opts) => ({
        ...opts,
        useRouteContext: () => ({ queryClient: {} }),
      }),
    },
    "../lib/advertising/documents": advertisingDocuments,
    "../styles.css?url": { default: "local.css" },
    "../lib/lovable-error-reporting": { reportLovableError: (...args) => reports.push(args) },
    "@/lib/theme": { ThemeProvider: "theme" },
    "@/lib/seo-schema": { organizationSchema: () => ({}), safeJsonLd: JSON.stringify },
  };
  const globals = {
    window: { location: { replace: (p) => replacements.push(p) } },
    console: { error: (...args) => reports.push(args) },
  };
  if (marker)
    globals.document = { documentElement: { dataset: marker, classList: { toggle() {} } } };
  const m = await load("../../routes/__root.tsx", defs, {
    globals,
    append: "\nexport {RootShell,RootComponent,ErrorComponent};",
  });
  return { m, effects, replacements, reports, imports };
}
test("private dashboard document excludes shared providers, advertisements and analytics", async () => {
  const f = await rootFixture("/dashboard");
  const shell = f.m.RootShell({ children: null });
  assert.equal(shell.props["data-career-dashboard"], "true");
  assert.equal(nodes(shell).filter((n) => n.type === "script" && n.props.src).length, 0);
  const csp = nodes(shell).find((n) => n.type === "meta");
  assert.match(csp.props.content, /connect-src 'self' ws:\/\/127\.0\.0\.1:8080/);
  assert.equal(f.m.RootComponent().type.name, "DashboardDocument");
  f.effects.forEach((fn) => fn());
  assert.deepEqual(f.reports, []);
  assert.deepEqual(f.replacements, []);
});
for (const [path, marker] of [
  ["/dashboard", {}],
  ["/", { careerDashboard: "true" }],
  ["/tools/ats-resume-checker", { careerDashboard: "true" }],
])
  test(
    "document boundary blocks SPA content and forces fresh navigation: " + path + ":" + !!marker,
    async () => {
      const f = await rootFixture(path, marker);
      const c = f.m.RootComponent();
      assert.equal(c.type, "p");
      f.effects.forEach((fn) => fn());
      assert.equal(f.replacements.length, 1);
    },
  );
test("private root error boundary never calls third-party reporting", async () => {
  const f = await rootFixture("/dashboard", { careerDashboard: "true" });
  f.m.ErrorComponent({ error: Error("PRIVATE_DETAIL"), reset() {} });
  f.effects.forEach((fn) => fn());
  assert.deepEqual(f.reports, []);
});
test("dashboard has no private persistent storage or telemetry and uses only the guarded client", () => {
  const files = ["model.ts", "repository.ts", "session.ts"];
  for (const file of files)
    assert.doesNotMatch(
      read(file),
      /from ["']@supabase|\.from\(["'](?:jobs|user_profiles|saved_jobs|job_applications)|console\.|localStorage|sessionStorage|indexedDB/,
    );
  const ui = read("../../components/dashboard/DashboardWorkspace.tsx");
  assert.doesNotMatch(
    ui,
    /localStorage|sessionStorage|indexedDB|reportLovableError|gtag|createClient\(/,
  );
  assert.match(ui, /from "@\/integrations\/supabase\/client"/);
  const repository = read("supabase-repository.ts");
  assert.doesNotMatch(
    repository,
    /\.from\("jobs"\)|console\.|localStorage|sessionStorage|indexedDB|service_role/,
  );
  assert.match(repository, /\.from\("dashboard_published_jobs"\)/);
  assert.match(read("session.ts"), /signOut\(\{ scope: "local" \}\)/);
});
