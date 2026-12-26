// Offline activation checks. HTTP responses use the installed TanStack SSR handler.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";
import * as React from "react";
import {
  createRootRoute,
  createRoute,
  createRouter,
  notFound,
  Outlet,
  Link,
  HeadContent,
} from "@tanstack/react-router";
import { createRequestHandler, defaultRenderHandler } from "@tanstack/react-router/ssr/server";
import ts from "typescript";
import { checkoutTestModules } from "../services/checkout-test-support.mjs";

const base = new URL("../../", import.meta.url);
const read = (path) => readFileSync(new URL(path, base), "utf8");
const plain = (value) => JSON.parse(JSON.stringify(value));
const prod = { PROD: true, MODE: "production" };
const dev = { PROD: false, MODE: "development" };
const originalFetch = globalThis.fetch;
let requests = 0;
globalThis.fetch = () => {
  requests++;
  throw Error("Offline integration tests forbid network.");
};
after(() => {
  globalThis.fetch = originalFetch;
  assert.equal(requests, 0);
});

async function load(file, defs = {}, { env = dev, dynamic, globals = {}, append = "" } = {}) {
  defs = {
    ...checkoutTestModules,
    "@/components/advertising/AdSlot": { AdSlot: "advertising-slot" },
    "@/components/blog/HomepageBlogSection": { HomepageBlogSection: "blog-homepage" },
    "@/components/services/ProfessionalServicesSection": {
      ProfessionalServicesSection: "services-section",
    },
    ...defs,
  };
  const context = createContext({ URL, Request, Response, Headers, ...globals });
  const cache = new Map();
  function get(id) {
    if (cache.has(id)) return cache.get(id);
    let module;
    if (Object.hasOwn(defs, id)) {
      const exports = defs[id];
      module = new SyntheticModule(
        Object.keys(exports),
        function () {
          for (const [key, value] of Object.entries(exports)) this.setExport(key, value);
        },
        { context, identifier: id },
      );
    } else {
      const code = ts.transpileModule(read(id) + (id === file ? append : ""), {
        compilerOptions: {
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2022,
          jsx: ts.JsxEmit.ReactJSX,
        },
      }).outputText;
      module = new SourceTextModule(code, {
        context,
        identifier: id,
        initializeImportMeta(meta) {
          meta.env = env;
        },
        importModuleDynamically: async (name) => {
          assert.ok(dynamic, "Unexpected dynamic import");
          const exports = await dynamic(name);
          const synthetic = new SyntheticModule(
            Object.keys(exports),
            function () {
              for (const [key, value] of Object.entries(exports)) this.setExport(key, value);
            },
            { context },
          );
          await synthetic.link(() => assert.fail("Unexpected dependency"));
          await synthetic.evaluate();
          return synthetic;
        },
      });
    }
    cache.set(id, module);
    return module;
  }
  function linker(name, parent) {
    if (Object.hasOwn(defs, name)) return get(name);
    if (name === "@/lib/services/release") return get("lib/services/release.ts");
    if (name === "@/lib/blog/release") return get("lib/blog/release.ts");
    if (name === "@/lib/dashboard/model") return get("lib/dashboard/model.ts");
    if (name.startsWith("@/lib/interview/")) return get(name.replace("@/", "") + ".ts");
    assert.ok(name.startsWith("."), "Unapproved import: " + name);
    return get(
      new URL(name, new URL(parent.identifier, base)).pathname.slice(base.pathname.length) + ".ts",
    );
  }
  const module = get(file);
  await module.link(linker);
  await module.evaluate();
  return module.namespace;
}

const release = await load("lib/interview/release.ts");
const expectedPaths = [
  "/interview-preparation",
  "/interview-preparation/hr",
  ...["javascript", "sql", "python"].map((s) => `/interview-preparation/technical/${s}`),
  ...["software-developer", "data-analyst", "data-engineer", "business-analyst"].map(
    (s) => `/interview-preparation/roles/${s}`,
  ),
  ...[
    "prepare-with-a-plan",
    "answer-with-star",
    "technical-think-aloud",
    "interview-day-checklist",
  ].map((s) => `/interview-preparation/guides/${s}`),
];

