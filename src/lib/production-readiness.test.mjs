// Offline synthetic fixtures only. No live requests, database or browser storage.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { loadBlog, production, development } from "./blog/test-support.mjs";

const html = await loadBlog("lib/sanitize-html.ts");
const vacancy = await loadBlog("lib/vacancy.ts");
const seo = await loadBlog("lib/seo-schema.ts");
const social = await loadBlog("lib/social-profiles.ts");
const source = (file) => readFileSync(new URL("../" + file, import.meta.url), "utf8");
const plain = (value) => JSON.parse(JSON.stringify(value));

test("rich text rejects literal, entity-encoded, control and nested unsafe link schemes", () => {
  for (const href of [
    "javascript:void(0)",
    "java&#x73;cript:void(0)",
    "&#106;avascript:void(0)",
    "javascript&colon;void(0)",
    "java&Tab;script:void(0)",
    "java&#10;script:void(0)",
    "data:text/html,test",
    "vbscript:test",
    "file:///test",
    "//example.invalid/",
    "/\\example.invalid/",
    "javascript%3avoid(0)",
    "&amp;#106;avascript:void(0)",
    "https://user:pass@example.invalid/",
  ])
    assert.doesNotMatch(
      html.sanitizeHtml(`<a href="${href}" onclick="bad()">Keep text</a>`),
      /href=|onclick=/,
    );
});
test("safe links and typography survive without duplicate or unsafe target attributes", () => {
  const safe = html.sanitizeHtml(
    '<p>AT&amp;T &ndash; ₹499</p><a href="https://example.invalid/?a=1&amp;b=2" target="_blank" rel="opener" href="javascript:bad()">Source</a><a href="/jobs">Jobs</a><a href="#skills">Skills</a>',
  );
  assert.match(safe, /AT&amp;T &ndash; ₹499/);
  assert.match(safe, /a=1&amp;b=2/);
  assert.match(safe, /rel="noopener noreferrer"/);
  assert.doesNotMatch(safe, /rel="opener"|javascript:/);
  assert.equal(html.sanitizeHtml(safe), safe);
});
test("malformed markup, namespaces and raw-text elements never pass original markup through", () => {
  for (const input of [
    '<svg><a onload="bad()">bad</a></svg><p>Safe</p>',
    "<math><mtext><img src=x onerror=bad()></mtext></math>",
    "<textarea><script>bad()</script></textarea>",
    "<script>unclosed",
    "<scr<script>ipt>alert(1)</script>",
    '<p title="<img src=x onerror=bad()>">Safe</p>',
    '<a href="https://example.invalid/" title="&#34; onmouseover=bad()">Link</a>',
  ]) {
    const output = html.sanitizeHtml(input);
    assert.doesNotMatch(output, /<(?:script|svg|math|img|textarea)\b/i);
    const attributeNames = output.replace(/"[^"]*"|'[^']*'/g, '""');
    assert.doesNotMatch(attributeNames, /<[^>]+\s(?:on\w+|src)\s*=/i);
    assert.equal(html.sanitizeHtml(output), output);
  }
});
test("date-only vacancy deadlines include the entire Indian calendar date", () => {
  const closing = Date.parse("2026-12-23T18:29:59.999Z");
  assert.equal(vacancy.vacancyDeadline("2026-12-23"), closing);
  assert.equal(vacancy.vacancyOpen("2026-12-23", closing), true);
  assert.equal(vacancy.vacancyOpen("2026-12-23", closing + 1), false);
  assert.equal(vacancy.indiaDate(closing + 1), "2026-12-24");
  assert.equal(vacancy.vacancyOpen(null, closing), true);
  for (const invalid of ["invalid", "2026-02-30", "2026-13-01", "2026-12-23T12:00:00Z"])
    assert.equal(vacancy.vacancyOpen(invalid, closing), false);
});
test("active-vacancy filtering composes with search using a single logical filter", () => {
  const now = Date.parse("2026-12-23T12:00:00Z");
  assert.equal(
    vacancy.activeVacancyFilter(undefined, now),
    "last_date.is.null,last_date.gte.2026-12-23",
  );
  assert.equal(
    vacancy.activeVacancyFilter("job_title.imatch.test", now),
    "and(or(last_date.is.null,last_date.gte.2026-12-23),or(job_title.imatch.test))",
  );
});

