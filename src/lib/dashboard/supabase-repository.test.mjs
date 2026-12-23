// Real SDK/query builders, synthetic identities and an in-memory HTTP transport only.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { createContext, SourceTextModule } from "node:vm";
import { webcrypto } from "node:crypto";
import { after, test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import { QueryClient } from "@tanstack/react-query";
import ts from "typescript";
import { loadBlog } from "../blog/test-support.mjs";

const originalFetch = globalThis.fetch;
let unexpectedNetwork = 0;
globalThis.fetch = () => {
  unexpectedNetwork++;
  throw Error("Offline tests forbid network");
};
after(() => {
  globalThis.fetch = originalFetch;
  assert.equal(unexpectedNetwork, 0);
});
const ORIGIN = "https://vaaotbjrtndrtijfsfqs.supabase.co";
const A = "10000000-0000-4000-8000-000000000001";
const B = "10000000-0000-4000-8000-000000000002";
const JOB = "20000000-0000-4000-8000-000000000001";
const APP = "30000000-0000-4000-8000-000000000001";
const NOW = "2026-12-01T09:00:00+00:00";
const env = { DEV: true, MODE: "development", hostname: "127.0.0.1", port: "8080" };
const abort = () => new AbortController().signal;
const values = {
  job_title: "Synthetic role",
  company_name: "Example Invalid",
  status: "applied",
  notes: null,
  application_date: null,
  interview_at: null,
};
const profile = {
  user_id: A,
  display_name: "Example",
  career_level: "fresher",
  preferred_roles: null,
  preferred_locations: null,
  skills: null,
  created_at: NOW,
  updated_at: NOW,
};
const application = {
  ...values,
  id: APP,
  user_id: A,
  job_id: JOB,
  created_at: NOW,
  updated_at: NOW,
};
const listing = {
  id: JOB,
  slug: "synthetic-job",
  company_name: "Example Invalid",
  company_logo: null,
  job_title: "Synthetic role",
  location: null,
  experience: null,
  salary: null,
  created_at: NOW,
  is_featured: false,
};

async function modules() {
  const context = createContext({
    URL,
    Request,
    Response,
    Headers,
    DOMException,
    AbortController,
    structuredClone,
    Date,
    atob,
    crypto: webcrypto,
    queueMicrotask,
    setTimeout,
    clearTimeout,
    console: { debug() {} },
  });
  const cache = new Map();
  async function load(path) {
    path = resolve(path);
    if (cache.has(path)) return cache.get(path);
    const m = new SourceTextModule(
      ts.transpileModule(readFileSync(path, "utf8"), {
        compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
      }).outputText,
      { context },
    );
    cache.set(path, m);
    await m.link((name) => {
      const file = name.startsWith("@/")
        ? resolve("src", name.slice(2) + ".ts")
        : resolve(dirname(path), name + ".ts");
      return load(file);
    });
    return m;
  }
  const m = await load("src/lib/dashboard/supabase-repository.ts");
  await m.evaluate();
  const guard = await load("src/lib/supabase-dev-guard.ts");
  const session = await load("src/lib/dashboard/session.ts");
  await session.evaluate();
  return { ...m.namespace, ...guard.namespace, ...session.namespace };
}
async function fixture(options = {}) {
  const api = await modules();
  const tables = {
    user_profiles: [structuredClone(profile)],
    saved_jobs: [{ user_id: A, job_id: JOB, created_at: NOW }],
    job_applications: [structuredClone(application)],
    dashboard_published_jobs: [structuredClone(listing)],
  };
  const calls = [];
  let current = A;
  let fault = null;
  const transport = async (request) => {
    const url = new URL(request.url);
    assert.equal(url.origin, ORIGIN);
    const table = url.pathname.split("/").at(-1);
    assert.ok(Object.hasOwn(tables, table), "Only dashboard tables/view are allowed");
    const body =
      request.method === "GET" ? null : JSON.parse((await request.clone().text()) || "null");
    const call = {
      table,
      method: request.method,
      params: url.searchParams,
      body,
      authorization: request.headers.get("Authorization"),
      signal: request.signal,
    };
    calls.push(call);
    const special = fault?.(call, tables);
    if (special) return special;
    const matches = (row) =>
      [...url.searchParams].every(([key, value]) => {
        if (value.startsWith("eq.")) return String(row[key]) === value.slice(3);
        if (value === "is.null") return row[key] === null;
        return true;
      });
    let rows = tables[table].filter(matches);
    let total = rows.length;
    let status = 200;
    if (request.method === "POST") {
      const row = { ...body, created_at: NOW, updated_at: NOW };
      if (table === "saved_jobs") delete row.updated_at;
      if (
        table === "saved_jobs" &&
        tables[table].some((r) => r.user_id === row.user_id && r.job_id === row.job_id)
      )
        return new Response(
          JSON.stringify({ code: "23505", message: "SYNTHETIC_PRIVATE_DETAIL" }),
          { status: 409 },
        );
      tables[table].push(row);
      rows = [row];
      status = 201;
    } else if (request.method === "PATCH") {
      rows.forEach((row) => Object.assign(row, body));
    } else if (request.method === "DELETE") {
      tables[table] = tables[table].filter((row) => !matches(row));
    } else {
      const offset = Number(url.searchParams.get("offset") ?? 0);
      const limit = Math.min(
        Number(url.searchParams.get("limit") ?? total),
        options.serverPage ?? 500,
      );
      rows = rows.slice(offset, offset + limit);
    }
    const columns = url.searchParams.get("select");
    if (columns && columns !== "*")
      rows = rows.map((row) =>
        Object.fromEntries(columns.split(",").map((key) => [key, row[key]])),
      );
    const object = request.headers.get("Accept")?.includes("vnd.pgrst.object");
    const response = object ? (rows[0] ?? null) : rows;
    return new Response(JSON.stringify(response), {
      status,
      headers: {
        "Content-Type": "application/json",
        "Content-Range": `0-${Math.max(0, rows.length - 1)}/${total}`,
      },
    });
  };
  const client = createClient(ORIGIN, "sb_publishable_synthetic_test_only", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: api.createDevelopmentSupabaseFetch("browser", transport) },
  });
  client.auth.getSession = async () => ({
    data: {
      session: current
        ? {
            user: { id: current },
            access_token: "synthetic-token-" + current,
            expires_at: Math.floor(Date.now() / 1000) + 3600,
          }
        : null,
    },
    error: null,
  });
  client.auth.getUser = async () => ({
    data: { user: current ? { id: current } : null },
    error: null,
  });
  return {
    ...api,
    client,
    tables,
    calls,
    repo: api.createLiveDashboardRepository(client, env),
    switch: (id) => {
      current = id;
    },
    fault: (fn) => {
      fault = fn;
    },
  };
}

