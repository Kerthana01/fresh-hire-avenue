// Offline development integration: synthetic requests and existing local content, no database.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import * as icons from "lucide-react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadBlog, development, production, localUrl, source } from "./test-support.mjs";

const originalFetch = globalThis.fetch;
let requests = 0;
globalThis.fetch = () => {
  requests++;
  throw Error("Offline homepage checks forbid network");
};
after(() => {
  globalThis.fetch = originalFetch;
  assert.equal(requests, 0);
});

const registry = await loadBlog("lib/blog/catalogue.server.ts");
const release = await loadBlog("lib/blog/release.ts");
const selected = registry.getBlogHomepage(development, localUrl);
const plain = (value) => JSON.parse(JSON.stringify(value));
const definitions = {
  react: React,
  "react/jsx-runtime": jsxRuntime,
  "lucide-react": icons,
  "@tanstack/react-router": {
    Link: ({
      to,
      hash,
      params,
      search: _search,
      activeProps: _activeProps,
      activeOptions: _activeOptions,
      children,
      ...props
    }) =>
      React.createElement(
        "a",
        {
          ...props,
          href: params?.slug ? to.replace("$slug", params.slug) : to + (hash ? "#" + hash : ""),
          "data-spa": "true",
        },
        children,
      ),
    useNavigate: () => () => {},
    useRouterState: ({ select }) =>
      select({ location: { pathname: "/blog/ats-friendly-resume-for-freshers" } }),
  },
  "@tanstack/react-query": {
    useQuery: () => ({ data: [] }),
    useSuspenseQuery: () => ({ data: [] }),
  },
  "@/lib/theme": { useTheme: () => ({ theme: "light", toggle() {} }) },
  "@/lib/auth": { useAuth: () => ({ user: null, isAdmin: false }) },
  "@/integrations/supabase/client": { supabase: {} },
  "@/lib/supabase-dev-guard": { getSupabaseRuntimeMode: () => ({ development: false }) },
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
    ["Sheet", "SheetContent", "SheetTitle", "SheetTrigger"].map((key) => [
      key,
      ({ children }) => children,
    ]),
  ),
  "@/components/advertising/AdSlot": { AdSlot: () => null },
  "@/components/services/ProfessionalServicesSection": {
    ProfessionalServicesSection: () =>
      React.createElement("div", { "data-services-preview": true }),
  },
  "@/components/JobCard": { JobCard: () => null },
  "@/components/CompanyLogo": { CompanyLogo: () => null },
  "@/lib/job-queries": {
    latestJobsQuery: { name: "latest" },
    trendingJobsQuery: { name: "trending" },
    categoryCountsQuery: { name: "categories" },
    featuredCompaniesQuery: { name: "companies" },
  },
  "@/lib/seo-schema": { websiteSchema: () => ({}), safeJsonLd: JSON.stringify },
  sonner: { toast: {} },
};

async function homepage(env = development, { fail = false } = {}) {
  let data;
  const calls = { jobs: [], blog: 0 };
  const m = await loadBlog("routes/index.tsx", {
    env,
    definitions: {
      ...definitions,
      "@tanstack/react-router": {
        ...definitions["@tanstack/react-router"],
        createFileRoute: () => (options) => ({ ...options, useLoaderData: () => data }),
      },
    },
    dynamic: (name) => {
      assert.equal(name, "@/lib/blog/queries");
      return {
        getBlogHomepageFn: async () => {
          calls.blog++;
          if (fail) throw Error("SYNTHETIC_INTERNAL_FAILURE");
          return plain(registry.getBlogHomepage(env, localUrl));
        },
      };
    },
  });
  data = await m.Route.loader({
    context: {
      queryClient: {
        ensureQueryData: async (query) => {
          calls.jobs.push(query.name);
          return [];
        },
      },
    },
  });
  return { data, calls, html: renderToStaticMarkup(React.createElement(m.Route.component)) };
}
const blogSection = (html) =>
  html.match(/<section id="career-resources-blog"[\s\S]*?<\/section>/)?.[0];
const blogLinks = (html) =>
  [...html.matchAll(/<a\b[^>]*href="\/blog(?:\/[^"?]*)?"[^>]*>[\s\S]*?<\/a>/g)].map(
    (match) => match[0],
  );
async function renderComponent(file, name, env = development, props) {
  const m = await loadBlog(file, { env, definitions });
  return renderToStaticMarkup(React.createElement(m[name], props));
}

test("homepage editorial selection contains only the three requested metadata records in stable order", () => {
  assert.deepEqual(plain(selected.map((a) => a.id)), [
    "blog-resume-freshers",
    "blog-weekly-search",
    "blog-fake-offers",
  ]);
  for (const a of selected) {
    const original = registry.getBlogArticle(development, localUrl, a.slug);
    assert.equal(a.readingMinutes, original.readingMinutes);
    assert.equal(a.title, original.article.title);
    assert.equal(a.summary, original.article.summary);
    for (const key of ["sections", "references", "relatedIds"]) assert.equal(key in a, false);
    for (const key of ["authorId", "publishedAt", "revisedAt", "reviewedAt"])
      assert.equal(a[key], null);
    assert.equal(a.reviewStatus, "draft");
    assert.equal(a.publicReleaseApproved, false);
  }
});