test("release includes exactly 13 completed reviewed educational pages", () => {
  assert.deepEqual(plain(release.interviewEducationPages.map((p) => p.path)), expectedPaths);
  assert.equal(new Set(expectedPaths).size, 13);
  for (const page of release.interviewEducationPages) {
    assert.equal(page.reviewed, "2026-12-14");
    assert.equal(release.interviewIndexable(page.path, prod), true);
  }
});
test("practice pages, unreviewed paths, query variants and invalid slugs are not indexable", () => {
  for (const path of [
    "/interview-preparation/aptitude",
    "/interview-preparation/mock-interview",
    "/interview-preparation/results",
    "/interview-preparation/technical/ruby",
    "/interview-preparation/roles/unknown",
    "/interview-preparation/guides/unknown",
    "/interview-preparation?score=100",
  ])
    assert.equal(release.interviewIndexable(path, prod), false);
});
test("only production mode permits educational indexing and sitemap inclusion", () => {
  for (const mode of [
    dev,
    { PROD: true, MODE: "development" },
    { PROD: true, MODE: "staging" },
    { PROD: false, MODE: "production" },
  ]) {
    assert.equal(release.interviewIndexable(expectedPaths[0], mode), false);
    assert.equal(release.interviewSitemapPages(mode).length, 0);
  }
  assert.equal(release.interviewSitemapPages(prod).length, 13);
});

