import assert from "node:assert/strict";
import { after, test } from "node:test";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import * as Router from "@tanstack/react-router";
import * as icons from "lucide-react";
import { createRequestHandler, defaultRenderHandler } from "@tanstack/react-router/ssr/server";
import { loadBlog, development, production, localUrl } from "./test-support.mjs";
const originalFetch = globalThis.fetch;
let requests = 0;
globalThis.fetch = () => {
  requests++;
  throw Error("Offline SSR tests forbid network");
};
after(() => {
  globalThis.fetch = originalFetch;
  assert.equal(requests, 0);
});
const registry = await loadBlog("lib/blog/catalogue.server.ts");
const seo = await loadBlog("lib/blog/seo.ts");
const summaries = registry.getBlogCollection(development, localUrl, { page: 1 }).articles;
test("all draft metadata is unique, canonical and noindex without fabricated Article markup", () => {
  const heads = summaries.map((s) =>
    seo.blogHead(registry.getBlogArticle(development, localUrl, s.slug).article),
  );
  assert.equal(new Set(heads.map((h) => h.meta[0].title)).size, 7);
  assert.equal(new Set(heads.map((h) => h.meta[1].content)).size, 7);
  for (const [i, h] of heads.entries()) {
    assert.equal(h.links[0].href, "https://careeralerts.co.in/blog/" + summaries[i].slug);
    assert.equal(h.meta.find((m) => m.name === "robots").content, "noindex, nofollow");
    assert.equal(h.scripts.length, 1);
    assert.equal(JSON.parse(h.scripts[0].children)["@type"], "BreadcrumbList");
    assert.doesNotMatch(
      h.scripts[0].children,
      /datePublished|dateModified|Person|Review|AggregateRating/,
    );
  }
});
test("BlogPosting requires actual approval and confirmed attribution; absent dates are omitted", () => {
  const draft = registry.getBlogArticle(development, localUrl, summaries[0].slug).article;
  assert.equal(seo.approvedArticleSchema(draft, []), null);
  const a = {
    ...draft,
    reviewStatus: "approved",
    publicReleaseApproved: true,
    authorId: "test",
    publishedAt: "2026-12-15",
    reviewedAt: "2026-12-15",
  };
  assert.equal(seo.approvedArticleSchema(a, []), null);
  const schema = seo.approvedArticleSchema(a, [
    {
      id: "test",
      name: "Synthetic author",
      url: "https://example.invalid/author",
      confirmed: true,
    },
  ]);
  assert.equal(schema["@type"], "BlogPosting");
  assert.equal(schema.author.name, "Synthetic author");
  assert.equal(schema.datePublished, "2026-12-15");
  assert.equal("dateModified" in schema, false);
  assert.equal("image" in schema, false);
  assert.equal("aggregateRating" in schema, false);
});
test("JSON-LD escapes script-breaking titles and preview headers remain restrictive", () => {
  const a = registry.getBlogArticle(development, localUrl, summaries[0].slug).article;
  const h = seo.blogHead({ ...a, title: "</script><script>SYNTHETIC</script>" });
  assert.doesNotMatch(h.scripts[0].children, /<\/script>/i);
  assert.ok(JSON.parse(h.scripts[0].children));
  assert.equal(seo.blogPreviewHeaders()["Cache-Control"], "no-store");
});

