import assert from "node:assert/strict";
import { after, test } from "node:test";
import { loadBlog, development, production, localUrl } from "./test-support.mjs";
const originalFetch = globalThis.fetch;
let requests = 0;
globalThis.fetch = () => {
  requests++;
  throw Error("Offline blog tests forbid network");
};
after(() => {
  globalThis.fetch = originalFetch;
  assert.equal(requests, 0);
});
const model = await loadBlog("lib/blog/model.ts");
const release = await loadBlog("lib/blog/release.ts");
const registry = await loadBlog("lib/blog/catalogue.server.ts");
const catalogue = await loadBlog("content/blog/catalogue.ts");
const collection = registry.getBlogCollection(development, localUrl, { page: 1 });
const plain = (value) => JSON.parse(JSON.stringify(value));
test("seven approved topics are present exactly once across seven categories", () => {
  assert.equal(collection.articles.length, 7);
  assert.equal(collection.categories.length, 7);
  assert.equal(new Set(collection.articles.map((a) => a.id)).size, 7);
  assert.equal(new Set(collection.articles.map((a) => a.slug)).size, 7);
  assert.deepEqual(
    new Set(collection.articles.map((a) => a.category)),
    new Set(collection.categories.map((c) => c.id)),
  );
  assert.equal(collection.articles.filter((a) => a.featured).length, 1);
});
for (const summary of collection.articles)
  test("valid original editorial draft: " + summary.slug, () => {
    const data = registry.getBlogArticle(development, localUrl, summary.slug),
      a = data.article;
    assert.deepEqual(plain(model.validateArticle(a, catalogue.blogCategories)), []);
    for (const field of ["authorId", "publishedAt", "revisedAt", "reviewedAt"])
      assert.equal(a[field], null);
    assert.equal(a.reviewStatus, "draft");
    assert.equal(a.publicReleaseApproved, false);
    assert.equal(release.articlePublicationReady(a, catalogue.blogAuthors), false);
    assert.ok(data.readingMinutes >= 1);
    assert.equal(summary.readingMinutes, data.readingMinutes);
    assert.ok(a.references.every((r) => r.checkedAt === "2026-12-15"));
    assert.ok(
      data.related.length > 0 && data.related.every((r) => r.id !== a.id && !("sections" in r)),
    );
  });
test("collection and related results never contain full bodies or reference arrays", () => {
  for (const item of collection.articles)
    for (const field of ["sections", "references", "relatedIds"])
      assert.equal(field in item, false);
  const requested = registry.getBlogArticle(development, localUrl, collection.articles[0].slug);
  assert.equal(Object.keys(requested).sort().join(","), "article,category,readingMinutes,related");
});
for (const [name, env, url] of [
  ["production", production, localUrl],
  ["production on canonical host", production, new URL("https://careeralerts.co.in/blog")],
  ["production-compiled development", { DEV: false, PROD: true, MODE: "development" }, localUrl],
  ["missing mode", {}, localUrl],
  ["conflicting flags", { DEV: true, PROD: true, MODE: "development" }, localUrl],
  ["nonlocal host", development, new URL("http://example.invalid:8080/blog")],
  ["wrong port", development, new URL("http://127.0.0.1:8081/blog")],
])
  test("no draft retrieval: " + name, () => {
    assert.equal(registry.getBlogCollection(env, url, { page: 1 }), null);
    assert.equal(registry.getBlogArticle(env, url, collection.articles[0].slug), null);
  });
