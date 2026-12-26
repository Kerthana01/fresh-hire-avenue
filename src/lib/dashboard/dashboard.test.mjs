// Offline behavior and rendering only. No hosted authorization claims.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";
import { after, test } from "node:test";
import ts from "typescript";
import React from "react";
import * as jsx from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, dehydrate, defaultShouldDehydrateQuery } from "@tanstack/react-query";
import * as icons from "lucide-react";
import { loadBlog, development, production } from "../blog/test-support.mjs";

const originalFetch = globalThis.fetch;
let requests = 0;
globalThis.fetch = () => {
  requests++;
  throw Error("Dashboard tests forbid network");
};
after(() => {
  globalThis.fetch = originalFetch;
  assert.equal(requests, 0);
});
const read = (path) => readFileSync(resolve(path), "utf8");
const plain = (v) => JSON.parse(JSON.stringify(v));
const root = resolve("src/lib/dashboard");
async function fixture() {
  const context = createContext({
    AbortController,
    structuredClone,
    queueMicrotask,
    Date,
    setTimeout,
    clearTimeout,
  });
  const modules = new Map();
  async function load(path) {
    path = resolve(path);
    if (modules.has(path)) return modules.get(path);
    const m = new SourceTextModule(
      ts.transpileModule(read(path), {
        compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
      }).outputText,
      { context },
    );
    modules.set(path, m);
    await m.link((name) => {
      assert.ok(name.startsWith("."));
      return load(resolve(dirname(path), name + ".ts"));
    });
    return m;
  }
  const model = await load(resolve(root, "model.ts"));
  await model.evaluate();
  const repository = await load(resolve(root, "repository.ts"));
  await repository.evaluate();
  const session = await load(resolve(root, "session.ts"));
  await session.evaluate();
  const repo = repository.namespace.createPreviewRepository();
  const cache = new QueryClient();
  const store = new session.namespace.DashboardSession(repo, cache);
  return {
    model: model.namespace,
    ...repository.namespace,
    ...session.namespace,
    repo,
    cache,
    store,
  };
}
const signal = () => new AbortController().signal;
const tick = () => new Promise((r) => setTimeout(r, 0));
const deferred = () => {
  let done;
  const promise = new Promise((r) => {
    done = r;
  });
  return { promise, done };
};

test("public activation remains disabled and development access is narrowly scoped", async () => {
  const f = await fixture();
  assert.equal(f.model.DASHBOARD_LIVE_ACCESS, false);
  assert.equal(
    f.model.developmentDashboardAllowed({
      DEV: false,
      MODE: "production",
      hostname: "127.0.0.1",
      port: "8080",
    }),
    false,
  );
});
for (const value of [
  "https://example.invalid",
  "//evil.invalid",
  "/dashboard/../admin",
  "/dashboard?notes=private",
  "/dashboard#private",
  "/%64ashboard",
  "/dashboard/unknown",
  null,
])
  test("login return rejects " + String(value), async () => {
    const f = await fixture();
    assert.equal(f.model.safeDashboardReturn(value), null);
  });
test("all five exact login return paths remain internal", async () => {
  const f = await fixture();
  for (const p of f.model.DASHBOARD_PATHS) assert.equal(f.model.safeDashboardReturn(p), p);
});
for (const status of [
  "saved",
  "applied",
  "shortlisted",
  "interview_scheduled",
  "offer_received",
  "accepted",
  "rejected",
  "withdrawn",
])
  test("valid application status: " + status, async () => {
    const f = await fixture();
    assert.equal(
      f.model.validateApplication({
        ...f.model.EMPTY_APPLICATION,
        job_title: "Fictional role",
        company_name: "Example",
        status,
      }).status,
      status,
    );
  });
for (const edits of [
  { job_title: " " },
  { company_name: "" },
  { status: "invented" },
  { notes: "x".repeat(4001) },
  { job_title: "x".repeat(201) },
  { application_date: "2026-02-30" },
  { application_date: "infinity" },
  { interview_at: "infinity" },
])
  test(
    "invalid application input rejected: " +
      Object.keys(edits)[0] +
      ":" +
      String(Object.values(edits)[0]).slice(0, 18),
    async () => {
      const f = await fixture();
      assert.throws(() =>
        f.model.validateApplication({
          ...f.model.EMPTY_APPLICATION,
          job_title: "Fictional role",
          company_name: "Example",
          ...edits,
        }),
      );
    },
  );
