import assert from "node:assert/strict";
import { after, test } from "node:test";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import * as icons from "lucide-react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadBlog, development, production, localUrl } from "./test-support.mjs";

const originalFetch = globalThis.fetch;
let requests = 0;
globalThis.fetch = () => {
  requests++;
  throw Error("Offline attribution tests forbid network");
};
after(() => {
  globalThis.fetch = originalFetch;
  assert.equal(requests, 0);
});

const { blogEditorialProfile: profile } = await loadBlog("content/blog/editorial.ts");
const { blogAuthors } = await loadBlog("content/blog/catalogue.ts");
const registry = await loadBlog("lib/blog/catalogue.server.ts");
const seo = await loadBlog("lib/blog/seo.ts");
const release = await loadBlog("lib/blog/release.ts");
const collection = registry.getBlogCollection(development, localUrl, { page: 1 });
const definitions = {
  react: React,
  "react/jsx-runtime": jsxRuntime,
  "lucide-react": icons,
  "@tanstack/react-router": {
    Link: ({ to, params, children, search: _search, ...props }) =>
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
  "@/components/ui/input": {
    Input: (props) => React.createElement("input", props),
  },
};

test("editorial profile contains exactly the owner-approved identity without author or approval flags", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(profile)), {
    name: "Kerthana",
    designation: "Founder of Career Alerts",
    biography:
      "Kerthana is the founder of Career Alerts, a career resource platform focused on job opportunities, career guidance and professional development for job seekers.",
  });
  assert.ok(Object.isFrozen(profile));
  assert.equal(blogAuthors.length, 0);
});

test("full attribution displays the biography and distinguishes responsibility from authorship and approval", async () => {
  const { EditorialAttribution } = await loadBlog("components/blog/EditorialAttribution.tsx", {
    definitions,
  });
  const html = renderToStaticMarkup(React.createElement(EditorialAttribution));
  assert.match(html, /aria-label="Editorial responsibility"/);
  assert.ok(html.includes(profile.name));
  assert.ok(html.includes(profile.designation));
  assert.ok(html.includes(profile.biography));
  assert.match(html, /Editorial responsibility is distinct from sole authorship/);
  assert.match(html, /does not confirm personal review or content approval/);
  assert.doesNotMatch(
    html,
    /Written by|Reviewed by|expert reviewer|editorial team|<time|itemprop=/i,
  );
});

test("compact attribution identifies the same responsible person and preserves pending content approval", async () => {
  const { EditorialAttribution } = await loadBlog("components/blog/EditorialAttribution.tsx", {
    definitions,
  });
  const html = renderToStaticMarkup(React.createElement(EditorialAttribution, { compact: true }));
  assert.match(html, /Editorial responsibility: Kerthana/);
  assert.ok(html.includes(profile.designation));
  assert.match(html, /Content approval pending/);
  assert.doesNotMatch(html, /Written by|Reviewed by|<time/i);
});

test("attribution approval cannot assign authorship, completed review, dates or structured authorship to any draft", () => {
  for (const summary of collection.articles) {
    const { article } = registry.getBlogArticle(development, localUrl, summary.slug);
    for (const field of ["authorId", "publishedAt", "revisedAt", "reviewedAt"])
      assert.equal(article[field], null);
    assert.equal(article.reviewStatus, "draft");
    assert.equal(article.publicReleaseApproved, false);
    assert.equal(release.articlePublicationReady(article, blogAuthors), false);
    assert.equal(seo.approvedArticleSchema(article, blogAuthors), null);
    const head = seo.blogHead(article, blogAuthors, development);
    assert.equal(head.meta.find((m) => m.name === "author").content, "");
    assert.equal(head.meta.find((m) => m.name === "robots").content, "noindex, nofollow");
    assert.doesNotMatch(
      JSON.stringify(head.scripts),
      /Kerthana|BlogPosting|datePublished|dateModified|"Person"|"Review"/,
    );
    assert.equal(registry.getBlogArticle(production, localUrl, article.slug), null);
  }
  assert.ok(Object.values(release.BLOG_RELEASE).every((value) => value === false));
});

test("featured and other collection previews share attribution without implying personal review", async () => {
  const { BlogIndex } = await loadBlog("components/blog/BlogIndex.tsx", { definitions });
  const html = renderToStaticMarkup(
    React.createElement(BlogIndex, { data: collection, search: { page: 1 } }),
  );
  assert.equal((html.match(/Editorial responsibility: Kerthana/g) ?? []).length, 7);
  assert.equal((html.match(/Founder of Career Alerts/g) ?? []).length, 7);
  assert.equal((html.match(/Content approval pending/g) ?? []).length, 7);
  assert.match(html, /AI-assisted drafts/);
  assert.match(html, /personal content review and approval/);
  assert.match(html, /Not published/);
  assert.doesNotMatch(html, /Written by Kerthana|Reviewed by Kerthana|expert editorial team/i);
});