async function routes(env) {
  const definitions = {
    react: React,
    "react/jsx-runtime": jsxRuntime,
    "lucide-react": icons,
    "@tanstack/react-router": { ...Router, createFileRoute: () => (options) => options },
    "@/components/ui/button": {
      Button: (props) => React.createElement("button", props, props.children),
    },
    "@/components/ui/input": { Input: (props) => React.createElement("input", props) },
    "@/lib/blog/queries": {
      getBlogCollectionFn: async ({ data }) =>
        JSON.parse(JSON.stringify(registry.getBlogCollection(env, localUrl, data))),
      getBlogArticleFn: async ({ data }) =>
        JSON.parse(JSON.stringify(registry.getBlogArticle(env, localUrl, data))),
    },
  };
  const parent = (await loadBlog("routes/blog.tsx", { definitions, env })).Route;
  const detail = (await loadBlog("routes/blog.$slug.tsx", { definitions, env })).Route;
  return { parent, detail, definitions };
}
async function render(slug, env = development) {
  const { parent, detail, definitions } = await routes(env);
  let loaded;
  const component = (await loadBlog("components/blog/BlogArticle.tsx", { definitions }))
    .BlogArticle;
  const root = Router.createRootRoute({
    head: () => ({ meta: [{ name: "author", content: "Career Alerts" }] }),
    component: () =>
      React.createElement(
        "html",
        null,
        React.createElement("head", null, React.createElement(Router.HeadContent)),
        React.createElement("body", null, React.createElement(Router.Outlet)),
      ),
  });
  const blog = Router.createRoute({ ...parent, getParentRoute: () => root, path: "blog" });
  const article = Router.createRoute({
    ...detail,
    getParentRoute: () => blog,
    path: "$slug",
    loader: async (ctx) => {
      loaded = await detail.loader(ctx);
      return loaded;
    },
    component: () => React.createElement(component, { data: loaded }),
  });
  return createRequestHandler({
    createRouter: () =>
      Router.createRouter({
        routeTree: root.addChildren([blog.addChildren([article])]),
        isServer: true,
      }),
    request: new Request("http://127.0.0.1:8080/blog/" + slug),
  })(defaultRenderHandler);
}
for (const summary of summaries)
  test("real TanStack SSR renders requested article: " + summary.slug, async () => {
    const response = await render(summary.slug);
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.ok(
      html.includes(summary.title.replaceAll("&", "&amp;").replaceAll("'", "&#x27;")) ||
        html.includes(summary.title),
    );
    assert.match(html, /Author attribution pending/);
    assert.match(html, /Editorial responsibility/);
    assert.match(html, /Founder of Career Alerts/);
    assert.match(
      html,
      /Kerthana is the founder of Career Alerts, a career resource platform focused on job opportunities, career guidance and professional development for job seekers\./,
    );
    assert.match(html, /Editorial responsibility is distinct from sole authorship/);
    assert.match(html, /does not confirm personal review or content approval of this article/);
    assert.match(html, /AI-assisted draft/);
    assert.match(html, /Unpublished editorial preview/);
    assert.match(html, /completed-review dates remain unassigned/);
    assert.doesNotMatch(html, /Written by Kerthana|Reviewed by Kerthana/);
    assert.doesNotMatch(html, /<meta[^>]+name="author"[^>]+content="Career Alerts"/);
    assert.match(html, /Not published/);
    assert.match(html, /References consulted/);
    const requested = registry.getBlogArticle(development, localUrl, summary.slug).article;
    assert.ok(html.includes(requested.sections[0].heading));
    assert.match(response.headers.get("X-Robots-Tag"), /noindex/);
  });
for (const [slug, env] of [
  ["does-not-exist", development],
  ["__proto__", development],
  [summaries[0].slug, production],
])
  test("real HTTP 404 for unavailable article: " + slug + ":" + env.MODE, async () => {
    const response = await render(slug, env);
    assert.equal(response.status, 404);
    const html = await response.text();
    assert.doesNotMatch(html, /An ATS-friendly resume makes relevant information/);
  });
test("real index loader requests metadata and reports production ineligibility as not found", async () => {
  const { definitions } = await routes(development);
  const index = (await loadBlog("routes/blog.index.tsx", { definitions })).Route;
  const result = await index.loader({ deps: { page: 1 } });
  assert.equal(result.articles.length, 7);
  assert.equal("sections" in result.articles[0], false);
  const prodRoutes = await routes(production);
  const prodIndex = (
    await loadBlog("routes/blog.index.tsx", {
      definitions: prodRoutes.definitions,
      env: production,
    })
  ).Route;
  await assert.rejects(
    () => prodIndex.loader({ deps: { page: 1 } }),
    (error) => Router.isNotFound(error),
  );
});