for (const [field, length] of [
  ["display_name", 120],
  ["preferred_roles", 500],
  ["preferred_locations", 500],
  ["skills", 1000],
])
  test("profile bounds: " + field, async () => {
    const f = await fixture();
    assert.equal(
      f.model.validateProfile({ ...f.model.EMPTY_PROFILE, [field]: "x".repeat(length) })[field]
        .length,
      length,
    );
    assert.throws(() =>
      f.model.validateProfile({ ...f.model.EMPTY_PROFILE, [field]: "x".repeat(length + 1) }),
    );
  });
test("profile career level and protected fields are constrained", async () => {
  const f = await fixture();
  assert.throws(() =>
    f.model.validateProfile({ ...f.model.EMPTY_PROFILE, career_level: "unknown" }),
  );
  assert.deepEqual(
    Object.keys(
      f.model.validateProfile({
        ...f.model.EMPTY_PROFILE,
        user_id: "forged",
        updated_at: "forged",
      }),
    ).sort(),
    ["career_level", "display_name", "preferred_locations", "preferred_roles", "skills"],
  );
});
test("statistics count current states exactly and do not treat accepted offers as pending offers", async () => {
  const f = await fixture(),
    d = await f.repo.read(f.PREVIEW_A, signal());
  d.applications = ["interview_scheduled", "offer_received", "accepted", "rejected"].map(
    (status, i) => ({ ...d.applications[0], id: String(i), status }),
  );
  assert.deepEqual(plain(f.model.dashboardStats(d)), {
    saved: 2,
    applications: 4,
    interviews: 1,
    offers: 1,
  });
});
test("search and status combine and stable recent ordering is deterministic", async () => {
  const f = await fixture(),
    d = await f.repo.read(f.PREVIEW_A, signal());
  const a = d.applications[0];
  const rows = [
    { ...a, id: "b" },
    { ...a, id: "a" },
    { ...a, id: "c", status: "rejected" },
  ];
  assert.deepEqual(
    plain(f.model.filterApplications(rows, "graduate", "applied")).map((a) => a.id),
    ["a", "b"],
  );
  assert.equal(f.model.filterApplications(rows, "unmatched", "").length, 0);
});
test("preview records are isolated, cloned and second actor genuinely starts empty", async () => {
  const f = await fixture(),
    a = await f.repo.read(f.PREVIEW_A, signal()),
    b = await f.repo.read(f.PREVIEW_B, signal());
  a.applications[0].notes = "changed outside repository";
  assert.notEqual(
    (await f.repo.read(f.PREVIEW_A, signal())).applications[0].notes,
    a.applications[0].notes,
  );
  assert.equal(b.applications.length, 0);
  assert.equal(b.saved.length, 0);
  assert.equal(b.profile, null);
  await assert.rejects(f.repo.read("unknown", signal()));
});
test("published-only source handles unavailable bookmarks without a hidden-job fallback", async () => {
  const f = await fixture(),
    d = await f.repo.read(f.PREVIEW_A, signal());
  assert.equal(d.saved.filter((s) => !d.published.some((j) => j.id === s.job_id)).length, 1);
  await assert.rejects(f.repo.mutate(f.PREVIEW_A, { kind: "save", jobId: "draft" }, signal()));
  await assert.rejects(
    f.repo.mutate(
      f.PREVIEW_A,
      {
        kind: "add",
        jobId: "draft",
        values: { ...f.model.EMPTY_APPLICATION, job_title: "Fictional", company_name: "Example" },
      },
      signal(),
    ),
  );
  assert.equal(
    (await f.repo.mutate(f.PREVIEW_A, { kind: "unsave", jobId: "unavailable-preview" }, signal()))
      .affected,
    1,
  );
});
test("duplicate saves and mismatched private application IDs cannot mutate the preview", async () => {
  const f = await fixture(),
    d = await f.repo.read(f.PREVIEW_A, signal());
  await assert.rejects(
    f.repo.mutate(f.PREVIEW_A, { kind: "save", jobId: d.published[0].id }, signal()),
  );
  await assert.rejects(
    f.repo.mutate(f.PREVIEW_B, { kind: "delete", id: d.applications[0].id }, signal()),
  );
  assert.equal((await f.repo.read(f.PREVIEW_A, signal())).applications.length, 1);
});
test("external applications support create/edit/delete without reassignment", async () => {
  const f = await fixture(),
    values = {
      ...f.model.EMPTY_APPLICATION,
      job_title: "Fictional external",
      company_name: "Example",
    };
  const receipt = await f.repo.mutate(f.PREVIEW_B, { kind: "add", jobId: null, values }, signal());
  await f.repo.mutate(
    f.PREVIEW_B,
    {
      kind: "edit",
      id: receipt.id,
      values: { ...values, status: "applied", job_id: "forged", user_id: "forged" },
    },
    signal(),
  );
  const row = (await f.repo.read(f.PREVIEW_B, signal())).applications[0];
  assert.equal(row.job_id, null);
  assert.equal(row.user_id, f.PREVIEW_B);
  assert.equal(row.status, "applied");
  await f.repo.mutate(f.PREVIEW_B, { kind: "delete", id: receipt.id }, signal());
  assert.equal((await f.repo.read(f.PREVIEW_B, signal())).applications.length, 0);
});
test("successful controller mutation requires exact receipt and fresh readback", async () => {
  const f = await fixture();
  await f.store.switchUser(f.PREVIEW_B);
  assert.equal(
    await f.store.mutate({
      kind: "profile",
      values: { ...f.model.EMPTY_PROFILE, display_name: "Example" },
    }),
    true,
  );
  assert.equal(f.store.getSnapshot().data.profile.display_name, "Example");
  f.store.dispose();
});
for (const receipt of [
  { id: "", affected: 0 },
  { id: "wrong", affected: 1 },
  { id: "wrong", affected: 2 },
])
  test("unconfirmed mutation disarms controller: " + JSON.stringify(receipt), async () => {
    const f = await fixture(),
      store = new f.DashboardSession({ ...f.repo, mutate: async () => receipt }, f.cache);
    await store.switchUser(f.PREVIEW_A);
    assert.equal(await store.mutate({ kind: "profile", values: f.model.EMPTY_PROFILE }), false);
    assert.equal(store.getSnapshot().phase, "error");
    assert.equal(store.getSnapshot().data, null);
    assert.equal(await store.mutate({ kind: "profile", values: f.model.EMPTY_PROFILE }), false);
    store.dispose();
  });
