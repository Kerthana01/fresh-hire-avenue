// node --experimental-vm-modules --test --test-reporter=tap src/lib/resume/*.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";
import ts from "typescript";

const originalFetch = globalThis.fetch;
let network = 0;
globalThis.fetch = () => {
  network++;
  throw new Error("Offline test: network disabled.");
};
after(() => {
  globalThis.fetch = originalFetch;
  assert.equal(network, 0);
});
const source = readFileSync(new URL("./analysis.ts", import.meta.url), "utf8");
assert.doesNotMatch(source, /^import\s/m, "Analysis must have no runtime imports.");
const code = ts.transpileModule(source, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
  },
}).outputText;
const { analyzeResume, weightedScore, tokenize, SKILL_ALIASES, RESUME_LIMIT, DESCRIPTION_LIMIT } =
  await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));

const resume =
  "Contact: candidate@example.invalid\nSkills:\nJavaScript Python SQL communication documentation testing\nEducation:\nCompleted academic studies with software coursework and practical learning across multiple subjects.\nProjects:\nBuilt reliable database systems and automation tools through collaboration research planning and testing with clear documentation and measurable outcomes.";
const jd =
  "We are looking for a candidate with JavaScript Python SQL communication documentation testing automation research planning collaboration database systems reliability delivery analysis reporting and practical development examples for this role.";
const component = (result, key) => result.components.find((item) => item.key === key);