test("unknown article and unknown category never return unrelated content", () => {
  assert.equal(registry.getBlogArticle(development, localUrl, "unknown"), null);
  const result = registry.getBlogCollection(development, localUrl, {
    category: "unknown",
    page: 1,
  });
  assert.equal(result.invalidCategory, true);
  assert.equal(model.filterArticles(result.articles, "", "unknown").length, 0);
});
test("keyword matching is literal, bounded, case-insensitive and combines with categories", () => {
  assert.ok(model.filterArticles(collection.articles, "  ATS  ").length > 0);
  assert.ok(
    model.filterArticles(collection.articles, "linkedin").every((a) => a.id === "blog-linkedin"),
  );
  assert.equal(model.filterArticles(collection.articles, "%_*(),.or(").length, 0);
  assert.equal(model.filterArticles(collection.articles, ".*").length, 0);
  assert.equal(
    model.filterArticles(collection.articles, "LinkedIn", "salary-career-growth").length,
    0,
  );
  assert.equal(model.filterArticles(collection.articles, "", "resume-writing").length, 1);
  assert.equal(model.filterArticles(collection.articles, "x".repeat(1000)).length, 0);
});
test("URL filters accept category/page only and never return keyword input", () => {
  assert.deepEqual(
    plain(
      model.parseBlogSearch({ category: "resume-writing", page: "2", q: "synthetic private text" }),
    ),
    { category: "resume-writing", page: 2 },
  );
  assert.deepEqual(plain(model.parseBlogSearch({})), { page: 1 });
  for (const input of [
    null,
    [],
    { category: "../admin" },
    { category: {} },
    { page: 0 },
    { page: 1.5 },
    { page: "bad" },
    { page: 10001 },
    { page: true },
  ])
    assert.throws(() => model.parseBlogSearch(input), /Invalid article/);
});
test("invalid slug inputs are bounded without reflecting the input in diagnostics", () => {
  for (const input of [null, "__proto__", "../admin", "bad?secret=value", "X", "x".repeat(161)])
    assert.throws(() => model.parseArticleSlug(input), { message: "Invalid article address." });
  assert.equal(model.parseArticleSlug("an-example"), "an-example");
});
test("reading-time estimates use visible blocks, not reference URLs or related bodies", () => {
  const a = registry.getBlogArticle(development, localUrl, collection.articles[0].slug).article;
  const specimen = {
    ...a,
    title: "one",
    summary: "two",
    sections: [
      {
        id: "section",
        heading: "three",
        blocks: [{ type: "paragraph", text: Array(197).fill("word").join(" ") }],
      },
    ],
  };
  assert.equal(model.readingMinutes(specimen), 1);
  specimen.sections[0].blocks[0].text += " word";
  assert.equal(model.readingMinutes(specimen), 2);
  assert.equal(
    model.readingMinutes({ ...specimen, references: [{ url: "word ".repeat(10000) }] }),
    2,
  );
  assert.match(
    model.visibleBlockText({ type: "code", caption: "Example", text: "Node.js C++" }),
    /Node.js C\+\+/,
  );
  assert.equal(
    model.visibleBlockText({ type: "table", caption: "Table", columns: ["A"], rows: [["B"]] }),
    "Table A B",
  );
});
test("schema validation catches malformed editorial content and unsafe links", () => {
  const a = registry.getBlogArticle(development, localUrl, collection.articles[0].slug).article;
  for (const patch of [
    { category: "unknown" },
    { authorId: "unconfirmed" },
    { publishedAt: "2026-12-15" },
    { reviewedAt: "2026-12-15" },
    { revisedAt: "2026-12-15" },
    { references: [] },
    { slug: "../auth" },
    { sections: [] },
    {
      sections: [
        { id: "same", heading: "A", blocks: [{ type: "paragraph", text: "a" }] },
        { id: "same", heading: "B", blocks: [{ type: "paragraph", text: "b" }] },
      ],
    },
    {
      sections: [
        {
          id: "unsafe",
          heading: "Unsafe",
          blocks: [{ type: "link", label: "bad", description: "bad", href: "javascript:alert(1)" }],
        },
      ],
    },
    {
      sections: [
        {
          id: "table",
          heading: "Table",
          blocks: [{ type: "table", caption: "Bad", columns: ["one"], rows: [["two", "three"]] }],
        },
      ],
    },
    { references: [{ ...a.references[0], checkedAt: "2026-02-30" }] },
  ])
    assert.ok(model.validateArticle({ ...a, ...patch }, catalogue.blogCategories).length > 0);
  assert.equal(model.validDate("2026-02-30"), false);
});
test("only approved public tools and safe source links can be embedded", () => {
  for (const url of [
    "/dashboard",
    "/tools/in-hand-salary-calculator",
    "/career-services",
    "//evil.invalid",
    "javascript:alert(1)",
    "https://user:secret@example.invalid",
  ])
    assert.equal(model.safeContentLink(url), false);
  for (const url of [
    "/jobs",
    "/tools/ats-resume-checker",
    "/tools/cover-letter-generator",
    "https://ncs.gov.in/",
  ])
    assert.equal(model.safeContentLink(url), true);
});
test("even a reviewed fixture cannot activate the frozen public and indexing gates", () => {
  const a = registry.getBlogArticle(development, localUrl, collection.articles[0].slug).article;
  const approved = {
    ...a,
    authorId: "test-author",
    reviewStatus: "approved",
    publicReleaseApproved: true,
    publishedAt: "2026-12-15",
    reviewedAt: "2026-12-15",
  };
  const authors = [
    {
      id: "test-author",
      name: "Synthetic test author",
      url: "https://example.invalid/author",
      confirmed: true,
    },
  ];
  assert.equal(release.articlePublicationReady(approved, authors), true);
  assert.equal(release.blogIndexable(approved, authors, production), false);
  assert.ok(Object.isFrozen(release.BLOG_RELEASE));
  assert.ok(Object.values(release.BLOG_RELEASE).every((value) => value === false));
});

