// Offline tests using the existing Node VM approach and installed SDK.
// node --experimental-vm-modules --test --test-reporter=tap src/lib/job-search.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";
import { createClient } from "@supabase/supabase-js";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import ts from "typescript";
import { loadBlog } from "./blog/test-support.mjs";
const vacancyModel = await loadBlog("lib/vacancy.ts");

const originalFetch = globalThis.fetch;
let unstubbedRequests = 0;
globalThis.fetch = async () => {
  unstubbedRequests++;
  throw new Error("Network is disabled in offline tests.");
};
after(() => {
  globalThis.fetch = originalFetch;
});
const plain = (value) => JSON.parse(JSON.stringify(value));
const jsx = (type, props) => ({ type, props });

async function load(file, definitions) {
  const context = createContext({ console, URL });
  definitions = {
    "./vacancy": vacancyModel,
    "@/components/advertising/AdSlot": { AdSlot: "advertising-slot" },
    "@/components/advertising/AdvertisingJobGrid": { AdvertisingJobGrid: "advertising-job-grid" },
    ...definitions,
  };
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
      const exports = definitions[name];
      cache.set(
        name,
        new SyntheticModule(
          Object.keys(exports),
          function () {
            for (const [key, value] of Object.entries(exports)) this.setExport(key, value);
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
const origin = "https://offline-jobs.example.invalid";
const category = {
  id: "00000000-0000-4000-8000-000000000009",
  slug: "freshers",
  name: "Freshers",
  sort_order: 1,
};
const row = {
  id: "00000000-0000-4000-8000-000000000001",
  slug: "offline-job",
  company_name: "Example Invalid",
  company_logo: null,
  job_title: "Offline job",
  category_id: category.id,
  location: "Bengaluru",
  experience: "Freshers",
  salary: null,
  created_at: "2026-01-01T00:00:00Z",
  is_featured: false,
};

async function queries({
  categories = [category],
  jobs = [row],
  count = jobs.length,
  categoryError,
  jobsError,
  missingCount = false,
} = {}) {
  const requests = [];
  const sdk = createClient(origin, "sb_publishable_offline_test_only", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: async (input, init) => {
        const request = new Request(input, init);
        const url = new URL(request.url);
        assert.equal(url.origin, origin);
        assert.equal(request.method, "GET");
        const table = url.pathname.split("/").at(-1);
        assert.ok(["categories", "jobs"].includes(table));
        requests.push(url);
        const error = table === "categories" ? categoryError : jobsError;
        if (error)
          return new Response(JSON.stringify(error), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        const headers = { "Content-Type": "application/json" };
        if (!missingCount)
          headers["Content-Range"] = "*/" + (table === "categories" ? categories.length : count);
        return new Response(JSON.stringify(table === "categories" ? categories : jobs), {
          headers,
        });
      },
    },
  });
  const module = await load("./job-queries.ts", {
    "@tanstack/react-query": { queryOptions },
    "@/integrations/supabase/client": { supabase: sdk },
    "@/lib/slug": slugs,
    "@/lib/job-search": search,
  });
  return { module, requests };
}

test("normalization trims filters, preserves text, and supplies safe defaults", () => {
  assert.deepEqual(plain(search.normalizeJobSearch({})), { sort: "newest", page: 1 });
  assert.deepEqual(
    plain(
      search.normalizeJobSearch({
        q: " C++ ",
        category: " freshers ",
        location: " Bengaluru ",
        experience: " fresher ",
        page: "2",
        sort: "company",
        ignored: true,
      }),
    ),
    {
      q: "C++",
      category: "freshers",
      location: "Bengaluru",
      experience: "fresher",
      page: 2,
      sort: "company",
    },
  );
  const empty = search.normalizeJobSearch({ q: " ", category: "", location: " ", experience: "" });
  for (const key of ["q", "category", "location", "experience"])
    assert.equal(empty[key], undefined);
});

test("invalid text types, excessive lengths and internal controls fail instead of dropping filters", () => {
  for (const key of ["q", "category", "location", "experience"]) {
    for (const value of [42, ["freshers"], {}, "x".repeat(161), "a\nb", "a\u0000b", "a\u0085b"]) {
      assert.throws(() => search.normalizeJobSearch({ [key]: value }));
    }
  }
});

test("URL parameter decoding, page validation and sort allowlisting are deterministic", () => {
  const values = Object.fromEntries(
    new URLSearchParams("q=C%2B%2B%2C+.NET&location=Bengaluru&page=3&sort=oldest"),
  );
  assert.equal(search.normalizeJobSearch(values).q, "C++, .NET");
  assert.equal(search.normalizeJobSearch(values).page, 3);
  for (const page of [0, -1, 1.5, "2.5", "0x10", "2e3", "", null, Infinity, 1_000_001])
    assert.equal(search.normalizeJobSearch({ page }).page, 1);
  assert.equal(search.normalizeJobSearch({ sort: "salary.desc" }).sort, "newest");
});

test("filter and sort changes reset the page while preserving other applied values", () => {
  const before = search.normalizeJobSearch({
    q: "developer",
    category: "freshers",
    location: "Pune",
    experience: "fresher",
    page: 4,
  });
  for (const change of [
    { q: "analyst" },
    { category: undefined },
    { location: undefined },
    { experience: "intern" },
    { sort: "oldest" },
  ]) {
    const after = search.changeJobSearch(before, change);
    assert.equal(after.page, 1);
    for (const key of ["q", "category", "location", "experience", "sort"])
      assert.equal(after[key], Object.hasOwn(change, key) ? change[key] : before[key]);
  }
});

// Independent, strict reader for the small quoted OR grammar we emit. Separators
// inside quoted strings must remain data, never a new condition or operator.
function readKeywordConditions(value) {
  const prefix = `(and(or(${vacancyModel.activeVacancyFilter()}),or(`;
  assert.ok(value.startsWith(prefix) && value.endsWith(")))"));
  value = "(" + value.slice(prefix.length, -3) + ")";
  assert.ok(value.startsWith("(") && value.endsWith(")"));
  const text = value.slice(1, -1);
  const result = [];
  let position = 0;
  while (position < text.length) {
    const field = /^(job_title|company_name|location)\.imatch\./.exec(text.slice(position));
    assert.ok(field);
    position += field[0].length;
    assert.equal(text[position++], '"');
    let literal = "";
    let closed = false;
    while (position < text.length) {
      const char = text[position++];
      if (char === '"') {
        closed = true;
        break;
      }
      if (char === "\\") {
        const escaped = text[position++];
        assert.ok(escaped === '"' || escaped === "\\");
        literal += escaped;
      } else literal += char;
    }
    assert.ok(closed);
    result.push({ field: field[1], pattern: literal });
    if (position < text.length) assert.equal(text[position++], ",");
  }
  assert.deepEqual(
    result.map((condition) => condition.field),
    ["job_title", "company_name", "location"],
  );
  return result;
}

test("punctuation, wildcards, backslashes, quotes and filter-shaped strings stay literal through the installed SDK", async () => {
  const f = await queries();
  for (const value of [
    "C++",
    ".NET",
    "50%_off*",
    "a,b:(c)",
    'quote"backslash\\',
    'x"),is_published.eq.false,or(job_title.eq.any)',
    "[a-z]+?^$",
    "தமிழ்",
  ]) {
    await f.module.jobsListQuery({ q: value, page: 1 }).queryFn();
    const request = f.requests.at(-1);
    assert.equal(request.searchParams.get("is_published"), "eq.true");
    assert.equal(request.searchParams.getAll("or").length, 1);
    for (const condition of readKeywordConditions(request.searchParams.get("or"))) {
      const regex = new RegExp(condition.pattern, "i");
      assert.ok(regex.test("prefix " + value + " suffix"));
      assert.equal(regex.test("unrelated ordinary text"), false);
    }
  }
  const pattern = JSON.parse(search.literalJobTextFilter("50%_off*"));
  assert.equal(new RegExp(pattern, "i").test("50anythingXoffZZ"), false);
  assert.equal(new RegExp(pattern, "i").test("50%_off*"), true);
  assert.throws(() => search.literalJobTextFilter(" "));
});

for (const [sort, expected] of [
  ["newest", "created_at.desc,id.asc"],
  ["oldest", "created_at.asc,id.asc"],
  ["company", "company_name.asc,id.asc"],
]) {
  test(sort + " ordering has a unique tie-breaker and correct page offsets", async () => {
    const f = await queries();
    await f.module.jobsListQuery({ sort, page: 2 }).queryFn();
    const params = f.requests.at(-1).searchParams;
    assert.equal(params.get("order"), expected);
    assert.equal(params.get("offset"), "12");
    assert.equal(params.get("limit"), "12");
    assert.equal(params.get("is_published"), "eq.true");
  });
}

test("combined filters are conjunctive, scoped to the resolved category and represented in cache keys", async () => {
  const f = await queries({ count: 37 });
  const options = f.module.jobsListQuery({
    q: "C++, .NET",
    category: "freshers",
    location: "Bengaluru, IN",
    experience: "0–2 years*",
    sort: "oldest",
    page: 2,
  });
  const result = await options.queryFn();
  assert.equal(result.count, 37);
  assert.equal(result.items.length, 1);
  assert.equal(f.requests.length, 2);
  const params = f.requests[1].searchParams;
  assert.equal(params.get("category_id"), "eq." + category.id);
  assert.equal(params.get("location"), "imatch." + search.literalJobTextFilter("Bengaluru, IN"));
  assert.equal(params.get("experience"), "imatch." + search.literalJobTextFilter("0–2 years*"));
  assert.equal(readKeywordConditions(params.get("or")).length, 3);
  assert.deepEqual(plain(options.queryKey), [
    "jobs",
    "list",
    "C++, .NET",
    "freshers",
    2,
    "Bengaluru, IN",
    "0–2 years*",
    "oldest",
  ]);
  for (const change of [
    { location: "Pune" },
    { experience: "senior" },
    { sort: "company" },
    { page: 3 },
  ]) {
    assert.notDeepEqual(
      plain(f.module.jobsListQuery({ page: 2, ...change }).queryKey),
      plain(f.module.jobsListQuery({ page: 2 }).queryKey),
    );
  }
});

test("unknown categories return zero results without issuing an unfiltered jobs query", async () => {
  const f = await queries({ categories: [] });
  const result = await f.module.jobsListQuery({ category: "missing", page: 1 }).queryFn();
  assert.deepEqual(plain(result), { items: [], count: 0, invalidCategory: true });
  assert.equal(f.requests.length, 1);
  assert.equal(f.requests[0].pathname, "/rest/v1/categories");
});

test("category lookup failures propagate without falling back to all jobs", async () => {
  const f = await queries({
    categoryError: { code: "PGRST100", message: "Offline category failure" },
  });
  await assert.rejects(
    f.module.jobsListQuery({ category: "freshers", page: 1 }).queryFn(),
    (error) => error.code === "PGRST100",
  );
  assert.equal(f.requests.length, 1);
});

test("empty results have an exact zero count", async () => {
  const f = await queries({ jobs: [] });
  assert.deepEqual(plain(await f.module.jobsListQuery({ page: 1 }).queryFn()), {
    items: [],
    count: 0,
  });
});

test("job query errors and missing counts are not presented as successful empty results", async () => {
  const failed = await queries({
    jobsError: { code: "PGRST100", message: "Offline jobs failure" },
  });
  await assert.rejects(
    failed.module.jobsListQuery({ page: 1 }).queryFn(),
    (error) => error.code === "PGRST100",
  );
  const incomplete = await queries({ missingCount: true });
  await assert.rejects(
    incomplete.module.jobsListQuery({ page: 1 }).queryFn(),
    /count could not be confirmed/,
  );
});

test("the original listing call shape and other shared job query exports remain compatible", async () => {
  const f = await queries();
  const result = await f.module.jobsListQuery({ page: 1 }).queryFn();
  assert.equal(result.count, 1);
  assert.equal(result.items[0].slug, row.slug);
  for (const name of [
    "categoriesQuery",
    "latestJobsQuery",
    "trendingJobsQuery",
    "allPublishedJobsQuery",
    "featuredCompaniesQuery",
    "categoryCountsQuery",
  ]) {
    assert.ok(await f.module[name].queryFn());
  }
  assert.equal((await f.module.categoryBySlugQuery("freshers").queryFn()).id, category.id);
  assert.equal((await f.module.categoryJobsQuery(category.id).queryFn()).length, 1);
  const before = f.requests.length;
  assert.deepEqual(plain(await f.module.categoryJobsQuery(undefined).queryFn()), []);
  assert.equal(f.requests.length, before);
  assert.equal(f.module.PAGE_SIZE, 12);
});

function hooks() {
  const slots = [];
  let cursor = 0,
    effects = [],
    dirty = false;
  return {
    exports: {
      useState(initial) {
        const index = cursor++;
        if (!slots[index])
          slots[index] = { value: typeof initial === "function" ? initial() : initial };
        return [
          slots[index].value,
          (value) => {
            const next = typeof value === "function" ? value(slots[index].value) : value;
            if (!Object.is(next, slots[index].value)) {
              slots[index].value = next;
              dirty = true;
            }
          },
        ];
      },
      useEffect(fn, deps) {
        const index = cursor++;
        if (!slots[index] || deps.some((value, i) => !Object.is(value, slots[index].deps[i]))) {
          slots[index] = { deps: [...deps] };
          effects.push(fn);
        }
      },
    },
    render(fn) {
      for (let iteration = 0; iteration < 10; iteration++) {
        cursor = 0;
        effects = [];
        dirty = false;
        const value = fn();
        effects.forEach((effect) => effect());
        if (!dirty) return value;
      }
      assert.fail("Unstable offline render");
    },
  };
}

function find(node, predicate) {
  if (Array.isArray(node)) return node.map((child) => find(child, predicate)).find(Boolean);
  if (!node || typeof node !== "object") return undefined;
  return predicate(node) ? node : find(node.props?.children, predicate);
}

async function listingFixture() {
  const state = {
    search: search.normalizeJobSearch({ q: "first", category: "freshers", page: 3 }),
    navigations: [],
    result: { items: [], count: 0 },
  };
  const h = hooks();
  let options;
  await load("../routes/jobs.index.tsx", {
    react: h.exports,
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "@tanstack/react-router": {
      createFileRoute: () => (value) => {
        options = value;
        return { useSearch: () => state.search, fullPath: "/jobs/" };
      },
      useNavigate: () => (value) => {
        state.navigations.push(plain(value.search));
        state.search = value.search;
      },
      Link: "link",
    },
    "@tanstack/react-query": {
      useQuery: () => ({ data: [category] }),
      useSuspenseQuery: () => ({ data: state.result }),
    },
    "lucide-react": Object.fromEntries(
      ["Search", "X", "Briefcase", "ArrowRight"].map((key) => [key, key]),
    ),
    "@/components/ui/input": { Input: "input" },
    "@/components/ui/button": { Button: "button" },
    "@/components/JobCard": { JobCard: "job-card" },
    "@/components/JobFilters": { JobFilters: "filters" },
    "@/lib/seo-schema": { collectionPageSchema: (value) => value, safeJsonLd: JSON.stringify },
    "@/lib/job-queries": { categoriesQuery: {}, jobsListQuery: (params) => params, PAGE_SIZE: 12 },
    "@/lib/job-search": search,
  });
  return { state, render: () => h.render(options.component) };
}

test("listing keyword and filter controls follow browser back/forward URL state", async () => {
  const f = await listingFixture();
  let tree = f.render();
  assert.equal(find(tree, (node) => node.props?.id === "jobs-keyword").props.value, "first");
  f.state.search = search.normalizeJobSearch({
    q: "second",
    location: "Pune",
    experience: "senior",
    sort: "company",
    page: 2,
  });
  tree = f.render();
  assert.equal(find(tree, (node) => node.props?.id === "jobs-keyword").props.value, "second");
  assert.deepEqual(plain(find(tree, (node) => node.type === "filters").props.values), {
    location: "Pune",
    experience: "senior",
  });
  assert.equal(find(tree, (node) => node.props?.id === "jobs-sort").props.value, "company");
});

test("listing search, filter, sort, removal and reset handlers update URLs and reset pagination", async () => {
  const f = await listingFixture();
  let tree = f.render();
  find(tree, (node) => node.props?.id === "jobs-keyword").props.onChange({
    target: { value: "C++" },
  });
  tree = f.render();
  find(tree, (node) => node.type === "form").props.onSubmit({ preventDefault() {} });
  assert.equal(f.state.search.q, "C++");
  assert.equal(f.state.search.page, 1);
  tree = f.render();
  find(tree, (node) => node.type === "filters").props.onApply({
    category: "freshers",
    location: "Pune",
    experience: "fresher",
  });
  assert.equal(f.state.search.location, "Pune");
  assert.equal(f.state.search.q, "C++");
  tree = f.render();
  find(tree, (node) => node.props?.id === "jobs-sort").props.onChange({
    target: { value: "oldest" },
  });
  assert.equal(f.state.search.sort, "oldest");
  assert.equal(f.state.search.page, 1);
  tree = f.render();
  find(tree, (node) => node.props?.["aria-label"] === "Remove keyword filter").props.onClick();
  assert.equal(f.state.search.q, undefined);
  tree = f.render();
  find(tree, (node) => node.type === "filters").props.onClear();
  assert.equal(f.state.search.category, undefined);
  assert.equal(f.state.search.location, undefined);
  assert.equal(f.state.search.experience, undefined);
  tree = f.render();
  find(
    tree,
    (node) => node.type === "button" && node.props.children === "Reset all",
  ).props.onClick();
  assert.deepEqual(plain(f.state.search), { page: 1, sort: "newest" });
});

test("empty listing differentiates an invalid category from a normal zero-result search", async () => {
  const f = await listingFixture();
  f.state.search = search.normalizeJobSearch({ category: "missing", page: 1 });
  f.state.result = { items: [], count: 0, invalidCategory: true };
  assert.match(JSON.stringify(f.render()), /This category could not be found/);
  f.state.result = { items: [], count: 0 };
  assert.match(JSON.stringify(f.render()), /No matching opportunities right now/);
});

test("listing reads include the existing qualification field without changing publication restrictions", async () => {
  const f = await queries();
  await f.module.latestJobsQuery.queryFn();
  await f.module.jobsListQuery(search.normalizeJobSearch({})).queryFn();
  for (const request of f.requests.filter((url) => url.pathname.endsWith("/jobs"))) {
    assert.ok(request.searchParams.get("select").split(",").includes("qualification"));
    assert.equal(request.searchParams.get("is_published"), "eq.true");
  }
});

test("job cards keep existing URLs, readable titles and a noninteractive View Job label", async () => {
  const module = await load("../components/JobCard.tsx", {
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "@tanstack/react-router": { Link: "link" },
    "lucide-react": Object.fromEntries(
      ["ArrowUpRight", "Briefcase", "Calendar", "GraduationCap", "IndianRupee", "MapPin"].map(
        (key) => [key, key],
      ),
    ),
    "@/components/ui/badge": { Badge: "badge" },
    "date-fns": { formatDistanceToNow: () => "1 day ago" },
    "@/components/CompanyLogo": { CompanyLogo: "logo" },
    "@/components/job-thumbnails/CompanyThumbnail": { CompanyThumbnail: "company-thumbnail" },
  });
  const tree = module.JobCard({ job: { ...row, is_featured: true } });
  assert.equal(tree.props.to, "/jobs/$slug");
  assert.equal(tree.props.params.slug, row.slug);
  assert.equal(
    find(tree.props.children, (node) => ["button", "a", "link"].includes(node.type)),
    undefined,
  );
  assert.ok(!find(tree, (node) => node.type === "h3").props.className.includes("truncate"));
  assert.match(JSON.stringify(tree), /View Job/);
  assert.doesNotMatch(JSON.stringify(tree), /Apply Now/);
});

test("pagination preserves all applied filters and handles a page beyond the result range", async () => {
  const f = await listingFixture();
  f.state.search = search.normalizeJobSearch({
    q: "developer",
    category: "freshers",
    location: "Pune",
    experience: "senior",
    sort: "company",
    page: 2,
  });
  f.state.result = { items: [row], count: 37 };
  let tree = f.render();
  find(tree, (node) => node.type === "button" && node.props.children === "Next").props.onClick();
  assert.equal(f.state.search.page, 3);
  assert.equal(f.state.search.location, "Pune");
  assert.equal(f.state.search.experience, "senior");
  assert.equal(f.state.search.sort, "company");
  tree = f.render();
  find(
    tree,
    (node) => node.type === "button" && node.props.children === "Previous",
  ).props.onClick();
  assert.equal(f.state.search.page, 2);
  f.state.search = { ...f.state.search, page: 8 };
  f.state.result = { items: [], count: 37 };
  tree = f.render();
  assert.match(JSON.stringify(tree), /This page has no results/);
  find(
    tree,
    (node) => node.type === "button" && node.props.children === "Go to first page",
  ).props.onClick();
  assert.equal(f.state.search.page, 1);
  assert.equal(f.state.search.q, "developer");
});

test("desktop filter drafts follow URL values and mobile apply and clear close the named dialog", async () => {
  const root = hooks(),
    form = hooks();
  let active = root;
  const calls = [];
  const props = {
    values: { category: "freshers", location: "Pune" },
    categories: [category],
    onApply: (value) => calls.push(plain(value)),
    onClear: () => calls.push("clear"),
  };
  const module = await load("../components/JobFilters.tsx", {
    react: {
      useState: (...args) => active.exports.useState(...args),
      useEffect: (...args) => active.exports.useEffect(...args),
    },
    "react/jsx-runtime": { jsx, jsxs: jsx, Fragment: "fragment" },
    "lucide-react": { SlidersHorizontal: "sliders" },
    "@/components/ui/button": { Button: "button" },
    "@/components/ui/input": { Input: "input" },
    "@/components/ui/sheet": Object.fromEntries(
      ["Sheet", "SheetContent", "SheetDescription", "SheetTitle", "SheetTrigger"].map((name) => [
        name,
        name,
      ]),
    ),
    "@/lib/job-search": search,
  });
  const render = () => {
    active = root;
    return root.render(() => module.JobFilters(props));
  };
  let tree = render();
  let element = find(
    tree,
    (node) => typeof node.type === "function" && node.props.idPrefix === "desktop-jobs",
  );
  const renderForm = () => {
    active = form;
    return form.render(() => element.type(element.props));
  };
  let formTree = renderForm();
  assert.equal(
    find(formTree, (node) => node.props?.id === "desktop-jobs-location").props.value,
    "Pune",
  );
  props.values = { category: "missing", location: "Bengaluru", experience: "fresher" };
  tree = render();
  element = find(
    tree,
    (node) => typeof node.type === "function" && node.props.idPrefix === "desktop-jobs",
  );
  formTree = renderForm();
  assert.equal(
    find(formTree, (node) => node.props?.id === "desktop-jobs-location").props.value,
    "Bengaluru",
  );
  assert.equal(
    find(formTree, (node) => node.type === "option" && node.props.value === "missing").props
      .children,
    "Unknown category",
  );
  assert.match(JSON.stringify(formTree), /not a numeric years-of-experience range/);
  find(
    formTree,
    (node) => node.type === "input" && node.props.id === "desktop-jobs-location",
  ).props.onChange({ target: { value: "Chennai" } });
  formTree = renderForm();
  formTree.props.onSubmit({ preventDefault() {} });
  assert.equal(calls.at(-1).location, "Chennai");
  tree = render();
  find(tree, (node) => node.type === "Sheet").props.onOpenChange(true);
  tree = render();
  assert.equal(find(tree, (node) => node.type === "Sheet").props.open, true);
  assert.ok(find(tree, (node) => node.type === "SheetTitle"));
  assert.ok(find(tree, (node) => node.type === "SheetDescription"));
  find(
    tree,
    (node) => typeof node.type === "function" && node.props.idPrefix === "mobile-jobs",
  ).props.onApply({ location: "Chennai" });
  tree = render();
  assert.equal(find(tree, (node) => node.type === "Sheet").props.open, false);
  assert.deepEqual(calls.at(-1), { location: "Chennai" });
  find(tree, (node) => node.type === "Sheet").props.onOpenChange(true);
  tree = render();
  find(
    tree,
    (node) => typeof node.type === "function" && node.props.idPrefix === "mobile-jobs",
  ).props.onClear();
  tree = render();
  assert.equal(find(tree, (node) => node.type === "Sheet").props.open, false);
  assert.equal(calls.at(-1), "clear");
});

test("all query and rendering regressions stayed offline", () => {
  assert.equal(unstubbedRequests, 0);
});
