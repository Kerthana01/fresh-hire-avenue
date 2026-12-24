import { advertisingDocuments } from "../advertising/test-support.mjs";
import { checkoutTestModules } from "../services/checkout-test-support.mjs";
// Offline VM/React-render tests only: no server, browser, database or network.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import ts from "typescript";

const originalFetch = globalThis.fetch;
let network = 0;
globalThis.fetch = () => {
  network++;
  throw new Error("Offline test: network disabled.");
};
after(() => {
  globalThis.fetch = originalFetch;
  assert.equal(network, 0);
});
const path = "/tools/ats-resume-checker";
const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
const plain = (value) => JSON.parse(JSON.stringify(value));
const jsx = (type, props) => ({ type, props: props ?? {} });
function visit(node, predicate) {
  if (!node) return [];
  if (Array.isArray(node)) return node.flatMap((item) => visit(item, predicate));
  if (typeof node !== "object") return [];
  return [...(predicate(node) ? [node] : []), ...visit(node.props?.children, predicate)];
}
async function load(
  file,
  definitions,
  { globals = {}, append = "", env = { PROD: true, MODE: "production" }, dynamic } = {},
) {
  definitions = { ...checkoutTestModules, ...definitions };
  const context = createContext({ ...globals });
  const source = ts.transpileModule(read(file) + append, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  async function synthetic(values) {
    const module = new SyntheticModule(
      Object.keys(values),
      function () {
        for (const [key, value] of Object.entries(values)) this.setExport(key, value);
      },
      { context },
    );
    await module.link(() => {
      throw new Error("Unexpected synthetic import.");
    });
    await module.evaluate();
    return module;
  }
  const module = new SourceTextModule(source, {
    context,
    initializeImportMeta: (meta) => {
      meta.env = env;
    },
    importModuleDynamically: async (name) => {
      if (!dynamic) throw new Error("Unexpected dynamic import.");
      return synthetic(await dynamic(name));
    },
  });
  await module.link(async (name) => {
    assert.ok(Object.hasOwn(definitions, name), "Unexpected dependency: " + name);
    return synthetic(definitions[name]);
  });
  await module.evaluate();
  return module.namespace;
}

async function serverFixture({ fail = false, status = 200, env, robots } = {}) {
  const calls = [];
  const logs = [];
  const module = await load(
    "../../server.ts",
    {
      "./lib/error-capture": {
        consumeLastCapturedError: () => new Error("SYNTHETIC_PRIVATE_CAUSE"),
      },
      "./lib/error-page": { renderErrorPage: () => "Ordinary error page" },
      "./lib/interview/release": { interviewIndexable: () => false },
      "./lib/advertising/documents": advertisingDocuments,
    },
    {
      ...(env ? { env } : {}),
      globals: {
        URL,
        Headers,
        Request,
        Response,
        console: { error: (...args) => logs.push(args) },
      },
      dynamic: async (name) => {
        assert.equal(name, "@tanstack/react-start/server-entry");
        return {
          default: {
            fetch(request) {
              calls.push(request);
              if (fail) throw new Error("SYNTHETIC_PRIVATE_CAUSE");
              return new Response("<html>Static shell</html>", {
                status,
                headers: robots ? { "X-Robots-Tag": robots } : {},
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
    fetch: (suffix = path, init) =>
      module.default.fetch(new Request("https://local.example.invalid" + suffix, init), {}, {}),
  };
}
test("checker GET/HEAD responses enforce no outbound connections and no external scripts", async () => {
  const fixture = await serverFixture();
  for (const method of ["GET", "HEAD"]) {
    const response = await fixture.fetch(path, { method });
    assert.equal(response.status, 200);
    const policy = response.headers.get("Content-Security-Policy");
    assert.match(policy, /connect-src 'none'/);
    assert.match(policy, /script-src 'self' 'unsafe-inline'/);
    assert.match(policy, /form-action 'none'/);
    assert.match(policy, /frame-ancestors 'none'/);
    assert.match(policy, /object-src 'none'/);
    assert.match(policy, /worker-src blob:/);
    assert.doesNotMatch(policy, /https:|report-uri|report-to|unsafe-eval/);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.equal(response.headers.get("Referrer-Policy"), "no-referrer");
    assert.equal(response.headers.get("X-Frame-Options"), "DENY");
  }
  assert.equal(fixture.calls.length, 2);
});
test("checker rejects all body-bearing methods before invoking SSR", async () => {
  const fixture = await serverFixture();
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    const response = await fixture.fetch(path, {
      method,
      body: "SYNTHETIC_PRIVATE_RESUME",
    });
    assert.equal(response.status, 405);
    assert.equal(response.headers.get("Allow"), "GET, HEAD");
  }
  assert.equal(fixture.calls.length, 0);
  assert.deepEqual(fixture.logs, []);
});
test("checker strips query strings and canonicalizes trailing slashes before SSR", async () => {
  const fixture = await serverFixture();
  for (const suffix of [path + "?resume=SYNTHETIC_PRIVATE_RESUME", path + "/"]) {
    const response = await fixture.fetch(suffix);
    assert.equal(response.status, 303);
    assert.equal(response.headers.get("Location"), path);
    assert.doesNotMatch(await response.text(), /SYNTHETIC/);
  }
  assert.equal(fixture.calls.length, 0);
});
test("encoded, duplicate-slash and mixed-case checker paths cannot receive the ordinary shell policy", async () => {
  const fixture = await serverFixture();
  for (const suffix of [
    "/TOOLS/ATS-RESUME-CHECKER",
    "/tools/ats%2Dresume-checker",
    "/tools//ats-resume-checker",
  ]) {
    const response = await fixture.fetch(suffix);
    assert.equal(response.status, 303);
    assert.equal(response.headers.get("Location"), path);
    assert.match(response.headers.get("Content-Security-Policy"), /connect-src 'none'/);
  }
  assert.equal(fixture.calls.length, 0);
});
test("checker server failures do not log or return raw errors or nested causes", async () => {
  for (const options of [{ fail: true }, { status: 500 }]) {
    const fixture = await serverFixture(options);
    const response = await fixture.fetch();
    assert.equal(response.status, 500);
    assert.doesNotMatch(await response.text(), /SYNTHETIC/);
    assert.match(response.headers.get("Content-Security-Policy"), /connect-src 'none'/);
    assert.deepEqual(fixture.logs, []);
  }
});
test("ordinary website responses strengthen script policy and retain error behavior", async () => {
  const fixture = await serverFixture();
  const response = await fixture.fetch("/jobs");
  assert.match(response.headers.get("Content-Security-Policy"), /script-src 'self'/);
  assert.equal(response.headers.get("Cache-Control"), null);
  assert.equal(await response.text(), "<html>Static shell</html>");
  const failing = await serverFixture({ fail: true });
  assert.equal((await failing.fetch("/jobs")).status, 500);
  assert.equal(failing.logs.length, 1);
});

async function rootFixture({ pathname = path, documentMarker, production = true } = {}) {
  const effects = [],
    replacements = [],
    logs = [],
    reports = [],
    imports = [];
  const definitions = {
    "react/jsx-runtime": { jsx, jsxs: jsx },
    react: {
      useEffect: (fn) => effects.push(fn),
      useState: (init) => [typeof init === "function" ? init() : init, () => {}],
      lazy: (fn) => {
        imports.push(fn);
        return "lazy-website-shell";
      },
      Suspense: "suspense",
    },
    "@tanstack/react-query": {
      QueryClient: class {},
      QueryClientProvider: "query-provider",
    },
    "@tanstack/react-router": {
      Outlet: "outlet",
      Link: "link",
      useRouter: () => ({ invalidate() {} }),
      useRouterState: () => pathname,
      HeadContent: "head-content",
      Scripts: "scripts",
      createRootRouteWithContext: () => (options) => ({
        ...options,
        useRouteContext: () => ({ queryClient: {} }),
      }),
    },
    "../lib/advertising/documents": advertisingDocuments,
    "../styles.css?url": { default: "/assets/app.css" },
    "../lib/lovable-error-reporting": {
      reportLovableError: (...args) => reports.push(args),
    },
    "@/lib/theme": { ThemeProvider: "theme-provider" },
    "@/lib/seo-schema": {
      organizationSchema: () => ({}),
      safeJsonLd: JSON.stringify,
    },
  };
  const globals = {
    console: { error: (...args) => logs.push(args) },
    window: { location: { replace: (url) => replacements.push(url) } },
  };
  if (documentMarker !== undefined)
    globals.document = {
      documentElement: {
        dataset: { resumeChecker: documentMarker },
        classList: { toggle() {} },
      },
    };
  const module = await load("../../routes/__root.tsx", definitions, {
    globals,
    env: { PROD: production, MODE: production ? "production" : "development" },
    append: "\nexport { RootShell, RootComponent, ErrorComponent, CheckerShell };",
  });
  return { module, effects, replacements, logs, reports, imports };
}
test("private root omits shared providers and advertising in production", async () => {
  const fixture = await rootFixture();
  const shell = fixture.module.RootShell({ children: "content" });
  assert.equal(shell.props["data-resume-checker"], "true");
  assert.equal(visit(shell, (node) => node.type === "script").length, 0);
  const meta = visit(shell, (node) => node.type === "meta")[0];
  assert.match(meta.props.content, /connect-src 'none'/);
  const root = fixture.module.RootComponent();
  assert.equal(root.type.name, "CheckerShell");
  assert.equal(
    visit(
      root,
      (node) =>
        node.type === "query-provider" ||
        node.type === "theme-provider" ||
        node.type === "lazy-website-shell",
    ).length,
    0,
  );
  fixture.effects.forEach((fn) => fn());
  assert.deepEqual(fixture.replacements, []);
  // lazy() registered one loader, but the loader was never executed.
  assert.equal(fixture.imports.length, 1);
});
test("checker aliases are treated as private even if routed client-side", async () => {
  for (const pathname of ["/TOOLS/ATS-RESUME-CHECKER", "/tools/ats%2Dresume-checker", path + "/"]) {
    const fixture = await rootFixture({ pathname });
    assert.equal(fixture.module.RootShell({ children: null }).props["data-resume-checker"], "true");
    assert.equal(fixture.module.RootComponent().type.name, "CheckerShell");
  }
});
test("SPA entry cannot render private inputs until a fresh document opens", async () => {
  const fixture = await rootFixture({ documentMarker: "false" });
  const root = fixture.module.RootComponent();
  assert.equal(root.type, "p");
  assert.equal(visit(root, (node) => node.type === "outlet").length, 0);
  fixture.effects.forEach((fn) => fn());
  assert.deepEqual(fixture.replacements, [path]);
});
test("leaving private document reloads ordinary website instead of reusing restricted shell", async () => {
  const fixture = await rootFixture({
    pathname: "/jobs",
    documentMarker: "true",
  });
  assert.equal(fixture.module.RootComponent().type, "p");
  fixture.effects.forEach((fn) => fn());
  assert.deepEqual(fixture.replacements, ["/jobs"]);
});
test("normal production shell now omits AdSense as well as the private checker", async () => {
  const regular = await rootFixture({ pathname: "/jobs" });
  const scripts = visit(
    regular.module.RootShell({ children: null }),
    (node) => node.type === "script",
  );
  assert.equal(scripts.length, 0);
  assert.equal(regular.module.RootComponent().type, "query-provider");
});
test("private root errors suppress logs and third-party reporting", async () => {
  const fixture = await rootFixture({ documentMarker: "true" });
  fixture.module.ErrorComponent({
    error: new Error("SYNTHETIC_PRIVATE_MARKER"),
    reset() {},
  });
  fixture.effects.forEach((fn) => fn());
  assert.deepEqual(fixture.logs, []);
  assert.deepEqual(fixture.reports, []);
});
test("ordinary root error reporting remains available", async () => {
  const fixture = await rootFixture({
    pathname: "/jobs",
    documentMarker: "false",
  });
  fixture.module.ErrorComponent({ error: new Error("synthetic"), reset() {} });
  fixture.effects.forEach((fn) => fn());
  assert.equal(fixture.logs.length, 1);
  assert.equal(fixture.reports.length, 1);
});
test("checker theme controls use memory only; development marker is mode-specific", async () => {
  for (const production of [true, false]) {
    const fixture = await rootFixture({ production });
    const tree = fixture.module.CheckerShell();
    assert.equal(visit(tree, (node) => node.props.role === "status").length, production ? 0 : 1);
  }
});

test("auth-attacher loads no client until invocation and preserves session headers", async () => {
  for (const token of [null, "SYNTHETIC_TOKEN"]) {
    let middleware,
      imports = 0,
      nextOptions;
    await load(
      "../../integrations/supabase/auth-attacher.ts",
      {
        "@tanstack/react-start": {
          createMiddleware: () => ({
            client(fn) {
              middleware = fn;
              return fn;
            },
          }),
        },
      },
      {
        dynamic: async (name) => {
          assert.equal(name, "./client");
          imports++;
          return {
            supabase: {
              auth: {
                getSession: async () => ({
                  data: { session: token ? { access_token: token } : null },
                }),
              },
            },
          };
        },
      },
    );
    assert.equal(imports, 0);
    await middleware({
      next(options) {
        nextOptions = options;
        return "ok";
      },
    });
    assert.equal(imports, 1);
    assert.deepEqual(plain(nextOptions.headers), token ? { Authorization: "Bearer " + token } : {});
  }
});
test("auth-attacher retains existing rejection behavior", async () => {
  let middleware;
  const failure = new Error("synthetic SDK failure");
  await load(
    "../../integrations/supabase/auth-attacher.ts",
    {
      "@tanstack/react-start": {
        createMiddleware: () => ({
          client(fn) {
            middleware = fn;
          },
        }),
      },
    },
    {
      dynamic: async () => ({
        supabase: {
          auth: {
            getSession() {
              throw failure;
            },
          },
        },
      }),
    },
  );
  await assert.rejects(
    middleware({
      next() {
        assert.fail("Must not continue after SDK error.");
      },
    }),
    (error) => error === failure,
  );
});

async function checkerFixture({ fail = false, insufficient = false } = {}) {
  const values = [],
    refs = [],
    logs = [];
  let stateIndex = 0,
    refIndex = 0,
    calls = 0,
    focus = 0;
  const setters = [],
    timers = new Map(),
    effects = [];
  let timerId = 0,
    failNext = false;
  const module = await load(
    "../../components/resume/ResumeChecker.tsx",
    {
      "react/jsx-runtime": { jsx, jsxs: jsx },
      react: {
        Component: class {},
        useMemo: (fn) => fn(),
        useEffect: (effect) => effects.push(effect),
        useState(init) {
          const index = stateIndex++;
          if (!(index in values)) values[index] = init;
          const set = (value) => {
            values[index] = typeof value === "function" ? value(values[index]) : value;
          };
          setters[index] = set;
          return [values[index], set];
        },
        useRef(init) {
          const index = refIndex++;
          return (
            refs[index] ??
            (refs[index] = {
              current:
                init !== null
                  ? init
                  : {
                      focus() {
                        focus++;
                      },
                    },
            })
          );
        },
      },
      "@/components/ui/button": { Button: "button" },
      "@/components/ui/textarea": { Textarea: "textarea" },
      "./ResumeResults": { ResumeResults: "results" },
      "./ResumeUpload": { ResumeUpload: "upload" },
      "./ResumeScan": { ResumeScan: "scan" },
      "@/lib/resume/analysis": {
        RESUME_LIMIT: 50000,
        DESCRIPTION_LIMIT: 30000,
        SKILL_ALIASES: {},
        analyzeResume(a, b) {
          calls++;
          if (fail || failNext)
            throw new Error("SYNTHETIC_PRIVATE_MARKER", {
              cause: new Error(a + b),
            });
          return {
            status: insufficient ? "insufficient" : "ready",
            score: insufficient ? null : 50,
            message: "More evidence needed.",
          };
        },
      },
    },
    {
      globals: {
        setTimeout: (fn, delay) => {
          const id = ++timerId;
          timers.set(id, { fn, delay });
          return id;
        },
        clearTimeout: (id) => timers.delete(id),
        console: {
          error: (...args) => logs.push(args),
          log: (...args) => logs.push(args),
        },
      },
    },
  );
  return {
    timers,
    effects,
    failNext: () => {
      failNext = true;
    },
    tick() {
      const [id, task] = timers.entries().next().value;
      timers.delete(id);
      task.fn();
    },
    values,
    refs,
    logs,
    setters,
    calls: () => calls,
    focus: () => focus,
    render() {
      stateIndex = 0;
      refIndex = 0;
      return module.ResumeChecker();
    },
  };
}
function setInputs(f) {
  const tree = f.render();
  visit(tree, (n) => n.type === "upload")[0].props.onText("SYNTHETIC_RESUME");
  visit(tree, (n) => n.type === "textarea")[0].props.onChange({
    target: { value: "SYNTHETIC_JOB_DESCRIPTION" },
  });
}
function analyzeButton(f) {
  return visit(f.render(), (n) => n.props?.["aria-label"] === "Analyze My Resume")[0];
}

test("only the job-description textarea is visible; extracted content remains internal", async () => {
  const f = await checkerFixture();
  const tree = f.render();
  const inputs = visit(tree, (n) => n.type === "textarea");
  assert.equal(inputs.length, 1);
  assert.equal(inputs[0].props.id, "job-description");
  assert.equal(inputs[0].props.maxLength, 30000);
  assert.equal(inputs[0].props.autoComplete, "off");
  assert.equal(inputs[0].props.spellCheck, false);
  assert.equal(
    visit(tree, (n) => n.props?.id === "resume-text" || n.props?.id === "resume-length").length,
    0,
  );
  assert.equal(visit(tree, (n) => n.type === "form").length, 0);
});

test("analysis readiness blocks empty, insufficient and extracting inputs", async () => {
  for (const insufficient of [false, true]) {
    const f = await checkerFixture({ insufficient });
    assert.equal(analyzeButton(f).props.disabled, true);
    setInputs(f);
    assert.equal(analyzeButton(f).props.disabled, insufficient);
    f.setters[6](true);
    assert.equal(analyzeButton(f).props.disabled, true);
  }
});

test("analysis transitions to a scan, rejects duplicate clicks and then displays an actual result", async () => {
  const f = await checkerFixture();
  setInputs(f);
  const button = analyzeButton(f);
  button.props.onClick();
  button.props.onClick();
  assert.equal(f.timers.size, 1);
  assert.equal(f.values[7], true);
  assert.equal(f.values[2], null);
  assert.equal(analyzeButton(f).props.disabled, true);
  assert.equal(visit(f.render(), (n) => n.type === "scan").length, 1);
  const calls = f.calls();
  f.tick();
  assert.equal(f.calls(), calls + 1);
  assert.equal(f.values[2], null);
  assert.equal(f.timers.size, 1);
  const delay = [...f.timers.values()][0].delay;
  assert.ok(delay >= 0 && delay <= 1200);
  f.tick();
  assert.equal(f.values[7], false);
  assert.equal(f.values[2].score, 50);
  assert.equal(visit(f.render(), (n) => n.type === "scan").length, 0);
  assert.equal(visit(f.render(), (n) => n.type === "results").length, 1);
});

test("changing the description cancels analysis and even a replayed late completion cannot restore it", async () => {
  const f = await checkerFixture();
  setInputs(f);
  analyzeButton(f).props.onClick();
  f.tick();
  const late = [...f.timers.values()][0].fn;
  visit(f.render(), (n) => n.type === "textarea")[0].props.onChange({
    target: { value: "NEW_SYNTHETIC_JOB" },
  });
  assert.equal(f.timers.size, 0);
  late();
  assert.equal(f.values[2], null);
  assert.equal(f.values[7], false);
});

test("file removal or replacement invalidates pending calculation and stale analysis", async () => {
  const f = await checkerFixture();
  setInputs(f);
  analyzeButton(f).props.onClick();
  const late = [...f.timers.values()][0].fn;
  visit(f.render(), (n) => n.type === "upload")[0].props.onText("");
  assert.equal(f.values[0], "");
  assert.equal(f.timers.size, 0);
  late();
  assert.equal(f.values[2], null);
  assert.equal(f.values[7], false);
});

test("late callbacks cannot orphan a newer presentation timer", async () => {
  const f = await checkerFixture();
  setInputs(f);
  analyzeButton(f).props.onClick();
  f.tick();
  const old = [...f.timers.values()][0].fn;
  visit(f.render(), (n) => n.type === "textarea")[0].props.onChange({
    target: { value: "NEW_SYNTHETIC_JOB" },
  });
  analyzeButton(f).props.onClick();
  f.tick();
  old();
  visit(
    f.render(),
    (n) => n.type === "button" && n.props.children === "Clear analysis",
  )[0].props.onClick();
  assert.equal(f.timers.size, 0);
  assert.equal(f.values[2], null);
});

test("analysis failures stop the scan, restore the action and expose only a fixed message", async () => {
  const f = await checkerFixture();
  setInputs(f);
  analyzeButton(f).props.onClick();
  f.failNext();
  f.tick();
  assert.equal(f.values[7], false);
  assert.equal(f.values[2], null);
  assert.match(f.values[3], /Analysis could not be completed/);
  assert.doesNotMatch(f.values[3], /SYNTHETIC/);
  assert.equal(f.timers.size, 0);
  assert.deepEqual(f.logs, []);
});

test("clear drops internal resume, description, results and all pending timers", async () => {
  const f = await checkerFixture();
  setInputs(f);
  analyzeButton(f).props.onClick();
  const late = [...f.timers.values()][0].fn;
  visit(
    f.render(),
    (n) => n.type === "button" && n.props.children === "Clear analysis",
  )[0].props.onClick();
  late();
  assert.deepEqual(f.values.slice(0, 4), ["", "", null, ""]);
  assert.equal(f.values[7], false);
  assert.equal(f.timers.size, 0);
  assert.equal(f.focus(), 1);
});

test("unmount invalidates callbacks and clears calculation and presentation timers", async () => {
  const f = await checkerFixture();
  setInputs(f);
  analyzeButton(f).props.onClick();
  const late = [...f.timers.values()][0].fn;
  const cleanup = f.effects[1]();
  cleanup();
  late();
  assert.equal(f.timers.size, 0);
  assert.equal(f.values[2], null);
});

test("job-description clear and start-new preserve their safe reset behavior", async () => {
  const f = await checkerFixture();
  setInputs(f);
  f.setters[2]({ status: "ready", score: 50 });
  visit(
    f.render(),
    (n) => n.type === "button" && n.props.children === "Clear job description",
  )[0].props.onClick();
  assert.equal(f.values[0], "SYNTHETIC_RESUME");
  assert.equal(f.values[1], "");
  assert.equal(f.values[2], null);
  setInputs(f);
  f.setters[2]({ status: "ready", score: 50 });
  visit(
    f.render(),
    (n) => n.type === "button" && n.props.children === "Start new analysis",
  )[0].props.onClick();
  assert.deepEqual(f.values.slice(0, 4), ["", "", null, ""]);
});

test("scan presentation is local, accessible, unmeasured and reduced-motion aware", async () => {
  const m = await load("../../components/resume/ResumeScan.tsx", {
    "react/jsx-runtime": {
      jsx: jsxRuntime.jsx,
      jsxs: jsxRuntime.jsxs,
      Fragment: jsxRuntime.Fragment,
    },
  });
  const html = renderToStaticMarkup(React.createElement(m.ResumeScan));
  assert.match(html, /role="status"/);
  assert.match(html, /animateTransform/);
  assert.match(html, /motion-reduce:hidden/);
  assert.match(html, /motion-reduce:animate-none/);
  assert.match(html, /not measured progress/);
  assert.doesNotMatch(html, /[0-9]+%|https?:/);
});

for (const [score, label, color] of [
  [0, "Needs improvement", "red"],
  [49, "Needs improvement", "red"],
  [50, "Moderate match", "amber"],
  [74, "Moderate match", "amber"],
  [75, "Strong match", "green"],
  [100, "Strong match", "green"],
]) {
  test(`score ${score} uses the correct accessible ${label} presentation`, async () => {
    const module = await load("../../components/resume/ResumeResults.tsx", {
      "react/jsx-runtime": {
        jsx: jsxRuntime.jsx,
        jsxs: jsxRuntime.jsxs,
        Fragment: jsxRuntime.Fragment,
      },
    });
    const result = {
      status: "ready",
      score,
      version: "1.0",
      message: "Existing explanation",
      components: [
        {
          key: "skills",
          label: "Skills",
          weight: 50,
          score,
          matched: ["Python"],
          missing: ["SQL"],
        },
      ],
      recommendations: ["Include accurate evidence."],
    };
    const html = renderToStaticMarkup(React.createElement(module.ResumeResults, { result }));
    assert.match(
      html,
      new RegExp(`aria-label="Estimated compatibility ${score} out of 100: ${label}"`),
    );
    assert.match(html, new RegExp(`text-${color}-800`));
    assert.match(html, new RegExp(`dark:text-${color}-200`));
    assert.match(html, new RegExp(`bg-${color}-600`));
    assert.match(html, new RegExp(`stroke-dashoffset="${100 - score}"`));
    assert.match(html, new RegExp(`aria-valuenow="${score}"`));
    assert.match(html, /Matched keywords.*Python/s);
    assert.match(html, /Missing keywords.*SQL/s);
    assert.match(html, /class="[^"]*border-red-200 bg-red-50 text-red-700[^"]*"[^>]*>SQL</);
    assert.match(html, /class="[^"]*bg-green-50 text-green-800[^"]*"[^>]*>Python</);
    assert.match(html, /Existing explanation/);
    assert.match(html, /Include accurate evidence/);
    assert.equal(result.score, score);
  });
}

test("unavailable scores remain neutral without a numeric progress claim", async () => {
  const module = await load("../../components/resume/ResumeResults.tsx", {
    "react/jsx-runtime": {
      jsx: jsxRuntime.jsx,
      jsxs: jsxRuntime.jsxs,
      Fragment: jsxRuntime.Fragment,
    },
  });
  for (const [status, score] of [
    ["ready", null],
    ["insufficient", null],
    ["ready", -1],
    ["ready", 101],
    ["ready", NaN],
    ["ready", Infinity],
    ["ready", undefined],
  ]) {
    const result = {
      status,
      score,
      version: "1.0",
      message: "More evidence needed.",
      components: [
        { key: "skills", label: "Skills", weight: 50, score: null, matched: [], missing: [] },
      ],
      recommendations: [],
    };
    const html = renderToStaticMarkup(React.createElement(module.ResumeResults, { result }));
    assert.match(html, /Score unavailable/);
    assert.match(html, /More evidence needed/);
    assert.doesNotMatch(html, /role="progressbar"/);
    assert.doesNotMatch(html, /Strong match|Moderate match|Needs improvement/);
    if (status === "ready")
      assert.match(html, /text-muted-foreground" role="img" aria-label="Score unavailable"/);
  }
});

test("result hierarchy preserves all structure signals, keyword groups and next steps", async () => {
  const module = await load("../../components/resume/ResumeResults.tsx", {
    "react/jsx-runtime": {
      jsx: jsxRuntime.jsx,
      jsxs: jsxRuntime.jsxs,
      Fragment: jsxRuntime.Fragment,
    },
  });
  const result = {
    status: "ready",
    score: 75,
    version: "1.0",
    message: "Existing interpretation",
    components: [
      {
        key: "skills",
        label: "Skills alignment",
        weight: 50,
        score: 100,
        matched: ["Python"],
        missing: [],
      },
      {
        key: "keywords",
        label: "Relevant terms",
        weight: 30,
        score: 0,
        matched: [],
        missing: ["reporting"],
      },
      {
        key: "structure",
        label: "Observable structure",
        weight: 20,
        score: 50,
        matched: ["Education", "Projects"],
        missing: ["Skills heading"],
      },
    ],
    recommendations: ["Describe only experience you have."],
  };
  const html = renderToStaticMarkup(React.createElement(module.ResumeResults, { result }));
  for (const text of [
    "Your score breakdown",
    "Matched keywords",
    "Missing keywords",
    "Observable structure",
    "Education",
    "Projects",
    "Skills heading",
    "Describe only experience you have.",
    "not a visual layout or ATS parsing assessment",
  ])
    assert.ok(html.includes(text), `Missing existing result information: ${text}`);
  assert.ok(html.indexOf("Missing keywords") < html.indexOf("Matched keywords"));
  assert.ok(html.indexOf("Missing keywords") < html.indexOf("How to improve your resume"));
});

test("result rendering escapes markup and uses accessible labels", async () => {
  const module = await load("../../components/resume/ResumeResults.tsx", {
    "react/jsx-runtime": {
      jsx: jsxRuntime.jsx,
      jsxs: jsxRuntime.jsxs,
      Fragment: jsxRuntime.Fragment,
    },
  });
  // Use React's JSX runtime and renderer, not a hand-written HTML serializer.
  const result = {
    status: "ready",
    score: 50,
    version: "1.0",
    message: "<script>PRIVATE_MARKER</script>",
    components: [
      {
        key: "keywords",
        label: "Keywords",
        weight: 30,
        score: 50,
        matched: ["<img src=x onerror=alert(1)>"],
        missing: [],
      },
    ],
    recommendations: ["<script>private</script>"],
  };
  const html = renderToStaticMarkup(React.createElement(module.ResumeResults, { result }));
  assert.doesNotMatch(html, /<script>|<img src=x/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /role="progressbar"/);
  assert.match(html, /aria-valuenow="50"/);
});
test("private input modules contain no network, persistence, query cache or server APIs", () => {
  for (const file of [
    "./analysis.ts",
    "../../components/resume/ResumeChecker.tsx",
    "../../components/resume/ResumeResults.tsx",
    "../../components/resume/ResumeScan.tsx",
    "../../routes/tools.ats-resume-checker.tsx",
  ]) {
    const source = read(file);
    assert.doesNotMatch(
      source,
      /\b(?:fetch|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|indexedDB|useQuery|useMutation|createServerFn|console)\b/,
    );
    assert.doesNotMatch(source, /supabase|dangerouslySetInnerHTML|<form\b|<iframe\b|<script\b/);
  }
});
test("checker entry links use native anchors without router prefetching", () => {
  for (const file of [
    "../../components/Header.tsx",
    "../../components/Footer.tsx",
    "../../routes/index.tsx",
  ]) {
    const ast = ts.createSourceFile(
      file,
      read(file),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    let entries = 0;
    const inspect = (node) => {
      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
        for (const attribute of node.attributes.properties) {
          if (
            !ts.isJsxAttribute(attribute) ||
            !attribute.initializer ||
            !ts.isStringLiteral(attribute.initializer) ||
            attribute.initializer.text !== path
          )
            continue;
          entries++;
          assert.equal(node.tagName.getText(ast), "a");
          assert.equal(attribute.name.getText(ast), "href");
          assert.ok(!node.attributes.properties.some((prop) => ts.isJsxSpreadAttribute(prop)));
          assert.doesNotMatch(node.getText(ast), /preload|prefetch|onMouseEnter|onFocus/);
        }
      }
      ts.forEachChild(node, inspect);
    };
    inspect(ast);
    assert.equal(entries, file.includes("Header") ? 2 : 1);
  }
});

test("checker indexing is enabled only for production releases", async () => {
  for (const [env, expected] of [
    [{ PROD: true, MODE: "production" }, null],
    [{ PROD: false, MODE: "development" }, "noindex, nofollow"],
    [{ PROD: true, MODE: "development" }, "noindex, nofollow"],
    [{ PROD: true, MODE: "staging" }, "noindex, nofollow"],
    [{}, "noindex, nofollow"],
  ]) {
    const fixture = await serverFixture({ env });
    const response = await fixture.fetch();
    assert.equal(response.headers.get("X-Robots-Tag"), expected);
    assert.match(response.headers.get("Content-Security-Policy"), /connect-src 'none'/);
  }
});

test("production checker preserves upstream noindex and never indexes error responses", async () => {
  const upstream = await serverFixture({ robots: "noindex, nofollow" });
  assert.equal((await upstream.fetch()).headers.get("X-Robots-Tag"), "noindex, nofollow");
  for (const status of [404, 500]) {
    const fixture = await serverFixture({ status });
    assert.equal((await fixture.fetch()).headers.get("X-Robots-Tag"), "noindex, nofollow");
  }
});

test("homepage preserves the active ATS card and salary coming-soon preview", async () => {
  const source = read("../../routes/index.tsx");
  const ast = ts.createSourceFile(
    "index.tsx",
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const section = ast.statements.find(
    (node) => ts.isFunctionDeclaration(node) && node.name?.text === "CareerToolsSection",
  );
  assert.ok(section);
  const context = createContext({
    SectionHeading: "section-heading",
    FileText: "file-icon",
    Calculator: "calculator-icon",
    PenLine: "pen-icon",
    BookOpen: "book-icon",
    Link: "link",
    ArrowRight: "arrow-icon",
    Badge: "badge",
    Button: "button",
  });
  const module = new SourceTextModule(
    ts.transpileModule(section.getText(ast) + "\nexport { CareerToolsSection };", {
      compilerOptions: { module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX },
    }).outputText,
    { context },
  );
  await module.link(async (name) => {
    assert.equal(name, "react/jsx-runtime");
    const dependency = new SyntheticModule(
      ["jsx", "jsxs"],
      function () {
        this.setExport("jsx", jsx);
        this.setExport("jsxs", jsx);
      },
      { context },
    );
    await dependency.link(() => assert.fail("Unexpected import"));
    await dependency.evaluate();
    return dependency;
  });
  await module.evaluate();
  const tree = module.namespace.CareerToolsSection();
  const cards = visit(tree, (node) => node.type === "article");
  assert.equal(cards.length, 4);
  assert.equal(visit(cards[0], (node) => node.type === "a" && node.props.href === path).length, 1);
  assert.match(JSON.stringify(cards[0]), /Available Now|Check Your Resume/);
  assert.doesNotMatch(JSON.stringify(cards[0]), /Coming soon/);
  const salaryCards = cards.filter((item) =>
    JSON.stringify(item).includes("In-hand salary calculator"),
  );
  assert.equal(salaryCards.length, 1);
  assert.match(JSON.stringify(salaryCards[0]), /Coming soon/);
  assert.equal(visit(salaryCards[0], (node) => node.type === "a").length, 0);
  assert.doesNotMatch(
    visit(tree, (node) => node.type === "section-heading")[0].props.description,
    /not available to use yet|These tools are coming soon/,
  );
});

test("checker metadata has one shared canonical and coordinates indexing with runtime mode", async () => {
  for (const [env, robots] of [
    [{ PROD: true, MODE: "production" }, "index, follow"],
    [{ PROD: false, MODE: "development" }, "noindex, nofollow"],
    [{ PROD: true, MODE: "development" }, "noindex, nofollow"],
  ]) {
    const module = await load(
      "../../routes/tools.ats-resume-checker.tsx",
      {
        "react/jsx-runtime": { jsx, jsxs: jsx },
        "@tanstack/react-router": { createFileRoute: () => (options) => options },
        "@/components/resume/ResumeChecker": { ResumeChecker: "checker" },
        "@/lib/seo-schema": { SITE_URL: "https://site.example.invalid" },
      },
      { env },
    );
    const head = module.Route.head();
    assert.equal(
      head.meta.find((item) => item.title)?.title,
      "Free ATS Resume Checker | Career Alerts",
    );
    assert.equal(head.meta.find((item) => item.name === "robots").content, robots);
    assert.match(head.meta.find((item) => item.name === "description").content, /for free/);
    assert.deepEqual(plain(head.links), [
      { rel: "canonical", href: "https://site.example.invalid" + path },
    ]);
  }
});

test("sitemap includes exactly one canonical checker URL without changing published-only job queries", async () => {
  const calls = [];
  const module = await load(
    "../../routes/sitemap[.]xml.ts",
    {
      "@tanstack/react-router": { createFileRoute: () => (options) => options },
      "@/lib/slug": { slugify: (value) => value.toLowerCase() },
      "@/lib/interview/release": { interviewSitemapPages: () => [] },
    },
    {
      globals: { Response },
      dynamic: async (name) => {
        assert.equal(name, "@/lib/sitemap-client.server");
        return {
          sitemapReadClient: () => ({
            from: (table) => ({
              select: (columns) => {
                calls.push({ table, columns });
                return table === "jobs"
                  ? {
                      eq: (column, value) => {
                        calls.push({ column, value });
                        return { or: () => ({ data: [], count: 0 }) };
                      },
                    }
                  : { data: [], count: 0 };
              },
            }),
          }),
        };
      },
    },
  );
  const response = await module.Route.server.handlers.GET();
  const xml = await response.text();
  assert.equal(xml.split("<loc>https://careeralerts.co.in" + path + "</loc>").length - 1, 1);
  assert.equal(response.headers.get("Content-Type"), "application/xml");
  assert.deepEqual(
    plain(calls).filter((call) => call.column),
    [{ column: "is_published", value: true }],
  );
});

test("policy additions explain local processing and scoring limits without removing existing terms", () => {
  const privacy = read("../../routes/privacy.tsx");
  for (const phrase of [
    "ATS Resume Checker",
    "PDF and DOCX",
    "not uploaded",
    "not intentionally persisted",
    "Session Storage",
    "scroll restoration",
    "extensions",
    "compromised devices",
    "no cloud OCR",
    "does not require an account",
    "For questions, contact us",
  ])
    assert.ok(privacy.includes(phrase));
  const terms = read("../../routes/terms.tsx");
  for (const phrase of [
    "deterministic",
    "does not reproduce every employer",
    "does not guarantee",
    "accuracy",
    "false skills",
    "complex layouts",
    "scanned PDFs",
    "published in good faith",
  ])
    assert.ok(terms.includes(phrase));
});

test("both development and production documents allow only Blob workers and keep outbound I/O denied", async () => {
  for (const production of [false, true]) {
    const fixture = await rootFixture({ production });
    const shell = fixture.module.RootShell({ children: null });
    const policy = visit(
      shell,
      (node) => node.type === "meta" && node.props.httpEquiv === "Content-Security-Policy",
    )[0].props.content;
    assert.match(policy, /worker-src blob:/);
    assert.match(policy, /connect-src 'none'/);
    assert.doesNotMatch(policy, /unsafe-eval|wasm-unsafe-eval|https:/);
  }
});
test("the upload module has only a type import of client code; runtime loading is client-only and lazy", () => {
  const source = read("../../components/resume/ResumeUpload.tsx");
  const ast = ts.createSourceFile(
    "ResumeUpload.tsx",
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  for (const statement of ast.statements)
    if (
      ts.isImportDeclaration(statement) &&
      statement.moduleSpecifier.text.includes("extract.client")
    )
      assert.equal(statement.importClause.isTypeOnly, true);
  assert.match(source, /createClientOnlyFn\(\(\) => import\("@\/lib\/resume\/extract.client"\)\)/);
  assert.doesNotMatch(
    source,
    /localStorage|sessionStorage|indexedDB|sendBeacon|XMLHttpRequest|console\./,
  );
});