const article = (slug) => registry.getBlogArticle(development, localUrl, slug).article;
const articleText = (a) =>
  a.sections.flatMap((section) => section.blocks.map(model.visibleBlockText)).join(" ");

test("OCR reference distinguishes scanned-document conversion from the checker’s capabilities", () => {
  const a = article("ats-friendly-resume-for-freshers"),
    adobe = a.references.find((r) => r.id === "adobe-scan-ocr"),
    text = articleText(a);
  assert.equal(adobe.title, "Scan documents");
  assert.equal(adobe.organization, "Adobe Acrobat Help");
  assert.equal(
    adobe.url,
    "https://helpx.adobe.com/in/acrobat/desktop/create-documents/scan-documents-to-pdfs/scan.html",
  );
  assert.match(text, /optical character recognition \(OCR\)/);
  assert.match(text, /extracts existing document text; its checker does not perform OCR/);
  assert.match(text, /no single formatting rule that reproduces every employer/);
  assert.match(text, /not a claim that every multi-column resume is rejected/);
  const checkerLink = a.sections
    .flatMap((section) => section.blocks)
    .find((block) => block.type === "link" && block.href === "/tools/ats-resume-checker");
  assert.equal(
    checkerLink.description,
    "Compare your resume with a job description and review estimated keyword alignment, skills matching and resume structure directly in your browser. The score is an estimate, not an employer’s decision.",
  );
  assert.doesNotMatch(text, /Inspect extracted text/);
});

test("LinkedIn examples retain clear fictional labels and credential and visibility safeguards", () => {
  const a = article("linkedin-headline-and-about-section"),
    examples = a.sections.flatMap((s) => s.blocks).filter((b) => b.tone === "example"),
    text = articleText(a);
  assert.deepEqual(plain(examples.map((b) => b.title)), [
    "Fictional example — fresher headline",
    "Fictional example — career-change headline",
    "Fictional example — About section",
  ]);
  assert.ok(examples.every((b) => !/fictional.*fictional/i.test(b.title)));
  assert.match(text, /does not promise recruiter messages, search placement/);
  assert.match(text, /Never share your password or OTP/);
  assert.match(text, /writing feedback does not require access to your account/);
});