const seoDefs = {
  "@/lib/seo-schema": {
    SITE_URL: "https://careeralerts.co.in",
    breadcrumbSchema: (items) => ({ "@type": "BreadcrumbList", items }),
    safeJsonLd: (value) => JSON.stringify(value),
  },
};
const jsx = (type, props) => ({ type, props: props ?? {} });
const runtime = { jsx, jsxs: jsx, Fragment: "fragment" };
const routeDefs = {
  "@tanstack/react-router": { createFileRoute: () => (options) => options, notFound, Link: "link" },
  "react/jsx-runtime": runtime,
  "@/components/ui/button": { Button: "button" },
  "@/components/interview/InterviewHub": { InterviewHub: "hub" },
  "@/components/interview/LearningLayout": { PageHeading: "header" },
  "@/components/interview/QuestionCollection": { QuestionCollection: "collection" },
  "@/components/interview/GuideArticle": { GuideArticle: "article" },
  "@/components/interview/QuizPractice": { QuizPractice: "quiz" },
  "@/components/interview/MockInterview": { MockInterview: "mock" },
  ...seoDefs,
};
async function educationalHeads(env) {
  const heads = [];
  for (const file of ["index", "hr"]) {
    const module = await load(`routes/interview-preparation.${file}.tsx`, routeDefs, { env });
    heads.push(module.Route.head());
  }
  for (const [file, param, slugs] of [
    ["technical.$subject", "subject", ["javascript", "sql", "python"]],
    [
      "roles.$role",
      "role",
      ["software-developer", "data-analyst", "data-engineer", "business-analyst"],
    ],
    [
      "guides.$slug",
      "slug",
      [
        "prepare-with-a-plan",
        "answer-with-star",
        "technical-think-aloud",
        "interview-day-checklist",
      ],
    ],
  ]) {
    const module = await load(`routes/interview-preparation.${file}.tsx`, routeDefs, { env });
    for (const slug of slugs)
      heads.push(
        module.Route.head({ loaderData: module.Route.loader({ params: { [param]: slug } }) }),
      );
  }
  return heads;
}
test("actual routes have unique titles, descriptions and canonical URLs for every released page", async () => {
  const heads = await educationalHeads(prod);
  for (const values of [
    heads.map((h) => h.meta.find((m) => m.title).title),
    heads.map((h) => h.meta.find((m) => m.name === "description").content),
    heads.map((h) => h.links[0].href),
  ])
    assert.equal(new Set(values).size, 13);
  for (const [i, head] of heads.entries()) {
    assert.equal(head.links[0].href, `https://careeralerts.co.in${expectedPaths[i]}`);
    assert.equal(head.meta.find((m) => m.name === "robots").content, "index, follow");
    const schema = JSON.parse(head.scripts[0].children);
    assert.equal(schema["@type"], "BreadcrumbList");
    assert.doesNotMatch(head.scripts[0].children, /AggregateRating|Review|JobPosting|FAQPage/);
  }
});
test("actual educational metadata stays noindex in development", async () => {
  for (const head of await educationalHeads(dev))
    assert.equal(head.meta.find((m) => m.name === "robots").content, "noindex, nofollow");
  const seo = await load("lib/interview/seo.ts", seoDefs, { env: dev });
  assert.equal(seo.interviewHeaders()["X-Robots-Tag"], "noindex, nofollow");
  const production = await load("lib/interview/seo.ts", seoDefs, { env: prod });
  assert.deepEqual(plain(production.interviewHeaders()), {});
});
test("rendered SSR metadata overrides the parent fallback only for eligible education", async () => {
  for (const [env, file, expected] of [
    [prod, "hr", "index, follow"],
    [dev, "hr", "noindex, nofollow"],
    [prod, "aptitude", "noindex, nofollow"],
  ]) {
    const module = await load(`routes/interview-preparation.${file}.tsx`, routeDefs, { env });
    const seo = await load("lib/interview/seo.ts", seoDefs, { env });
    const root = createRootRoute({
      head: () => ({ meta: [{ name: "robots", content: "noindex, nofollow" }] }),
      headers: seo.interviewHeaders,
      component: () =>
        React.createElement(
          "html",
          null,
          React.createElement("head", null, React.createElement(HeadContent)),
          React.createElement("body", null, React.createElement(Outlet)),
        ),
    });
    const route = createRoute({
      getParentRoute: () => root,
      path: `/interview-preparation/${file}`,
      head: () => plain(module.Route.head()),
      component: () => React.createElement("p", null, "Static content"),
    });
    const response = await createRequestHandler({
      createRouter: () => createRouter({ routeTree: root.addChildren([route]), isServer: true }),
      request: new Request(`http://127.0.0.1:8080/interview-preparation/${file}`),
    })(defaultRenderHandler);
    const html = await response.text();
    const robots = html.match(/<meta\b[^>]*name="robots"[^>]*>/g);
    assert.equal(robots?.length, 1);
    assert.ok(robots[0].includes(`content="${expected}"`));
    assert.equal(response.headers.get("X-Robots-Tag"), env.PROD ? null : "noindex, nofollow");
  }
});
test("actual quiz and mock routes remain noindex in every build mode", async () => {
  for (const env of [prod, dev])
    for (const file of ["aptitude", "mock-interview"]) {
      const module = await load(`routes/interview-preparation.${file}.tsx`, routeDefs, { env });
      assert.equal(
        module.Route.head().meta.find((m) => m.name === "robots").content,
        "noindex, nofollow",
      );
    }
});