for (const change of [
  { DEV: false },
  { MODE: "production" },
  { hostname: "localhost" },
  { port: "3000" },
])
  test("live adapter rejects unsupported environment " + JSON.stringify(change), async () => {
    const f = await fixture();
    assert.throws(() => f.createLiveDashboardRepository(f.client, { ...env, ...change }));
    assert.equal(f.calls.length, 0);
  });
test("live adapter rejects a non-development Supabase client", async () => {
  const f = await fixture();
  assert.throws(() =>
    f.createLiveDashboardRepository({ supabaseUrl: "https://example.invalid" }, env),
  );
});
test("real SDK reads only owner-scoped private tables and the published projection", async () => {
  const f = await fixture();
  const data = await f.repo.read(A, abort());
  assert.equal(data.profile.user_id, A);
  assert.equal(data.saved.length, 1);
  assert.equal(data.applications.length, 1);
  assert.equal(data.published.length, 1);
  for (const call of f.calls) {
    assert.equal(call.authorization, "Bearer synthetic-token-" + A);
    if (call.table !== "dashboard_published_jobs")
      assert.equal(call.params.get("user_id"), "eq." + A);
  }
});
test("pagination follows exact totals even when hosted page limits are smaller", async () => {
  const f = await fixture({ serverPage: 1 });
  f.tables.job_applications.push({ ...application, id: "30000000-0000-4000-8000-000000000002" });
  const data = await f.repo.read(A, abort());
  assert.equal(data.applications.length, 2);
  assert.equal(f.calls.filter((c) => c.table === "job_applications").length, 2);
});
test("incomplete pagination never becomes an inaccurate successful count", async () => {
  const f = await fixture();
  f.fault((c) =>
    c.table === "job_applications"
      ? new Response("[]", { headers: { "Content-Range": "*/2" } })
      : null,
  );
  await assert.rejects(f.repo.read(A, abort()), /could not be loaded/);
});
test("wrong authenticated identity and signed-out sessions make no Data API requests", async () => {
  const f = await fixture();
  f.switch(B);
  await assert.rejects(f.repo.read(A, abort()));
  f.switch(null);
  await assert.rejects(f.repo.mutate(A, { kind: "delete", id: APP }, abort()));
  assert.equal(f.calls.length, 0);
});
test("aborted requests do not reach the Data API", async () => {
  const f = await fixture(),
    controller = new AbortController();
  controller.abort();
  await assert.rejects(f.repo.read(A, controller.signal));
  assert.equal(f.calls.length, 0);
});
test("returned foreign-owner rows are rejected before display", async () => {
  const f = await fixture();
  f.fault((c) =>
    c.table === "saved_jobs"
      ? new Response(JSON.stringify([{ user_id: B, job_id: JOB, created_at: NOW }]), {
          headers: { "Content-Range": "0-0/1" },
        })
      : null,
  );
  await assert.rejects(f.repo.read(A, abort()));
});
test("unavailable bookmarks never retrieve jobs-table fallback content", async () => {
  const f = await fixture();
  f.tables.dashboard_published_jobs = [];
  const data = await f.repo.read(A, abort());
  assert.equal(data.saved.length, 1);
  assert.equal(data.published.length, 0);
  assert.ok(f.calls.every((c) => c.table !== "jobs"));
});
test("profile creation whitelists fields and does not upsert protected columns", async () => {
  const f = await fixture();
  f.switch(B);
  const store = new f.DashboardSession(f.repo, new QueryClient());
  await store.switchUser(B);
  const values = {
    display_name: "Example B",
    career_level: null,
    preferred_roles: null,
    preferred_locations: null,
    skills: null,
    user_id: A,
    updated_at: NOW,
  };
  assert.equal(await store.mutate({ kind: "profile", values }), true);
  const post = f.calls.find((c) => c.method === "POST");
  assert.equal(post.body.user_id, B);
  assert.equal(post.body.updated_at, undefined);
  assert.equal(store.getSnapshot().data.profile.display_name, "Example B");
  store.dispose();
});
test("profile editing uses owner filter and profile deletion preserves other private records", async () => {
  const f = await fixture(),
    store = new f.DashboardSession(f.repo, new QueryClient());
  await store.switchUser(A);
  assert.equal(
    await store.mutate({ kind: "profile", values: { ...profile, display_name: "Updated" } }),
    true,
  );
  assert.equal(await store.mutate({ kind: "profile-delete" }), true);
  assert.equal(store.getSnapshot().data.profile, null);
  assert.equal(f.tables.job_applications.length, 1);
  assert.equal(f.tables.saved_jobs.length, 1);
  store.dispose();
});
test("external application creation, status/notes edit and exact deletion are confirmed", async () => {
  const f = await fixture(),
    store = new f.DashboardSession(f.repo, new QueryClient());
  f.switch(B);
  await store.switchUser(B);
  assert.equal(await store.mutate({ kind: "add", values, jobId: null }), true);
  const row = store.getSnapshot().data.applications[0];
  assert.equal(row.job_id, null);
  assert.equal(
    await store.mutate({
      kind: "edit",
      id: row.id,
      values: {
        ...values,
        status: "interview_scheduled",
        notes: "Synthetic private note",
        interview_at: "2026-12-09T10:00:00Z",
      },
    }),
    true,
  );
  assert.equal(store.getSnapshot().data.applications[0].interview_at, "2026-12-09T10:00:00.000Z");
  assert.equal(await store.mutate({ kind: "delete", id: row.id }), true);
  assert.equal(store.getSnapshot().data.applications.length, 0);
  assert.equal(f.tables.job_applications.length, 1);
  store.dispose();
});
test("linked application insert verifies published projection and immutable association", async () => {
  const f = await fixture();
  f.switch(B);
  const receipt = await f.repo.mutate(B, { kind: "add", values, jobId: JOB }, abort());
  await f.repo.mutate(
    B,
    { kind: "edit", id: receipt.id, values: { ...values, job_id: null, user_id: A } },
    abort(),
  );
  const patch = f.calls.find((c) => c.method === "PATCH");
  assert.equal(patch.body.job_id, undefined);
  assert.equal(patch.body.user_id, undefined);
  assert.equal(patch.params.get("id"), "eq." + receipt.id);
  assert.equal(patch.params.get("user_id"), "eq." + B);
});
test("unpublished associations and saves fail without a write", async () => {
  const f = await fixture();
  f.tables.dashboard_published_jobs = [];
  await assert.rejects(f.repo.mutate(A, { kind: "add", values, jobId: JOB }, abort()));
  await assert.rejects(f.repo.mutate(A, { kind: "save", jobId: JOB }, abort()));
  assert.ok(f.calls.every((c) => c.method === "GET"));
});
test("save, duplicate rejection and unavailable bookmark removal use exact owner/job IDs", async () => {
  const f = await fixture(),
    store = new f.DashboardSession(f.repo, new QueryClient());
  f.switch(B);
  await store.switchUser(B);
  assert.equal(await store.mutate({ kind: "save", jobId: JOB }), true);
  assert.equal(await store.mutate({ kind: "save", jobId: JOB }), false);
  assert.equal(f.tables.saved_jobs.length, 2);
  await store.reload();
  f.tables.dashboard_published_jobs = [];
  assert.equal(await store.mutate({ kind: "unsave", jobId: JOB }), true);
  assert.equal(f.tables.saved_jobs.length, 1);
  store.dispose();
});

