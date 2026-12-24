import { advertisingDocuments } from "../advertising/test-support.mjs";
import { checkoutTestModules } from "../services/checkout-test-support.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";
import ts from "typescript";
const path = "/tools/cover-letter-generator",
  ats = "/tools/ats-resume-checker",
  salary = "/tools/in-hand-salary-calculator";
const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
const originalFetch = globalThis.fetch;
let requests = 0;
globalThis.fetch = () => {
  requests++;
  throw Error("Offline privacy tests forbid network.");
};
after(() => {
  globalThis.fetch = originalFetch;
  assert.equal(requests, 0);
});
const jsx = (type, props) => ({ type, props: props ?? {} });
const visit = (node) =>
  !node || typeof node !== "object"
    ? []
    : Array.isArray(node)
      ? node.flatMap(visit)
      : [node, ...visit(node.props?.children)];
async function load(
  file,
  defs,
  {
    globals = {},
    dynamic,
    append = "",
    prod = true,
    mode = prod ? "production" : "development",
    source,
  } = {},
) {
  defs = { ...checkoutTestModules, ...defs };
  const context = createContext(globals);
  async function synthetic(values) {
    const m = new SyntheticModule(
      Object.keys(values),
      function () {
        for (const [key, value] of Object.entries(values)) this.setExport(key, value);
      },
      { context },
    );
    await m.link(() => assert.fail("Unexpected dependency"));
    await m.evaluate();
    return m;
  }
  const code = ts.transpileModule(source ?? read(file) + append, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  const m = new SourceTextModule(code, {
    context,
    initializeImportMeta(meta) {
      meta.env = { PROD: prod, MODE: mode };
    },
    importModuleDynamically: async (name) => {
      assert.ok(dynamic);
      return synthetic(await dynamic(name));
    },
  });
  await m.link((name) => {
    assert.ok(Object.hasOwn(defs, name), "Unexpected dependency");
    return synthetic(defs[name]);
  });
  await m.evaluate();
  return m.namespace;
}
async function server({ fail = false, status = 200, prod = true, mode, robots } = {}) {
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
      prod,
      ...(mode === undefined ? {} : { mode }),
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
              if (fail) throw Error("SYNTHETIC_PERSONAL_CONTENT");
              return new Response(
                status === 500 ? "SYNTHETIC_PERSONAL_CONTENT" : "isolated shell",
                { status, headers: robots ? { "X-Robots-Tag": robots } : {} },
              );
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
      m.default.fetch(new Request("http://local.example.invalid" + suffix, init), {}, {}),
  };
}
test("builder GET/HEAD retain restrictive CSP and no-store after production activation", async () => {
  const f = await server();
  for (const method of ["GET", "HEAD"]) {
    const r = await f.request(path, { method });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("X-Robots-Tag"), null);
    assert.equal(r.headers.get("Cache-Control"), "no-store");
    assert.equal(r.headers.get("Referrer-Policy"), "no-referrer");
    const csp = r.headers.get("Content-Security-Policy");
    assert.match(csp, /connect-src 'none'/);
    assert.match(csp, /form-action 'none'/);
    assert.match(csp, /frame-ancestors 'none'/);
    assert.doesNotMatch(csp, /unsafe-eval|report-to|report-uri|https:/);
  }
});
test("ATS and salary retain their prior CSP and production indexing decisions", async () => {
  const f = await server();
  const csp = (await f.request()).headers.get("Content-Security-Policy");
  assert.equal((await f.request(ats)).headers.get("Content-Security-Policy"), csp);
  assert.equal((await f.request(salary)).headers.get("Content-Security-Policy"), csp);
  assert.equal((await f.request(ats)).headers.get("X-Robots-Tag"), null);
  assert.equal((await f.request(salary)).headers.get("X-Robots-Tag"), "noindex, nofollow");
});
test("query-bearing and encoded alias requests redirect without reaching SSR", async () => {
  const f = await server();
  for (const suffix of [
    path + "?name=SYNTHETIC_PERSONAL_CONTENT",
    path + "/",
    "/TOOLS/COVER-LETTER-GENERATOR",
    "/tools//cover-letter-generator",
    "/tools/cover%2Dletter-generator",
  ]) {
    const r = await f.request(suffix);
    assert.equal(r.status, 303);
    assert.equal(r.headers.get("Location"), path);
    assert.doesNotMatch(await r.text(), /SYNTHETIC/);
  }
  assert.equal(f.calls.length, 0);
});
test("body-bearing methods cannot reach the private builder server handler", async () => {
  const f = await server();
  for (const method of ["POST", "PATCH", "PUT", "DELETE"]) {
    const r = await f.request(path, { method, body: "SYNTHETIC_PERSONAL_CONTENT" });
    assert.equal(r.status, 405);
  }
  assert.equal(f.calls.length, 0);
  assert.deepEqual(f.logs, []);
});
test("builder SSR errors are sanitized and excluded from reporting", async () => {
  for (const options of [{ fail: true }, { status: 500 }]) {
    const f = await server(options),
      r = await f.request();
    assert.equal(r.status, 500);
    assert.doesNotMatch(await r.text(), /SYNTHETIC/);
    assert.deepEqual(f.logs, []);
  }
});
async function root({ pathname = path, marker } = {}) {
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
    append: "\nexport { RootShell, RootComponent, CheckerShell, ErrorComponent };",
  });
  return { m, effects, replacements, reports, logs, imports };
}
test("builder SSR and hydration omit shared auth, analytics, advertising and query providers", async () => {
  for (const marker of [undefined, { coverLetterBuilder: "true" }]) {
    const f = await root({ marker });
    const shell = f.m.RootShell({ children: null });
    assert.equal(shell.props["data-cover-letter-builder"], "true");
    assert.equal(visit(shell).filter((n) => n.type === "script").length, 0);
    assert.match(visit(shell).find((n) => n.type === "meta").props.content, /connect-src 'none'/);
    const tree = f.m.RootComponent();
    assert.equal(tree.props.coverLetter, true);
    assert.equal(
      visit(tree).filter((n) => n.type === "provider" || n.type === "website").length,
      0,
    );
    f.effects.forEach((fn) => fn());
    assert.deepEqual(f.replacements, []);
    assert.deepEqual(f.reports, []);
    assert.deepEqual(f.logs, []);
  }
});
test("entry, exit and switches between private tools require fresh documents", async () => {
  for (const [pathname, marker, target] of [
    [path, {}, path],
    ["/jobs", { coverLetterBuilder: "true" }, "/jobs"],
    [ats, { coverLetterBuilder: "true" }, ats],
    [salary, { coverLetterBuilder: "true" }, salary],
    [path, { resumeChecker: "true" }, path],
    [path, { salaryCalculator: "true" }, path],
  ]) {
    const f = await root({ pathname, marker });
    assert.equal(f.m.RootComponent().props.role, "status");
    f.effects.forEach((fn) => fn());
    assert.deepEqual(f.replacements, [target]);
    assert.deepEqual(f.reports, []);
  }
});