test("weights are exactly 50/30/20 and round the weighted average", () => {
  assert.equal(
    weightedScore([
      { weight: 50, score: 80 },
      { weight: 30, score: 50 },
      { weight: 20, score: 100 },
    ]),
    75,
  );
  assert.deepEqual(
    analyzeResume(resume, jd).components.map((item) => item.weight),
    [50, 30, 20],
  );
});
test("N/A redistributes weight, zero remains applicable, all N/A yields no score", () => {
  assert.equal(
    weightedScore([
      { weight: 50, score: null },
      { weight: 30, score: 100 },
      { weight: 20, score: 0 },
    ]),
    60,
  );
  assert.equal(weightedScore([{ weight: 50, score: null }]), null);
});
test("engine score matches its disclosed component calculation", () => {
  const result = analyzeResume(resume, jd);
  assert.equal(result.score, weightedScore(result.components));
  assert.equal(result.status, "ready");
});
test("deterministic results and scores within 0–100", () => {
  assert.deepEqual(analyzeResume(resume, jd), analyzeResume(resume, jd));
  for (let i = 0; i < 10; i++) {
    const result = analyzeResume(resume + " unrelated".repeat(i), jd);
    assert.ok(result.score >= 0 && result.score <= 100);
  }
});
test("empty and whitespace inputs yield no score", () => {
  for (const [a, b] of [
    ["", jd],
    [resume, ""],
    ["  ", "\n"],
  ]) {
    const result = analyzeResume(a, b);
    assert.equal(result.score, null);
    assert.equal(result.status, "insufficient");
    assert.deepEqual(result.components, []);
  }
});
test("long boilerplate with fewer than five relevant terms yields no score", () => {
  assert.equal(
    analyzeResume(resume, "the and for with this candidate role job company ".repeat(20)).score,
    null,
  );
  assert.equal(analyzeResume(resume, "Python ".repeat(30)).score, null);
});
test("short resume or JD does not get a misleading structure-only score", () => {
  assert.equal(
    analyzeResume("Skills:\nPython\nEducation:\nProjects:\ncandidate@example.invalid", jd).score,
    null,
  );
  assert.equal(analyzeResume(resume, "Python SQL Java Docker Git").score, null);
});
test("no recognized JD skills makes skills N/A instead of zero or free points", () => {
  const result = analyzeResume(
    resume,
    "You will support documentation testing research planning collaboration reporting analysis delivery reliability automation systems database outcomes discovery design review maintenance training coordination strategy.",
  );
  assert.equal(component(result, "skills").score, null);
  assert.equal(result.score, weightedScore(result.components));
});
test("skills-only JD evidence makes other keywords N/A", () => {
  const result = analyzeResume(
    resume,
    "JavaScript Python SQL Docker Git React TypeScript Azure Excel Tableau ".repeat(3),
  );
  assert.equal(component(result, "keywords").score, null);
});
test("normalization handles case, Unicode width and punctuation", () => {
  assert.deepEqual(tokenize("ＪＡＶＡＳＣＲＩＰＴ, PYTHON; SQL!"), ["javascript", "python", "sql"]);
  assert.deepEqual(tokenize("C++ C# .NET Node.js"), ["c++", "c#", ".net", "node.js"]);
});
test("technical terms match only appropriate token boundaries", () => {
  const result = analyzeResume(
    resume.replace("JavaScript", "JavaScript C++ C# .NET Node.js"),
    jd.replace("JavaScript", "Java JavaScript C++ C# .NET Node.js"),
  );
  assert.ok(component(result, "skills").missing.includes("Java"));
  for (const term of ["JavaScript", "C++", "C#", ".NET", "Node.js"])
    assert.ok(component(result, "skills").matched.includes(term));
});
test("JavaScript substrings do not match Java; CSS substrings do not match CSS", () => {
  const result = analyzeResume(resume + " scss dotnetcore node.jsx", jd + " Java CSS .NET Node.js");
  for (const term of ["Java", "CSS", ".NET", "Node.js"])
    assert.ok(component(result, "skills").missing.includes(term));
});
test("documented aliases work and are available for UI disclosure", () => {
  const result = analyzeResume(
    resume + " nodejs cpp csharp dotnet postgres aws k8s",
    jd + " Node.js C++ C# .NET PostgreSQL Amazon Web Services Kubernetes",
  );
  for (const term of ["Node.js", "C++", "C#", ".NET", "PostgreSQL", "AWS", "Kubernetes"])
    assert.ok(component(result, "skills").matched.includes(term));
  assert.ok(SKILL_ALIASES.JavaScript.includes("js"));
});
test("repetition in either input does not increase component scores", () => {
  assert.deepEqual(
    analyzeResume(resume, jd).components,
    analyzeResume(
      resume + " Python Python documentation documentation",
      jd + " Python Python documentation documentation",
    ).components,
  );
});
test("skills and their alias words are not double-counted as keywords", () => {
  const result = analyzeResume(resume, jd + " Amazon Web Services structured query language");
  const words = [
    ...component(result, "keywords").matched,
    ...component(result, "keywords").missing,
  ];
  for (const word of [
    "python",
    "sql",
    "javascript",
    "amazon",
    "web",
    "services",
    "structured",
    "query",
    "language",
  ])
    assert.ok(!words.includes(word));
});
test("freshers with Projects receive the same section recognition as Experience", () => {
  assert.deepEqual(
    component(analyzeResume(resume, jd), "structure"),
    component(analyzeResume(resume.replace("Projects:", "Experience:"), jd), "structure"),
  );
  assert.equal(component(analyzeResume(resume, jd), "structure").score, 100);
});
test("missing sections produce detection advice without inventing qualifications", () => {
  const result = analyzeResume(
    "Explained practical learning research planning testing documentation collaboration database systems outcomes reliability development maintenance projects delivery analysis reporting discovery coordination strategy training automation design review implementation examples results learning methods solutions skills.",
    jd + " Docker",
  );
  assert.ok(result.recommendations.some((tip) => tip.includes("not detected")));
  assert.ok(result.recommendations.some((tip) => tip.includes("do not add qualifications")));
  assert.doesNotMatch(JSON.stringify(result), /you lack|you are qualified|guaranteed|hire you/i);
});
test("protected demographic clauses and associated values are excluded from matching", () => {
  const ordinary = analyzeResume(resume, jd);
  const sensitive = analyzeResume(
    resume,
    jd +
      "\nGender: female.\nReligion: syntheticcreed.\nCaste: syntheticgroup.\nAge: 28.\nMarital status: married.\nDisability: syntheticcondition.",
  );
  assert.deepEqual(sensitive, ordinary);
  assert.doesNotMatch(
    JSON.stringify(sensitive),
    /syntheticcreed|syntheticgroup|syntheticcondition/,
  );
});
test("URLs and email values do not become keywords", () => {
  const result = analyzeResume(
    resume,
    jd + " contact@private.invalid https://example.invalid/secretpath",
  );
  assert.doesNotMatch(JSON.stringify(result), /private\.invalid|secretpath/);
});
test("ordinary experience-duration wording does not discard requested skills", () => {
  const result = analyzeResume(
    resume,
    jd + "\nThree years of Python experience working on database systems and automation.",
  );
  assert.ok(component(result, "skills").matched.includes("Python"));
  assert.ok(!component(result, "keywords").missing.includes("years"));
});
test("unknown terms are honest text matches, not invented semantic skills", () => {
  const result = analyzeResume(resume, jd + " supplychain procurement");
  assert.ok(component(result, "keywords").missing.includes("supplychain"));
  assert.ok(component(result, "keywords").missing.includes("procurement"));
});
test("results do not contain complete resume or JD text", () => {
  const result = JSON.stringify(analyzeResume(resume + " UNIQUE_PRIVATE_RESUME_MARKER", jd));
  assert.ok(!result.includes(resume));
  assert.ok(!result.includes(jd));
  assert.ok(!result.includes("UNIQUE_PRIVATE_RESUME_MARKER"));
});
test("maximum sizes are accepted; over-limit strings produce only fixed errors", () => {
  assert.equal(
    analyzeResume(resume.padEnd(RESUME_LIMIT), jd.padEnd(DESCRIPTION_LIMIT)).status,
    "ready",
  );
  for (const [a, b] of [
    ["SENSITIVE".padEnd(RESUME_LIMIT + 1), jd],
    [resume, "SENSITIVE".padEnd(DESCRIPTION_LIMIT + 1)],
  ]) {
    assert.throws(() => analyzeResume(a, b), {
      message: "Input exceeds the supported limit.",
    });
  }
});
test("invalid input types are rejected with sanitized errors", () => {
  assert.throws(() => analyzeResume(null, jd), {
    message: "Invalid analysis input.",
  });
  assert.throws(() => analyzeResume(resume, {}), {
    message: "Invalid analysis input.",
  });
});
test("very long tokens, malformed markup and keyword floods are bounded", () => {
  assert.equal(analyzeResume("<script>".repeat(100), "<script>".repeat(100)).score, null);
  const result = analyzeResume(
    resume,
    jd + " " + Array.from({ length: 500 }, (_, i) => `term${i}`).join(" "),
  );
  const keywords = component(result, "keywords");
  assert.ok(keywords.matched.length + keywords.missing.length <= 80);
});