async function interactionPage(f, store, page = "saved") {
  const jsx = (type, props) => ({ type, props: props ?? {} });
  const m = await loadBlog("components/dashboard/DashboardWorkspace.tsx", {
    definitions: {
      react: {
        createContext: () => ({}),
        useContext: () => store,
        useSyncExternalStore: (_subscribe, snapshot) => snapshot(),
        useState: (init) => [typeof init === "function" ? init() : init, () => {}],
        useEffect() {},
        useRef: () => ({ current: null }),
      },
      "react/jsx-runtime": { jsx, jsxs: jsx, Fragment: "fragment" },
      "@tanstack/react-router": {
        Link: "a",
        Outlet: "outlet",
        useRouterState: () => "/dashboard/saved-jobs",
      },
      "@tanstack/react-query": { QueryClient },
      "lucide-react": Object.fromEntries(
        [
          "ArrowUpRight",
          "Bookmark",
          "BriefcaseBusiness",
          "LayoutDashboard",
          "Moon",
          "Sun",
          "UserRound",
          "Wrench",
        ].map((n) => [n, "svg"]),
      ),
      "@/components/ui/button": { Button: "button" },
      "@/components/ui/input": { Input: "input" },
      "@/components/ui/label": { Label: "label" },
      "@/components/ui/textarea": { Textarea: "textarea" },
      "@/lib/dashboard/session": f,
      "@/lib/dashboard/supabase-repository": { createLiveDashboardRepository: () => f.repo },
      "@/integrations/supabase/client": { supabase: f.client },
    },
    globals: { structuredClone, window: { confirm: () => true } },
  });
  const tree = m.DashboardPage({ page });
  function nodes(n) {
    return !n || typeof n !== "object"
      ? []
      : Array.isArray(n)
        ? n.flatMap(nodes)
        : [n, ...nodes(n.props?.children)];
  }
  function text(n) {
    return n == null
      ? ""
      : typeof n !== "object"
        ? String(n)
        : Array.isArray(n)
          ? n.map(text).join("")
          : text(n.props?.children);
  }
  return { nodes: nodes(tree), text: text(tree) };
}