test("acknowledgement with mismatched readback values never reports success", async () => {
  const f = await fixture(),
    store = new f.DashboardSession(
      { ...f.repo, mutate: async () => ({ id: f.PREVIEW_A, affected: 1 }) },
      f.cache,
    );
  await store.switchUser(f.PREVIEW_A);
  assert.equal(
    await store.mutate({
      kind: "profile",
      values: { ...f.model.EMPTY_PROFILE, display_name: "Different" },
    }),
    false,
  );
  store.dispose();
});
test("duplicate submissions are serialized and sign-out aborts a pending mutation", async () => {
  const f = await fixture(),
    gate = deferred();
  let calls = 0,
    aborted = false;
  const store = new f.DashboardSession(
    {
      ...f.repo,
      mutate: async (_u, _c, s) => {
        calls++;
        s.addEventListener("abort", () => {
          aborted = true;
        });
        await gate.promise;
        return { id: f.PREVIEW_A, affected: 1 };
      },
    },
    f.cache,
  );
  await store.switchUser(f.PREVIEW_A);
  const p = store.mutate({ kind: "profile", values: f.model.EMPTY_PROFILE });
  assert.equal(await store.mutate({ kind: "profile", values: f.model.EMPTY_PROFILE }), false);
  store.signOut();
  gate.done();
  assert.equal(await p, false);
  assert.equal(calls, 1);
  assert.equal(aborted, true);
  assert.equal(store.getSnapshot().data, null);
  store.dispose();
});
test("account switching cancels reads, removes private cache and rejects late actor-A results", async () => {
  const f = await fixture(),
    gate = deferred();
  let aborted = false;
  const store = new f.DashboardSession(
    {
      ...f.repo,
      read: async (u, s) => {
        if (u === f.PREVIEW_A) {
          s.addEventListener("abort", () => {
            aborted = true;
          });
          await gate.promise;
        }
        return f.repo.read(u, s);
      },
    },
    f.cache,
  );
  const a = store.switchUser(f.PREVIEW_A);
  await tick();
  await store.switchUser(f.PREVIEW_B);
  gate.done();
  await a;
  assert.equal(aborted, true);
  assert.equal(store.getSnapshot().userId, f.PREVIEW_B);
  assert.equal(store.getSnapshot().data.applications.length, 0);
  assert.ok(
    f.cache
      .getQueryCache()
      .getAll()
      .every((q) => q.queryKey[1] === f.PREVIEW_B),
  );
  store.signOut();
  assert.equal(f.cache.getQueryCache().getAll().length, 0);
  store.dispose();
});
test("query failure is an error with no data rather than fabricated zero statistics", async () => {
  const f = await fixture(),
    store = new f.DashboardSession(
      {
        ...f.repo,
        read: async () => {
          throw Error("PRIVATE_DETAIL");
        },
      },
      f.cache,
    );
  await store.switchUser(f.PREVIEW_A);
  assert.equal(store.getSnapshot().phase, "error");
  assert.equal(store.getSnapshot().data, null);
  assert.doesNotMatch(store.getSnapshot().message, /PRIVATE_DETAIL/);
  store.dispose();
});
test("Auth adapter rejects stale verified identity after sign-out and expired events", async () => {
  const f = await fixture(),
    gate = deferred(),
    changes = [];
  let listener,
    unsubscribed = false;
  const close = f.observeDashboardAuth(
    {
      getUser: () => gate.promise,
      onAuthStateChange: (fn) => {
        listener = fn;
        return {
          data: {
            subscription: {
              unsubscribe() {
                unsubscribed = true;
              },
            },
          },
        };
      },
    },
    (id) => changes.push(id),
  );
  listener("SIGNED_OUT", null);
  gate.done({ data: { user: { id: "old" } }, error: null });
  await tick();
  assert.ok(changes.every((v) => v === null));
  listener("TOKEN_REFRESHED", { user: { id: "expired" }, expires_at: 1 });
  await tick();
  assert.ok(changes.every((v) => v === null));
  close();
  assert.equal(unsubscribed, true);
});
test("Auth adapter verifies a session identity and closes immediately on user switching", async () => {
  const f = await fixture(),
    changes = [];
  let listener,
    id = "A";
  const close = f.observeDashboardAuth(
    {
      getUser: async () => ({ data: { user: { id } }, error: null }),
      onAuthStateChange: (fn) => {
        listener = fn;
        return { data: { subscription: { unsubscribe() {} } } };
      },
    },
    (v) => changes.push(v),
  );
  await tick();
  assert.equal(changes.at(-1), "A");
  id = "B";
  listener("SIGNED_IN", { user: { id: "B" } });
  assert.equal(changes.at(-1), null);
  await tick();
  assert.equal(changes.at(-1), "B");
  close();
  assert.equal(changes.at(-1), null);
});

