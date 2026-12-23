import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";

async function load(path, dependencies = {}) {
  const context = createContext({});
  const source = ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  const module = new SourceTextModule(source, { context });
  await module.link((name) => {
    const values = dependencies[name];
    assert.ok(values, "Unexpected dependency: " + name);
    return new SyntheticModule(
      Object.keys(values),
      function () {
        for (const [key, value] of Object.entries(values)) this.setExport(key, value);
      },
      { context },
    );
  });
  await module.evaluate();
  return module.namespace;
}

const model = await load("./job-article.ts");
const sanitizer = await load("./sanitize-html.ts");
const renderer = await load("../components/JobArticleSections.tsx", {
  "react/jsx-runtime": jsx,
  "@/lib/sanitize-html": sanitizer,
});
const plain = (value) => JSON.parse(JSON.stringify(value));
const legacy = [
  "Job Description",
  "Responsibilities",
  "Eligibility",
  "Qualification",
  "Skills",
  "Selection Process",
  "Salary",
  "Application Process",
  "Interview Preparation",
  "Additional Information",
  "Source",
];
const expected = [
  "Explore This Career Opportunity",
  "What You'll Do in This Role",
  "Is This Opportunity Right for You?",
  "Educational Background You'll Need",
  "Skills That Can Help You Succeed",
  "What to Expect During Recruitment",
  "Compensation and Career Benefits",
  "Your Step-by-Step Application Guide",
  "How to Prepare for This Opportunity",
  "What Candidates Should Know",
  "Official Vacancy Information",
];

test("all eleven approved mappings are exact, case-insensitive and leave individual editorial titles intact", () => {
  legacy.forEach((title, i) => {
    assert.equal(model.customJobHeading(title), expected[i]);
    assert.equal(model.customJobHeading("  " + title.toLowerCase() + "  "), expected[i]);
  });
  assert.equal(
    model.customJobHeading("Preparing for a frontend role"),
    "Preparing for a frontend role",
  );
  assert.equal(model.customJobHeading("Source of inspiration"), "Source of inspiration");
});

test("legacy JSON sections retain all text and order while malformed records normalize safely", () => {
  const input = [
    null,
    4,
    { title: "Source", content: "<p>Official link</p>" },
    { title: "Custom", content: "Body" },
  ];
  const before = JSON.stringify(input);
  assert.deepEqual(plain(model.customJobSections(input)), input.slice(2));
  assert.equal(JSON.stringify(input), before);
  assert.deepEqual(plain(model.normalizeSections(null)), []);
  assert.deepEqual(plain(model.normalizeSections({ title: "not an array" })), []);
});

test("custom titles resembling inherited object properties remain literal headings", () => {
  for (const title of ["constructor", "__proto__", "toString"])
    assert.equal(model.customJobHeading(title), title);
});

test("allowlisted heading metadata round trips without becoming article content", () => {
  const custom = [{ title: "Personal guidance", content: "Keep every word." }];
  const result = model.withJobHeading(custom, "salary", "Pay and benefits for this role");
  assert.equal(
    model.jobHeading(model.normalizeSections(result), "salary"),
    "Pay and benefits for this role",
  );
  assert.deepEqual(plain(model.customJobSections(result)), custom);
  assert.equal(model.jobArticleSections({ custom_sections: result }).length, 1);
  assert.deepEqual(plain(custom), [{ title: "Personal guidance", content: "Keep every word." }]);
});

test("an unrecognized metadata key or record containing real content cannot hide an existing custom section", () => {
  const input = [
    { title: "Keep first", content: "First body", headingFor: "salary" },
    { title: "Keep second", content: "Second body", headingFor: "unknown" },
  ];
  assert.equal(model.customJobSections(input).length, 2);
  assert.equal(model.jobArticleSections({ custom_sections: input }).length, 2);
});

test("heading settings do not change body fields, slugs, official titles or application links", () => {
  const job = {
    job_title: "Official title",
    slug: "permanent-slug",
    apply_link: "https://example.invalid/apply?role=1",
    job_description: "Original words.\nPreserve line two.",
    responsibilities: "Do not rewrite.",
    custom_sections: [],
  };
  const before = JSON.stringify(job);
  const updated = {
    ...job,
    custom_sections: model.withJobHeading(
      job.custom_sections,
      "job_description",
      "Candidate-focused role overview",
    ),
  };
  const sections = model.jobArticleSections(updated);
  assert.equal(sections[0].body, job.job_description);
  assert.equal(sections[1].body, job.responsibilities);
  assert.equal(updated.job_title, job.job_title);
  assert.equal(updated.slug, job.slug);
  assert.equal(updated.apply_link, job.apply_link);
  assert.equal(JSON.stringify(job), before);
});

test("missing information creates no placeholder sections or speculative guidance", () => {
  assert.deepEqual(
    plain(
      model.jobArticleSections({
        job_description: " ",
        skills: null,
        qualification: "\n",
        custom_sections: [
          { title: "Source", content: "<p><br>&nbsp;&#160;&#xa0;</p>" },
          { title: "Empty", content: "<!-- hidden -->" },
        ],
      }),
    ),
    [],
  );
});

test("custom reordering retains heading settings and unrelated sections", () => {
  const custom = [
    { title: "A", content: "Body A" },
    { title: "B", content: "Body B" },
  ];
  const current = model.withJobHeading(custom, "skills", "Technical strengths");
  const next = model.withCustomJobSections(current, [...custom].reverse());
  assert.deepEqual(plain(model.customJobSections(next)), [...custom].reverse());
  assert.equal(model.jobHeading(next, "skills"), "Technical strengths");
  assert.deepEqual(
    plain(model.jobArticleSections({ custom_sections: next }).map((section) => section.id)),
    ["custom-0", "custom-1"],
  );
});

test("actual SSR renderer uses H2 sections and H3 subheadings with unchanged text and safe escaping", () => {
  const sections = model.jobArticleSections({
    job_description: "<script>Plain field</script>",
    custom_sections: [
      {
        title: "Interview Preparation",
        content:
          "<h2>Technical practice</h2><p>Original advice.</p><h3>Discussion</h3><script>unsafe()</script>",
      },
      { title: '<img src=x onerror="unsafe()">', content: "<p>Custom text</p>" },
    ],
  });
  const html = renderToStaticMarkup(createElement(renderer.JobArticleSections, { sections }));
  assert.match(html, /<h2[^>]*>Explore This Career Opportunity<\/h2>/);
  assert.match(html, /<h3>Technical practice<\/h3>/);
  assert.match(html, /<h3>Discussion<\/h3>/);
  assert.match(html, /&lt;script&gt;Plain field&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script|<img|<h1|<h4/);
  assert.match(html, /Original advice\./);
});

test("preview and public renderer differ only by section anchor prefix", () => {
  const sections = model.jobArticleSections({
    job_description: "Identical original description",
    custom_sections: [
      { title: "Source", content: '<p><a href="https://example.invalid">Original source</a></p>' },
    ],
  });
  const publicHtml = renderToStaticMarkup(createElement(renderer.JobArticleSections, { sections }));
  const previewHtml = renderToStaticMarkup(
    createElement(renderer.JobArticleSections, { sections, idPrefix: "preview-" }),
  );
  assert.equal(previewHtml.replace(/id="preview-/g, 'id="'), publicHtml);
});