test("actual Remove saved job UI handler performs an owner-scoped DELETE and confirmed readback", async () => {
  const f = await fixture(),
    store = new f.DashboardSession(f.repo, new QueryClient());
  await store.switchUser(A);
  f.tables.saved_jobs.push({ user_id: B, job_id: JOB, created_at: NOW });
  const page = await interactionPage(f, store);
  const button = page.nodes.find(
    (n) => n.type === "button" && n.props.children === "Remove saved job",
  );
  assert.ok(button);
  assert.equal(button.props.disabled, false);
  const settled = new Promise((resolve) => {
    const stop = store.subscribe(() => {
      if (!store.getSnapshot().busy) {
        stop();
        resolve();
      }
    });
  });
  button.props.onClick();
  await settled;
  assert.equal(store.getSnapshot().phase, "ready");
  assert.equal(store.getSnapshot().data.saved.length, 0);
  assert.match(store.getSnapshot().message, /saved and verified/);
  const deletion = f.calls.find((c) => c.method === "DELETE" && c.table === "saved_jobs");
  assert.ok(deletion);
  assert.equal(deletion.params.get("user_id"), "eq." + A);
  assert.equal(deletion.params.get("job_id"), "eq." + JOB);
  assert.ok(
    f.calls
      .slice(f.calls.indexOf(deletion) + 1)
      .some((c) => c.method === "GET" && c.table === "saved_jobs"),
  );
  assert.deepEqual(f.tables.saved_jobs, [{ user_id: B, job_id: JOB, created_at: NOW }]);
  assert.equal(
    (await interactionPage(f, store)).nodes.some(
      (n) => n.type === "button" && n.props.children === "Remove saved job",
    ),
    false,
  );
  store.dispose();
});

