import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import * as runtime from "react/jsx-runtime";
import * as icons from "lucide-react";
import { renderToStaticMarkup } from "react-dom/server";
import { format } from "date-fns";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { SourceTextModule, createContext } from "node:vm";
import ts from "typescript";
import { loadBlog, source } from "../blog/test-support.mjs";

const owner = "00000000-0000-4000-8000-000000000001";
const other = "00000000-0000-4000-8000-000000000002";
const job = {
  id: "00000000-0000-4000-8000-000000000003",
  slug: "fictional-job",
  job_title: "Software Engineer",
  company_name: "Example Systems",
  is_published: true,
  is_featured: false,
  created_at: "2026-12-21T05:00:00Z",
  last_date: null,
};
const subscriber = { id: job.id, email: "fictional@example.invalid", created_at: job.created_at };
const signal = () => new AbortController().signal;
async function backend({
  count = 42,
  rows = [job],
  error = false,
  transport = false,
  missingCount = false,
  missingRows = false,
} = {}) {
  const requests = [];
  const sdk = createClient("https://offline-admin.example.invalid", "sb_publishable_offline_only", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: async (input, init) => {
        const request = new Request(input, init);
        request.signal.throwIfAborted();
        const url = new URL(request.url);
        assert.equal(url.origin, "https://offline-admin.example.invalid");
        assert.ok(["HEAD", "GET"].includes(request.method));
        requests.push(request);
        if (transport) throw Error("SENSITIVE_OFFLINE_TRANSPORT");
        if (error)
          return new Response(
            JSON.stringify({ message: "SENSITIVE_DATABASE_MESSAGE", code: "42501" }),
            { status: 403 },
          );
        const headers = { "Content-Type": "application/json" };
        if (!missingCount) headers["Content-Range"] = `0-${Math.max(0, rows.length - 1)}/${count}`;
        return new Response(
          request.method === "HEAD" ? null : JSON.stringify(missingRows ? null : rows),
          { headers },
        );
      },
    },
  });
  const api = await loadBlog("lib/admin/queries.ts", {
    definitions: { "@/integrations/supabase/client": { supabase: sdk }, zod: { z } },
  });
  return { api, requests };
}
test("metrics use exact HEAD counts, distinguish published/draft and preserve genuine zero", async () => {
  const f = await backend({ count: 0 });
  for (const metric of ["jobs", "published", "drafts", "categories", "subscribers"])
    assert.equal(await f.api.adminMetricQuery(owner, metric).queryFn({ signal: signal() }), 0);
  assert.equal(f.requests.length, 5);
  for (const request of f.requests) {
    assert.equal(request.method, "HEAD");
    assert.match(request.headers.get("Prefer"), /count=exact/);
  }
  assert.equal(new URL(f.requests[1].url).searchParams.get("is_published"), "eq.true");
  assert.equal(new URL(f.requests[2].url).searchParams.get("is_published"), "eq.false");
  assert.ok(f.requests[3].url.includes("/categories?"));
  assert.ok(f.requests[4].url.includes("/subscribers?"));
});
for (const [name, options] of [
  ["database denial", { error: true }],
  ["missing count", { missingCount: true }],
  ["transport failure", { transport: true }],
]) {
  test(`${name} never becomes a fabricated zero or exposes internal errors`, async () => {
    const f = await backend(options);
    await assert.rejects(
      f.api.adminMetricQuery(owner, "jobs").queryFn({ signal: signal() }),
      (error) => error.message === "Record total unavailable.",
    );
  });
}
test("job filters produce bounded literal searches, exact counts and deterministic server pagination", async () => {
  const f = await backend();
  const filters = {
    ...f.api.initialJobFilters,
    q: "A,B.*(title),is_published.eq.true",
    page: 3,
    status: "draft",
    category: other,
    featured: true,
    sort: "company",
  };
  const query = f.api.adminJobsQuery(owner, filters);
  const result = await query.queryFn({ signal: signal() });
  assert.equal(result.count, 42);
  const url = new URL(f.requests[0].url);
  assert.equal(url.searchParams.get("offset"), "40");
  assert.equal(url.searchParams.get("limit"), "20");
  assert.equal(url.searchParams.get("is_published"), "eq.false");
  assert.equal(url.searchParams.get("category_id"), `eq.${other}`);
  assert.equal(url.searchParams.get("is_featured"), "eq.true");
  assert.equal(url.searchParams.get("order"), "company_name.asc,id.asc");
  assert.match(url.searchParams.get("or"), /job_title\.imatch\."/);
  const quotedPattern = url.searchParams
    .get("or")
    .match(/^\(job_title\.imatch\.("(?:[^"\\]|\\.)*")/)[1];
  const pattern = new RegExp(JSON.parse(quotedPattern), "i");
  assert.ok(pattern.test(filters.q));
  assert.ok(!pattern.test("AxxB anything title is_published"));
  assert.equal(query.gcTime, 0);
  assert.ok(query.queryKey.includes(owner));
  assert.notDeepEqual(query.queryKey, f.api.adminJobsQuery(other, filters).queryKey);
});
test("every allowed sort has a stable unique tie breaker and recent listings are limited to five", async () => {
  const f = await backend();
  for (const [sort, order] of [
    ["newest", "created_at.desc,id.desc"],
    ["oldest", "created_at.asc,id.asc"],
    ["title", "job_title.asc,id.asc"],
    ["company", "company_name.asc,id.asc"],
  ]) {
    await f.api
      .adminJobsQuery(owner, { ...f.api.initialJobFilters, sort }, 5)
      .queryFn({ signal: signal() });
    const url = new URL(f.requests.at(-1).url);
    assert.equal(url.searchParams.get("order"), order);
    assert.equal(url.searchParams.get("limit"), "5");
  }
});
test("invalid filters and missing identity are rejected before issuing any requests", async () => {
  const f = await backend();
  for (const patch of [
    { q: "a".repeat(161) },
    { q: "name\nsecret" },
    { page: 0 },
    { page: 1.5 },
    { page: 1_000_001 },
    { sort: "injected" },
    { status: "injected" },
  ])
    assert.throws(() => f.api.adminJobsQuery(owner, { ...f.api.initialJobFilters, ...patch }));
  assert.throws(() => f.api.adminJobsQuery("", f.api.initialJobFilters));
  assert.throws(() =>
    f.api.adminSubscribersQuery(owner, { ...f.api.initialSubscriberFilters, sort: "injected" }),
  );
  assert.equal(f.requests.length, 0);
});
test("subscriber queries search literally, stay scoped in memory and do not silently drop counts", async () => {
  const f = await backend({ rows: [subscriber] });
  const query = f.api.adminSubscribersQuery(owner, {
    q: "person+tag@example.invalid",
    page: 2,
    sort: "email",
  });
  await query.queryFn({ signal: signal() });
  const url = new URL(f.requests[0].url);
  assert.equal(url.searchParams.get("select"), "id,email,created_at");
  assert.equal(url.searchParams.get("offset"), "20");
  assert.equal(url.searchParams.get("order"), "email.asc,id.asc");
  const pattern = new RegExp(
    JSON.parse(url.searchParams.get("email").slice("imatch.".length)),
    "i",
  );
  assert.ok(pattern.test("person+tag@example.invalid"));
  assert.ok(!pattern.test("personnnntag@exampleXinvalid"));
  assert.equal(query.gcTime, 0);
  const missing = await backend({ missingRows: true });
  await assert.rejects(
    missing.api
      .adminSubscribersQuery(owner, missing.api.initialSubscriberFilters)
      .queryFn({ signal: signal() }),
  );
});
test("query cancellation reaches the installed SDK without returning a successful empty state", async () => {
  const f = await backend();
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    f.api.adminJobsQuery(owner, f.api.initialJobFilters).queryFn({ signal: controller.signal }),
  );
});
test("exports include all matching rows within the limit and reject truncation or oversized results", async () => {
  const f = await backend({ rows: [subscriber], count: 1 });
  assert.equal(
    (
      await f.api
        .adminSubscribersQuery(owner, f.api.initialSubscriberFilters, true)
        .queryFn({ signal: signal() })
    ).items.length,
    1,
  );
  assert.equal(new URL(f.requests[0].url).searchParams.get("limit"), "1000");
  for (const count of [2, 1001]) {
    const failed = await backend({ rows: [subscriber], count });
    await assert.rejects(
      failed.api
        .adminSubscribersQuery(owner, failed.api.initialSubscriberFilters, true)
        .queryFn({ signal: signal() }),
      /Export could not be completed/,
    );
  }
});
test("CSV quoting preserves commas, quotes and newlines and neutralizes spreadsheet formulas", async () => {
  const { api } = await backend();
  const csv = api.subscribersCsv([
    { email: '=HYPERLINK("example.invalid")', created_at: "  +SUM(1,2)" },
    { email: 'person,"quoted"\n@example.invalid', created_at: "2026-12-21" },
  ]);
  assert.ok(csv.startsWith("\ufeffemail,subscribed_at\r\n"));
  assert.ok(csv.includes('"\'=HYPERLINK(""example.invalid"")"'));
  assert.ok(csv.includes('"\'  +SUM(1,2)"'));
  assert.ok(csv.includes('"person,""quoted""\n@example.invalid"'));
});

function Link({ to, params, children, activeOptions, activeProps, ...props }) {
  let href = to;
  for (const [key, value] of Object.entries(params ?? {})) href = href.replace(`$${key}`, value);
  return React.createElement("a", { ...props, href }, children);
}
function Button({ children, asChild, variant, size, ...props }) {
  return asChild
    ? React.cloneElement(React.Children.only(children), props)
    : React.createElement("button", props, children);
}
async function view(file, { state = "ready", count = 41, rows = [job] } = {}) {
  const queryApi = (await backend()).api;
  const module = await loadBlog(file, {
    definitions: {
      react: React,
      "react/jsx-runtime": runtime,
      "lucide-react": icons,
      "date-fns": { format },
      "@/lib/auth": { useAuth: () => ({ user: { id: owner }, isAdmin: true, loading: false }) },
      "@/lib/admin/queries": queryApi,
      "@/integrations/supabase/client": { supabase: {} },
      "@/components/ui/button": { Button },
      "@/components/ui/input": { Input: "input" },
      "@/components/ui/badge": {
        Badge: ({ children, variant, ...props }) => React.createElement("span", props, children),
      },
      "@tanstack/react-router": { Link, createFileRoute: () => (options) => ({ options }) },
      "@tanstack/react-query": {
        useQuery(options) {
          const metric = options.queryKey[2] === "metric";
          return {
            data:
              state === "loading"
                ? undefined
                : options.queryKey[2] === "categories"
                  ? []
                  : metric
                    ? count
                    : { items: rows, count },
            isPending: state === "loading",
            isError: state === "error",
            isFetching: false,
            refetch() {},
          };
        },
        useMutation: () => ({ isPending: false, mutate() {} }),
        useQueryClient: () => ({ invalidateQueries() {} }),
      },
      sonner: { toast: { success() {}, error() {} } },
    },
  });
  return renderToStaticMarkup(React.createElement(module.Route.options.component));
}
test("dashboard uses actual query values and renders functional existing quick actions", async () => {
  const html = await view("routes/admin.index.tsx", { count: 17 });
  assert.ok((html.match(/>17</g) ?? []).length >= 4);
  for (const path of ["/admin/jobs/new", "/admin/jobs", "/admin/categories", "/admin/subscribers"])
    assert.ok(html.includes(`href="${path}"`));
  assert.doesNotMatch(html, /career-services|AdSense|placeholder statistics/);
});
test("dashboard metric failures show Unavailable rather than zero", async () => {
  const html = await view("routes/admin.index.tsx", { state: "error" });
  assert.equal((html.match(/>Unavailable</g) ?? []).length, 4);
  assert.doesNotMatch(html, />0</);
  assert.match(html, /Recent listings are unavailable/);
});
test("job management has accessible filters, explicit publication states and server pagination", async () => {
  const text = await view("routes/admin.jobs.index.tsx");
  for (const label of [
    "Search job titles or companies",
    "Publication status",
    "Job category",
    "Sort jobs",
    "Featured only",
  ])
    assert.ok(text.includes(label));
  assert.match(text, /Management pagination/);
  assert.match(text, /Published/);
  assert.match(text, /1–20 of 41 results/);
  assert.match(text, /grid-cols-2/);
  assert.match(text, /tabindex="0"/);
});
for (const [name, state, rows, expected] of [
  ["loading", "loading", [], "Loading subscribers…"],
  ["empty", "ready", [], "No subscribers yet"],
  ["error", "error", [], "Subscribers could not be loaded"],
  ["populated", "ready", [subscriber], "fictional@example.invalid"],
]) {
  test(`subscriber directory ${name} state is explicit and safe`, async () => {
    const html = await view("routes/admin.subscribers.tsx", { state, count: rows.length, rows });
    assert.ok(html.includes(expected));
    assert.match(html, /Export filtered CSV/);
    if (state !== "ready" || rows.length === 0) assert.match(html, /disabled=""/);
    assert.doesNotMatch(html, /SENSITIVE_|password|access_token/);
  });
}
test("pagination labels real ranges and disables unavailable previous/next actions", async () => {
  const api = await loadBlog("components/admin/AdminShared.tsx", {
    definitions: {
      "react/jsx-runtime": runtime,
      "lucide-react": icons,
      "@/components/ui/button": { Button },
      "@/lib/admin/queries": { ADMIN_PAGE_SIZE: 20 },
    },
  });
  const html = renderToStaticMarkup(
    React.createElement(api.AdminPagination, { page: 2, count: 41, pending: false, onPage() {} }),
  );
  assert.match(html, /21–40 of 41 results/);
  assert.match(html, /Page 2 of 3/);
  const empty = renderToStaticMarkup(
    React.createElement(api.AdminPagination, { page: 1, count: 0, pending: false, onPage() {} }),
  );
  assert.equal((empty.match(/disabled=""/g) ?? []).length, 2);
});
test("admin document responses keep CSP and upstream indexing restrictions while disabling caching", async () => {
  const ast = ts.createSourceFile("server.ts", source("server.ts"), ts.ScriptTarget.Latest, true);
  const node = ast.statements.find(
    (node) => ts.isFunctionDeclaration(node) && node.name.text === "protectAdminResponse",
  );
  assert.ok(node);
  const context = createContext({ Response, Headers });
  const module = new SourceTextModule(
    ts.transpileModule(node.getText(ast) + "\nexport { protectAdminResponse };", {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
    }).outputText,
    { context },
  );
  await module.link(() => {
    throw Error("Unexpected import");
  });
  await module.evaluate();
  const output = module.namespace.protectAdminResponse(
    new Response("local only", {
      status: 403,
      headers: { "Content-Security-Policy": "connect-src 'none'", "X-Robots-Tag": "nosnippet" },
    }),
  );
  assert.equal(output.status, 403);
  assert.equal(output.headers.get("Cache-Control"), "private, no-store");
  assert.equal(output.headers.get("Content-Security-Policy"), "connect-src 'none'");
  assert.equal(output.headers.get("X-Robots-Tag"), "nosnippet, noindex, nofollow");
});
test("authorization, no SSR, account-scoped cancellation and release boundaries remain explicit", () => {
  const route = source("routes/admin.tsx");
  const shell = source("components/admin/AdminShell.tsx");
  assert.match(route, /ssr: false/);
  assert.match(route, /!user \|\| !isAdmin/);
  assert.match(route, /cancelQueries/);
  assert.match(route, /removeQueries/);
  assert.match(route, /key=\{user\.id\}/);
  for (const label of [
    "Collapse admin sidebar",
    "Expand admin sidebar",
    "Open admin navigation",
    "Administration navigation",
    "Switch admin to dark mode",
  ])
    assert.ok(shell.includes(label));
  assert.match(shell, /<Sheet/);
  assert.match(shell, /<a\s+href="\/"/);
  assert.doesNotMatch(shell, /career-services|supabase|localStorage|sessionStorage/);
  const pages = [
    "routes/admin.index.tsx",
    "routes/admin.jobs.index.tsx",
    "routes/admin.subscribers.tsx",
    "lib/admin/queries.ts",
  ]
    .map(source)
    .join("\n");
  assert.doesNotMatch(
    pages,
    /console\.|localStorage|sessionStorage|indexedDB|dangerouslySetInnerHTML|service_role/,
  );
  assert.match(source("lib/services/release.ts"), /temporarilyDisabled: true/);
});