async function ui(f) {
  const context = createContext({
    document: { documentElement: { classList: { toggle() {} } } },
    window: { location: { hostname: "127.0.0.1", port: "8080" } },
  });
  const box = ({ children, ...props }) => React.createElement("div", props, children);
  const defs = {
    react: {
      ...React,
      useState: (init) =>
        React.useState(() => {
          const v = typeof init === "function" ? init() : init;
          return v?.getSnapshot ? f.store : v;
        }),
    },
    "react/jsx-runtime": jsx,
    "@tanstack/react-router": {
      Link: ({ to, children }) => React.createElement("a", { href: to }, children),
      Outlet: () => null,
      useRouterState: () => "/dashboard",
    },
    "@tanstack/react-query": { QueryClient },
    "lucide-react": Object.fromEntries(
      [
        "ArrowUpRight",
        "Bookmark",
        "BriefcaseBusiness",
        "LayoutDashboard",
        "Leaf",
        "Moon",
        "Sun",
        "UserRound",
        "Wrench",
      ].map((n) => [n, () => null]),
    ),
    "@/components/ui/button": {
      Button: ({ children, ...props }) => React.createElement("button", props, children),
    },
    "@/components/ui/input": { Input: (props) => React.createElement("input", props) },
    "@/components/ui/label": { Label: (props) => React.createElement("label", props) },
    "@/components/ui/textarea": { Textarea: (props) => React.createElement("textarea", props) },
    "@/lib/dashboard/session": {
      DashboardSession: f.DashboardSession,
      observeDashboardAuth: f.observeDashboardAuth,
      logoutDashboard: f.logoutDashboard,
    },
    "@/lib/dashboard/supabase-repository": { createLiveDashboardRepository: () => f.repo },
    "@/integrations/supabase/client": { supabase: {} },
    "@/lib/dashboard/model": f.model,
  };
  const m = new SourceTextModule(
    ts.transpileModule(
      read("src/components/dashboard/DashboardWorkspace.tsx") + "\nexport { Context };",
      {
        compilerOptions: {
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2022,
          jsx: ts.JsxEmit.ReactJSX,
        },
      },
    ).outputText,
    {
      context,
      initializeImportMeta: (meta) => {
        meta.env = { DEV: true, MODE: "development" };
      },
    },
  );
  await m.link(async (name) => {
    assert.ok(defs[name], name);
    const values = defs[name];
    const s = new SyntheticModule(
      Object.keys(values),
      function () {
        for (const [k, v] of Object.entries(values)) this.setExport(k, v);
      },
      { context },
    );
    await s.link(() => assert.fail());
    await s.evaluate();
    return s;
  });
  await m.evaluate();
  return {
    page: (name) =>
      renderToStaticMarkup(
        React.createElement(
          m.namespace.Context.Provider,
          { value: f.store },
          React.createElement(m.namespace.DashboardPage, { page: name }),
        ),
      ),
    workspace: () => renderToStaticMarkup(React.createElement(m.namespace.DashboardWorkspace)),
  };
}
for (const page of ["overview", "saved", "applications", "profile", "tools"])
  test("renders accessible fictional " + page + " preview without network", async () => {
    const f = await fixture();
    await f.store.switchUser(f.PREVIEW_A);
    const v = await ui(f),
      html = v.page(page);
    assert.match(html, /<h1/);
    assert.doesNotMatch(html, /<script|<iframe|https:\/\/[^e]/);
    f.store.dispose();
  });
