// Offline query/route regressions using the existing Node VM convention.
// node --experimental-vm-modules --test --test-reporter=tap src/lib/company-category.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";
import { createClient } from "@supabase/supabase-js";
import { QueryClient, queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import ts from "typescript";
import { loadBlog } from "./blog/test-support.mjs";
const vacancyModel = await loadBlog("lib/vacancy.ts");

const originalFetch = globalThis.fetch;
let unstubbed = 0;
globalThis.fetch = async () => {
  unstubbed++;
  throw new Error("Offline tests forbid network access.");
};
after(() => {
  globalThis.fetch = originalFetch;
});
const plain = (value) => JSON.parse(JSON.stringify(value));
const jsx = (type, props) => ({ type, props });
async function load(file, definitions) {
  definitions = {
    "./vacancy": vacancyModel,
    "@/components/advertising/AdvertisingJobGrid": { AdvertisingJobGrid: "advertising-job-grid" },
    ...definitions,
  };
  const context = createContext({});
  const source = ts.transpileModule(readFileSync(new URL(file, import.meta.url), "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  const module = new SourceTextModule(source, { context });
  const cache = new Map();
  await module.link(async (name) => {
    assert.ok(Object.hasOwn(definitions, name), "Unexpected offline dependency: " + name);
    if (!cache.has(name)) {
      const values = definitions[name];
      cache.set(
        name,
        new SyntheticModule(
          Object.keys(values),
          function () {
            for (const [key, value] of Object.entries(values)) this.setExport(key, value);
          },
          { context },
        ),
      );
    }
    return cache.get(name);
  });
  await module.evaluate();
  return module.namespace;
}
const search = await load("./job-search.ts", { zod: { z } });
const slugs = await load("./slug.ts", {});
const category = {
  id: "00000000-0000-4000-8000-000000000009",
  slug: "freshers",
  name: "Freshers",
  description: "Existing offline description",
  sort_order: 1,
};
const companySlug = slugs.slugify("Example Invalid");
const makeJob = (index, company = "Example Invalid") => ({
  id: "00000000-0000-4000-8000-" + String(index + 1).padStart(12, "0"),
  slug: "offline-job-" + index,
  company_name: company,
  company_logo: null,
  job_title: "Offline role " + index,
  location: "Pune",
  experience: "Freshers",
  salary: null,
  created_at: new Date(Date.UTC(2026, 0, index + 1)).toISOString(),
  is_featured: false,
  category_id: category.id,
});

async function fixture({
  rows = [makeJob(0)],
  count = rows.length,
  headCount = count,
  missingCount = false,
  error = false,
  categories = [category],
} = {}) {
  const requests = [];
  const origin = "https://offline-directory.example.invalid";
  const sdk = createClient(origin, "sb_publishable_offline_test_only", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: async (input, init) => {
        const request = new Request(input, init),
          url = new URL(request.url);
        assert.equal(url.origin, origin);
        assert.ok(["GET", "HEAD"].includes(request.method));
        requests.push({ method: request.method, url });
        const table = url.pathname.split("/").at(-1);
        assert.ok(["jobs", "categories"].includes(table));
        if (error && table === "jobs")
          return new Response(JSON.stringify({ code: "PGRST100", message: "Offline failure" }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        const headers = { "Content-Type": "application/json" };
        if (!missingCount)
          headers["Content-Range"] =
            "*/" +
            (table === "categories"
              ? categories.length
              : request.method === "HEAD"
                ? headCount
                : count);
        return new Response(
          request.method === "HEAD"
            ? null
            : JSON.stringify(table === "categories" ? categories : rows),
          { headers },
        );
      },
    },
  });
  const queries = await load("./job-queries.ts", {
    "@tanstack/react-query": { queryOptions },
    "@/integrations/supabase/client": { supabase: sdk },
    "@/lib/slug": slugs,
    "@/lib/job-search": search,
  });
  return { queries, requests };
}

async function route(file, queries) {
  let options;
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  const state = {
    data: undefined,
    search: search.normalizeJobSearch({}),
    slug: companySlug,
    navigation: [],
  };
  await load(file, {
    react: { useState: (value) => [value, () => {}], useEffect() {} },
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "@tanstack/react-router": {
      createFileRoute: () => (value) => {
        options = value;
        return {
          useLoaderData: () => state.data,
          useSearch: () => state.search,
          useParams: () => ({ slug: state.slug }),
          fullPath: "/offline",
        };
      },
      Link: "link",
      useNavigate: () => (value) => state.navigation.push(plain(value.search)),
      notFound: () => Object.assign(new Error("Offline not found"), { isNotFound: true }),
    },
    "lucide-react": { Briefcase: "briefcase", Search: "search", ArrowRight: "arrow" },
    "@/components/JobCard": { JobCard: "job-card" },
    "@/components/CompanyLogo": { CompanyLogo: "company-logo" },
    "@/components/JobFilters": { JobFilters: "filters" },
    "@/components/ui/input": { Input: "input" },
    "@/components/ui/button": { Button: "button" },
    "@/lib/seo-schema": {
      collectionPageSchema: (value) => value,
      breadcrumbSchema: (value) => value,
      categoryLabel: (value) => value,
      cleanTitle: (value) => value || "",
      safeJsonLd: JSON.stringify,
      SITE_URL: "https://example.invalid",
      SITE_NAME: "Offline",
    },
    "@/lib/job-queries": queries,
    "@/lib/job-search": search,
  });
  return {
    state,
    options,
    async run(slug, input = {}) {
      state.slug = slug;
      state.search = options.validateSearch.parse(input);
      state.data = await options.loader({
        params: { slug },
        deps: state.search,
        context: { queryClient },
      });
      return state.data;
    },
  };
}

test("company directory requires an exact complete published snapshot", async () => {
  const f = await fixture({ rows: [makeJob(0), makeJob(1)] });
  const rows = await f.queries.companyDirectoryQuery.queryFn();
  assert.equal(rows.length, 2);
  const { method, url } = f.requests[0];
  assert.equal(method, "GET");
  assert.equal(url.searchParams.get("is_published"), "eq.true");
  assert.equal(url.searchParams.get("order"), "id.asc");
  assert.match(url.searchParams.get("select"), /category_id/);
});

for (const [name, options] of [
  ["API truncation", { count: 1001 }],
  ["missing total", { missingCount: true }],
]) {
  test(name + " cannot produce partial company totals", async () => {
    const f = await fixture(options);
    await assert.rejects(
      f.queries.companyDirectoryQuery.queryFn(),
      /complete company directory could not be confirmed/,
    );
    const page = await route("../routes/company.$slug.tsx", f.queries);
    await assert.rejects(page.run(companySlug));
    assert.equal(page.state.data, undefined);
  });
}

test("directory API failures propagate; a confirmed empty directory remains empty", async () => {
  const failed = await fixture({ error: true });
  await assert.rejects(
    failed.queries.companyDirectoryQuery.queryFn(),
    (error) => error.code === "PGRST100",
  );
  const empty = await fixture({ rows: [] });
  assert.deepEqual(plain(await empty.queries.companyDirectoryQuery.queryFn()), []);
});

test("company pagination and related counts use the full verified dataset", async () => {
  const f = await fixture();
  const rows = [
    ...Array.from({ length: 13 }, (_, index) => makeJob(index)),
    makeJob(30, "Other Example"),
    makeJob(31, "Other Example"),
  ];
  const result = f.queries.companyJobsPage(rows, companySlug, { page: 2, sort: "oldest" }, [
    category,
  ]);
  assert.equal(result.total, 13);
  assert.equal(result.count, 13);
  assert.deepEqual(plain(result.items.map((row) => row.id)), [makeJob(12).id]);
  assert.deepEqual(plain(result.company), { name: "Example Invalid", logo: null });
  assert.equal(result.related[0].slug, "other-example");
  assert.equal(result.related[0].count, 2);
  assert.ok(result.items.every((row) => slugs.slugify(row.company_name) === companySlug));
});

test("company search and category/location/experience filters are literal and cannot escape company scope", async () => {
  const f = await fixture();
  const target = {
    ...makeJob(0),
    job_title: "C++ [A]*",
    location: "Pune, IN",
    experience: "0–2 years",
  };
  const rows = [
    target,
    makeJob(1),
    { ...target, id: makeJob(2).id, company_name: "Other Example" },
  ];
  const result = f.queries.companyJobsPage(
    rows,
    companySlug,
    { page: 1, q: "[A]*", location: "pune", experience: "0–2", category: category.slug },
    [category],
  );
  assert.equal(result.total, 2);
  assert.equal(result.count, 1);
  assert.equal(result.items[0].id, target.id);
  assert.equal(
    f.queries.companyJobsPage(rows, companySlug, { page: 1, q: "fresher" }, [category]).count,
    1,
  );
  const unknown = f.queries.companyJobsPage(rows, companySlug, { page: 1, category: "missing" }, [
    category,
  ]);
  assert.equal(unknown.invalidCategory, true);
  assert.equal(unknown.count, 0);
  assert.equal(unknown.total, 2);
});

test("company sorting is stable on ties and never mutates its input snapshot", async () => {
  const f = await fixture();
  const rows = [makeJob(2), { ...makeJob(1), created_at: makeJob(0).created_at }, makeJob(0)];
  const before = JSON.stringify(rows);
  for (const sort of ["oldest", "company"]) {
    const result = f.queries.companyJobsPage(rows, companySlug, { page: 1, sort }, [category]);
    assert.deepEqual(plain(result.items.map((row) => row.id)), [
      makeJob(0).id,
      makeJob(1).id,
      makeJob(2).id,
    ]);
  }
  assert.equal(
    f.queries.companyJobsPage(rows, companySlug, { page: 1, sort: "newest" }, [category]).items[0]
      .id,
    makeJob(2).id,
  );
  assert.equal(JSON.stringify(rows), before);
});

test("company identity keeps existing slug generation and uses supplied logo data", async () => {
  const f = await fixture();
  const rows = [
    makeJob(0, "Café & Co."),
    { ...makeJob(1, "Cafe Co"), company_logo: "/offline-logo.png" },
  ];
  const result = f.queries.companyJobsPage(rows, slugs.slugify("Café & Co."), { page: 1 }, [
    category,
  ]);
  assert.equal(result.total, 2); // Preserve the existing shared-slug grouping behavior.
  assert.equal(result.company.name, "Café & Co.");
  assert.equal(result.company.logo, "/offline-logo.png");
  assert.equal(f.queries.companyJobsPage(rows, "unknown", { page: 1 }, [category]).company, null);
});

test("category totals use a scoped HEAD count without search or page restrictions", async () => {
  const f = await fixture({ headCount: 37 });
  assert.equal(await f.queries.categoryPublishedCountQuery(category.id).queryFn(), 37);
  const { method, url } = f.requests[0];
  assert.equal(method, "HEAD");
  assert.equal(url.searchParams.get("category_id"), "eq." + category.id);
  assert.equal(url.searchParams.get("is_published"), "eq.true");
  assert.equal(url.searchParams.get("or"), "(" + vacancyModel.activeVacancyFilter() + ")");
  for (const key of ["offset", "limit"]) assert.equal(url.searchParams.has(key), false);
});

test("unknown category totals and query errors never become successful zero totals", async () => {
  const missing = await fixture({ missingCount: true });
  await assert.rejects(
    missing.queries.categoryPublishedCountQuery(category.id).queryFn(),
    /category total could not be confirmed/,
  );
  const failed = await fixture({ error: true });
  await assert.rejects(failed.queries.categoryPublishedCountQuery(category.id).queryFn());
});

test("filtered-out category results do not trigger empty-category noindex", async () => {
  const f = await fixture({ rows: [], count: 0, headCount: 13 });
  const page = await route("../routes/categories.$slug.tsx", f.queries);
  const data = await page.run(category.slug, { q: "no-match", page: 2, category: "other" });
  assert.equal(data.jobCount, 13);
  assert.equal(data.result.count, 0);
  const head = page.options.head({ loaderData: data, params: { slug: category.slug } });
  assert.equal(
    head.meta.some((entry) => entry.name === "robots" && entry.content.includes("noindex")),
    false,
  );
  assert.equal(head.links[0].href, "https://careeralerts.co.in/categories/freshers");
  const jobsRequests = f.requests.filter((request) => request.url.pathname.endsWith("/jobs"));
  assert.ok(
    jobsRequests.every(
      (request) => request.url.searchParams.get("category_id") === "eq." + category.id,
    ),
  );
  const paged = jobsRequests.find((request) => request.method === "GET");
  assert.equal(paged.url.searchParams.get("offset"), "12");
  assert.equal(paged.url.searchParams.get("order"), "created_at.desc,id.asc");
  assert.equal(data.description, category.description);
});

test("a genuinely empty category retains noindex and an honest empty state", async () => {
  const f = await fixture({ rows: [] });
  const page = await route("../routes/categories.$slug.tsx", f.queries);
  const data = await page.run(category.slug);
  assert.equal(data.jobCount, 0);
  assert.equal(page.options.pendingComponent().props.role, "status");
  assert.equal(page.options.errorComponent().props.role, "alert");
  const head = page.options.head({ loaderData: data, params: { slug: category.slug } });
  assert.ok(
    head.meta.some((entry) => entry.name === "robots" && entry.content === "noindex, follow"),
  );
  assert.match(
    JSON.stringify(page.options.component()),
    /No published openings in this category yet/,
  );
});

test("invalid categories stop before any jobs query", async () => {
  const f = await fixture({ categories: [] });
  const page = await route("../routes/categories.$slug.tsx", f.queries);
  await assert.rejects(page.run("missing"), (error) => error.isNotFound === true);
  assert.ok(f.requests.every((request) => request.url.pathname.endsWith("/categories")));
});

test("company SSR loader and metadata preserve URLs, related companies and actual names", async () => {
  const rows = [makeJob(0), makeJob(1), makeJob(2, "Other Example")];
  const f = await fixture({ rows });
  const page = await route("../routes/company.$slug.tsx", f.queries);
  const data = await page.run(companySlug, { q: "no-match" });
  assert.equal(data.company.name, "Example Invalid");
  assert.equal(data.total, 2);
  assert.equal(data.count, 0);
  assert.equal(data.related[0].count, 1);
  assert.match(JSON.stringify(page.options.component()), /No company jobs match these filters/);
  const head = page.options.head({ params: { slug: companySlug } });
  assert.equal(head.links[0].href, "https://careeralerts.co.in/company/example-invalid");
  assert.equal(head.scripts.length, 3);
  assert.equal(page.options.pendingComponent().props.role, "status");
  assert.equal(
    page.options.errorComponent({ error: new Error("offline-sensitive") }).props.role,
    "alert",
  );
  assert.doesNotMatch(
    JSON.stringify(page.options.errorComponent({ error: new Error("offline-sensitive") })),
    /offline-sensitive/,
  );
});

test("missing companies keep the existing not-found behavior", async () => {
  const f = await fixture();
  const page = await route("../routes/company.$slug.tsx", f.queries);
  await assert.rejects(page.run("missing"), (error) => error.isNotFound === true);
});

test("loader navigation refreshes stale data through the installed QueryClient", async () => {
  const f = await fixture();
  const page = await route("../routes/company.$slug.tsx", f.queries);
  await page.run(companySlug);
  await page.run(companySlug);
  assert.equal(f.requests.filter((request) => request.url.pathname.endsWith("/jobs")).length, 2);
});

test("all directory and route regressions stayed offline", () => {
  assert.equal(unstubbed, 0);
});