test("all three private tool shells have native homepage exits without SPA interception", async () => {
  const f = await root();
  for (const flags of [{}, { salary: true }, { coverLetter: true }]) {
    const links = visit(f.m.CheckerShell(flags)).filter((node) => node.type === "a");
    const homeLinks = links.filter((node) => node.props.href === "/");
    // Header/mobile/footer branding and public Home links all remain full-document exits.
    assert.equal(homeLinks.length, 7);
    assert.equal(
      homeLinks.filter((node) => node.props["aria-label"] === "Career Alerts home").length,
      3,
    );
    assert.ok(homeLinks.some((node) => node.props.children === "Back to Career Alerts"));
    for (const node of homeLinks) {
      assert.equal(node.props.onClick, undefined);
      assert.equal(node.props.preload, undefined);
      assert.equal(node.props.prefetch, undefined);
    }
  }
});
test("private builder errors never call external reporting or diagnostics", async () => {
  const f = await root({ marker: { coverLetterBuilder: "true" } });
  f.m.ErrorComponent({ error: Error("SYNTHETIC_PERSONAL_CONTENT"), reset() {} });
  f.effects.forEach((fn) => fn());
  assert.deepEqual(f.reports, []);
  assert.deepEqual(f.logs, []);
});
test("activated route has one canonical and production indexing metadata", async () => {
  const m = await load("../../routes/tools.cover-letter-generator.tsx", {
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "@tanstack/react-router": { createFileRoute: () => (opts) => opts },
    "@/components/cover-letter/CoverLetterGenerator": { CoverLetterGenerator: "builder" },
    "@/lib/seo-schema": { SITE_URL: "https://site.example.invalid" },
  });
  assert.equal(m.Route.head().meta.find((n) => n.name === "robots").content, "index, follow");
  assert.equal(m.Route.head().links[0].href, "https://site.example.invalid" + path);
});