async function responseFixture({ env = prod, status = 200, robots, fail = false } = {}) {
  const logs = [];
  const module = await load(
    "server.ts",
    {
      "./lib/error-capture": { consumeLastCapturedError: () => null },
      "./lib/error-page": { renderErrorPage: () => "Unavailable" },
    },
    {
      env,
      globals: { console: { error: (...args) => logs.push(args) } },
      dynamic: async (name) => {
        assert.equal(name, "@tanstack/react-start/server-entry");
        return {
          default: {
            fetch() {
              if (fail) throw Error("SYNTHETIC_SSR_FAILURE");
              return new Response("Educational content", {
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
    request: (path) => module.default.fetch(new Request(`http://127.0.0.1:8080${path}`)),
    logs,
  };
}
test("HTTP wrapper permits educational production indexing without overriding upstream noindex", async () => {
  const fixture = await responseFixture();
  for (const path of expectedPaths)
    assert.equal((await fixture.request(path)).headers.get("X-Robots-Tag"), null);
  for (const robots of ["noindex, nofollow", "googlebot: noindex", "noarchive, noindex"])
    assert.equal(
      (await (await responseFixture({ robots })).request(expectedPaths[0])).headers.get(
        "X-Robots-Tag",
      ),
      robots,
    );
});
test("HTTP wrapper keeps practice, unknown, query and error responses noindex", async () => {
  const fixture = await responseFixture();
  for (const path of [
    "/interview-preparation/aptitude",
    "/interview-preparation/mock-interview",
    "/interview-preparation/results",
    "/interview-preparation/technical/unknown",
    "/interview-preparation?anything=1",
  ])
    assert.equal((await fixture.request(path)).headers.get("X-Robots-Tag"), "noindex, nofollow");
  for (const status of [404, 500]) {
    const response = await (await responseFixture({ status })).request(expectedPaths[0]);
    assert.equal(response.status, status);
    assert.equal(response.headers.get("X-Robots-Tag"), "noindex, nofollow");
  }
  const failure = await (await responseFixture({ fail: true })).request(expectedPaths[0]);
  assert.equal(failure.status, 500);
  assert.equal(failure.headers.get("X-Robots-Tag"), "noindex, nofollow");
});
test("HTTP development restrictions and other website responses remain unchanged", async () => {
  const fixture = await responseFixture({ env: dev });
  for (const path of expectedPaths)
    assert.equal((await fixture.request(path)).headers.get("X-Robots-Tag"), "noindex, nofollow");
  assert.equal((await fixture.request("/about")).headers.get("X-Robots-Tag"), "noindex, nofollow");
});

test("installed TanStack SSR returns genuine HTTP 404 responses for invalid subjects, roles and guides", async () => {
  for (const [file, param, valid, prefix] of [
    ["technical.$subject", "subject", "javascript", "technical"],
    ["roles.$role", "role", "data-engineer", "roles"],
    ["guides.$slug", "slug", "answer-with-star", "guides"],
  ]) {
    const module = await load(`routes/interview-preparation.${file}.tsx`, routeDefs);
    for (const slug of [valid, "unknown"]) {
      const root = createRootRoute({
        component: () => React.createElement(Outlet),
        notFoundComponent: () => React.createElement("h1", null, "Preparation topic not found"),
      });
      const route = createRoute({
        getParentRoute: () => root,
        path: `/interview-preparation/${prefix}/$${param}`,
        // Only the test VM crosses realms; real application modules share one realm.
        loader: ({ params }) => plain(module.Route.loader({ params })),
        component: () => React.createElement("h1", null, "Reviewed educational content"),
      });
      const handler = createRequestHandler({
        createRouter: () => createRouter({ routeTree: root.addChildren([route]), isServer: true }),
        request: new Request(`http://127.0.0.1:8080/interview-preparation/${prefix}/${slug}`),
      });
      const response = await handler(defaultRenderHandler);
      assert.equal(response.status, slug === valid ? 200 : 404);
      assert.match(
        await response.text(),
        slug === valid ? /Reviewed educational content/ : /Preparation topic not found/,
      );
    }
  }
});

test("actual sitemap emits only reviewed production education URLs, with no practice or restricted tools", async () => {
  for (const env of [prod, dev]) {
    const calls = [];
    const module = await load(
      "routes/sitemap[.]xml.ts",
      {
        "@tanstack/react-router": routeDefs["@tanstack/react-router"],
        "@/lib/slug": { slugify: (v) => v.toLowerCase() },
      },
      {
        env,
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
    const response = await module.Route.server.handlers.GET();
    const xml = await response.text();
    for (const path of expectedPaths)
      assert.equal(
        xml.split(`<loc>https://careeralerts.co.in${path}</loc>`).length - 1,
        env.PROD ? 1 : 0,
      );
    assert.doesNotMatch(
      xml,
      /interview-preparation\/(?:aptitude|mock-interview|results)|\/dashboard|in-hand-salary-calculator/,
    );
    assert.match(xml, /tools\/ats-resume-checker/);
    assert.match(xml, /tools\/cover-letter-generator/);
    if (env.PROD) assert.match(xml, /<lastmod>2026-12-14<\/lastmod>/);
    assert.deepEqual(plain(calls), ["jobs", { column: "is_published", value: true }, "categories"]);
  }
});

const nodes = (node) =>
  !node || typeof node !== "object"
    ? []
    : Array.isArray(node)
      ? node.flatMap(nodes)
      : [node, ...nodes(node.props?.children)];
const text = (node) =>
  Array.isArray(node)
    ? node.map(text).join("")
    : node == null || typeof node === "boolean"
      ? ""
      : typeof node === "object"
        ? text(node.props?.children)
        : String(node);
const icons = Object.fromEntries(
  [
    "ArrowRight",
    "ArrowUpRight",
    "Briefcase",
    "GraduationCap",
    "Home",
    "Building2",
    "Cpu",
    "Code2",
    "LineChart",
    "Landmark",
    "Sparkles",
    "Search",
    "Mail",
    "CheckCircle2",
    "ShieldCheck",
    "MessageCircle",
    "FileText",
    "Calculator",
    "PenLine",
    "BookOpen",
    "Compass",
    "Menu",
    "Moon",
    "Sun",
    "LogIn",
    "LogOut",
    "LayoutDashboard",
    "UserRound",
  ].map((name) => [name, "svg"]),
);
const hooks = { useState: (v) => [v, () => {}], useEffect() {} };
test("homepage adds Start Preparing while preserving all three existing tools and their link behaviour", async () => {
  const module = await load(
    "routes/index.tsx",
    {
      ...routeDefs,
      react: hooks,
      "lucide-react": icons,
      "@tanstack/react-query": { useSuspenseQuery: () => ({ data: [] }) },
      "@/integrations/supabase/client": { supabase: {} },
      "@/components/ui/input": { Input: "input" },
      "@/components/ui/badge": { Badge: "badge" },
      "@/components/JobCard": { JobCard: "job" },
      "@/components/CompanyLogo": { CompanyLogo: "logo" },
      sonner: { toast: {} },
      "@/lib/seo-schema": { websiteSchema: () => ({}), safeJsonLd: JSON.stringify },
      "@/lib/job-queries": {
        categoryCountsQuery: {},
        featuredCompaniesQuery: {},
        latestJobsQuery: {},
        trendingJobsQuery: {},
      },
    },
    { append: "\nexport { CareerToolsSection, CareerResourcesSection };" },
  );
  const tree = module.CareerToolsSection();
  const cards = nodes(tree).filter((n) => n.type === "article");
  assert.equal(cards.length, 4);
  const interview = cards.find((card) => card.props.id === "interview-preparation");
  assert.ok(interview);
  assert.doesNotMatch(text(interview), /Available Now/);
  assert.match(
    text(interview),
    /free.*interview questions.*aptitude practice.*self-guided mock interviews/,
  );
  assert.ok(
    nodes(interview).some(
      (n) =>
        n.type === "link" &&
        n.props.to === "/interview-preparation" &&
        text(n).includes("Start Preparing"),
    ),
  );
  const salary = cards.find((card) => text(card).includes("In-hand salary calculator"));
  assert.match(text(salary), /Coming soon/);
  assert.equal(nodes(salary).filter((n) => n.type === "a" || n.type === "link").length, 0);
  for (const path of ["/tools/ats-resume-checker", "/tools/cover-letter-generator"])
    assert.ok(nodes(tree).some((n) => n.type === "a" && n.props.href === path));
  const resource = module.CareerResourcesSection();
  assert.ok(
    nodes(resource).some(
      (n) =>
        n.type === "link" && n.props.to === "/interview-preparation" && n.props.hash === "guides",
    ),
  );
});
test("desktop and mobile navigation use the hub, include nested routes and close the mobile menu", async () => {
  const module = await load("components/Header.tsx", {
    react: hooks,
    "react/jsx-runtime": runtime,
    "lucide-react": icons,
    "@tanstack/react-router": {
      Link: "link",
      useNavigate: () => () => {},
      useRouterState: ({ select }) =>
        select({ location: { pathname: "/interview-preparation/technical/sql" } }),
    },
    "@/components/ui/button": { Button: "button" },
    "@/lib/theme": { useTheme: () => ({ theme: "light", toggle() {} }) },
    "@/lib/auth": { useAuth: () => ({ user: null, isAdmin: false }) },
    "@/integrations/supabase/client": { supabase: {} },
    "@/lib/supabase-dev-guard": { getSupabaseRuntimeMode: () => ({ development: true }) },
    "@/components/ui/sheet": {
      Sheet: "sheet",
      SheetContent: "sheet-content",
      SheetTitle: "sheet-title",
      SheetTrigger: "sheet-trigger",
    },
  });
  const links = nodes(module.Header()).filter(
    (n) => n.type === "link" && text(n) === "Interview Preparation",
  );
  assert.equal(links.length, 2);
  for (const link of links) {
    assert.equal(link.props.to, "/interview-preparation");
    assert.equal(link.props.hash, undefined);
    assert.deepEqual(plain(link.props.activeOptions), { exact: false, includeHash: false });
    assert.match(link.props.activeProps.className, /text-primary/);
  }
  assert.equal(typeof links[1].props.onClick, "function");
  assert.doesNotThrow(() => links[1].props.onClick());
  // Check the configured options against the real installed Link and SSR router.
  for (const path of ["/interview-preparation", "/interview-preparation/technical/sql", "/about"]) {
    const root = createRootRoute({
      component: () =>
        React.createElement(
          React.Fragment,
          null,
          React.createElement(
            Link,
            {
              to: links[0].props.to,
              activeOptions: links[0].props.activeOptions,
              activeProps: links[0].props.activeProps,
            },
            "Interview Preparation",
          ),
          React.createElement(Outlet),
        ),
    });
    const routes = [
      "/interview-preparation",
      "/interview-preparation/technical/$subject",
      "/about",
    ].map((routePath) =>
      createRoute({
        getParentRoute: () => root,
        path: routePath,
        component: () => React.createElement("p", null, "Static page"),
      }),
    );
    const response = await createRequestHandler({
      createRouter: () => createRouter({ routeTree: root.addChildren(routes), isServer: true }),
      request: new Request(`http://127.0.0.1:8080${path}`),
    })(defaultRenderHandler);
    const html = await response.text();
    assert.equal(response.status, 200);
    assert.equal(html.includes('aria-current="page"'), path !== "/about");
  }
});
test("footer provides the interview hub link and keeps isolated tool anchors", () => {
  const code = read("components/Footer.tsx");
  assert.match(code, /<Link to="\/interview-preparation"/);
  assert.doesNotMatch(code, /hash: "interview-preparation"/);
  for (const path of ["ats-resume-checker", "cover-letter-generator", "in-hand-salary-calculator"])
    assert.match(code, new RegExp(`<a\\s+href="/tools/${path}"`));
  assert.match(code, /developmentDashboardNavigationAllowed\(import.meta.env\) &&/);
  assert.match(code, /salaryPreview &&/);
});
test("privacy and terms disclose actual memory, reset, self-assessment and educational limits", () => {
  const privacy = read("routes/privacy.tsx").replace(/\s+/g, " ");
  for (const phrase of [
    "Free Interview Preparation",
    "temporarily in browser memory",
    "Refreshing the page",
    "Reset all practice",
    "not intentionally persisted",
    "self-guided, not AI-powered evaluations",
    "does not intentionally transmit",
    "audio/video recordings",
    "ordinary website layout",
    "ATS Resume Checker",
    "Free Cover Letter Builder",
  ])
    assert.ok(privacy.includes(phrase), phrase);
  const terms = read("routes/terms.tsx").replace(/\s+/g, " ");
  for (const phrase of [
    "educational purposes",
    "fictional illustrations",
    "deterministic scoring",
    "self-guided reflections",
    "not AI-powered evaluations",
    "refreshing the page clears it",
    "do not guarantee interviews",
    "employer&apos;s actual interview questions",
  ])
    assert.ok(terms.includes(phrase), phrase);
  assert.doesNotMatch(read("components/interview/LearningLayout.tsx"), /Local review preview/);
});
