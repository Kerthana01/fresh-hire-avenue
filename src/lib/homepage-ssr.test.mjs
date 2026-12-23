// Real installed Router/Query integration, with synthetic data and no network.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";
import { createContext, SourceTextModule } from "node:vm";
import { QueryClient, queryOptions } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter } from "@tanstack/react-router";
import { attachRouterServerSsrUtils } from "@tanstack/router-core/ssr/server";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";
import ts from "typescript";

const originalFetch = globalThis.fetch;
let requests = 0;
globalThis.fetch = () => {
  requests++;
  throw Error("Offline SSR tests forbid network.");
};
after(() => {
  globalThis.fetch = originalFetch;
  assert.equal(requests, 0);
});

const ast = ts.createSourceFile(
  "index.tsx",
  readFileSync(new URL("../routes/index.tsx", import.meta.url), "utf8"),
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
let loader;
function inspect(node) {
  if (ts.isPropertyAssignment(node) && node.name.getText(ast) === "loader")
    loader = node.initializer.getText(ast);
  ts.forEachChild(node, inspect);
}
inspect(ast);
assert.ok(loader);

async function fixture({ failure } = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const root = createRootRoute();
  const router = createRouter({
    routeTree: root,
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: ["/"] }),
    isServer: true,
  });
  setupRouterSsrQueryIntegration({ router, queryClient });
  attachRouterServerSsrUtils({ router, manifest: undefined });
  const serverSsr = router.serverSsr;
  const calls = [];
  const options = Object.fromEntries(
    ["latestJobsQuery", "trendingJobsQuery", "categoryCountsQuery", "featuredCompaniesQuery"].map(
      (name) => [
        name,
        queryOptions({
          queryKey: ["offline-homepage", name],
          queryFn: async () => {
            calls.push(name);
            if (failure === name) throw Error("SYNTHETIC_QUERY_FAILURE");
            return name === "categoryCountsQuery"
              ? Array.from({ length: 10 }, (_, i) => ({ slug: `offline-${i}`, jobCount: 0 }))
              : [];
          },
        }),
      ],
    ),
  );
  const module = new SourceTextModule(
    ts.transpileModule(`export const run = ${loader};`, {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    {
      // These cases cover production job-cache behavior. Local blog loading is
      // exercised separately by blog/homepage.test.mjs.
      context: createContext({ ...options, blogNavigationPreviewAllowed: () => false }),
      initializeImportMeta(meta) {
        meta.env = { DEV: false, PROD: true, MODE: "production" };
      },
    },
  );
  await module.link(() => assert.fail("Unexpected loader dependency"));
  await module.evaluate();
  return {
    router,
    queryClient,
    calls,
    options,
    run: () => module.namespace.run({ context: { queryClient } }),
    close: () => serverSsr.cleanup(),
  };
}

test("homepage loader fills all four SSR caches with zero jobs using the real framework", async () => {
  const f = await fixture();
  try {
    await f.run();
    assert.deepEqual(f.calls, [
      "latestJobsQuery",
      "trendingJobsQuery",
      "categoryCountsQuery",
      "featuredCompaniesQuery",
    ]);
    for (const [name, option] of Object.entries(f.options))
      assert.equal(
        f.queryClient.getQueryData(option.queryKey).length,
        name === "categoryCountsQuery" ? 10 : 0,
      );
  } finally {
    f.close();
  }
});

test("SSR integration preserves genuine homepage query failures", async () => {
  const f = await fixture({ failure: "latestJobsQuery" });
  try {
    await assert.rejects(f.run(), (error) => error.message === "SYNTHETIC_QUERY_FAILURE");
  } finally {
    f.close();
  }
});

test("independent SSR homepage requests never share query caches", async () => {
  const first = await fixture(),
    second = await fixture();
  try {
    await first.run();
    assert.equal(second.queryClient.getQueryCache().getAll().length, 0);
    await second.run();
    assert.notEqual(first.queryClient, second.queryClient);
    assert.notEqual(
      first.queryClient.getQueryData(first.options.categoryCountsQuery.queryKey),
      second.queryClient.getQueryData(second.options.categoryCountsQuery.queryKey),
    );
    first.close();
    assert.equal(first.queryClient.getQueryCache().getAll().length, 0);
    assert.equal(second.queryClient.getQueryCache().getAll().length, 4);
  } finally {
    first.close();
    second.close();
  }
});

test(
  "homepage query hydration snapshot completes and closes on render finish",
  { timeout: 3000 },
  async () => {
    const f = await fixture();
    try {
      await f.run();
      const state = await f.router.options.dehydrate();
      assert.equal(state.query.initial.length, 4);
      assert.equal(
        state.query.initial.find((q) => q.queryKey[1] === "categoryCountsQuery").state.data.length,
        10,
      );
      f.router.serverSsr.setRenderFinished();
      const reader = state.query.stream.getReader();
      try {
        assert.equal((await reader.read()).done, true);
      } finally {
        reader.releaseLock();
      }
    } finally {
      f.close();
    }
  },
);

test(
  "queries started after the SSR snapshot stream safely and release at request cleanup",
  { timeout: 3000 },
  async () => {
    const f = await fixture();
    try {
      await f.run();
      const state = await f.router.options.dehydrate();
      const reader = state.query.stream.getReader();
      try {
        await f.queryClient.ensureQueryData({
          queryKey: ["offline-late-query"],
          queryFn: async () => [],
        });
        const { value, done } = await reader.read();
        assert.equal(done, false);
        assert.ok(value.some((q) => q.queryKey[0] === "offline-late-query"));
        f.router.serverSsr.setRenderFinished();
        assert.equal((await reader.read()).done, true);
      } finally {
        reader.releaseLock();
      }
    } finally {
      f.close();
    }
    assert.equal(f.queryClient.getQueryCache().getAll().length, 0);
  },
);
