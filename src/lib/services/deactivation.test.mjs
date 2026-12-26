// Actual deactivated entry points, with no hosted requests or mutations.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import * as React from "react";
import * as jsx from "react/jsx-runtime";
import * as icons from "lucide-react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadBlog, development, production } from "../blog/test-support.mjs";

const release = await loadBlog("lib/services/release.ts");
const local = "http://127.0.0.1:8080";
const paths = [
  "/career-services",
  "/career-services/resume-creation",
  "/career-services/enquire",
  "/career-services/policies",
  "/career-services/checkout",
  "/career-services/orders",
  "/api/service-orders",
  "/api/service-orders/catalogue",
  "/api/service-orders/payments",
  "/api/service-payments",
  "/api/razorpay",
  "/api/webhooks/razorpay",
];

test("master deactivation hides service navigation in every mode without discarding retained catalogue controls", () => {
  assert.equal(release.SERVICES_RELEASE.temporarilyDisabled, true);
  assert.equal(release.careerServicesAvailable(), false);
  for (const mode of [development, production, { DEV: false, PROD: true, MODE: "development" }])
    assert.equal(release.localServiceNavigationAllowed(mode), false);
  for (const flag of ["commercialEnabled", "paymentsEnabled", "bookingEnabled", "uploadsEnabled"])
    assert.equal(release.SERVICES_RELEASE[flag], false);
});

for (const mode of [development, production])
  test(
    "all deactivated service namespaces reject every method before server imports: " + mode.MODE,
    async () => {
      let imports = 0;
      const module = await loadBlog("server.ts", {
        env: mode,
        definitions: {
          "./lib/error-capture": { consumeLastCapturedError: () => null },
          "./lib/error-page": { renderErrorPage: () => "Generic error" },
        },
        dynamic() {
          imports++;
          throw Error("Must not import service/SSR handlers");
        },
      });
      for (const path of [
        ...paths,
        "/CAREER-SERVICES/checkout",
        "/career-services//orders",
        "/api/service-orders%2Fpayments",
        "/career-services/checkout?email=SYNTHETIC_PRIVATE_VALUE",
      ])
        for (const method of ["GET", "HEAD", "POST", "PATCH", "DELETE", "OPTIONS"]) {
          const response = await module.default.fetch(
            new Request(local + path, {
              method,
              ...(method === "POST" ? { body: "SYNTHETIC_PRIVATE_VALUE" } : {}),
            }),
            {},
            {},
          );
          assert.equal(response.status, 404, method + " " + path);
          assert.equal(response.headers.get("Cache-Control"), "private, no-store");
          assert.equal(response.headers.get("X-Robots-Tag"), "noindex, nofollow");
          assert.match(response.headers.get("Content-Security-Policy"), /frame-src 'none'/);
          assert.doesNotMatch(await response.text(), /SYNTHETIC_PRIVATE_VALUE/);
        }
      assert.equal(imports, 0);
    },
  );

test("real API handler rejects even enabled operator flags before Auth or database transport", async () => {
  let network = 0;
  const module = await loadBlog("lib/services/orders/handlers.server.ts", {
    env: development,
    globals: {
      process: {
        env: {
          SERVICE_ORDER_CREATION_ENABLED: "true",
          SUPABASE_SECRET_KEY: "sb_secret_synthetic_test_only",
          SERVICE_ORDER_APPROVED_FIXTURE: "fresher-s1",
        },
      },
      fetch() {
        network++;
        throw Error("No network allowed");
      },
    },
  });
  for (const method of ["GET", "POST"]) {
    const response = await module.handleServiceOrders(
      new Request(local + "/api/service-orders", {
        method,
        ...(method === "POST" ? { body: "{}" } : {}),
      }),
    );
    assert.equal(response.status, 404);
  }
  assert.equal(network, 0);
});

test("non-service routes are outside the deactivation namespace", () => {
  for (const path of [
    "/",
    "/jobs",
    "/jobs/example",
    "/company/example",
    "/categories/it",
    "/blog",
    "/interview-preparation",
    "/tools/ats-resume-checker",
    "/tools/in-hand-salary-calculator",
    "/tools/cover-letter-generator",
    "/dashboard",
    "/auth",
    "/admin",
    "/privacy",
    "/terms",
  ])
    assert.equal(release.careerServicesPath(path), false, path);
});

const definitions = {
  react: React,
  "react/jsx-runtime": jsx,
  "lucide-react": icons,
  "@tanstack/react-router": {
    createFileRoute: () => (options) => ({
      ...options,
      useLoaderData: () => ({ blogArticles: [] }),
    }),
    Link: ({
      to,
      hash,
      params: _params,
      search: _search,
      activeProps: _active,
      activeOptions: _options,
      children,
      ...props
    }) => React.createElement("a", { ...props, href: to + (hash ? "#" + hash : "") }, children),
    useNavigate: () => () => {},
    useRouterState: ({ select }) => select({ location: { pathname: "/" } }),
  },
  "@tanstack/react-query": {
    useQuery: () => ({ data: [] }),
    useSuspenseQuery: () => ({ data: [] }),
  },
  "@/lib/theme": { useTheme: () => ({ theme: "light", toggle() {} }) },
  "@/lib/auth": { useAuth: () => ({ user: null, isAdmin: false }) },
  "@/integrations/supabase/client": { supabase: {} },
  "@/lib/supabase-dev-guard": { getSupabaseRuntimeMode: () => ({ development: true }) },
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
  "@/lib/job-queries": {
    categoryCountsQuery: {},
    featuredCompaniesQuery: {},
    latestJobsQuery: {},
    trendingJobsQuery: {},
  },
  "@/lib/seo-schema": {
    CONTACT_EMAIL: "kerthana.careers@gmail.com",
    websiteSchema: () => ({}),
    safeJsonLd: JSON.stringify,
  },
  sonner: { toast: {} },
};
async function render(file, name, env = development) {
  const module = await loadBlog(file, { env, definitions });
  return renderToStaticMarkup(
    React.createElement(name === "route" ? module.Route.component : module[name]),
  );
}

for (const mode of [development, production])
  test(
    "homepage, desktop/mobile navigation and footer contain no service promotion: " + mode.MODE,
    async () => {
      const home = await render("routes/index.tsx", "route", mode);
      const header = await render("components/Header.tsx", "Header", mode);
      const footer = await render("components/Footer.tsx", "Footer", mode);
      for (const html of [home, header, footer])
        assert.doesNotMatch(
          html,
          /href="[^\"]*(?:career-services|resume-services)|Professional Career Services|Resume Services|Explore Services|Book Now/,
        );
      for (const text of [
        "Check Your Resume",
        "Create Cover Letter",
        "Start Preparing",
        "Latest job opportunities",
      ])
        assert.ok(home.includes(text), text);
      assert.match(header, /Find Jobs/);
      assert.match(header, /Interview Preparation/);
      assert.match(footer, /Privacy/);
    },
  );

test("current disclosures state unavailability without offering inactive commercial policies", async () => {
  for (const file of ["routes/privacy.tsx", "routes/terms.tsx"]) {
    const html = await render(file, "route");
    assert.match(html, /Professional Career Services are temporarily unavailable/);
    assert.doesNotMatch(
      html,
      /href="\/career-services|30 days after completion|refunds are initiated within/,
    );
  }
  const sitemap = readFileSync(new URL("../../routes/sitemap[.]xml.ts", import.meta.url), "utf8");
  assert.equal(sitemap.includes("/career-services"), false);
});