test("empty tracker is honest, tools links are native and salary remains unavailable", async () => {
  const f = await fixture();
  await f.store.switchUser(f.PREVIEW_B);
  const v = await ui(f);
  assert.match(v.page("applications"), /Your tracker is ready/);
  const html = v.page("tools");
  assert.match(html, /href="\/tools\/ats-resume-checker"/);
  assert.match(html, /href="\/tools\/cover-letter-generator"/);
  assert.doesNotMatch(html, /href="\/tools\/in-hand-salary-calculator"/);
  f.store.dispose();
});
test("private shell restores authentication and provides a fresh-document sign-in destination", async () => {
  const f = await fixture(),
    v = await ui(f);
  assert.match(v.workspace(), /DEVELOPMENT · career-alerts-dev/);
  assert.match(v.workspace(), /Restoring your dashboard/);
  assert.match(v.workspace(), /src="\/brand\/career-alerts-light.png"/);
  assert.match(v.workspace(), /src="\/brand\/career-alerts-dark.png"/);
  f.store.signOut();
  assert.match(v.workspace(), /href="\/auth\?returnTo=%2Fdashboard"/);
  assert.doesNotMatch(v.workspace(), /Open fictional preview|Example workspace|Simulate sign-out/);
  f.store.dispose();
});
test("prepared public Save Job control remains disabled and is not mounted in job route", () => {
  assert.match(read("src/components/dashboard/SaveJobButton.tsx"), /disabled/);
  assert.doesNotMatch(read("src/routes/jobs.$slug.tsx"), /SaveJobButton/);
});
test("all dashboard routes remain client-only and absent from the public sitemap", () => {
  for (const file of [
    "dashboard.tsx",
    "dashboard.index.tsx",
    "dashboard.saved-jobs.tsx",
    "dashboard.applications.tsx",
    "dashboard.profile.tsx",
    "dashboard.tools.tsx",
  ])
    assert.match(read("src/routes/" + file), /ssr: false/);
  assert.doesNotMatch(read("src/routes/sitemap[.]xml.ts"), /\/dashboard/);
  assert.match(read("src/routes/dashboard.tsx"), /noindex, nofollow/);
});