test("trainee guidance distinguishes the job title from a verified formal apprenticeship", () => {
  const text = articleText(article("internship-trainee-or-full-time-job"));
  assert.match(text, /label does not establish a formal apprenticeship/);
  assert.match(text, /ask which scheme or framework applies/);
  assert.match(text, /written agreement or registration details/);
  assert.match(text, /do not assume every trainee role falls under NATS or has the same terms/);
  assert.match(text, /not legal advice or a statement of automatic entitlements/);
});

test("fraud guidance cites the exact government release and direct reporting channel without recovery promises", () => {
  const a = article("identify-fake-job-offers-verify-recruiters"),
    releaseRef = a.references.find((r) => r.id === "mha-reporting"),
    blocks = a.sections.find((s) => s.id === "if-something-happened").blocks,
    text = articleText(a);
  assert.equal(releaseRef.title, "National Cybercrime Response Mechanism");
  assert.equal(
    releaseRef.url,
    "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2287674&lang=1&reg=1",
  );
  assert.match(releaseRef.note, /22 July 2026/);
  assert.equal(releaseRef.checkedAt, "2026-12-15");
  assert.ok(
    blocks.some(
      (b) =>
        b.type === "link" &&
        b.label === "National Cyber Crime Reporting Portal" &&
        b.href === "https://cybercrime.gov.in/",
    ),
  );
  assert.match(text, /Report online financial fraud promptly through 1930/);
  assert.match(text, /Reporting does not guarantee recovery or an immediate response/);
  assert.match(text, /Do not pay a second person claiming they can recover the money/);
});

test("salary references qualify compensation conventions without introducing statutory calculations", () => {
  const a = article("ctc-gross-in-hand-salary-guide"),
    introduction = a.sections.find((s) => s.id === "three-different-numbers"),
    text = introduction.blocks.map(model.visibleBlockText).join(" "),
    labourRef = a.references.find((r) => r.id === "mole-wages-ctc");
  assert.match(text, /general compensation conventions, not universal statutory definitions/);
  assert.match(text, /Statutory wages can use a different basis from an employer’s CTC labels/);
  assert.match(text, /does not determine your deductions or entitlements/);
  assert.match(
    text,
    /does not prescribe PF rates, wage ceilings, gratuity entitlements, tax slabs/,
  );
  assert.doesNotMatch(text, /\d|%|₹/);
  assert.equal(
    labourRef.title,
    "Compilation of FAQs on Four Labour Codes & Central Rules (As on 25.10.2026)",
  );
  assert.equal(
    labourRef.url,
    "https://www.labour.gov.in/static/uploads/2026/11/da640b1558a315e81e22ce5ac12f463f.pdf",
  );
  assert.equal(labourRef.checkedAt, "2026-12-15");
  assert.equal(
    a.references.find((r) => r.id === "income-tax").title,
    "Salaried Individuals for AY 2026-27",
  );
});

test("salary illustration preserves fictional arithmetic and avoids promoting the restricted calculator", () => {
  const a = article("ctc-gross-in-hand-salary-guide"),
    blocks = a.sections.find((s) => s.id === "worked-example").blocks,
    table = blocks.find((b) => b.type === "table"),
    example = blocks.find((b) => b.tone === "example"),
    text = articleText(a);
  assert.match(table.caption, /Fictional annual package/);
  assert.deepEqual(plain(table.rows.map((r) => r[1])), [
    "₹4,80,000",
    "₹60,000",
    "₹36,000",
    "₹24,000",
    "₹6,00,000",
  ]);
  assert.match(example.title, /^Fictional example/);
  assert.match(example.text, /₹40,000 fixed monthly gross has ₹2,000/);
  assert.match(example.text, /fixed take-home would be ₹38,000/);
  assert.match(example.text, /invented combined deduction, not a PF or income-tax formula/);
  assert.match(text, /would count them twice/);
  assert.match(text, /fixed gross does not automatically increase to keep CTC unchanged/);
  assert.doesNotMatch(text, /Salary Calculator|release requirements/);
  assert.ok(
    a.sections
      .flatMap((s) => s.blocks)
      .every((b) => b.type !== "link" || !b.href.includes("salary-calculator")),
  );
});