test("bookmark UI does not report success or an empty shortlist when deletion cannot be confirmed", async () => {
  const f = await fixture(),
    store = new f.DashboardSession(f.repo, new QueryClient());
  await store.switchUser(A);
  f.fault((c) =>
    c.method === "DELETE"
      ? new Response("[]", { status: 200, headers: { "Content-Type": "application/json" } })
      : null,
  );
  const page = await interactionPage(f, store);
  const button = page.nodes.find(
    (n) => n.type === "button" && n.props.children === "Remove saved job",
  );
  const settled = new Promise((resolve) => {
    const stop = store.subscribe(() => {
      if (!store.getSnapshot().busy) {
        stop();
        resolve();
      }
    });
  });
  button.props.onClick();
  await settled;
  assert.equal(store.getSnapshot().phase, "error");
  assert.equal(store.getSnapshot().data, null);
  assert.match(store.getSnapshot().message, /could not be confirmed/);
  assert.equal(f.tables.saved_jobs.length, 1);
  await store.reload();
  assert.equal(store.getSnapshot().data.saved.length, 1);
  store.dispose();
});
for (const mode of ["zero", "mismatch", "api-error", "transport-error"])
  test(
    "mutation " + mode + " disarms without false success or sensitive error details",
    async () => {
      const f = await fixture(),
        store = new f.DashboardSession(f.repo, new QueryClient());
      await store.switchUser(A);
      f.fault((c) => {
        if (c.method !== "DELETE") return null;
        if (mode === "transport-error") throw Error("SYNTHETIC_PRIVATE_DETAIL");
        if (mode === "api-error")
          return new Response(
            JSON.stringify({ code: "42501", message: "SYNTHETIC_PRIVATE_DETAIL" }),
            { status: 403 },
          );
        return new Response(JSON.stringify(mode === "zero" ? [] : [{ id: JOB, user_id: A }]));
      });
      assert.equal(await store.mutate({ kind: "delete", id: APP }), false);
      assert.equal(store.getSnapshot().data, null);
      assert.equal(store.getSnapshot().phase, "error");
      assert.doesNotMatch(store.getSnapshot().message, /SYNTHETIC_PRIVATE_DETAIL/);
      assert.equal(await store.mutate({ kind: "delete", id: APP }), false);
      store.dispose();
    },
  );
test("account change during a read cannot populate the previous user's dashboard", async () => {
  const f = await fixture();
  f.fault((c) => {
    if (c.table === "user_profiles") f.switch(B);
    return null;
  });
  await assert.rejects(f.repo.read(A, abort()));
  assert.ok(f.calls.every((c) => c.authorization === "Bearer synthetic-token-" + A));
});
test("failed verification clears private cache before showing a sanitized session error", async () => {
  const f = await fixture(),
    cache = new QueryClient(),
    store = new f.DashboardSession(f.repo, cache);
  await store.switchUser(A);
  store.authenticationFailed();
  assert.equal(store.getSnapshot().data, null);
  assert.equal(store.getSnapshot().userId, null);
  assert.equal(cache.getQueryCache().findAll({ queryKey: ["dashboard"] }).length, 0);
  store.dispose();
});

