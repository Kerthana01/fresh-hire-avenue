import { advertisingDocuments } from "../advertising/test-support.mjs";
import { checkoutTestModules } from "../services/checkout-test-support.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";
import ts from "typescript";
import { Component } from "react";
const path = "/tools/in-hand-salary-calculator",
  ats = "/tools/ats-resume-checker";
const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
const originalFetch = globalThis.fetch;
let network = 0;
globalThis.fetch = () => {
  network++;
  throw Error("Offline tests forbid network.");
};
after(() => {
  globalThis.fetch = originalFetch;
  assert.equal(network, 0);
});
const jsx = (type, props) => ({ type, props: props ?? {} });
function visit(node, fn) {
  if (!node) return [];
  if (Array.isArray(node)) return node.flatMap((n) => visit(n, fn));
  if (typeof node !== "object") return [];
  return [...(fn(node) ? [node] : []), ...visit(node.props?.children, fn)];
}
async function load(
  file,
  definitions,
  { globals = {}, append = "", dynamic, env = { PROD: true, MODE: "production" } } = {},
) {
  definitions = { ...checkoutTestModules, ...definitions };
  const context = createContext(globals);
  async function synthetic(values) {
    const m = new SyntheticModule(
      Object.keys(values),
      function () {
        for (const [k, v] of Object.entries(values)) this.setExport(k, v);
      },
      { context },
    );
    await m.link(() => assert.fail("Unexpected dependency"));
    await m.evaluate();
    return m;
  }
  const source = ts.transpileModule(read(file) + append, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  const m = new SourceTextModule(source, {
    context,
    initializeImportMeta: (meta) => {
      meta.env = env;
    },
    importModuleDynamically: async (name) => {
      assert.ok(dynamic);
      return synthetic(await dynamic(name));
    },
  });
  await m.link((name) => {
    assert.ok(Object.hasOwn(definitions, name), "Unexpected module: " + name);
    return synthetic(definitions[name]);
  });
  await m.evaluate();
  return m.namespace;
}
async function server({
  fail = false,
  status = 200,
  env = { DEV: true, PROD: false, MODE: "development" },
} = {}) {
  const calls = [],
    logs = [];
  const m = await load(
    "../../server.ts",
    {
      "./lib/error-capture": { consumeLastCapturedError: () => null },
      "./lib/error-page": { renderErrorPage: () => "ordinary" },
      "./lib/interview/release": { interviewIndexable: () => false },
      "./lib/advertising/documents": advertisingDocuments,
    },
    {
      globals: {
        URL,
        Headers,
        Request,
        Response,
        console: { error: (...values) => logs.push(values) },
      },
      env,
      dynamic: async (name) => {
        assert.equal(name, "@tanstack/react-start/server-entry");
        return {
          default: {
            fetch(request) {
              calls.push(request);
              if (fail) throw Error("SYNTHETIC_PRIVATE_SALARY");
              return new Response("isolated shell", { status });
            },
          },
        };
      },
    },
  );
  return {
    calls,
    logs,
    request: (suffix = path, init) =>
      m.default.fetch(new Request("http://127.0.0.1:8080" + suffix, init), {}, {}),
  };
}
test("salary GET/HEAD are isolated and noindex on the approved development origin", async () => {
  const fixture = await server();
  for (const method of ["GET", "HEAD"]) {
    const response = await fixture.request(path, { method });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("X-Robots-Tag"), "noindex, nofollow");
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.equal(response.headers.get("Referrer-Policy"), "no-referrer");
    const csp = response.headers.get("Content-Security-Policy");
    assert.match(csp, /connect-src 'none'/);
    assert.match(csp, /form-action 'none'/);
    assert.match(csp, /frame-ancestors 'none'/);
    assert.doesNotMatch(csp, /https:|report-uri|report-to|unsafe-eval/);
  }
});
test("salary and ATS retain identical restrictive CSP", async () => {
  const f = await server();
  assert.equal(
    (await f.request()).headers.get("Content-Security-Policy"),
    (await f.request(ats)).headers.get("Content-Security-Policy"),
  );
  assert.equal((await f.request(ats)).headers.get("X-Robots-Tag"), "noindex, nofollow");
});
test("salary query strings and aliases redirect before SSR without retaining values", async () => {
  const f = await server();
  for (const suffix of [
    path + "?ctc=SYNTHETIC_PRIVATE_SALARY",
    path + "/",
    "/TOOLS/IN-HAND-SALARY-CALCULATOR",
    "/tools//in-hand-salary-calculator",
    "/tools/in%2Dhand-salary-calculator",
  ]) {
    const r = await f.request(suffix);
    assert.equal(r.status, 303);
    assert.equal(r.headers.get("Location"), path);
    assert.doesNotMatch(await r.text(), /SYNTHETIC/);
  }
  assert.equal(f.calls.length, 0);
});
test("salary body-bearing methods are denied before SSR", async () => {
  const f = await server();
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    const r = await f.request(path, { method, body: "SYNTHETIC_PRIVATE_SALARY" });
    assert.equal(r.status, 405);
  }
  assert.equal(f.calls.length, 0);
  assert.deepEqual(f.logs, []);
});
test("salary server errors neither log nor return input-bearing failures", async () => {
  for (const options of [{ fail: true }, { status: 500 }]) {
    const f = await server(options);
    const r = await f.request();
    assert.equal(r.status, 500);
    assert.doesNotMatch(await r.text(), /SYNTHETIC/);
    assert.deepEqual(f.logs, []);
  }
});
async function root({ pathname = path, marker, production = true } = {}) {
  const effects = [],
    replacements = [],
    reports = [],
    logs = [],
    imports = [];
  const defs = {
    "react/jsx-runtime": { jsx, jsxs: jsx },
    react: {
      useState: (init) => [typeof init === "function" ? init() : init, () => {}],
      useEffect: (fn) => effects.push(fn),
      lazy: (fn) => {
        imports.push(fn);
        return "website";
      },
      Suspense: "suspense",
    },
    "@tanstack/react-query": { QueryClient: class {}, QueryClientProvider: "provider" },
    "@tanstack/react-router": {
      Outlet: "outlet",
      Link: "router-link",
      useRouter: () => ({ invalidate() {} }),
      useRouterState: () => pathname,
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
    window: { location: { replace: (url) => replacements.push(url) } },
    console: { error: (...args) => logs.push(args) },
  };
  if (marker)
    globals.document = { documentElement: { dataset: marker, classList: { toggle() {} } } };
  const m = await load("../../routes/__root.tsx", defs, {
    globals,
    append: "\nexport {RootShell,RootComponent,CheckerShell,ErrorComponent};",
    env: { PROD: production, MODE: production ? "production" : "development" },
  });
  return { m, effects, replacements, reports, logs, imports };
}
test("salary SSR shell omits shared auth, Supabase, advertising and query providers", async () => {
  const f = await root();
  const shell = f.m.RootShell({ children: null });
  assert.equal(shell.props["data-salary-calculator"], "true");
  assert.equal(shell.props["data-resume-checker"], undefined);
  assert.equal(visit(shell, (n) => n.type === "script").length, 0);
  assert.match(visit(shell, (n) => n.type === "meta")[0].props.content, /connect-src 'none'/);
  const component = f.m.RootComponent();
  assert.equal(component.type.name, "CheckerShell");
  assert.equal(component.props.salary, true);
  assert.equal(visit(component, (n) => n.type === "provider" || n.type === "website").length, 0);
  f.effects.forEach((fn) => fn());
  assert.deepEqual(f.replacements, []);
  assert.deepEqual(f.reports, []);
  assert.deepEqual(f.logs, []);
});
test("salary hydration uses its server marker without loading the shared shell", async () => {
  const f = await root({ marker: { salaryCalculator: "true" } });
  assert.equal(f.m.RootComponent().props.salary, true);
  f.effects.forEach((fn) => fn());
  assert.deepEqual(f.replacements, []);
});
test("SPA entry, exit and private-tool switches require fresh documents", async () => {
  for (const [pathname, marker, target] of [
    [path, { resumeChecker: undefined }, path],
    ["/jobs", { salaryCalculator: "true" }, "/jobs"],
    [ats, { salaryCalculator: "true" }, ats],
    [path, { resumeChecker: "true" }, path],
  ]) {
    const f = await root({ pathname, marker });
    const tree = f.m.RootComponent();
    assert.equal(tree.props.role, "status");
    f.effects.forEach((fn) => fn());
    assert.deepEqual(f.replacements, [target]);
    assert.deepEqual(f.reports, []);
  }
});
test("salary errors suppress third-party reports and console logging", async () => {
  const f = await root({ marker: { salaryCalculator: "true" } });
  f.m.ErrorComponent({ error: Error("SYNTHETIC_PRIVATE_SALARY"), reset() {} });
  f.effects.forEach((fn) => fn());
  assert.deepEqual(f.logs, []);
  assert.deepEqual(f.reports, []);
});
test("salary shell uses native exit anchors and in-memory theme", async () => {
  const f = await root();
  const shell = f.m.CheckerShell({ salary: true });
  const links = visit(shell, (n) => n.type === "a");
  assert.ok(links.some((n) => n.props.href === "/"));
  assert.equal(visit(shell, (n) => n.type === "router-link").length, 0);
});
test("calculator files have no persistence, network, reporting or server functions", () => {
  for (const file of [
    "./calculate.ts",
    "./rules.ts",
    "../../components/salary/SalaryCalculator.tsx",
    "../../components/salary/SalaryResults.tsx",
    "../../routes/tools.in-hand-salary-calculator.tsx",
  ]) {
    const source = read(file);
    assert.doesNotMatch(
      source,
      /\b(?:fetch|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|indexedDB|console|supabase|createServerFn|useQuery|useMutation)\b/,
    );
    assert.doesNotMatch(source, /dangerouslySetInnerHTML|action=|<script|<iframe/);
  }
});
test("calculator stays excluded from the sitemap, noindex and has one canonical", async () => {
  assert.ok(!read("../../routes/sitemap[.]xml.ts").includes(path));
  // Actual development/production entry rendering is covered by activation.test.mjs.
  const m = await load("../../routes/tools.in-hand-salary-calculator.tsx", {
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "@tanstack/react-router": { createFileRoute: () => (opts) => opts },
    "@/components/salary/SalaryCalculator": { SalaryCalculator: "calculator" },
    "@/lib/seo-schema": { SITE_URL: "https://site.example.invalid" },
  });
  const head = m.Route.head();
  assert.equal(head.meta.find((item) => item.name === "robots").content, "noindex, nofollow");
  assert.equal(head.links.length, 1);
  assert.equal(head.links[0].href, "https://site.example.invalid" + path);
});
test("CTC controls, manual confirmations, stale-result invalidation and reset", async () => {
  const state = [];
  let cursor = 0;
  const useState = (init) => {
    const i = cursor++;
    if (!(i in state)) state[i] = typeof init === "function" ? init() : init;
    return [
      state[i],
      (next) => {
        state[i] = typeof next === "function" ? next(state[i]) : next;
      },
    ];
  };
  const base = {
    ctc: 0,
    taxYear: "2026-27",
    regime: "new",
    location: "Manual",
    basicMode: "percent",
    basic: 50,
    da: 0,
    variable: 0,
    bonus: 0,
    variablePayout: 100,
    bonusPayout: 100,
    employerNps: 0,
    otherEmployer: 0,
    hra: 0,
    rent: 0,
    investments: 0,
    personalNps: 0,
    healthSelf: 0,
    healthParents: 0,
    otherPayrollAnnual: 0,
    otherPayrollMonthly: 0,
    pfMode: "none",
    gratuityMode: "none",
    ptMode: "manual",
    ptConfirmed: true,
    ptAnnual: 0,
    ptMonthly: 0,
  };
  const m = await load(
    "../../components/salary/SalaryCalculator.tsx",
    {
      "react/jsx-runtime": { jsx, jsxs: jsx, Fragment: "fragment" },
      react: { Component, useState, useEffect() {} },
      "@/components/ui/button": { Button: "button" },
      "@/components/ui/input": { Input: "input" },
      "@/lib/salary/calculate": {
        defaultSalaryInput: () => ({ ...base }),
        calculateSalary: (input) => ({ synthetic: true, input }),
        formatINR: (n) => "INR " + n,
        parseINR: Number,
        SalaryInputError: class extends Error {},
      },
      "@/lib/salary/rules": { HRA_CITIES: [], MONTHS: ["April"], SOURCES: [], TAX_YEAR: "2026-27" },
      "./SalaryResults": { SalaryResults: "results" },
    },
    { globals: { Intl, Number }, append: "\nexport {CalculatorForm};" },
  );
  const render = () => {
    cursor = 0;
    return m.CalculatorForm();
  };
  let tree = render();
  assert.equal(visit(tree, (n) => n.type === "details")[0].props.open, false);
  visit(tree, (n) => n.props?.id === "salary-ctc")[0].props.onChange({
    target: { value: "1500000" },
  });
  visit(tree, (n) => n.props?.id === "salary-exclusions")[0].props.onChange({
    target: { checked: true },
  });
  tree = render();
  let form = visit(tree, (n) => n.type === "form")[0];
  form.props.onSubmit({ preventDefault() {} });
  tree = render();
  assert.equal(visit(tree, (n) => n.type === "results").length, 1);
  visit(tree, (n) => n.props?.id === "salary-ctc")[0].props.onChange({
    target: { value: "2000000" },
  });
  tree = render();
  assert.equal(visit(tree, (n) => n.type === "results").length, 0);
  assert.equal(state[0].ctc, 2000000);
  form = visit(tree, (n) => n.type === "form")[0];
  form.props.onSubmit({ preventDefault() {} });
  tree = render();
  const reset = visit(tree, (n) => n.type === "button" && n.props.children === "Reset")[0];
  reset.props.onClick();
  tree = render();
  assert.equal(visit(tree, (n) => n.props?.id === "salary-ctc")[0].props.value, "");
  assert.equal(visit(tree, (n) => n.type === "results").length, 0);
  assert.equal(state[0].ctc, 0);
});
