import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { loadBlog, source } from "../blog/test-support.mjs";
const owner = "00000000-0000-4000-8000-000000000001";
const other = "00000000-0000-4000-8000-000000000002";
const plain = (value) => JSON.parse(JSON.stringify(value));
function find(tree, predicate) {
  if (Array.isArray(tree)) {
    for (const node of tree) {
      const found = find(node, predicate);
      if (found) return found;
    }
    return;
  }
  if (!tree || typeof tree !== "object") return;
  if (predicate(tree)) return tree;
  return find(tree.props?.children, predicate);
}
async function fixture(file) {
  const hooks = [];
  let cursor = 0;
  const effects = [];
  let tree;
  const state = {
    auth: { user: { id: owner }, isAdmin: true, loading: false },
    queries: [],
    cancelled: [],
    removed: [],
    navigation: [],
    exports: [],
    downloads: [],
    revoked: [],
  };
  const react = {
    useState(initial) {
      const i = cursor++;
      hooks[i] ??= { value: initial };
      return [
        hooks[i].value,
        (value) => {
          hooks[i].value = typeof value === "function" ? value(hooks[i].value) : value;
        },
      ];
    },
    useRef(initial) {
      return (hooks[cursor++] ??= { current: initial });
    },
    useEffect(fn, deps) {
      const i = cursor++;
      const old = hooks[i];
      if (!old || deps.some((d, n) => d !== old.deps[n])) {
        const slot = { deps };
        hooks[i] = slot;
        effects.push(() => {
          old?.cleanup?.();
          slot.cleanup = fn();
        });
      }
    },
  };
  const actual = await loadBlog("lib/admin/queries.ts", {
    definitions: { zod: { z }, "@/integrations/supabase/client": { supabase: {} } },
  });
  const queries = {
    ...actual,
    adminSubscribersQuery(...args) {
      const query = actual.adminSubscribersQuery(...args);
      if (!args[2]) return query;
      return {
        ...query,
        queryFn({ signal }) {
          return new Promise((resolve, reject) => state.exports.push({ signal, resolve, reject }));
        },
      };
    },
  };
  const jsx = (type, props, key) => ({ type, props, key });
  const module = await loadBlog(file, {
    definitions: {
      react,
      "react/jsx-runtime": { jsx, jsxs: jsx },
      "@/lib/auth": { useAuth: () => state.auth },
      "@/lib/admin/queries": queries,
      "@/integrations/supabase/client": { supabase: {} },
      "@tanstack/react-router": {
        createFileRoute: () => (options) => ({ options }),
        Link: "link",
        Outlet: "outlet",
        useNavigate: () => (value) => state.navigation.push(value),
      },
      "@tanstack/react-query": {
        useQuery(options) {
          state.queries.push(options);
          return {
            data:
              options.queryKey[2] === "categories"
                ? []
                : {
                    items: [
                      {
                        id: "fixture",
                        job_title: "Fictional role",
                        company_name: "Example",
                        created_at: "2026-12-21",
                        email: "fixture@example.invalid",
                      },
                    ],
                    count: 41,
                  },
            isPending: false,
            isFetching: false,
            isError: false,
          };
        },
        useMutation: () => ({ isPending: false }),
        useQueryClient: () => ({
          cancelQueries: (v) => {
            state.cancelled.push(plain(v));
            return Promise.resolve();
          },
          removeQueries: (v) => state.removed.push(plain(v)),
        }),
      },
      "@/components/admin/AdminShell": { AdminShell: "shell" },
      "@/components/admin/AdminShared": {
        AdminPageHeading: "heading",
        AdminState: "state",
        AdminPagination: "pagination",
      },
      "@/components/ui/button": { Button: "button" },
      "@/components/ui/input": { Input: "input" },
      "@/components/ui/badge": { Badge: "badge" },
      "lucide-react": Object.fromEntries(
        ["Plus", "Pencil", "Trash2", "Search", "RefreshCw", "ArrowUpRight", "Download"].map((n) => [
          n,
          n,
        ]),
      ),
      "date-fns": { format: () => "21 Dec 2026" },
      sonner: { toast: {} },
    },
    globals: {
      AbortController,
      Blob,
      URL: {
        createObjectURL() {
          return "blob:offline-export";
        },
        revokeObjectURL(value) {
          state.revoked.push(value);
        },
      },
      window: {
        setTimeout(fn) {
          fn();
        },
      },
      document: {
        body: { appendChild() {} },
        createElement() {
          return {
            click() {
              state.downloads.push(this.download);
            },
            remove() {},
          };
        },
      },
    },
  });
  const render = () => {
    cursor = 0;
    tree = module.Route.options.component();
    effects.splice(0).forEach((fn) => fn());
    return tree;
  };
  const flush = async () => {
    for (let i = 0; i < 5; i++) await new Promise((resolve) => setImmediate(resolve));
    render();
  };
  const button = (label) =>
    find(
      tree,
      (n) => n.type === "button" && (n.props.children === label || n.props["aria-label"] === label),
    );
  render();
  return {
    state,
    render,
    flush,
    button,
    tree: () => tree,
    unmount() {
      hooks.forEach((h) => h.cleanup?.());
    },
    node: (predicate) => find(tree, predicate),
  };
}
test("job filtering, search and sort reset pagination without sending private filters to URLs", async () => {
  const f = await fixture("routes/admin.jobs.index.tsx");
  f.node((n) => n.type === "pagination").props.onPage(3);
  f.render();
  assert.equal(f.state.queries.at(-2).queryKey[3].page, 3);
  f.node((n) => n.props?.["aria-label"] === "Search job titles or companies").props.onChange({
    target: { value: "Example" },
  });
  f.render();
  f.node((n) => n.type === "form").props.onSubmit({ preventDefault() {} });
  f.render();
  assert.equal(f.state.queries.at(-2).queryKey[3].page, 1);
  assert.equal(f.state.queries.at(-2).queryKey[3].q, "Example");
  f.node((n) => n.props?.["aria-label"] === "Publication status").props.onChange({
    target: { value: "draft" },
  });
  f.render();
  assert.equal(f.state.queries.at(-2).queryKey[3].status, "draft");
  f.node((n) => n.props?.["aria-label"] === "Sort jobs").props.onChange({
    target: { value: "company" },
  });
  f.render();
  assert.equal(f.state.queries.at(-2).queryKey[3].sort, "company");
  f.button("Reset").props.onClick();
  f.render();
  assert.equal(f.state.queries.at(-2).queryKey[3].q, "");
  assert.equal(f.state.queries.at(-2).queryKey[3].status, "all");
  assert.equal(f.state.navigation.length, 0);
});
test("account changes cancel and remove only the outgoing private query scope and remount workspace state", async () => {
  const f = await fixture("routes/admin.tsx");
  assert.equal(f.tree().key, owner);
  f.state.auth = { user: { id: other }, isAdmin: true, loading: false };
  f.render();
  assert.deepEqual(f.state.cancelled, [{ queryKey: ["admin", owner] }]);
  assert.deepEqual(f.state.removed, [{ queryKey: ["admin", owner] }]);
  assert.equal(f.tree().key, other);
  f.unmount();
  assert.deepEqual(f.state.removed.at(-1), { queryKey: ["admin", other] });
});
test("anonymous and ordinary sessions cannot render the administration workspace", async () => {
  const f = await fixture("routes/admin.tsx");
  f.state.auth = { user: null, isAdmin: false, loading: false };
  f.render();
  assert.notEqual(f.tree().type, "shell");
  assert.deepEqual(plain(f.state.navigation.at(-1)), { to: "/auth" });
  f.state.auth = { user: { id: other }, isAdmin: false, loading: false };
  f.render();
  assert.notEqual(f.tree().type, "shell");
  assert.deepEqual(plain(f.state.navigation.at(-1)), { to: "/" });
});
function exportButton(f) {
  return f.node((n) => n.type === "heading").props.action;
}
test("subscriber export blocks same-frame duplicate submissions and revokes its download URL", async () => {
  const f = await fixture("routes/admin.subscribers.tsx");
  const button = exportButton(f);
  button.props.onClick();
  button.props.onClick();
  assert.equal(f.state.exports.length, 1);
  f.state.exports[0].resolve({
    items: [{ email: "fixture@example.invalid", created_at: "2026-12-21" }],
  });
  await f.flush();
  assert.deepEqual(f.state.downloads, ["career-alerts-subscribers.csv"]);
  assert.deepEqual(f.state.revoked, ["blob:offline-export"]);
});
test("changing subscriber filters cancels an in-flight export and cannot download stale data", async () => {
  const f = await fixture("routes/admin.subscribers.tsx");
  exportButton(f).props.onClick();
  f.button("Reset").props.onClick();
  f.render();
  assert.equal(f.state.exports[0].signal.aborted, true);
  f.state.exports[0].resolve({
    items: [{ email: "fixture@example.invalid", created_at: "2026-12-21" }],
  });
  await f.flush();
  assert.equal(f.state.downloads.length, 0);
  assert.equal(exportButton(f).props.disabled, false);
});
test("unmounting a private subscriber page cancels export work and suppresses late downloads", async () => {
  const f = await fixture("routes/admin.subscribers.tsx");
  exportButton(f).props.onClick();
  f.unmount();
  assert.equal(f.state.exports[0].signal.aborted, true);
  f.state.exports[0].resolve({
    items: [{ email: "fixture@example.invalid", created_at: "2026-12-21" }],
  });
  await f.flush();
  assert.equal(f.state.downloads.length, 0);
});
test("unexpected export errors are sanitized and allow a deliberate later attempt", async () => {
  const f = await fixture("routes/admin.subscribers.tsx");
  exportButton(f).props.onClick();
  f.state.exports[0].reject(Error("SENSITIVE_INTERNAL_DETAIL"));
  await f.flush();
  assert.ok(JSON.stringify(f.tree()).includes("Export could not be completed"));
  assert.ok(!JSON.stringify(f.tree()).includes("SENSITIVE_INTERNAL_DETAIL"));
  assert.equal(exportButton(f).props.disabled, false);
});
test("floating promotional controls are excluded from administration without changing other document gates", () => {
  const root = source("routes/__root.tsx");
  assert.match(root, /!adminDocument && <WhatsAppFloatingButton/);
  assert.match(root, /state\.location\.pathname\.startsWith\("\/admin\/"\)/);
});
