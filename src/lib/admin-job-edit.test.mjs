// Offline route/form unit tests using Node's existing VM test approach.
// Run: node --experimental-vm-modules --test --test-reporter=tap src/lib/admin-job-edit.test.mjs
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
const plain = (v) => JSON.parse(JSON.stringify(v));
const match = (p, id) => ({
  id,
  is_published: p.is_published,
  is_featured: p.is_featured,
  is_trending: p.is_trending,
});
const baseJob = () => ({
  id: "00000000-0000-4000-8000-000000000001",
  slug: "offline-edit-test",
  company_name: "Example Invalid",
  job_title: "Offline regression job",
  job_description: "Synthetic offline description",
  apply_link: "https://example.invalid/apply",
  company_logo: null,
  category_id: null,
  last_date: null,
  is_published: false,
  is_featured: false,
  is_trending: false,
  custom_sections: [],
});

// Small hook doubles exercise the actual route and JobForm source without a DOM.
// Their dependency comparison follows React's Object.is semantics. This is not
// browser/rendering integration coverage; no new renderer or framework is installed.
async function fixture({ row = baseJob(), loading = false, respond } = {}) {
  let active;
  class Hooks {
    slots = [];
    index = 0;
    effects = [];
    dirty = false;
    hook(kind) {
      const i = this.index++;
      const slot = this.slots[i] ?? (this.slots[i] = { kind });
      assert.equal(slot.kind, kind, "Hook order changed");
      return slot;
    }
    render(fn, props) {
      let result;
      for (let turns = 0; turns < 10; turns++) {
        this.index = 0;
        this.dirty = false;
        this.effects = [];
        active = this;
        result = fn(props);
        active = undefined;
        assert.equal(this.index, this.slots.length, "Hook count changed");
        for (const effect of this.effects) effect();
        if (!this.dirty) return result;
      }
      assert.fail("Unstable render");
    }
  }
  const changed = (previous, next) =>
    !previous || previous.length !== next.length || next.some((v, i) => !Object.is(v, previous[i]));
  const hooks = {
    useState(initial) {
      const owner = active,
        slot = owner.hook("state");
      if (!Object.hasOwn(slot, "value"))
        slot.value = typeof initial === "function" ? initial() : initial;
      return [
        slot.value,
        (next) => {
          const value = typeof next === "function" ? next(slot.value) : next;
          if (!Object.is(slot.value, value)) {
            slot.value = value;
            owner.dirty = true;
          }
        },
      ];
    },
    useMemo(fn, deps) {
      const slot = active.hook("memo");
      if (changed(slot.deps, deps)) {
        slot.value = fn();
        slot.deps = [...deps];
      }
      return slot.value;
    },
    useEffect(fn, deps) {
      const slot = active.hook("effect");
      if (changed(slot.deps, deps)) {
        slot.deps = [...deps];
        active.effects.push(fn);
      }
    },
  };
  const context = createContext({});
  const state = {
    row,
    loading,
    id: row?.id ?? baseJob().id,
    payloads: [],
    filters: [],
    selects: [],
    singles: 0,
    successes: [],
    errors: [],
    navigation: [],
  };
  const db = {
    from(table) {
      assert.equal(table, "jobs");
      return {
        update(payload) {
          state.payloads.push(plain(payload));
          return {
            eq(column, id) {
              state.filters.push([column, id]);
              return {
                select(columns) {
                  state.selects.push(columns);
                  return {
                    async single() {
                      state.singles++;
                      return respond
                        ? await respond(payload, id)
                        : { data: match(payload, id), error: null };
                    },
                  };
                },
              };
            },
          };
        },
      };
    },
  };
  let routeComponent;
  const jsx = (type, props) => ({ type, props });
  const definitions = {
    react: hooks,
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "@tanstack/react-query": {
      useQuery: (o) =>
        o.queryKey[0] === "categories"
          ? { data: [] }
          : { data: state.row, isLoading: state.loading },
    },
    "@tanstack/react-router": {
      createFileRoute: () => (options) => {
        routeComponent = options.component;
        return { useParams: () => ({ id: state.id }) };
      },
      useNavigate: () => (to) => {
        state.navigation.push(plain(to));
      },
    },
    "@/integrations/supabase/client": { supabase: db },
    sonner: {
      toast: { success: (s) => state.successes.push(s), error: (s) => state.errors.push(s) },
    },
    "@/components/SectionsBuilder": {
      normalizeSections: (v) => v ?? [],
      SectionsBuilder: "SectionsBuilder",
    },
    "@/lib/slug": { slugify: (v) => v, uniqueSlug: () => "offline-slug" },
    "@/components/job-thumbnails/JobThumbnailStudio": { JobThumbnailStudio: "thumbnail-studio" },
    "@/components/JobArticleSections": { JobArticleSections: "article-sections-preview" },
  };
  for (const [name, exports] of Object.entries({
    button: ["Button"],
    input: ["Input"],
    textarea: ["Textarea"],
    label: ["Label"],
    switch: ["Switch"],
    select: ["Select", "SelectContent", "SelectItem", "SelectTrigger", "SelectValue"],
  })) {
    definitions["@/components/ui/" + name] = Object.fromEntries(exports.map((n) => [n, n]));
  }
  const cache = new Map();
  const compile = (relative) =>
    new SourceTextModule(
      ts.transpileModule(readFileSync(new URL(relative, import.meta.url), "utf8"), {
        compilerOptions: {
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2022,
          jsx: ts.JsxEmit.ReactJSX,
        },
      }).outputText,
      { context },
    );
  const form = compile("../components/JobForm.tsx");
  const articleModel = compile("./job-article.ts");
  await articleModel.link(() => assert.fail("Article presentation model must be dependency-free"));
  await articleModel.evaluate();
  definitions["@/lib/job-article"] = articleModel.namespace;
  cache.set("@/components/JobForm", form);
  const link = async (name) => {
    if (!cache.has(name)) {
      const values = definitions[name];
      assert.ok(values, "Unexpected dependency: " + name);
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
  };
  await form.link(link);
  const route = compile("../routes/admin.jobs.$id.tsx");
  await route.link(link);
  await route.evaluate();
  const parentHooks = new Hooks(),
    formHooks = new Hooks();
  const find = (node, predicate) => {
    if (!node || typeof node !== "object") return undefined;
    if (predicate(node)) return node;
    for (const child of [node.props?.children].flat(Infinity)) {
      const found = find(child, predicate);
      if (found) return found;
    }
  };
  let formElement, formTree;
  const render = () => {
    const tree = parentHooks.render(routeComponent);
    formElement = find(tree, (n) => n.type === form.namespace.JobForm);
    formTree = formElement
      ? formHooks.render(form.namespace.JobForm, formElement.props)
      : undefined;
  };
  render();
  return {
    state,
    render,
    initial: () => formElement?.props.initial,
    submitting: () => formElement?.props.submitting,
    toggle(label, value) {
      const control = find(
        formTree,
        (n) => n.props?.label === label && typeof n.props.onChange === "function",
      );
      assert.ok(control);
      control.props.onChange(value);
      render();
    },
    value: (label) =>
      find(formTree, (n) => n.props?.label === label && typeof n.props.onChange === "function")
        ?.props.value,
    save: () => formTree.props.onSubmit({ preventDefault() {} }),
    heading(key, value) {
      const field = find(
        formTree,
        (node) =>
          node.props?.label === articleModel.namespace.JOB_ARTICLE_HEADINGS[key] &&
          node.props?.children?.props?.maxLength === 160,
      );
      assert.ok(field, "Heading customization field exists");
      field.props.children.props.onChange({ target: { value } });
      render();
    },
    customSections: () => find(formTree, (node) => node.type === "SectionsBuilder").props,
    preview: () => find(formTree, (node) => node.type === "article-sections-preview")?.props,
  };
}

test("customizing a heading preserves original job fields and reaches the unsaved preview and save payload", async () => {
  const row = baseJob();
  const f = await fixture({ row });
  f.heading("job_description", "A closer look at the opportunity");
  assert.equal(f.preview().sections[0].title, "A closer look at the opportunity");
  assert.equal(f.preview().sections[0].body, row.job_description);
  assert.deepEqual(f.customSections().value, []);
  await f.save();
  const payload = f.state.payloads[0];
  assert.equal(payload.job_description, row.job_description);
  assert.equal(payload.job_title, row.job_title);
  assert.equal(payload.apply_link, row.apply_link);
  assert.deepEqual(payload.custom_sections, [
    { title: "A closer look at the opportunity", content: "", headingFor: "job_description" },
  ]);
});

test("existing heading overrides survive editing and reordering custom sections without losing content", async () => {
  const custom = [
    { title: "First original", content: "<p>First body</p>" },
    { title: "Second original", content: "<p>Second body</p>" },
  ];
  const row = {
    ...baseJob(),
    custom_sections: [
      ...custom,
      { title: "Role in detail", content: "", headingFor: "job_description" },
    ],
  };
  const f = await fixture({ row });
  assert.equal(f.preview().sections[0].title, "Role in detail");
  assert.deepEqual(plain(f.customSections().value), custom);
  f.customSections().onChange([...custom].reverse());
  f.render();
  await f.save();
  assert.deepEqual(
    f.state.payloads[0].custom_sections,
    [...custom].reverse().concat(row.custom_sections[2]),
  );
  assert.equal(row.custom_sections[0].title, "First original");
});

test("clearing a per-article heading restores the editorial default and removes only its metadata", async () => {
  const row = {
    ...baseJob(),
    custom_sections: [
      { title: "Keep custom", content: "<p>Keep original</p>" },
      { title: "Role in detail", content: "", headingFor: "job_description" },
      { title: "Apply here", content: "", headingFor: "application_process" },
    ],
  };
  const f = await fixture({ row });
  f.heading("job_description", "");
  assert.equal(f.preview().sections[0].title, "Explore This Career Opportunity");
  await f.save();
  assert.deepEqual(f.state.payloads[0].custom_sections, [
    row.custom_sections[0],
    row.custom_sections[2],
  ]);
});

test("unsaved toggles survive busy parent renders without reinitialization", async () => {
  let complete;
  const pending = new Promise((resolve) => {
    complete = resolve;
  });
  const f = await fixture({
    respond: (payload, id) => pending.then(() => ({ data: match(payload, id), error: null })),
  });
  const initial = f.initial();
  for (const label of ["Published", "Featured", "Trending"]) f.toggle(label, true);
  const saved = f.save();
  f.render();
  assert.equal(f.submitting(), true);
  assert.equal(f.initial(), initial);
  for (const label of ["Published", "Featured", "Trending"]) assert.equal(f.value(label), true);
  complete();
  await saved;
  f.render();
  assert.equal(f.submitting(), false);
  assert.equal(f.initial(), initial);
  for (const label of ["Published", "Featured", "Trending"]) assert.equal(f.value(label), true);
});

for (const published of [true, false])
  test(
    "Published " +
      (published ? "ON" : "OFF") +
      " submits a boolean and confirms successful updates",
    async () => {
      const f = await fixture({ row: { ...baseJob(), is_published: !published } });
      f.toggle("Published", published);
      await f.save();
      f.render();
      assert.equal(f.state.payloads[0].is_published, published);
      assert.equal(typeof f.state.payloads[0].is_published, "boolean");
      assert.deepEqual(f.state.filters, [["id", baseJob().id]]);
      assert.deepEqual(f.state.selects, ["id,is_published,is_featured,is_trending"]);
      assert.equal(f.state.singles, 1);
      assert.deepEqual(f.state.successes, ["Job updated"]);
      assert.deepEqual(f.state.navigation, [{ to: "/admin/jobs" }]);
      assert.equal(f.state.errors.length, 0);
      assert.equal(f.submitting(), false);
    },
  );

const badResponses = {
  "zero rows from single": () => ({
    data: null,
    error: { message: "No row returned", code: "PGRST116" },
  }),
  "missing row without error": () => ({ data: null, error: null }),
  "empty row array": () => ({ data: [], error: null }),
  "wrong job ID": (p) => ({ data: match(p, "another-job"), error: null }),
  "publication mismatch": (p, id) => ({
    data: { ...match(p, id), is_published: !p.is_published },
    error: null,
  }),
  "featured mismatch": (p, id) => ({
    data: { ...match(p, id), is_featured: !p.is_featured },
    error: null,
  }),
  "trending mismatch": (p, id) => ({
    data: { ...match(p, id), is_trending: !p.is_trending },
    error: null,
  }),
  "string boolean mismatch": (p, id) => ({
    data: { ...match(p, id), is_published: "true" },
    error: null,
  }),
  "API error despite returned data": (p, id) => ({
    data: match(p, id),
    error: { message: "Synthetic API failure" },
  }),
  "transport exception": () => {
    throw new Error("Synthetic transport failure");
  },
};
for (const [name, respond] of Object.entries(badResponses))
  test(name + " never reports success and always clears busy", async () => {
    const f = await fixture({ respond });
    f.toggle("Published", true);
    await f.save();
    f.render();
    assert.deepEqual(f.state.successes, []);
    assert.deepEqual(f.state.navigation, []);
    assert.equal(f.state.errors.length, 1);
    assert.equal(f.submitting(), false);
  });

test("loading and missing-job renders retain valid hook ordering", async () => {
  const f = await fixture({ row: undefined, loading: true });
  f.state.row = undefined;
  f.state.loading = true;
  f.render();
  f.state.row = baseJob();
  f.state.loading = false;
  f.render();
  assert.equal(f.initial().id, baseJob().id);
  f.state.row = null;
  f.render();
  assert.equal(f.initial(), undefined);
});

test("only a changed job.data reference reinitializes the form", async () => {
  const f = await fixture();
  f.toggle("Published", true);
  const initial = f.initial();
  f.render();
  assert.equal(f.initial(), initial);
  assert.equal(f.value("Published"), true);
  f.state.row = { ...baseJob(), is_published: false };
  f.render();
  assert.notEqual(f.initial(), initial);
  assert.equal(f.value("Published"), false);
});

test("all regression requests stayed offline", () => {
  assert.equal(networkCalls, 0);
});
