import assert from "node:assert/strict";
import { after, test } from "node:test";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import { loadBlog, source, development, production, localUrl } from "./test-support.mjs";
const originalFetch = globalThis.fetch;
let requests = 0;
globalThis.fetch = () => {
  requests++;
  throw Error("Blog privacy tests forbid network");
};
after(() => {
  globalThis.fetch = originalFetch;
  assert.equal(requests, 0);
});
const registry = await loadBlog("lib/blog/catalogue.server.ts");
const data = registry.getBlogCollection(development, localUrl, { page: 1 });
async function server(env = development, { status = 200, fail = false, robots } = {}) {
  const calls = [];
  const m = await loadBlog("server.ts", {
    env,
    definitions: {
      "./lib/error-capture": { consumeLastCapturedError: () => null },
      "./lib/error-page": { renderErrorPage: () => "Unavailable" },
    },
    dynamic: (name) =>
      name === "@tanstack/react-start/server-entry"
        ? {
            default: {
              fetch(request) {
                calls.push(request);
                if (fail) throw Error("SYNTHETIC_PRIVATE_ERROR");
                return new Response("Synthetic rendered article", {
                  status,
                  headers: robots ? { "X-Robots-Tag": robots } : {},
                });
              },
            },
          }
        : undefined,
  });
  return {
    calls,
    request: (path = "/blog", init = {}, origin = "http://127.0.0.1:8080") =>
      m.default.fetch(new Request(origin + path, init), {}, {}),
  };
}
test("HTTP wrapper protects successful local previews and preserves upstream robots restrictions", async () => {
  const s = await server(development, { robots: "noindex, noarchive" }),
    r = await s.request("/blog");
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("Cache-Control"), "no-store");
  assert.match(r.headers.get("X-Robots-Tag"), /noarchive/);
  assert.match(r.headers.get("X-Robots-Tag"), /noindex/);
  assert.match(r.headers.get("Content-Security-Policy"), /script-src 'self' 'unsafe-inline'/);
  assert.equal(r.headers.get("Referrer-Policy"), "no-referrer");
});
test("production, wrong host/port and body-bearing requests cannot reach preview SSR", async () => {
  const prod = await server(production);
  assert.equal((await prod.request("/blog")).status, 404);
  assert.equal(prod.calls.length, 0);
  const dev = await server();
  for (const origin of [
    "http://127.0.0.1:8081",
    "http://example.invalid:8080",
    "https://127.0.0.1:8080",
  ])
    assert.equal((await dev.request("/blog", {}, origin)).status, 404);
  assert.equal((await dev.request("/blog", { method: "POST", body: "SYNTHETIC" })).status, 405);
  assert.equal(dev.calls.length, 0);
});
test("HEAD, canonical redirects and sanitized preview failures preserve noindex/no-store", async () => {
  const s = await server();
  assert.equal((await s.request("/blog", { method: "HEAD" })).status, 200);
  const redirect = await s.request("/BLOG/?category=resume-writing");
  assert.equal(redirect.status, 303);
  assert.equal(redirect.headers.get("Location"), "/blog?category=resume-writing");
  for (const fixture of [
    await server(development, { fail: true }),
    await server(development, { status: 500 }),
  ]) {
    const response = await fixture.request("/blog");
    assert.equal(response.status, 500);
    assert.doesNotMatch(await response.text(), /SYNTHETIC_PRIVATE_ERROR/);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
  }
});
test("public server functions return only gated metadata or one requested article", async () => {
  const headers = [];
  const createServerFn = ({ method }) => {
    assert.equal(method, "GET");
    return {
      inputValidator(validator) {
        return {
          handler(fn) {
            return async ({ data } = {}) => fn({ data: validator(data) });
          },
        };
      },
    };
  };
  for (const env of [development, production]) {
    const m = await loadBlog("lib/blog/queries.ts", {
      env,
      definitions: { "@tanstack/react-start": { createServerFn } },
      dynamic: (name) =>
        name === "@tanstack/react-start/server"
          ? { getRequestUrl: () => localUrl, setResponseHeader: (...args) => headers.push(args) }
          : undefined,
    });
    const collection = await m.getBlogCollectionFn({ data: { page: 1 } });
    const article = await m.getBlogArticleFn({ data: data.articles[0].slug });
    const homepage = await m.getBlogHomepageFn();
    if (env.PROD) {
      assert.equal(collection, null);
      assert.equal(article, null);
      assert.equal(homepage.length, 0);
    } else {
      assert.equal(collection.articles.length, 7);
      assert.equal("sections" in collection.articles[0], false);
      assert.equal(article.article.id, data.articles[0].id);
      assert.equal(homepage.length, 3);
      assert.ok(homepage.every((item) => !("sections" in item) && !("references" in item)));
    }
  }
  assert.ok(headers.some(([name, value]) => name === "Cache-Control" && value === "no-store"));
});
test("typed article blocks render hostile examples as text, never HTML or active scripts", async () => {
  const m = await loadBlog("components/blog/ArticleBody.tsx", {
    definitions: {
      react: React,
      "react/jsx-runtime": jsxRuntime,
      "lucide-react": { ArrowUpRight: "span" },
    },
  });
  const html = renderToStaticMarkup(
    React.createElement(m.ArticleBody, {
      sectionId: "test",
      blocks: [
        { type: "paragraph", text: "<script>SYNTHETIC</script>" },
        { type: "code", caption: "Example", text: "<img src=x onerror=alert(1)>" },
        {
          type: "link",
          label: "Unsafe",
          description: "not rendered as link",
          href: "javascript:alert(1)",
        },
      ],
    }),
  );
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script|<img|javascript:|onerror="/);
});
test("blog feature contains no live advertising, telemetry, personal forms, persistence or practice provider", () => {
  for (const path of [
    "components/blog/BlogIndex.tsx",
    "components/blog/ArticleCard.tsx",
    "components/blog/BlogArticle.tsx",
    "components/blog/ArticleBody.tsx",
    "components/blog/HomepageBlogSection.tsx",
    "lib/blog/queries.ts",
    "lib/blog/catalogue.server.ts",
  ])
    assert.doesNotMatch(
      source(path),
      /localStorage|sessionStorage|indexedDB|console\.|sendBeacon|supabase|PracticeProvider|dangerouslySetInnerHTML|adsbygoogle|gtag|reportLovableError/,
    );
  assert.doesNotMatch(source("lib/blog/queries.ts"), /method: "POST"/);
  assert.match(
    source("components/blog/BlogArticle.tsx"),
    /published:\s*article.publicReleaseApproved/,
  );
  assert.match(source("components/blog/BlogArticle.tsx"), /article.reviewStatus === "approved"/);
  assert.doesNotMatch(
    source("components/blog/BlogIndex.tsx"),
    /q:\s*keyword|search:\s*\{[^}]*keyword/,
  );
});
test("draft registry is imported only from server handlers, with no static client/body imports", () => {
  const queries = source("lib/blog/queries.ts");
  assert.match(queries, /\.handler\(async[\s\S]*import\("\.\/catalogue\.server"\)/);
  for (const file of [
    "routes/blog.tsx",
    "routes/blog.index.tsx",
    "routes/blog.$slug.tsx",
    "components/blog/BlogIndex.tsx",
    "components/blog/BlogArticle.tsx",
  ])
    assert.doesNotMatch(source(file), /content\/blog\/articles|catalogue\.server/);
});
test("blog stays excluded from the sitemap and advertising remains disabled", async () => {
  // Development-only homepage/navigation rendering is covered by homepage.test.mjs.
  assert.doesNotMatch(source("routes/sitemap[.]xml.ts"), /['"]\/blog(?:\/|['"])/);
  const ads = await loadBlog("lib/advertising/config.ts");
  assert.equal(ads.LIVE_ADVERTISING_RELEASED, false);
  assert.equal(ads.ANALYTICS_RELEASED, false);
  assert.equal(ads.EXTERNAL_ERROR_REPORTING_RELEASED, false);
  const policy = await loadBlog("lib/advertising/policy.ts");
  assert.equal(policy.placementForPath("/blog"), null);
  assert.equal(policy.placementForPath("/blog/" + data.articles[0].slug), "blog-article");
  assert.equal(
    policy.canPreviewAdvertisement({
      environment: { DEV: true, PROD: false, MODE: "development" },
      hostname: "127.0.0.1",
      pathname: "/blog/" + data.articles[0].slug,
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
  const documents = await loadBlog("lib/advertising/documents.ts");
  assert.equal(documents.documentClass("/blog"), "ad-free");
});
function visit(node) {
  if (!node || typeof node !== "object") return [];
  if (Array.isArray(node)) return node.flatMap(visit);
  return [node, ...visit(node.props?.children)];
}
async function indexFixture() {
  let keyword = "",
    search = { page: 1 };
  const navigations = [];
  const jsx = (type, props) => ({ type, props: props ?? {} });
  const m = await loadBlog("components/blog/BlogIndex.tsx", {
    definitions: {
      "react/jsx-runtime": { jsx, jsxs: jsx },
      react: {
        useState: () => [
          keyword,
          (value) => {
            keyword = value;
          },
        ],
      },
      "@tanstack/react-router": {
        Link: "link",
        useNavigate:
          () =>
          ({ search: next }) => {
            search = next;
            navigations.push(next);
          },
      },
      "lucide-react": Object.fromEntries(
        ["Search", "ArrowRight", "BookOpen", "X"].map((n) => [n, n]),
      ),
      "@/components/ui/input": { Input: "input" },
      "@/components/ui/button": { Button: "button" },
      "./ArticleCard": { ArticleCard: "article-card", ArticleVisual: "article-visual" },
    },
  });
  return {
    render: () => m.BlogIndex({ data, search }),
    navigations,
    search: (next) => {
      search = next;
    },
  };
}
test("index shows one featured draft plus six cards without duplication", async () => {
  const f = await indexFixture(),
    nodes = visit(f.render());
  assert.equal(nodes.filter((n) => n.type === "article-card").length, 6);
  assert.equal(nodes.filter((n) => n.type === "article-visual").length, 1);
  const ids = nodes.filter((n) => n.type === "article-card").map((n) => n.props.article.id);
  assert.equal(new Set(ids).size, 6);
  assert.ok(!ids.includes(data.articles.find((a) => a.featured).id));
});
test("search/filter/reset interactions keep keywords out of navigation and reset pagination", async () => {
  const f = await indexFixture();
  f.search({ page: 2 });
  visit(f.render())
    .find((n) => n.type === "input")
    .props.onChange({ target: { value: "LinkedIn" } });
  assert.deepEqual(JSON.parse(JSON.stringify(f.navigations.at(-1))), { page: 1 });
  const cards = visit(f.render()).filter((n) => n.type === "article-card");
  assert.equal(cards.length, 1);
  assert.equal(cards[0].props.article.id, "blog-linkedin");
  assert.ok(f.navigations.every((v) => !("q" in v) && !("keyword" in v)));
  const reset = visit(f.render()).find(
    (n) => n.type === "button" && n.props.children === "Reset filters",
  );
  reset.props.onClick();
  assert.equal(visit(f.render()).filter((n) => n.type === "article-card").length, 6);
});

test("pagination and clear-search keep article results aligned with the current filters", async () => {
  const f = await indexFixture();
  visit(f.render())
    .find((n) => n.type === "input")
    .props.onChange({ target: { value: "a" } });
  assert.equal(visit(f.render()).filter((n) => n.type === "article-card").length, 6);
  const next = visit(f.render()).find((n) => n.type === "button" && n.props.children === "Next");
  next.props.onClick();
  assert.equal(visit(f.render()).filter((n) => n.type === "article-card").length, 1);
  visit(f.render())
    .find((n) => n.props["aria-label"] === "Clear article search")
    .props.onClick();
  assert.equal(f.navigations.at(-1).page, 1);
  assert.equal(visit(f.render()).filter((n) => n.type === "article-card").length, 6);
});

test("invalid and empty collection views expose a reset without fabricated cards", async () => {
  const f = await indexFixture();
  f.search({ category: "unknown", page: 1 });
  assert.equal(visit(f.render()).filter((n) => n.type === "article-card").length, 0);
  assert.ok(
    visit(f.render()).some((n) => n.type === "button" && n.props.children === "View all drafts"),
  );
});
