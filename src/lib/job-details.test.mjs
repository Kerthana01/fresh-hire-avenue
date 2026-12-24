// Offline regression tests using the existing Node VM approach and installed SDK.
// node --experimental-vm-modules --test --test-reporter=tap src/lib/job-details.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";
import { createClient } from "@supabase/supabase-js";
import { format } from "date-fns";
import ts from "typescript";
import { loadAdvertising } from "./advertising/test-support.mjs";
const advertisingPlan = await loadAdvertising("lib/advertising/placements.ts");

const originalFetch = globalThis.fetch;
let networkCalls = 0;
globalThis.fetch = async () => {
  networkCalls++;
  throw new Error("Offline tests forbid network access.");
};
after(() => {
  globalThis.fetch = originalFetch;
});
const jsx = (type, props) => ({ type, props });
const plain = (value) => JSON.parse(JSON.stringify(value));
const vacancyModel = await loadAdvertising("lib/vacancy.ts");
const socialModel = await loadAdvertising("lib/social-profiles.ts");
const icons = (...names) => Object.fromEntries(names.map((name) => [name, name]));

async function load(file, definitions = {}, globals = {}) {
  definitions = {
    "./vacancy": vacancyModel,
    "./social-profiles": socialModel,
    "@/lib/vacancy": vacancyModel,
    react: {
      useEffect() {},
      useState: (value) => [typeof value === "function" ? value() : value, () => {}],
    },
    "@/components/advertising/AdSlot": { AdSlot: "advertising-slot" },
    "@/lib/advertising/placements": {
      articleAdBreaks: advertisingPlan.articleAdBreaks,
      previewArticleBreaks: advertisingPlan.previewArticleBreaks,
    },
    ...definitions,
  };
  const context = createContext({ URL, ...globals });
  const code = ts.transpileModule(readFileSync(new URL(file, import.meta.url), "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  const module = new SourceTextModule(code, { context });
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

const seo = await load("./seo-schema.ts");
const sanitizer = await load("./sanitize-html.ts");
const slugs = await load("./slug.ts");
const articleModel = await load("./job-article.ts");
const ui = {
  "react/jsx-runtime": { jsx, jsxs: jsx, Fragment: "fragment" },
  "@/components/ui/button": { Button: "button" },
  "@/components/ui/input": { Input: "input" },
  "@/components/ui/label": { Label: "label" },
};
const sections = await load("../components/SectionsBuilder.tsx", {
  ...ui,
  "@/components/RichTextEditor": { RichTextEditor: "editor" },
  "@/lib/job-article": articleModel,
  "lucide-react": icons("ArrowDown", "ArrowUp", "Plus", "Trash2"),
});
const articleRenderer = await load("../components/JobArticleSections.tsx", {
  ...ui,
  "@/lib/sanitize-html": sanitizer,
});
const warning = await load("../components/ScamWarning.tsx", {
  ...ui,
  "lucide-react": icons("ShieldAlert"),
});
const baseJob = () => ({
  id: "00000000-0000-4000-8000-000000000001",
  slug: "offline-details",
  company_name: "Example Invalid",
  company_logo: null,
  job_title: "Offline engineering role",
  job_description: "Existing description\nSecond paragraph",
  responsibilities: "Existing responsibilities",
  qualification: "Existing qualification",
  experience: "Existing experience",
  salary: "Salary not disclosed",
  location: "Pune",
  skills: "Existing skills",
  eligibility: "Existing eligibility",
  selection_process: "Existing selection process",
  apply_link: "https://example.invalid/apply?ref=offline",
  category_id: "00000000-0000-4000-8000-000000000009",
  created_at: "2026-01-01T00:00:00Z",
  last_date: "2026-12-31",
  meta_title: "Existing custom title",
  meta_description: "Existing meta description",
  custom_sections: [{ title: "Existing custom section", content: "<p>Existing rich content</p>" }],
});

async function fixture({
  job = baseJob(),
  browser = true,
  missing = false,
  apiError = false,
  clipboardFails = false,
  relatedBatches = [],
  relatedView = [],
} = {}) {
  const state = {
    requests: [],
    opens: [],
    copied: [],
    successes: [],
    errors: [],
    relatedOptions: undefined,
  };
  const origin = "https://offline-details.example.invalid";
  const sdk = createClient(origin, "sb_publishable_offline_test_only", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: async (input, init) => {
        const request = new Request(input, init),
          url = new URL(request.url);
        assert.equal(url.origin, origin);
        assert.equal(request.method, "GET");
        assert.equal(url.pathname, "/rest/v1/jobs");
        state.requests.push(url);
        if (apiError)
          return new Response(JSON.stringify({ code: "PGRST100", message: "Offline API error" }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        const rows =
          url.searchParams.get("select") === "*"
            ? missing
              ? []
              : [job]
            : (relatedBatches.shift() ?? []);
        return new Response(JSON.stringify(rows), {
          headers: { "Content-Type": "application/json" },
        });
      },
    },
  });
  let options;
  await load(
    "../routes/jobs.$slug.tsx",
    {
      ...ui,
      "@tanstack/react-router": {
        createFileRoute: (path) => (value) => {
          assert.equal(path, "/jobs/$slug");
          options = value;
          return { useParams: () => ({ slug: job?.slug ?? "offline-details" }) };
        },
        Link: "link",
        notFound: () => Object.assign(new Error("Offline not found"), { isNotFound: true }),
      },
      "@tanstack/react-query": {
        useSuspenseQuery: () => ({ data: job }),
        useQuery: (value) => {
          state.relatedOptions = value;
          return { data: relatedView };
        },
      },
      "date-fns": { format },
      "lucide-react": icons(
        "ArrowLeft",
        "Calendar",
        "Briefcase",
        "ShieldCheck",
        "Copy",
        "ExternalLink",
        "IndianRupee",
        "MapPin",
        "MessageCircle",
        "Share2",
      ),
      "@/integrations/supabase/client": { supabase: sdk },
      "@/components/ui/badge": { Badge: "badge" },
      "@/components/JobCard": { JobCard: "job-card" },
      "@/components/CompanyLogo": { CompanyLogo: "company-logo" },
      sonner: {
        toast: {
          success: (value) => state.successes.push(value),
          error: (value) => state.errors.push(value),
        },
      },
      "@/lib/seo-schema": seo,
      "@/components/SectionsBuilder": sections,
      "@/components/JobArticleSections": articleRenderer,
      "@/lib/job-article": articleModel,
      "@/lib/sanitize-html": sanitizer,
      "@/components/ScamWarning": warning,
      "@/lib/slug": slugs,
    },
    browser
      ? {
          window: {
            location: { href: "http://127.0.0.1:8080/jobs/offline-details" },
            open: (...args) => state.opens.push(args),
          },
          navigator: {
            clipboard: {
              writeText: async (value) => {
                if (clipboardFails) throw new Error("Offline clipboard failure");
                state.copied.push(value);
              },
            },
          },
        }
      : {},
  );
  return {
    state,
    options,
    render: () => expand(options.component()),
    loader: () =>
      options.loader({
        params: { slug: job?.slug ?? "offline-details" },
        context: { queryClient: { ensureQueryData: (query) => query.queryFn() } },
      }),
  };
}

function expand(node) {
  if (Array.isArray(node)) return node.map(expand);
  if (!node || typeof node !== "object") return node;
  if (typeof node.type === "function") return expand(node.type(node.props));
  return { ...node, props: { ...node.props, children: expand(node.props?.children) } };
}
function all(node, predicate) {
  if (Array.isArray(node)) return node.flatMap((child) => all(child, predicate));
  if (!node || typeof node !== "object") return [];
  return [...(predicate(node) ? [node] : []), ...all(node.props?.children, predicate)];
}
function text(node) {
  if (Array.isArray(node)) return node.map(text).join("");
  if (!node || typeof node === "boolean") return "";
  return typeof node === "object" ? text(node.props?.children) : String(node);
}

test("loader retains the exact slug and published-only GET query", async () => {
  const f = await fixture();
  assert.equal((await f.loader()).id, baseJob().id);
  assert.equal(f.state.requests.length, 1);
  assert.equal(f.state.requests[0].searchParams.get("slug"), "eq.offline-details");
  assert.equal(f.state.requests[0].searchParams.get("is_published"), "eq.true");
});

test("missing published jobs retain not-found behavior and API failures propagate", async () => {
  const missing = await fixture({ missing: true });
  await assert.rejects(missing.loader(), (error) => error.isNotFound === true);
  const failed = await fixture({ apiError: true });
  await assert.rejects(failed.loader(), (error) => error.code === "PGRST100");
  assert.match(text(expand(missing.options.notFoundComponent())), /Job not found/);
  assert.match(text(expand(failed.options.errorComponent())), /Something went wrong/);
});

test("metadata, canonical URL, JobPosting, breadcrumbs and visible FAQ remain consistent", async () => {
  const f = await fixture(),
    job = baseJob();
  const head = f.options.head({ loaderData: job, params: { slug: job.slug } });
  assert.equal(head.links[0].href, "https://careeralerts.co.in/jobs/" + job.slug);
  assert.ok(head.meta.some((entry) => entry.title === job.meta_title));
  assert.ok(
    head.meta.some(
      (entry) => entry.name === "description" && entry.content === job.meta_description,
    ),
  );
  const schemas = head.scripts.map((script) => JSON.parse(script.children));
  assert.deepEqual(plain(schemas.map((schema) => schema["@type"])), [
    "JobPosting",
    "BreadcrumbList",
    "FAQPage",
  ]);
  assert.equal(schemas[0].identifier.value, job.id);
  const visible = text(f.render());
  for (const question of schemas[2].mainEntity) {
    assert.ok(visible.includes(question.name));
    assert.ok(visible.includes(question.acceptedAnswer.text));
  }
});

test("expired vacancies retain original content as noindex archives without application links or JobPosting", async () => {
  const job = { ...baseJob(), last_date: "2020-01-01" };
  const f = await fixture({ job });
  const head = f.options.head({ loaderData: job, params: { slug: job.slug } });
  assert.ok(
    head.meta.some((entry) => entry.name === "robots" && entry.content.includes("noindex")),
  );
  assert.ok(head.scripts.every((script) => JSON.parse(script.children)["@type"] !== "JobPosting"));
  const rendered = expand(f.render());
  assert.match(text(rendered), /Applications closed/);
  assert.ok(text(rendered).includes(job.job_description));
  assert.equal(
    all(rendered, (node) => node.type === "a" && node.props?.href === job.apply_link).length,
    0,
  );
});

test("all existing content fields and custom sections remain visible", async () => {
  const job = baseJob(),
    f = await fixture({ job });
  const content = text(f.render());
  for (const key of [
    "company_name",
    "job_title",
    "job_description",
    "qualification",
    "experience",
    "salary",
    "location",
    "skills",
    "responsibilities",
    "eligibility",
    "selection_process",
  ])
    assert.ok(content.includes(job[key]), key);
  const html = all(f.render(), (node) => node.props?.dangerouslySetInnerHTML);
  assert.equal(html.length, 1);
  assert.equal(html[0].props.dangerouslySetInnerHTML.__html, "<p>Existing rich content</p>");
});

test("missing optional information is explicit without invented qualifications or pay", async () => {
  const job = {
    ...baseJob(),
    qualification: null,
    experience: null,
    salary: null,
    location: null,
    last_date: null,
    responsibilities: null,
    skills: null,
    eligibility: null,
    selection_process: null,
    custom_sections: [],
  };
  const f = await fixture({ job }),
    tree = f.render(),
    content = text(tree);
  assert.match(content, /Not specified/);
  assert.match(content, /Not disclosed/);
  assert.match(content, /No application deadline was provided/);
  assert.equal(all(tree, (node) => node.props?.id === "salary").length, 0);
  assert.equal(all(tree, (node) => node.props?.id === "responsibilities").length, 0);
  assert.doesNotMatch(content, /Verified listing|growing team|guaranteed offer/i);
});

test("table of contents has unique, existing targets including normalized custom sections", async () => {
  const job = {
    ...baseJob(),
    custom_sections: [
      null,
      { title: " ", content: "skip" },
      { title: "Custom one", content: "<p>One</p>" },
      { title: "Custom two", content: "<ul><li>Two</li></ul>" },
    ],
  };
  const f = await fixture({ job }),
    tree = f.render();
  const ids = all(tree, (node) => node.props?.id).map((node) => node.props.id);
  assert.equal(new Set(ids).size, ids.length);
  const nav = all(tree, (node) => node.props?.["aria-labelledby"] === "job-contents-title")[0];
  assert.ok(nav);
  const links = all(nav, (node) => node.type === "a");
  for (const link of links) assert.ok(ids.includes(link.props.href.slice(1)));
  assert.ok(ids.includes("custom-0") && ids.includes("custom-1"));
  assert.equal(all(tree, (node) => node.props?.["aria-current"] === "page").length, 1);
});

test("public article and table of contents use exactly matching editorial headings", async () => {
  const f = await fixture();
  const tree = f.render();
  const nav = all(tree, (node) => node.props?.["aria-labelledby"] === "job-contents-title")[0];
  for (const { id, key } of articleModel.JOB_BODY_SECTIONS) {
    const section = all(tree, (node) => node.props?.id === id)[0];
    assert.equal(
      text(all(section, (node) => node.type === "h2")[0]),
      articleModel.JOB_ARTICLE_HEADINGS[key],
    );
    assert.equal(
      text(all(nav, (node) => node.props?.href === "#" + id)[0]).slice(2),
      articleModel.JOB_ARTICLE_HEADINGS[key],
    );
  }
  const apply = all(tree, (node) => node.props?.id === "apply")[0];
  assert.equal(
    text(all(apply, (node) => node.type === "h2")[0]),
    articleModel.JOB_ARTICLE_HEADINGS.application_process,
  );
});

test("per-article heading overrides reach the public section and TOC without changing schema or text", async () => {
  const job = baseJob();
  const before = JSON.stringify(job);
  const originalDescription = job.job_description;
  job.custom_sections = articleModel.withJobHeading(
    job.custom_sections,
    "job_description",
    "A closer look at this role",
  );
  job.custom_sections = articleModel.withJobHeading(
    job.custom_sections,
    "application_process",
    "Apply through the employer",
  );
  const f = await fixture({ job });
  const tree = f.render();
  assert.equal(
    text(
      all(
        all(tree, (node) => node.props?.id === "job-description")[0],
        (node) => node.type === "h2",
      )[0],
    ),
    "A closer look at this role",
  );
  assert.ok(text(tree).includes(originalDescription));
  assert.equal(all(tree, (node) => node.props?.id === "custom-1").length, 0);
  const schema = JSON.parse(
    f.options.head({ loaderData: job, params: { slug: job.slug } }).scripts[0].children,
  );
  const previousJob = JSON.parse(before);
  assert.deepEqual(plain(schema), plain(seo.jobPostingSchema(previousJob)));
  assert.ok(
    all(tree, (node) => node.props?.href === "#apply").some((node) =>
      text(node).includes("Apply through the employer"),
    ),
  );
});

test("whitespace fields and visually empty custom sections produce neither headings nor TOC entries", async () => {
  const job = {
    ...baseJob(),
    responsibilities: " \n\t ",
    qualification: " ",
    custom_sections: [
      { title: "Additional Information", content: "<p>&nbsp;</p>" },
      { title: "Source", content: "<script>hidden()</script>" },
      { title: "Interview Preparation", content: "<p>Existing preparation text</p>" },
    ],
  };
  const tree = (await fixture({ job })).render();
  for (const id of ["responsibilities", "qualification"]) {
    assert.equal(all(tree, (node) => node.props?.id === id).length, 0);
    assert.equal(all(tree, (node) => node.props?.href === "#" + id).length, 0);
  }
  assert.equal(
    text(
      all(all(tree, (node) => node.props?.id === "custom-0")[0], (node) => node.type === "h2")[0],
    ),
    "How to Prepare for This Opportunity",
  );
  assert.equal(all(tree, (node) => node.props?.id === "custom-1").length, 0);
});

test("nested custom headings render as H3 below H2 without rewriting prose or changing order", async () => {
  const job = {
    ...baseJob(),
    custom_sections: [
      {
        title: "Source",
        content: "<h2>Employer information</h2><p>Original <strong>facts</strong>.</p>",
      },
      { title: "Individual guidance", content: "<h3>Preparation</h3><p>Keep this advice.</p>" },
    ],
  };
  const tree = (await fixture({ job })).render();
  const sections = all(tree, (node) => /^custom-/.test(node.props?.id ?? ""));
  assert.equal(
    text(all(sections[0], (node) => node.type === "h2")[0]),
    "Official Vacancy Information",
  );
  assert.equal(text(all(sections[1], (node) => node.type === "h2")[0]), "Individual guidance");
  assert.equal(
    all(sections[0], (node) => node.props?.dangerouslySetInnerHTML)[0].props.dangerouslySetInnerHTML
      .__html,
    "<h3>Employer information</h3><p>Original <strong>facts</strong>.</p>",
  );
  assert.equal(
    job.custom_sections[0].content,
    "<h2>Employer information</h2><p>Original <strong>facts</strong>.</p>",
  );
});

test("application actions preserve the exact external URL and safe new-tab attributes", async () => {
  const f = await fixture(),
    tree = f.render();
  const actions = all(
    tree,
    (node) => node.type === "a" && node.props.href === baseJob().apply_link,
  );
  assert.equal(actions.length, 3); // Header, desktop sidebar, and mobile-only article ending.
  for (const action of actions) {
    assert.equal(action.props.target, "_blank");
    assert.equal(action.props.rel, "noopener noreferrer");
    assert.match(text(action), /Apply/);
  }
  const aside = all(tree, (node) => node.type === "aside")[0];
  assert.match(aside.props.className, /hidden.*lg:sticky/);
  assert.ok(all(aside, (node) => node.props?.className?.includes("100dvh-15rem")).length);
  assert.equal(
    all(tree, (node) => /(?:^|\s)fixed(?:\s|$)/.test(node.props?.className ?? "")).length,
    0,
  );
  assert.equal(all(tree, (node) => node.props?.className === "mt-4 lg:hidden").length, 1);
});

test("custom HTML still passes through the existing sanitizer while plain fields remain text", async () => {
  const job = {
    ...baseJob(),
    job_description: "<script>plain-text-marker</script>",
    custom_sections: [
      {
        title: "Custom",
        content:
          '<p onclick="bad()">Safe content</p><script>bad()</script><a href="javascript:bad()">unsafe destination</a>',
      },
    ],
  };
  const f = await fixture({ job }),
    tree = f.render();
  const injected = all(tree, (node) => node.props?.dangerouslySetInnerHTML);
  assert.equal(injected.length, 1);
  assert.equal(
    injected[0].props.dangerouslySetInnerHTML.__html,
    sanitizer.sanitizeHtml(job.custom_sections[0].content),
  );
  assert.doesNotMatch(
    injected[0].props.dangerouslySetInnerHTML.__html,
    /script|onclick|javascript:/i,
  );
  const description = all(tree, (node) => node.props?.id === "job-description")[0];
  assert.ok(text(description).includes(job.job_description));
  assert.equal(all(description, (node) => node.props?.dangerouslySetInnerHTML).length, 0);
});

test("clipboard success is reported only after copying completes", async () => {
  const f = await fixture(),
    tree = f.render();
  const button = all(tree, (node) => node.type === "button" && text(node).includes("Copy link"))[0];
  await button.props.onClick();
  assert.deepEqual(f.state.copied, ["http://127.0.0.1:8080/jobs/offline-details"]);
  assert.deepEqual(f.state.successes, ["Link copied"]);
  assert.deepEqual(f.state.errors, []);
});

test("clipboard errors produce a fixed failure message, never success", async () => {
  const f = await fixture({ clipboardFails: true });
  await all(
    f.render(),
    (node) => node.type === "button" && text(node).includes("Copy link"),
  )[0].props.onClick();
  assert.deepEqual(f.state.successes, []);
  assert.deepEqual(f.state.errors, [
    "Could not copy the link. Please copy the page address instead.",
  ]);
});

test("WhatsApp, LinkedIn and Telegram sharing keep encoded URLs and safe window options", async () => {
  const f = await fixture(),
    tree = f.render();
  for (const label of ["WhatsApp", "LinkedIn", "Telegram"])
    all(tree, (node) => node.type === "button" && text(node) === label)[0].props.onClick();
  assert.equal(f.state.opens.length, 3);
  for (const [value, target, features] of f.state.opens) {
    const url = new URL(value);
    assert.ok(["api.whatsapp.com", "www.linkedin.com", "t.me"].includes(url.hostname));
    assert.ok(decodeURIComponent(value).includes("http://127.0.0.1:8080/jobs/offline-details"));
    assert.equal(target, "_blank");
    assert.equal(features, "noopener,noreferrer");
  }
});

test("related jobs preserve category/company fallbacks, published-only scope and deduplication", async () => {
  const rows = Array.from({ length: 7 }, (_, index) => ({
    ...baseJob(),
    id: "related-" + index,
    slug: "offline-related-" + index,
  }));
  const f = await fixture({
    relatedBatches: [rows.slice(0, 2), rows.slice(1, 4), rows.slice(3)],
    relatedView: rows.slice(0, 6),
  });
  const tree = f.render();
  const result = await f.state.relatedOptions.queryFn();
  assert.equal(result.length, 6);
  assert.equal(new Set(result.map((row) => row.slug)).size, 6);
  assert.equal(f.state.requests.length, 3);
  for (const url of f.state.requests) {
    assert.equal(url.searchParams.get("is_published"), "eq.true");
    assert.equal(url.searchParams.get("id"), "neq." + baseJob().id);
    assert.equal(url.searchParams.get("limit"), "6");
  }
  assert.equal(f.state.requests[0].searchParams.get("category_id"), "eq." + baseJob().category_id);
  assert.equal(
    f.state.requests[1].searchParams.get("company_name"),
    "eq." + baseJob().company_name,
  );
  assert.equal(all(tree, (node) => node.type === "job-card").length, 6);
});

test("trust guidance, scam warning and WhatsApp integration remain visible without blank ad blocks", async () => {
  const f = await fixture(),
    tree = f.render(),
    content = text(tree);
  assert.match(content, /Beware of recruitment scams/);
  assert.match(content, /does not guarantee an offer/);
  assert.ok(
    all(
      tree,
      (node) =>
        node.type === "a" &&
        node.props.href === "https://whatsapp.com/channel/0029VbCFVJ7BA1euBgf2UV34",
    ).length,
  );
  const slots = all(tree, (node) => node.type === "advertising-slot");
  assert.equal(slots.length, 0, "Short articles have no advertising layout requests");
  assert.equal(all(tree, (node) => node.props?.["data-ad-slot"]).length, 0);
});

test("browser and SSR render the same content without browser globals during SSR", async () => {
  const browser = await fixture(),
    server = await fixture({ browser: false });
  assert.deepEqual(plain(browser.render()), plain(server.render()));
});

test("all job-details regressions stayed offline", () => {
  assert.equal(networkCalls, 0);
});