test("all public job collections and counts apply deadline filters; company archives keep identity only", async () => {
  const requests = [];
  const sdk = createClient("https://jobs.example.invalid", "sb_publishable_offline_only", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input, init) => {
        const request = new Request(input, init);
        requests.push(new URL(request.url));
        return new Response(request.method === "HEAD" ? null : "[]", {
          headers: { "Content-Type": "application/json", "Content-Range": "*/0" },
        });
      },
    },
  });
  const queries = await loadBlog("lib/job-queries.ts", {
    definitions: {
      "@tanstack/react-query": { queryOptions: (value) => value },
      "@/integrations/supabase/client": { supabase: sdk },
      "@/lib/job-search": {
        normalizeJobSearch: (value) => ({ sort: "newest", ...value }),
        jobSortOrder: () => ({ column: "created_at", ascending: false }),
        literalJobTextFilter: () => '"test"',
      },
    },
  });
  for (const query of [
    queries.latestJobsQuery,
    queries.trendingJobsQuery,
    queries.featuredCompaniesQuery,
    queries.categoryJobsQuery("one"),
    queries.allPublishedJobsQuery,
    queries.categoryCountsQuery,
    queries.categoryPublishedCountQuery("one"),
    queries.jobsListQuery({ page: 1, q: "test" }),
  ])
    await query.queryFn();
  for (const url of requests.filter((url) => url.pathname.endsWith("/jobs"))) {
    assert.equal(url.searchParams.get("is_published"), "eq.true");
    assert.match(url.searchParams.get("or"), /last_date.is.null,last_date.gte.\d{4}-\d{2}-\d{2}/);
    assert.equal(url.searchParams.getAll("or").length, 1);
  }
  const archived = {
    id: "one",
    slug: "archived",
    company_name: "Example",
    company_logo: null,
    job_title: "Historical role",
    created_at: "2020-01-01",
    last_date: "2020-01-01",
  };
  const company = queries.companyJobsPage([archived], "example", { page: 1 }, []);
  assert.equal(company.company.name, "Example");
  assert.equal(company.items.length, 0);
  assert.equal(company.total, 0);
});
test("experience parsing accepts explicit durations and rejects graduation years and bare numbers", () => {
  for (const text of [
    "2025, 2026",
    "2026 graduates",
    "2025 batch with 2 years",
    "2",
    "B.Tech 2024",
    "unknown",
    "1001 years",
  ])
    assert.equal(seo.parseExperienceMonths(text), null);
  for (const [text, expected] of [
    ["Freshers", 0],
    ["0-2 years", 0],
    ["2+ yrs", 24],
    ["Minimum 3 years", 36],
    ["6 months", 6],
  ])
    assert.equal(seo.parseExperienceMonths(text), expected);
  assert.deepEqual(plain(seo.detectEmploymentType("Software Developer")), []);
  assert.deepEqual(plain(seo.detectEmploymentType("Full-time developer")), ["FULL_TIME"]);
});
const job = {
  id: "fictional",
  slug: "fictional",
  job_title: "Developer",
  company_name: "Fictional Company",
  company_logo: null,
  job_description: "Fictional role",
  location: "Pune, Maharashtra",
  experience: "2025, 2026",
  salary: null,
  created_at: "2026-12-01",
  last_date: "2026-12-23",
  apply_link: "https://example.invalid/",
};
test("JobPosting omits unsupported employment, experience and employer logos; expires without modifying content", () => {
  const open = seo.jobPostingSchema(job, Date.parse("2026-12-23T12:00:00Z"));
  assert.equal(open.employmentType, undefined);
  assert.equal(open.experienceRequirements, undefined);
  assert.equal(open.hiringOrganization.logo, undefined);
  assert.equal(open.title, job.job_title);
  assert.equal(open.validThrough, "2026-12-23T18:29:59.999Z");
  assert.equal(seo.jobPostingSchema(job, Date.parse("2026-12-24T00:00:00Z")), null);
  assert.equal(job.last_date, "2026-12-23");
});
test("website and organization metadata use the same approved public social profiles", () => {
  assert.deepEqual(plain(seo.organizationSchema().sameAs), Object.values(social.SOCIAL_URLS));
  for (const file of ["components/Footer.tsx", "routes/contact.tsx"])
    assert.match(source(file), /SOCIAL_URLS/);
  assert.doesNotMatch(source("routes/index.tsx"), /You'll get daily job alerts/);
});

async function server(env, dynamic) {
  const logs = [];
  const module = await loadBlog("server.ts", {
    env,
    definitions: {
      "./lib/error-capture": { consumeLastCapturedError: () => new Error("PRIVATE_CONTENT") },
      "./lib/error-page": { renderErrorPage: () => "Service unavailable" },
    },
    globals: { console: { error: (...args) => logs.push(args) } },
    dynamic,
  });
  return { fetch: module.default.fetch, logs };
}
test("Salary Calculator direct access is denied in production and outside exact development origin", async () => {
  for (const [env, origin] of [
    [production, "https://careeralerts.co.in"],
    [production, "http://127.0.0.1:8080"],
    [development, "http://localhost:8080"],
    [development, "http://127.0.0.1:9999"],
  ]) {
    let invoked = false;
    const app = await server(env, () => {
      invoked = true;
      throw Error("Unexpected SSR");
    });
    const response = await app.fetch(new Request(origin + "/tools/in-hand-salary-calculator"));
    assert.equal(response.status, 404);
    assert.match(response.headers.get("X-Robots-Tag"), /noindex/);
    assert.match(response.headers.get("Content-Security-Policy"), /connect-src 'none'/);
    assert.equal(invoked, false);
  }
});
test("server failures emit only fixed diagnostics without private errors, stacks or URLs", async () => {
  const app = await server(production, () => ({
    default: {
      fetch: () => {
        throw Error("PRIVATE_CONTENT secret URL stack");
      },
    },
  }));
  const response = await app.fetch(new Request("https://example.invalid/"));
  assert.equal(response.status, 500);
  assert.equal(app.logs.length, 1);
  assert.doesNotMatch(
    JSON.stringify(app.logs) + (await response.text()),
    /PRIVATE_CONTENT|secret URL|stack/,
  );
});

test("development public responses retain noindex while production preserves upstream directives", async () => {
  for (const env of [development, production]) {
    const app = await server(env, () => ({
      default: {
        fetch: () => new Response("Public", { headers: { "X-Robots-Tag": "noindex, follow" } }),
      },
    }));
    const response = await app.fetch(new Request("http://127.0.0.1:8080/"));
    assert.match(response.headers.get("X-Robots-Tag"), /noindex/);
    if (env.DEV) assert.match(response.headers.get("X-Robots-Tag"), /nofollow/);
    else assert.equal(response.headers.get("X-Robots-Tag"), "noindex, follow");
  }
});

async function sitemap({ error = false, incomplete = false } = {}) {
  const requests = [];
  const client = createClient("https://sitemap.example.invalid", "sb_publishable_offline_only", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input, init) => {
        const url = new URL(new Request(input, init).url);
        requests.push(url);
        if (error) return Response.json({ message: "PRIVATE_DATABASE_ERROR" }, { status: 500 });
        const rows = url.pathname.endsWith("/jobs")
          ? [
              {
                slug: "fictional",
                updated_at: "2026-12-01",
                company_name: "Example",
                category_id: "one",
              },
            ]
          : [{ id: "one", slug: "example" }];
        return Response.json(rows, {
          headers: { "Content-Range": "0-0/" + (incomplete ? "2" : "1") },
        });
      },
    },
  });
  const module = await loadBlog("routes/sitemap[.]xml.ts", {
    env: production,
    definitions: { "@tanstack/react-router": { createFileRoute: () => (options) => options } },
    dynamic: (name) =>
      name === "@/lib/sitemap-client.server" ? { sitemapReadClient: () => client } : undefined,
  });
  return { response: await module.Route.server.handlers.GET(), requests };
}
test("sitemap fails with non-cacheable 503 on database errors or incomplete results", async () => {
  for (const options of [{ error: true }, { incomplete: true }]) {
    const { response } = await sitemap(options);
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.doesNotMatch(await response.text(), /PRIVATE_DATABASE_ERROR|<urlset/);
  }
});
test("successful sitemap uses active-vacancy filtering and retains release exclusions", async () => {
  const { response, requests } = await sitemap();
  assert.equal(response.status, 200);
  assert.match(
    requests.find((url) => url.pathname.endsWith("/jobs")).searchParams.get("or"),
    /last_date.is.null,last_date.gte./,
  );
  const text = await response.text();
  assert.match(text, /\/jobs\/fictional/);
  assert.doesNotMatch(text, /\/blog|\/dashboard|\/career-services|\/tools\/in-hand/);
});
test("robots allows noindex discovery without claiming to protect private records", () => {
  const robots = readFileSync(new URL("../../public/robots.txt", import.meta.url), "utf8");
  assert.doesNotMatch(robots, /Disallow:\s*\/(?:auth|admin)/);
  assert.match(robots, /Sitemap: https:\/\/careeralerts.co.in\/sitemap.xml/);
  assert.match(source("server.ts"), /protectAdminResponse/);
});