test("homepage SSR displays three readable preview cards, attribution, reading time and working article links", async () => {
  const { html } = await homepage(),
    section = blogSection(html);
  assert.ok(section);
  assert.equal((section.match(/<article\b/g) ?? []).length, 3);
  assert.match(section, /Career Resources &amp; Blog/);
  assert.match(section, /AI-assisted drafts/);
  assert.match(section, /Unpublished/);
  assert.match(section, /personal content review and approval/);
  assert.equal((section.match(/Editorial responsibility: Kerthana/g) ?? []).length, 3);
  assert.equal((section.match(/Content approval pending/g) ?? []).length, 3);
  const links = blogLinks(section);
  assert.equal(links.length, 4);
  for (const a of selected) {
    assert.ok(section.includes(a.title));
    assert.ok(section.includes(a.summary));
    assert.ok(section.includes("About " + a.readingMinutes + " min"));
    const link = links.find((item) => item.includes('href="/blog/' + a.slug + '"'));
    assert.match(link, /Read Article/);
    assert.doesNotMatch(link, /data-spa|prefetch|preload|<button/);
  }
  assert.ok(
    links.some((link) => link.includes('href="/blog"') && link.includes("View All Articles")),
  );
  assert.doesNotMatch(section, /Written by Kerthana|Reviewed by Kerthana|<time|<iframe|<script/);
});

test("adding article previews preserves the existing homepage sections and salary activation", async () => {
  const { html, calls, data } = await homepage();
  assert.deepEqual(calls.jobs, ["latest", "trending", "categories", "companies"]);
  assert.equal(calls.blog, 1);
  assert.equal(data.blogArticles.length, 3);
  for (const id of ["career-tools", "latest-jobs", "companies", "career-resources", "newsletter"])
    assert.ok(html.includes('id="' + id + '"'));
  assert.match(html, /data-services-preview/);
  assert.match(html, /Calculate Your Salary/);
  assert.match(html, /Check Your Resume/);
  assert.match(html, /Create Cover Letter/);
  assert.match(html, /Start Preparing/);
});

test("an unavailable optional article request cannot fail the homepage or fabricate cards", async () => {
  const { html, data } = await homepage(development, { fail: true });
  assert.equal(data.blogArticles.length, 0);
  const section = blogSection(html);
  assert.match(section, /Article previews could not be loaded/);
  assert.doesNotMatch(section, /<article\b|SYNTHETIC_INTERNAL_FAILURE/);
  assert.match(html, /Calculate Your Salary/);
});

test("desktop, mobile and footer Blog links open fresh documents and show preview status", async () => {
  const header = await renderComponent("components/Header.tsx", "Header");
  const footer = await renderComponent("components/Footer.tsx", "Footer");
  assert.equal(blogLinks(header).length, 2);
  assert.equal(blogLinks(footer).length, 1);
  for (const link of [...blogLinks(header), ...blogLinks(footer)]) {
    assert.match(link, /Editorial previews/);
    assert.doesNotMatch(link, /data-spa|prefetch|preload/);
  }
  for (const link of blogLinks(header)) assert.match(link, /aria-current="location"/);
});

for (const [name, mode] of [
  ["production", production],
  ["production build with development mode", { DEV: false, PROD: true, MODE: "development" }],
  ["conflicting flags", { DEV: true, PROD: true, MODE: "development" }],
  ["staging", { DEV: true, PROD: false, MODE: "staging" }],
  ["missing flags", { MODE: "development" }],
  ["unknown mode", {}],
])
  test("homepage and navigation remain disabled: " + name, async () => {
    const { html, data, calls } = await homepage(mode);
    assert.equal(blogSection(html), undefined);
    assert.equal(data.blogArticles.length, 0);
    assert.equal(calls.blog, 0);
    assert.equal(blogLinks(html).length, 0);
    assert.equal(
      blogLinks(await renderComponent("components/Header.tsx", "Header", mode)).length,
      0,
    );
    assert.equal(
      blogLinks(await renderComponent("components/Footer.tsx", "Footer", mode)).length,
      0,
    );
    assert.equal(
      await renderComponent(
        "components/blog/HomepageBlogSection.tsx",
        "HomepageBlogSection",
        mode,
        { articles: selected },
      ),
      "",
    );
    assert.equal(registry.getBlogHomepage(mode, localUrl).length, 0);
    assert.equal(release.blogNavigationPreviewAllowed(mode), false);
  });

test("homepage metadata retrieval still requires the approved local development destination", () => {
  for (const url of [
    new URL("https://careeralerts.co.in/"),
    new URL("http://example.invalid:8080/"),
    new URL("http://127.0.0.1:8081/"),
    new URL("https://127.0.0.1:8080/"),
  ])
    assert.equal(registry.getBlogHomepage(development, url).length, 0);
  assert.ok(Object.values(release.BLOG_RELEASE).every((value) => value === false));
});

test("public publication, sitemap inclusion and advertising are not enabled by local navigation", async () => {
  assert.doesNotMatch(source("routes/sitemap[.]xml.ts"), /['"]\/blog/);
  const policy = await loadBlog("lib/advertising/policy.ts");
  assert.equal(policy.placementForPath("/blog"), null);
  for (const a of selected) {
    assert.equal(policy.placementForPath("/blog/" + a.slug), "blog-article");
    assert.equal(
      policy.canPreviewAdvertisement({
        environment: development,
        hostname: "127.0.0.1",
        pathname: "/blog/" + a.slug,
        hasSearch: false,
        responseStatus: 200,
        placement: "blog-article",
        content: {
          status: "ready",
          substantive: true,
          articleBreakCount: 3,
          published: false,
          reviewed: false,
        },
        session: "anonymous",
        consent: { status: "unknown" },
        now: 0,
      }),
      false,
    );
  }
  for (const file of ["components/blog/HomepageBlogSection.tsx", "routes/index.tsx"])
    assert.doesNotMatch(source(file), /content\/blog\/articles|catalogue\.server/);
});