test("builder entry links are native anchors without SPA navigation or prefetch handlers", () => {
  for (const [file, expected] of [
    ["../../components/Header.tsx", 2],
    ["../../components/Footer.tsx", 1],
    ["../../routes/index.tsx", 1],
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
          assert.ok(!node.attributes.properties.some((p) => ts.isJsxSpreadAttribute(p)));
          assert.doesNotMatch(
            node.getText(ast),
            /preload|prefetch|preventDefault|navigate|onMouseEnter|onFocus/,
          );
        }
      }
      ts.forEachChild(node, inspect);
    };
    inspect(ast);
    assert.equal(entries, expected);
  }
});

test("homepage activates the builder with an accurate label and CTA while preserving ATS and salary cards", async () => {
  const file = "../../routes/index.tsx";
  const ast = ts.createSourceFile(
    file,
    read(file),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const section = ast.statements.find(
    (node) => ts.isFunctionDeclaration(node) && node.name?.text === "CareerToolsSection",
  );
  assert.ok(section);
  const m = await load(
    file,
    { "react/jsx-runtime": { jsx, jsxs: jsx } },
    {
      source: section.getText(ast) + "\nexport { CareerToolsSection };",
      globals: {
        SectionHeading: "heading",
        FileText: "file-icon",
        Calculator: "calculator-icon",
        PenLine: "pen-icon",
        BookOpen: "book-icon",
        Link: "link",
        ArrowRight: "arrow-icon",
        Badge: "badge",
        Button: "button",
      },
    },
  );
  const cards = visit(m.CareerToolsSection()).filter((node) => node.type === "article");
  assert.equal(cards.length, 4);
  const builder = cards.find((card) => JSON.stringify(card).includes("Free Cover Letter Builder"));
  assert.ok(builder);
  const text = JSON.stringify(builder);
  assert.doesNotMatch(text, /Available Now/);
  assert.match(text, /Create Cover Letter/);
  assert.match(text, /Edit, copy, print or download your letter for free/);
  assert.doesNotMatch(text, /Coming soon|AI-powered|AI cover letter/);
  assert.match(visit(builder).find((node) => node.type === "button").props.className, /mt-5/);
  assert.equal(
    visit(builder).filter((node) => node.type === "a" && node.props.href === path).length,
    1,
  );
  assert.equal(
    visit(cards[0]).filter((node) => node.type === "a" && node.props.href === ats).length,
    1,
  );
  assert.match(JSON.stringify(cards[0]), /Check Your Resume/);
  assert.match(JSON.stringify(cards[1]), /Coming soon/);
  assert.equal(visit(cards[1]).filter((node) => node.type === "a").length, 0);
});

test("builder HTTP indexing is enabled only in production releases, including GET and HEAD", async () => {
  for (const [options, expected] of [
    [{ prod: true, mode: "production" }, null],
    [{ prod: false, mode: "development" }, "noindex, nofollow"],
    [{ prod: true, mode: "development" }, "noindex, nofollow"],
    [{ prod: true, mode: "staging" }, "noindex, nofollow"],
    [{ prod: false, mode: "production" }, "noindex, nofollow"],
  ]) {
    const f = await server(options);
    for (const method of ["GET", "HEAD"]) {
      const response = await f.request(path, { method });
      assert.equal(response.headers.get("X-Robots-Tag"), expected);
      assert.equal(response.headers.get("Cache-Control"), "no-store");
      assert.match(response.headers.get("Content-Security-Policy"), /connect-src 'none'/);
    }
  }
});

test("production builder preserves upstream noindex and keeps errors excluded from indexing", async () => {
  for (const robots of ["noindex, nofollow", "googlebot: noindex", "noarchive, noindex"])
    assert.equal((await (await server({ robots })).request()).headers.get("X-Robots-Tag"), robots);
  for (const status of [400, 404, 500])
    assert.equal(
      (await (await server({ status })).request()).headers.get("X-Robots-Tag"),
      "noindex, nofollow",
    );
});

test("route metadata coordinates canonical, description and indexing with build mode", async () => {
  for (const [prod, mode, robots] of [
    [true, "production", "index, follow"],
    [false, "development", "noindex, nofollow"],
    [true, "development", "noindex, nofollow"],
    [true, "staging", "noindex, nofollow"],
    [false, "production", "noindex, nofollow"],
  ]) {
    const m = await load(
      "../../routes/tools.cover-letter-generator.tsx",
      {
        "react/jsx-runtime": { jsx, jsxs: jsx },
        "@tanstack/react-router": { createFileRoute: () => (opts) => opts },
        "@/components/cover-letter/CoverLetterGenerator": { CoverLetterGenerator: "builder" },
        "@/lib/seo-schema": { SITE_URL: "https://site.example.invalid" },
      },
      { prod, mode },
    );
    const head = m.Route.head();
    assert.equal(head.meta.find((n) => n.title).title, "Free Cover Letter Builder | Career Alerts");
    assert.equal(
      head.meta.find((n) => n.name === "description").content,
      "Create a professional cover letter for free. Personalize your letter for any job, edit your draft and download it as a Word document or save it as PDF.",
    );
    assert.equal(head.meta.find((n) => n.name === "robots").content, robots);
    assert.equal(head.links.length, 1);
    assert.equal(head.links[0].rel, "canonical");
    assert.equal(head.links[0].href, "https://site.example.invalid" + path);
  }
});

test("sitemap adds one builder URL without salary activation or changes to published-only queries", async () => {
  const calls = [];
  const m = await load(
    "../../routes/sitemap[.]xml.ts",
    {
      "@tanstack/react-router": { createFileRoute: () => (opts) => opts },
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
              select: () => {
                calls.push(table);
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
  const r = await m.Route.server.handlers.GET();
  const xml = await r.text();
  assert.equal(xml.split("<loc>https://careeralerts.co.in" + path + "</loc>").length - 1, 1);
  assert.ok(xml.includes("<loc>https://careeralerts.co.in" + ats + "</loc>"));
  assert.ok(!xml.includes(salary));
  assert.equal(r.headers.get("Content-Type"), "application/xml");
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [
    "jobs",
    { column: "is_published", value: true },
    "categories",
  ]);
});

test("privacy and terms describe deterministic local generation and reset boundaries", () => {
  const privacy = read("../../routes/privacy.tsx").replace(/\s+/g, " ");
  for (const phrase of [
    "Free Cover Letter Builder",
    "No account is required",
    "processed locally",
    "without external AI processing",
    "not intentionally stored or transmitted",
    "Start New",
    "input and draft state",
    "Downloaded files",
    "clipboard contents",
    "outside application reset control",
    "Browser extensions",
    "device security",
    "ATS Resume Checker",
    "no cloud OCR",
    "For questions, contact us",
  ])
    assert.ok(privacy.includes(phrase), phrase);
  const terms = read("../../routes/terms.tsx").replace(/\s+/g, " ");
  for (const phrase of [
    "Free Cover Letter Builder",
    "deterministic templates",
    "Review and edit",
    "accurate qualifications and experience",
    "do not guarantee interviews or employment",
    "not an employer or recruitment service",
    "published in good faith",
    "ATS Resume Checker",
  ])
    assert.ok(terms.includes(phrase), phrase);
});
test("feature code has no network, persistence, AI API, server functions or unsafe rendering", () => {
  for (const file of [
    "generate.ts",
    "export.client.ts",
    "../../components/cover-letter/CoverLetterGenerator.tsx",
    "../../components/cover-letter/CoverLetterPreview.tsx",
    "../../routes/tools.cover-letter-generator.tsx",
  ]) {
    const source = read(file);
    assert.doesNotMatch(
      source,
      /\b(?:fetch|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|indexedDB|console|supabase|createServerFn|useQuery|useMutation)\b/,
    );
    assert.doesNotMatch(source, /dangerouslySetInnerHTML|<script|<iframe|action=|api\.openai/);
  }
});