test("navigation is development-only while the production access gate remains closed", async () => {
  const f = await fixture();
  assert.equal(f.model.DASHBOARD_LIVE_ACCESS, false);
  assert.equal(
    f.model.developmentDashboardNavigationAllowed({ DEV: true, PROD: false, MODE: "development" }),
    true,
  );
  for (const mode of [
    {},
    { DEV: false, PROD: true, MODE: "production" },
    { DEV: true, PROD: true, MODE: "development" },
    { DEV: true, PROD: false, MODE: "production" },
  ])
    assert.equal(f.model.developmentDashboardNavigationAllowed(mode), false);
});

async function entryMarkup(file, env, signedIn = false) {
  const m = await loadBlog(file, {
    env,
    append: file === "routes/index.tsx" ? "\nexport { HeroSection };" : "",
    definitions: {
      react: React,
      "react/jsx-runtime": jsx,
      "lucide-react": icons,
      "@tanstack/react-router": {
        Link: ({ to, hash, children, ...props }) =>
          React.createElement("a", { ...props, href: to + (hash ? "#" + hash : "") }, children),
        useNavigate: () => () => {},
        useRouterState: ({ select }) => select({ location: { pathname: "/" } }),
        createFileRoute: () => (options) => options,
      },
      "@tanstack/react-query": {
        useQuery: () => ({ data: [] }),
        useSuspenseQuery: () => ({ data: [] }),
      },
      "@/lib/theme": { useTheme: () => ({ theme: "light", toggle() {} }) },
      "@/lib/auth": {
        useAuth: () => ({
          user: signedIn ? { id: "PRIVATE_OWNER_MARKER", email: "PRIVATE_EMAIL_MARKER" } : null,
          isAdmin: false,
        }),
      },
      "@/integrations/supabase/client": { supabase: {} },
      "@/lib/supabase-dev-guard": { getSupabaseRuntimeMode: () => ({ development: env.DEV }) },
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
        ["Sheet", "SheetContent", "SheetTitle", "SheetTrigger"].map((n) => [
          n,
          ({ children }) => children,
        ]),
      ),
      "@/components/JobCard": { JobCard: () => null },
      "@/components/CompanyLogo": { CompanyLogo: () => null },
      "@/components/advertising/AdSlot": { AdSlot: () => null },
      "@/components/blog/HomepageBlogSection": { HomepageBlogSection: () => null },
      "@/components/services/ProfessionalServicesSection": {
        ProfessionalServicesSection: () => null,
      },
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
    },
  });
  return renderToStaticMarkup(
    React.createElement(
      file === "routes/index.tsx" ? m.HeroSection : file.includes("Header") ? m.Header : m.Footer,
    ),
  );
}

test("homepage and footer offer fresh-document dashboard entry in development only", async () => {
  for (const mode of [development, production, { DEV: true, PROD: true, MODE: "development" }]) {
    const home = await entryMarkup("routes/index.tsx", mode),
      footer = await entryMarkup("components/Footer.tsx", mode);
    const enabled = mode.DEV === true && mode.PROD === false;
    for (const html of [home, footer]) assert.equal(html.includes('href="/dashboard"'), enabled);
    if (enabled) {
      assert.match(home, /Available Now/);
      assert.match(home, /My Dashboard/);
      assert.match(home, /Sign-in required/);
    } else assert.doesNotMatch(home, /Available Now|My Dashboard/);
    for (const link of [
      ...home.matchAll(/<a[^>]*href="\/dashboard"[^>]*>/g),
      ...footer.matchAll(/<a[^>]*href="\/dashboard"[^>]*>/g),
    ])
      assert.doesNotMatch(link[0], /preload|prefetch|onClick|data-router/);
  }
});

