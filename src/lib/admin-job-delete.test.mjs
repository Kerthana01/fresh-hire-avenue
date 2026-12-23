// Offline tests of the actual route, using the existing Node VM test approach.
// node --experimental-vm-modules --test --test-reporter=tap src/lib/admin-job-delete.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";
import ts from "typescript";

const originalFetch = globalThis.fetch;
let networkCalls = 0;
globalThis.fetch = async () => {
  networkCalls++;
  throw new Error("Network is disabled in offline tests.");
};
after(() => {
  globalThis.fetch = originalFetch;
});

const id = "00000000-0000-4000-8000-000000000001";
const otherId = "00000000-0000-4000-8000-000000000002";
const failureMessage = "Job deletion could not be confirmed. Refresh the list before trying again.";
const plain = (value) => JSON.parse(JSON.stringify(value));

async function fixture({
  confirmResult = true,
  respond = (jobId) => ({ data: [{ id: jobId }], error: null }),
} = {}) {
  const state = {
    confirmations: [],
    submissions: [],
    requests: [],
    successes: [],
    errors: [],
    invalidations: [],
    pending: false,
    tasks: [],
  };
  const rows = [id, otherId].map((jobId, index) => ({
    id: jobId,
    slug: "offline-delete-" + index,
    company_name: "Example Invalid",
    job_title: "Offline job " + index,
    is_published: false,
    is_featured: false,
    created_at: "2026-01-01T00:00:00Z",
  }));
  const refs = [];
  let refIndex = 0;
  let component;
  let tree;
  let mutationOptions;
  const jsx = (type, props) => ({ type, props });
  const definitions = {
    react: {
      useState(initial) {
        return [initial, () => {}];
      },
      useRef(initial) {
        const index = refIndex++;
        return refs[index] ?? (refs[index] = { current: initial });
      },
    },
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "@tanstack/react-router": {
      createFileRoute: (path) => (options) => {
        assert.equal(path, "/admin/jobs/");
        component = options.component;
        return {};
      },
      Link: "link",
    },
    "@tanstack/react-query": {
      useQuery(options) {
        assert.ok(["jobs", "categories"].includes(options.queryKey[2]));
        // Do not execute a real query; this fixture supplies synthetic rows.
        return {
          data: options.queryKey[2] === "jobs" ? { items: rows, count: rows.length } : [],
          isPending: false,
          isFetching: false,
          isError: false,
        };
      },
      useQueryClient: () => ({
        invalidateQueries(options) {
          state.invalidations.push(plain(options));
          return Promise.resolve();
        },
      }),
      useMutation(options) {
        mutationOptions = options;
        return {
          // Snapshot pending per render, as a hook result does. A stale click
          // handler must also be protected before the next render happens.
          isPending: state.pending,
          mutate(jobId) {
            state.submissions.push(jobId);
            state.pending = true;
            const task = (async () => {
              try {
                const data = await options.mutationFn(jobId);
                await options.onSuccess?.(data, jobId);
              } catch (error) {
                await options.onError?.(error, jobId);
              } finally {
                try {
                  await options.onSettled?.();
                } finally {
                  state.pending = false;
                }
              }
            })();
            state.tasks.push(task);
          },
        };
      },
    },
    "@/integrations/supabase/client": {
      supabase: {
        from(table) {
          assert.equal(table, "jobs");
          return {
            delete() {
              return {
                eq(column, jobId) {
                  assert.equal(column, "id");
                  assert.ok([id, otherId].includes(jobId));
                  return {
                    select(fields) {
                      assert.equal(fields, "id");
                      state.requests.push({ table, column, jobId, fields });
                      return respond(jobId);
                    },
                  };
                },
              };
            },
          };
        },
      },
    },
    "@/components/ui/button": { Button: "button" },
    "@/components/ui/badge": { Badge: "badge" },
    "@/components/ui/input": { Input: "input" },
    "@/lib/auth": {
      useAuth: () => ({ user: { id: "offline-admin" }, isAdmin: true, loading: false }),
    },
    "@/lib/admin/queries": {
      initialJobFilters: {
        q: "",
        page: 1,
        status: "all",
        category: "",
        featured: false,
        sort: "newest",
      },
      adminJobsQuery: () => ({ queryKey: ["admin", "offline-admin", "jobs"] }),
      adminCategoriesQuery: () => ({ queryKey: ["admin", "offline-admin", "categories"] }),
    },
    "@/components/admin/AdminShared": {
      AdminPageHeading: "heading",
      AdminState: "state",
      AdminPagination: "pagination",
    },
    "lucide-react": {
      Plus: "plus",
      Pencil: "pencil",
      Trash2: "trash",
      Search: "search",
      RefreshCw: "refresh",
      ArrowUpRight: "arrow",
    },
    sonner: {
      toast: {
        success: (text) => state.successes.push(text),
        error: (text) => state.errors.push(text),
      },
    },
    "date-fns": { format: () => "Jan 1" },
  };
  const context = createContext({
    confirm(message) {
      state.confirmations.push(message);
      return confirmResult;
    },
  });
  const source = ts.transpileModule(
    readFileSync(new URL("../routes/admin.jobs.index.tsx", import.meta.url), "utf8"),
    {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ESNext,
        jsx: ts.JsxEmit.ReactJSX,
      },
    },
  ).outputText;
  const module = new SourceTextModule(source, { context });
  const cache = new Map();
  await module.link(async (name) => {
    assert.ok(Object.hasOwn(definitions, name), "Unexpected dependency: " + name);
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
  const render = () => {
    refIndex = 0;
    tree = component();
  };
  const buttons = () => {
    const result = [];
    function visit(node) {
      if (Array.isArray(node)) return node.forEach(visit);
      if (!node || typeof node !== "object") return;
      if (node.type === "button" && node.props["aria-label"]?.startsWith("Delete "))
        result.push(node);
      visit(node.props?.children);
    }
    visit(tree);
    assert.equal(result.length, 2);
    return result;
  };
  render();
  return {
    state,
    render,
    buttons,
    options: () => mutationOptions,
    click: (index = 0) => buttons()[index].props.onClick(),
    async settle() {
      await Promise.all(state.tasks);
      render();
    },
  };
}

test("confirmed one-row deletion reports success and refreshes the listing", async () => {
  const f = await fixture();
  assert.equal(f.options().retry, false);
  f.click();
  await f.settle();
  assert.deepEqual(f.state.confirmations, ['Delete "Offline job 0"?']);
  assert.deepEqual(f.state.requests, [{ table: "jobs", column: "id", jobId: id, fields: "id" }]);
  assert.deepEqual(f.state.successes, ["Job deleted"]);
  assert.deepEqual(f.state.errors, []);
  assert.deepEqual(f.state.invalidations, [
    { queryKey: ["admin", "offline-admin"] },
    { queryKey: ["jobs"] },
  ]);
  assert.ok(f.buttons().every((button) => button.props.disabled === false));
});

for (const [name, response] of [
  ["zero rows", { data: [], error: null }],
  ["missing rows", { data: null, error: null }],
  ["mismatched ID", { data: [{ id: otherId }], error: null }],
  ["multiple rows", { data: [{ id }, { id: otherId }], error: null }],
  ["malformed row", { data: [null], error: null }],
  ["API error", { data: null, error: { code: "42501", message: "offline-sensitive-error" } }],
  [
    "API error despite matching row",
    { data: [{ id }], error: { message: "offline-sensitive-error" } },
  ],
]) {
  test(name + " never reports success and releases the submission lock", async () => {
    const f = await fixture({ respond: () => response });
    f.click();
    await f.settle();
    assert.deepEqual(f.state.successes, []);
    assert.deepEqual(f.state.errors, [failureMessage]);
    assert.deepEqual(f.state.invalidations, []);
    assert.ok(f.buttons().every((button) => !button.props.disabled));
    // An explicit later user attempt is possible; there are no automatic retries.
    f.click();
    await f.settle();
    assert.equal(f.state.submissions.length, 2);
    assert.equal(f.state.requests.length, 2);
  });
}

test("unexpected exceptions use a fixed failure message and restore pending state", async () => {
  const f = await fixture({
    respond: () => {
      throw new Error("offline-sensitive-exception");
    },
  });
  f.click();
  await f.settle();
  assert.deepEqual(f.state.successes, []);
  assert.deepEqual(f.state.errors, [failureMessage]);
  assert.deepEqual(f.state.invalidations, []);
  assert.ok(f.buttons().every((button) => !button.props.disabled && !button.props["aria-busy"]));
  f.click();
  await f.settle();
  assert.equal(f.state.submissions.length, 2);
});

test("same-frame and pending submissions across rows cannot duplicate a deletion", async () => {
  let complete;
  const response = new Promise((resolve) => {
    complete = resolve;
  });
  const f = await fixture({ respond: () => response });
  const staleButtons = f.buttons();
  staleButtons[0].props.onClick();
  staleButtons[0].props.onClick();
  staleButtons[1].props.onClick();
  f.render();
  assert.ok(f.buttons().every((button) => button.props.disabled && button.props["aria-busy"]));
  f.click(1);
  assert.deepEqual(f.state.submissions, [id]);
  assert.equal(f.state.confirmations.length, 1);
  assert.equal(f.state.requests.length, 1);
  assert.deepEqual(f.state.successes, []);
  complete({ data: [{ id }], error: null });
  await f.settle();
  assert.ok(f.buttons().every((button) => !button.props.disabled));
  // Also demonstrate that settlement releases the immediate guard on success.
  f.click();
  await f.settle();
  assert.equal(f.state.submissions.length, 2);
});

test("cancelled confirmation never submits or changes pending state", async () => {
  const f = await fixture({ confirmResult: false });
  f.click();
  await f.settle();
  assert.equal(f.state.confirmations.length, 1);
  assert.deepEqual(f.state.requests, []);
  assert.deepEqual(f.state.submissions, []);
  assert.deepEqual(f.state.successes, []);
  assert.deepEqual(f.state.errors, []);
  assert.deepEqual(f.state.invalidations, []);
  assert.ok(f.buttons().every((button) => !button.props.disabled));
});

test("all regression requests stayed offline", () => {
  assert.equal(networkCalls, 0);
});
