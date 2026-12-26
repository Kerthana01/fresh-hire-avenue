// Offline rendering only. Official calculator and runtime privacy/Reset/theme checks remain pending.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import * as icons from "lucide-react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { loadAdvertising } from "../advertising/test-support.mjs";

const salaryPath = "/tools/in-hand-salary-calculator";
const development = { DEV: true, PROD: false, MODE: "development" };
const originalFetch = globalThis.fetch;
let requests = 0;
globalThis.fetch = () => {
  requests++;
  throw Error("Offline salary activation checks forbid network");
};
after(() => {
  globalThis.fetch = originalFetch;
  assert.equal(requests, 0);
});

const definitions = {
  react: React,
  "react/jsx-runtime": jsxRuntime,
  "lucide-react": icons,
  "@tanstack/react-router": {
    Link: ({
      to,
      hash,
      params: _params,
      children,
      activeProps: _activeProps,
      activeOptions: _activeOptions,
      ...props
    }) =>
      React.createElement(
        "a",
        { ...props, href: to + (hash ? "#" + hash : ""), "data-router-link": "true" },
        children,
      ),
    useNavigate: () => () => {},
    useRouterState: ({ select }) => select({ location: { pathname: "/" } }),
    createFileRoute: () => (options) => options,
  },
  "@tanstack/react-query": {
    useQuery: () => ({ data: [] }),
    useSuspenseQuery: () => ({ data: [] }),
  },
  "@/lib/theme": { useTheme: () => ({ theme: "light", toggle() {} }) },
  "@/lib/auth": { useAuth: () => ({ user: null, isAdmin: false }) },
  "@/integrations/supabase/client": { supabase: {} },
  "@/lib/supabase-dev-guard": {
    getSupabaseRuntimeMode: () => ({ development: false }),
  },
  "@/components/ui/button": {
    Button: ({ asChild, children, size: _size, variant: _variant, ...props }) =>
      asChild
        ? React.cloneElement(children, props)
        : React.createElement("button", props, children),
  },
  "@/components/ui/input": { Input: (props) => React.createElement("input", props) },
  "@/components/ui/badge": {
    Badge: ({ variant: _variant, ...props }) => React.createElement("span", props),
  },
  "@/components/ui/sheet": Object.fromEntries(
    ["Sheet", "SheetContent", "SheetTitle", "SheetTrigger"].map((name) => [
      name,
      ({ children }) => children,
    ]),
  ),
  "@/components/JobCard": { JobCard: () => null },
  "@/components/CompanyLogo": { CompanyLogo: () => null },
  "@/components/advertising/AdSlot": { AdSlot: () => null },
  "@/components/blog/HomepageBlogSection": { HomepageBlogSection: () => null },
  "@/components/services/ProfessionalServicesSection": { ProfessionalServicesSection: () => null },
  "@/lib/job-queries": {
    categoryCountsQuery: {},
    featuredCompaniesQuery: {},
    latestJobsQuery: {},
    trendingJobsQuery: {},
  },
  "@/lib/seo-schema": { websiteSchema: () => ({}), safeJsonLd: JSON.stringify },
  sonner: { toast: {} },
};

async function render(file, name, env) {
  const m = await loadAdvertising(file, {
    env,
    definitions,
    append: name === "CareerToolsSection" ? "\nexport { CareerToolsSection };" : "",
  });
  return renderToStaticMarkup(React.createElement(m[name]));
}
const home = (env) => render("routes/index.tsx", "CareerToolsSection", env);
const header = (env) => render("components/Header.tsx", "Header", env);
const footer = (env) => render("components/Footer.tsx", "Footer", env);
const salaryCard = (html) => {
  const card = html
    .match(/<article\b[^>]*>[\s\S]*?<\/article>/g)
    ?.find((item) => item.includes("In-hand salary calculator"));
  assert.ok(card, "Missing salary card");
  return card;
};
const salaryLinks = (html) =>
  [...html.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/g)]
    .map((match) => match[0])
    .filter((link) => link.includes('href="' + salaryPath + '"'));

test("development homepage enables the salary CTA with an honest preview disclosure", async () => {
  const html = await home(development),
    card = salaryCard(html);
  assert.doesNotMatch(card, /Available Now/);
  assert.match(card, /Calculate Your Salary/);
  assert.match(card, /Development preview/);
  assert.match(card, /Verification pending before public release/);
  assert.doesNotMatch(card, /Coming soon/);
  assert.equal(salaryLinks(card).length, 1);
  assert.match(html, /Check Your Resume/);
  assert.match(html, /Create Cover Letter/);
  assert.match(html, /Start Preparing/);
});

test("development desktop and mobile Career Tools expose native salary links", async () => {
  const links = salaryLinks(await header(development));
  assert.equal(links.length, 2);
  for (const link of links) {
    assert.match(link, /Salary Calculator/);
    assert.match(link, /Development preview/);
    assert.doesNotMatch(link, /data-router-link|prefetch|preload/);
  }
});

test("development footer exposes one native salary preview link", async () => {
  const links = salaryLinks(await footer(development));
  assert.equal(links.length, 1);
  assert.match(links[0], /Development preview/);
  assert.doesNotMatch(links[0], /data-router-link|prefetch|preload/);
});

for (const [name, env] of [
  ["production", { DEV: false, PROD: true, MODE: "production" }],
  ["production build with development mode", { DEV: false, PROD: true, MODE: "development" }],
  ["staging", { DEV: true, PROD: false, MODE: "staging" }],
  ["conflicting flags", { DEV: true, PROD: true, MODE: "development" }],
  ["neither flag", { DEV: false, PROD: false, MODE: "development" }],
  ["missing flags", { MODE: "development" }],
  ["unknown configuration", {}],
  ["non-boolean flags", { DEV: "true", PROD: "false", MODE: "development" }],
])
  test("salary activation fails closed: " + name, async () => {
    const html = await home(env),
      card = salaryCard(html);
    assert.match(card, /Coming soon/);
    assert.doesNotMatch(card, /Available Now|Calculate Your Salary/);
    for (const document of [html, await header(env), await footer(env)])
      assert.equal(salaryLinks(document).length, 0);
  });

test("all four salary entry points are native anchors without prefetch or SPA interception", () => {
  for (const [file, count] of [
    ["routes/index.tsx", 1],
    ["components/Header.tsx", 2],
    ["components/Footer.tsx", 1],
  ]) {
    const source = readFileSync(new URL("../../" + file, import.meta.url), "utf8");
    const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    let entries = 0;
    function inspect(node) {
      if (ts.isJsxOpeningElement(node)) {
        const target = node.attributes.properties.find(
          (p) =>
            ts.isJsxAttribute(p) &&
            p.initializer &&
            ts.isStringLiteral(p.initializer) &&
            p.initializer.text === salaryPath,
        );
        if (target) {
          entries++;
          assert.equal(node.tagName.getText(ast), "a");
          assert.equal(target.name.getText(ast), "href");
          assert.ok(!node.attributes.properties.some((p) => ts.isJsxSpreadAttribute(p)));
          assert.doesNotMatch(
            node.getText(ast),
            /prefetch|preload|preventDefault|onMouseEnter|onFocus/,
          );
        }
      }
      ts.forEachChild(node, inspect);
    }
    inspect(ast);
    assert.equal(entries, count);
  }
});