test("signed-in desktop/mobile account menus expose private routes only in development without account details", async () => {
  const html = await entryMarkup("components/Header.tsx", development, true);
  for (const path of [
    "/dashboard",
    "/dashboard/profile",
    "/dashboard/saved-jobs",
    "/dashboard/applications",
  ])
    assert.equal((html.match(new RegExp(`href="${path}"`, "g")) ?? []).length, 2);
  assert.match(html, /aria-label="My account"/);
  assert.doesNotMatch(html, /PRIVATE_OWNER_MARKER|PRIVATE_EMAIL_MARKER/);
  for (const [mode, signedIn] of [
    [development, false],
    [production, true],
  ])
    assert.doesNotMatch(
      await entryMarkup("components/Header.tsx", mode, signedIn),
      /href="\/dashboard/,
    );
});

test("restoring authenticated identity locks and clears private state without a premature signed-out signal", async () => {
  const f = await fixture();
  await f.store.switchUser(f.PREVIEW_A);
  const verification = deferred();
  const phases = [];
  const unsubscribe = f.store.subscribe(() => phases.push(f.store.getSnapshot().phase));
  const stop = f.observeDashboardAuth(
    {
      getSession: async () => ({
        data: {
          session: { user: { id: f.PREVIEW_A }, expires_at: Math.floor(Date.now() / 1000) + 3600 },
        },
        error: null,
      }),
      getUser: () => verification.promise,
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    },
    (id) => {
      void f.store.switchUser(id);
    },
    f.store.authenticationFailed,
    f.store.authenticationStarted,
  );
  await tick();
  assert.equal(f.store.getSnapshot().phase, "locked");
  assert.equal(f.store.getSnapshot().data, null);
  assert.equal(phases.includes("signed-out"), false);
  verification.done({ data: { user: { id: f.PREVIEW_A } }, error: null });
  await tick();
  await tick();
  assert.equal(f.store.getSnapshot().phase, "ready");
  assert.equal(f.store.getSnapshot().userId, f.PREVIEW_A);
  assert.equal(phases.includes("signed-out"), false);
  unsubscribe();
  stop();
  f.store.dispose();
});

test("confirmed anonymous sessions become signed-out and authentication errors remain locked out", async () => {
  for (const failure of [false, true]) {
    const f = await fixture();
    let authReads = 0;
    const stop = f.observeDashboardAuth(
      {
        getSession: async () => ({
          data: { session: null },
          error: failure ? Error("Synthetic private detail") : null,
        }),
        getUser: async () => {
          authReads++;
          throw Error("No user verification without a cached session");
        },
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      },
      (id) => {
        void f.store.switchUser(id);
      },
      f.store.authenticationFailed,
      f.store.authenticationStarted,
    );
    await tick();
    assert.equal(f.store.getSnapshot().phase, failure ? "error" : "signed-out");
    assert.equal(f.store.getSnapshot().data, null);
    assert.equal(authReads, 0);
    stop();
    f.store.dispose();
  }
});
test("private dashboard queries are excluded from SSR dehydration", () => {
  const source = read("src/router.tsx"),
    expression = source.match(/shouldDehydrateQuery:\s*([\s\S]*?),\n\s*\}/)[1];
  const evaluate = ts.transpileModule("export const check = " + expression, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  const m = { exports: {} };
  new Function("exports", "defaultShouldDehydrateQuery", evaluate)(
    m.exports,
    defaultShouldDehydrateQuery,
  );
  const cache = new QueryClient({
    defaultOptions: { dehydrate: { shouldDehydrateQuery: m.exports.check } },
  });
  cache.setQueryData(["public"], 1);
  cache.setQueryData(["dashboard", "A", 1], { private: "value" });
  assert.equal(dehydrate(cache).queries.length, 1);
  cache.clear();
});