test("local logout clears data before awaiting the SDK and rejects late authentication verification", async () => {
  const f = await fixture(),
    cache = new QueryClient(),
    store = new f.DashboardSession(f.repo, cache);
  await store.switchUser(A);
  let finish;
  const pending = new Promise((resolve) => {
    finish = resolve;
  });
  const stop = f.observeDashboardAuth(
    {
      getUser: () => pending,
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    },
    (id) => {
      void store.switchUser(id);
    },
  );
  let options;
  await f.logoutDashboard(
    store,
    {
      signOut: async (value) => {
        options = value;
        assert.equal(store.getSnapshot().data, null);
        assert.equal(cache.getQueryCache().findAll({ queryKey: ["dashboard"] }).length, 0);
        return { error: null };
      },
    },
    stop,
  );
  finish({ data: { user: { id: A } }, error: null });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(options.scope, "local");
  assert.equal(store.getSnapshot().phase, "signed-out");
  assert.equal(store.getSnapshot().data, null);
  store.dispose();
});
test("logout failures are sanitized with private state still cleared", async () => {
  const f = await fixture(),
    store = new f.DashboardSession(f.repo, new QueryClient());
  await store.switchUser(A);
  await f.logoutDashboard(
    store,
    {
      signOut: async () => {
        throw Error("SYNTHETIC_PRIVATE_DETAIL");
      },
    },
    () => {},
  );
  assert.equal(store.getSnapshot().data, null);
  assert.equal(store.getSnapshot().phase, "error");
  assert.doesNotMatch(store.getSnapshot().message, /SYNTHETIC_PRIVATE_DETAIL/);
  store.dispose();
});
test("authentication exceptions never reach user-facing repository errors", async () => {
  const f = await fixture();
  f.client.auth.getUser = async () => {
    throw Error("SYNTHETIC_PRIVATE_DETAIL");
  };
  await assert.rejects(
    f.repo.read(A, abort()),
    (error) => !error.message.includes("SYNTHETIC_PRIVATE_DETAIL"),
  );
  assert.equal(f.calls.length, 0);
});
test("oversized or duplicate paginated snapshots fail rather than returning misleading statistics", async () => {
  for (const mode of ["limit", "duplicate"]) {
    const f = await fixture({ serverPage: 1 });
    f.fault((c) =>
      c.table === "job_applications"
        ? new Response(JSON.stringify([application]), {
            headers: { "Content-Range": mode === "limit" ? "0-0/10001" : "0-0/2" },
          })
        : null,
    );
    await assert.rejects(f.repo.read(A, abort()));
  }
});
test("caller edits during authentication cannot change a captured mutation payload", async () => {
  const f = await fixture();
  let finish;
  const pending = new Promise((resolve) => {
    finish = resolve;
  });
  f.client.auth.getUser = () => pending;
  const input = { ...values };
  const result = f.repo.mutate(A, { kind: "edit", id: APP, values: input }, abort());
  input.notes = "Changed after submission";
  finish({ data: { user: { id: A } }, error: null });
  await result;
  assert.equal(f.calls.find((c) => c.method === "PATCH").body.notes, null);
});

for (const expired of [false, true])
  test(
    "Auth restoration treats " +
      (expired ? "expired" : "absent") +
      " sessions as signed out without a user request",
    async () => {
      const f = await fixture();
      let userRequests = 0,
        errors = 0;
      const changes = [];
      const stop = f.observeDashboardAuth(
        {
          getSession: async () => ({
            data: { session: expired ? { user: { id: A }, expires_at: 1 } : null },
            error: null,
          }),
          getUser: async () => {
            userRequests++;
            throw Error("Must not run");
          },
          onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
        },
        (id) => changes.push(id),
        () => {
          errors++;
        },
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
      assert.equal(userRequests, 0);
      assert.equal(errors, 0);
      assert.ok(changes.every((id) => id === null));
      stop();
    },
  );
