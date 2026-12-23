// Local SVG rendering only. No browser automation, external assets or requests.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import * as icons from "lucide-react";
import { createHash } from "node:crypto";
import { renderToStaticMarkup } from "react-dom/server";
import { loadBlog, development, localUrl } from "./test-support.mjs";

const originalFetch = globalThis.fetch;
let requests = 0;
globalThis.fetch = () => {
  requests++;
  throw Error("Illustration checks forbid network");
};
after(() => {
  globalThis.fetch = originalFetch;
  assert.equal(requests, 0);
});
const definitions = {
  react: React,
  "react/jsx-runtime": jsxRuntime,
  "lucide-react": icons,
  "@tanstack/react-router": {
    Link: ({ to, params, search: _search, children, ...props }) =>
      React.createElement(
        "a",
        { ...props, href: params?.slug ? "/blog/" + params.slug : to },
        children,
      ),
    useNavigate: () => () => {},
  },
  "@/components/ui/button": {
    Button: ({ variant: _variant, ...props }) => React.createElement("button", props),
  },
  "@/components/ui/input": { Input: (props) => React.createElement("input", props) },
};
const { ArticleIllustration } = await loadBlog("components/blog/ArticleIllustration.tsx", {
  definitions,
});
const registry = await loadBlog("lib/blog/catalogue.server.ts");
const collection = registry.getBlogCollection(development, localUrl, { page: 1 });
const categories = collection.categories.map((c) => c.id);
const renderArt = (category, props = {}) =>
  renderToStaticMarkup(React.createElement(ArticleIllustration, { category, ...props }));

for (const category of categories)
  test("local decorative editorial SVG renders safely: " + category, () => {
    const html = renderArt(category);
    assert.ok(html.includes('data-article-illustration="' + category + '"'));
    assert.equal((html.match(/<svg\b/g) ?? []).length, 1);
    assert.match(html, /aria-hidden="true"/);
    assert.match(html, /focusable="false"/);
    assert.match(html, /viewBox="0 0 640 320"/);
    assert.ok((html.match(/<path\b/g) ?? []).length >= 7);
    assert.doesNotMatch(
      html,
      /<(?:image|foreignObject|script|animate|text)\b|(?:href|src)=|\bon\w+=/i,
    );
    assert.doesNotMatch(html, /https?:\/\/(?!www\.w3\.org\/2000\/svg)|data:|<a\b/);
    assert.ok(Buffer.byteLength(html) < 14000, "Unexpectedly large inline SVG");
  });

test("all seven topics have distinct compositions beyond colour and generated identifiers", () => {
  const geometry = categories.map((category) => {
    const html = renderArt(category);
    const paths = [...html.matchAll(/<path\b[^>]*\bd="([^"]+)"/g)].map((m) => m[1]);
    return createHash("sha256").update(paths.join("\n")).digest("hex");
  });
  assert.equal(geometry.length, 7);
  assert.equal(new Set(geometry).size, 7);
});

test("multiple cards have unique SVG definition IDs and every reference resolves within its own SVG", () => {
  const html = renderToStaticMarkup(
    React.createElement(
      React.Fragment,
      null,
      ...categories.map((category) =>
        React.createElement(ArticleIllustration, { key: category, category }),
      ),
    ),
  );
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(ids.length, 14);
  assert.equal(new Set(ids).size, ids.length);
  for (const svg of html.match(/<svg\b[\s\S]*?<\/svg>/g)) {
    const own = new Set([...svg.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
    for (const reference of svg.matchAll(/url\(#([^)]*)\)/g)) assert.ok(own.has(reference[1]));
  }
});

test("unknown or hostile categories use a safe local fallback without reflecting input", () => {
  for (const category of ["unknown", "__proto__", "constructor", "<script>PRIVATE</script>"]) {
    const html = renderArt(category);
    assert.match(html, /data-article-illustration="resume-writing"/);
    assert.doesNotMatch(html, /PRIVATE|__proto__|constructor|<script/);
  }
});

test("card and featured artwork preserve intrinsic dimensions and reserve their existing height budgets", () => {
  const card = renderArt(categories[0]),
    featured = renderArt(categories[0], { large: true });
  for (const html of [card, featured]) {
    assert.match(html, /width="640" height="320" viewBox="0 0 640 320"/);
    assert.match(html, /dark:\[--art-bg:/);
    assert.match(html, /dark:\[--art-paper:/);
  }
  assert.match(card, /\bh-40\b/);
  assert.match(featured, /\bmin-h-48\b/);
  assert.match(featured, /\bmax-h-80\b/);
});

test("homepage, collection, featured preview and related cards use the shared topic artwork", async () => {
  const homepage = await loadBlog("components/blog/HomepageBlogSection.tsx", { definitions });
  const index = await loadBlog("components/blog/BlogIndex.tsx", { definitions });
  const detail = await loadBlog("components/blog/BlogArticle.tsx", { definitions });
  const kinds = (html) =>
    [...html.matchAll(/data-article-illustration="([^"]+)"/g)].map((m) => m[1]);
  const homeHtml = renderToStaticMarkup(
    React.createElement(homepage.HomepageBlogSection, {
      articles: registry.getBlogHomepage(development, localUrl),
    }),
  );
  assert.deepEqual(kinds(homeHtml), [
    "resume-writing",
    "job-search-strategies",
    "job-scam-awareness",
  ]);
  assert.match(homeHtml, /View All Articles/);
  assert.match(homeHtml, /Read Article/);
  const indexHtml = renderToStaticMarkup(
    React.createElement(index.BlogIndex, {
      data: collection,
      search: { page: 1 },
    }),
  );
  assert.equal(kinds(indexHtml).length, 7);
  assert.equal(new Set(kinds(indexHtml)).size, 7);
  assert.match(indexHtml, /Featured editorial draft/);
  const data = registry.getBlogArticle(development, localUrl, "ats-friendly-resume-for-freshers");
  const detailHtml = renderToStaticMarkup(React.createElement(detail.BlogArticle, { data }));
  assert.deepEqual(kinds(detailHtml), [
    "job-search-strategies",
    "linkedin-personal-branding",
    "job-scam-awareness",
  ]);
  assert.match(detailHtml, /Founder of Career Alerts/);
  assert.match(detailHtml, /AI-assisted draft/);
});
