// Offline content, state, route and actual component-handler regressions.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";
import ts from "typescript";
import * as React from "react";
import * as runtime from "react/jsx-runtime";
import * as accordion from "@radix-ui/react-accordion";
import { renderToStaticMarkup } from "react-dom/server";

const base = new URL("../../", import.meta.url);
const source = (path) => readFileSync(new URL(path, base), "utf8");
const plain = (value) => JSON.parse(JSON.stringify(value));
async function load(path, definitions = {}) {
  const context = createContext({ URL });
  const cache = new Map();
  function synthetic(id, values) {
    return new SyntheticModule(
      Object.keys(values),
      function () {
        for (const [key, value] of Object.entries(values)) this.setExport(key, value);
      },
      { context, identifier: id },
    );
  }
  async function get(id) {
    if (cache.has(id)) return cache.get(id);
    let module;
    if (Object.hasOwn(definitions, id)) module = synthetic(id, definitions[id]);
    else {
      const text = source(id);
      module = new SourceTextModule(
        ts.transpileModule(text, {
          compilerOptions: {
            module: ts.ModuleKind.ESNext,
            target: ts.ScriptTarget.ES2022,
            jsx: ts.JsxEmit.ReactJSX,
          },
        }).outputText,
        {
          context,
          identifier: id,
          initializeImportMeta: (meta) => {
            meta.env = { PROD: false, MODE: "development" };
          },
        },
      );
    }
    cache.set(id, module);
    await module.link(async (name, parent) => {
      if (Object.hasOwn(definitions, name)) return get(name);
      if (name.startsWith("@/")) return get(name.replace("@/", "") + ".ts");
      assert.ok(name.startsWith("."), "Unapproved offline import: " + name);
      const resolved = new URL(name, new URL(parent.identifier, base)).pathname;
      const root = base.pathname;
      return get(resolved.slice(root.length) + ".ts");
    });
    return module;
  }
  const module = await get(path);
  await module.evaluate();
  return module.namespace;
}
const model = await load("lib/interview/model.ts");
const content = await load("lib/interview/questions.ts");
const learning = await load("lib/interview/learning.ts");
const reducer = model.createPracticeReducer(
  content.allQuestions,
  learning.quizQuestions,
  learning.mockPrompts,
);
const initial = model.emptyPractice;

test("42 stable questions cover HR, all three subjects and role discussions", () => {
  assert.equal(content.allQuestions.length, 42);
  assert.equal(content.hrQuestions.length, 12);
  assert.equal(content.roleQuestions.length, 12);
  assert.equal(new Set(content.allQuestions.map((q) => q.id)).size, 42);
  for (const subject of content.subjects)
    assert.equal(content.technicalQuestions.filter((q) => q.topic === subject.slug).length, 6);
});
test("all content has valid review dates, meaningful explanations and safe identifiers", () => {
  for (const q of content.allQuestions) {
    assert.match(q.id, /^[a-z][a-z0-9-]+$/);
    assert.equal(q.reviewed, "2026-12-14");
    assert.ok(q.prompt.endsWith("?") || q.prompt.endsWith("."));
    assert.ok(q.answer.join(" ").length > 100);
    assert.ok(q.takeaway.length > 25);
    assert.ok(["Foundation", "Intermediate"].includes(q.difficulty));
  }
});
test("technical answers reference documented authoritative HTTPS sources", () => {
  for (const q of content.technicalQuestions) {
    assert.ok(q.sourceIds.length > 0);
    for (const id of q.sourceIds) {
      const reference = content.sources[id];
      assert.ok(reference?.title);
      const url = new URL(reference.url);
      assert.equal(url.protocol, "https:");
      assert.ok(
        ["developer.mozilla.org", "www.postgresql.org", "docs.python.org"].includes(url.hostname),
      );
    }
  }
});
test("HR answers identify samples and do not present fictional experience as fact", () => {
  for (const q of content.hrQuestions)
    assert.match(q.answer.join(" "), /Sample (?:answer.*fictional|questions)/);
  assert.match(source("routes/interview-preparation.hr.tsx"), /Do not copy their qualifications/);
});
test("all four requested role paths resolve to unique real questions and five mock prompts", () => {
  assert.deepEqual(plain(learning.roles.map((r) => r.name)), [
    "Software Developer",
    "Data Analyst",
    "Data Engineer",
    "Business Analyst",
  ]);
  for (const role of learning.roles) {
    assert.equal(role.questionIds.length, 7);
    assert.equal(new Set(role.questionIds).size, role.questionIds.length);
    for (const id of role.questionIds) assert.ok(content.allQuestions.some((q) => q.id === id));
    assert.equal(role.mockIds.length, 5);
    for (const id of role.mockIds) assert.ok(learning.mockPrompts.some((p) => p.id === id));
  }
});
test("four substantial guides have unique slugs and dates", () => {
  assert.equal(learning.guides.length, 4);
  assert.equal(new Set(learning.guides.map((g) => g.slug)).size, 4);
  for (const guide of learning.guides) {
    assert.match(guide.slug, /^[a-z-]+$/);
    assert.equal(guide.reviewed, content.REVIEW_DATE);
    assert.equal(guide.sections.length, 3);
    for (const section of guide.sections) assert.ok(section.paragraphs.join(" ").length > 100);
  }
});
test("quiz bank has 12 unambiguous fixed-choice questions and valid keys", () => {
  assert.equal(learning.quizQuestions.length, 12);
  assert.equal(new Set(learning.quizQuestions.map((q) => q.id)).size, 12);
  for (const q of learning.quizQuestions) {
    assert.equal(q.options.length, 4);
    assert.equal(new Set(q.options).size, 4);
    assert.ok(Number.isInteger(q.correct) && q.correct >= 0 && q.correct < 4);
    assert.ok(q.explanation.length > 40);
    assert.equal(q.reviewed, content.REVIEW_DATE);
  }
  assert.equal(learning.quizQuestions.filter((q) => q.topic === "Numerical").length, 6);
});
test("numerical quiz answers match independent arithmetic", () => {
  const expected = [
    "₹" + 800 * 0.85,
    String((50 / 5) * 3),
    `${(12 + 18 + 20 + 30) / 4} minutes`,
    `${1 / (1 / 6 + 1 / 3)} hours`,
    "4% lower",
    "2/5",
  ];
  learning.quizQuestions
    .filter((q) => q.topic === "Numerical")
    .forEach((q, i) => assert.equal(q.options[q.correct], expected[i]));
});
test("logical answers and explanations preserve assumptions and uncertainty", () => {
  const qs = learning.quizQuestions.filter((q) => q.topic === "Logical");
  assert.deepEqual(plain(qs.map((q) => q.correct)), [2, 0, 3, 1, 2, 1]);
  assert.match(qs[0].prompt, /stated rule/);
  assert.match(qs[4].explanation, /does not establish whether a build ran/);
  assert.match(qs[5].explanation, /not causation/);
});
test("search is case-insensitive, combines terms and filters difficulty", () => {
  assert.equal(model.filterQuestions(content.allQuestions, " CLOSURE ", "all")[0].id, "js-closure");
  assert.equal(model.filterQuestions(content.allQuestions, "outer captured", "all").length, 1);
  assert.ok(
    model
      .filterQuestions(content.allQuestions, "", "Intermediate")
      .every((q) => q.difficulty === "Intermediate"),
  );
  assert.equal(model.filterQuestions(content.allQuestions, "", "all").length, 42);
});
test("search handles punctuation literally and empty results honestly", () => {
  assert.equal(model.filterQuestions(content.allQuestions, "[.*", "all").length, 0);
  assert.equal(model.filterQuestions(content.allQuestions, "unknown-subject", "all").length, 0);
  assert.ok(
    model.filterQuestions(content.allQuestions, "===", "all").some((q) => q.id === "js-equality"),
  );
  assert.doesNotThrow(() => model.filterQuestions(content.allQuestions, "x".repeat(50000), "all"));
});
test("initial state is empty and independent per session", () => {
  const a = initial(),
    b = initial();
  assert.deepEqual(plain(a), { reviewed: [], answers: {}, ratings: {} });
  a.reviewed.push("hr-introduction");
  assert.equal(b.reviewed.length, 0);
});
test("question review is idempotent, removable and rejects unknown IDs", () => {
  const first = reducer(initial(), { type: "review", id: "hr-introduction", checked: true });
  const second = reducer(first, { type: "review", id: "hr-introduction", checked: true });
  assert.equal(second.reviewed.length, 1);
  assert.equal(first.reviewed.length, 1);
  assert.equal(reducer(second, { type: "review", id: "unknown", checked: true }), second);
  assert.equal(
    reducer(second, { type: "review", id: "hr-introduction", checked: false }).reviewed.length,
    0,
  );
});
test("checked quiz responses cannot be changed without reset", () => {
  const q = learning.quizQuestions[0];
  const state = reducer(initial(), { type: "answer", id: q.id, option: 1 });
  assert.equal(reducer(state, { type: "answer", id: q.id, option: q.correct }), state);
  assert.equal(state.answers[q.id], 1);
});
test("invalid options and unknown quiz IDs cannot enter state", () => {
  for (const option of [-1, 4, 0.5, NaN]) {
    const state = initial();
    assert.equal(reducer(state, { type: "answer", id: "apt-percentage", option }), state);
  }
  const state = initial();
  assert.equal(reducer(state, { type: "answer", id: "unknown", option: 0 }), state);
});
test("empty quiz has neutral accuracy and is not complete", () => {
  assert.deepEqual(plain(model.quizSummary(learning.quizQuestions, {})), {
    total: 12,
    attempted: 0,
    correct: 0,
    percentage: null,
    complete: false,
  });
  assert.equal(model.quizSummary([], {}).complete, false);
});
test("scoring uses checked answers and never counts skipped answers as attempted", () => {
  const answers = { "apt-percentage": 0, "apt-ratio": 0, unknown: 0 };
  const summary = model.quizSummary(learning.quizQuestions, answers);
  assert.deepEqual(plain(summary), {
    total: 12,
    attempted: 2,
    correct: 1,
    percentage: 50,
    complete: false,
  });
});
test("all-correct and all-wrong scoring is deterministic", () => {
  const correct = Object.fromEntries(learning.quizQuestions.map((q) => [q.id, q.correct]));
  const wrong = Object.fromEntries(learning.quizQuestions.map((q) => [q.id, (q.correct + 1) % 4]));
  assert.equal(model.quizSummary(learning.quizQuestions, correct).percentage, 100);
  assert.equal(model.quizSummary(learning.quizQuestions, correct).complete, true);
  assert.equal(model.quizSummary(learning.quizQuestions, wrong).percentage, 0);
  assert.equal(model.quizSummary(learning.quizQuestions, wrong).complete, true);
});
test("duplicate question records and invalid answer values cannot inflate scoring", () => {
  const q = learning.quizQuestions[0];
  assert.equal(model.quizSummary([q, q], { [q.id]: q.correct }).total, 1);
  for (const answer of [-1, 4, "0", 0.5, NaN])
    assert.equal(model.quizSummary([q], { [q.id]: answer }).attempted, 0);
});
test("mock ratings are validated self-reflections, not proficiency scores", () => {
  const state = reducer(initial(), { type: "rate", id: "mock-intro", rating: "developing" });
  assert.equal(state.ratings["mock-intro"], "developing");
  assert.equal(reducer(state, { type: "rate", id: "unknown", rating: "comfortable" }), state);
  assert.equal(reducer(state, { type: "rate", id: "mock-intro", rating: "expert" }), state);
});
test("quiz reset preserves reviewed questions and mock ratings", () => {
  let state = reducer(initial(), { type: "review", id: "hr-introduction", checked: true });
  state = reducer(state, { type: "rate", id: "mock-intro", rating: "revisit" });
  state = reducer(state, { type: "answer", id: "apt-percentage", option: 0 });
  const reset = reducer(state, { type: "reset-quiz" });
  assert.deepEqual(plain(reset.answers), {});
  assert.equal(reset.reviewed.length, 1);
  assert.equal(reset.ratings["mock-intro"], "revisit");
  assert.equal(Object.keys(state.answers).length, 1);
});
test("full reset drops references to previous state", () => {
  const state = reducer(initial(), { type: "answer", id: "apt-percentage", option: 0 });
  const reset = reducer(state, { type: "reset" });
  assert.deepEqual(plain(reset), plain(initial()));
  assert.notEqual(reset.answers, state.answers);
  assert.notEqual(reset.reviewed, state.reviewed);
  assert.notEqual(reset.ratings, state.ratings);
});

// Actual JSX handlers with deterministic in-memory hooks; no DOM or browser claims.
const jsx = (type, props) => ({ type, props: props ?? {} });
function nodes(node) {
  if (Array.isArray(node)) return node.flatMap(nodes);
  if (!node || typeof node !== "object") return [];
  return [node, ...nodes(node.props?.children)];
}
function text(node) {
  if (Array.isArray(node)) return node.map(text).join("");
  if (node == null || typeof node === "boolean") return "";
  if (typeof node !== "object") return String(node);
  return text(node.props?.children);
}
const find = (tree, predicate) => {
  const node = nodes(tree).find(predicate);
  assert.ok(node, "Expected UI element was not found");
  return node;
};
const button = (tree, label) => find(tree, (n) => n.type === "button" && text(n) === label);
async function ui(file, component, props = {}) {
  const slots = [];
  let index = 0;
  let effects = [];
  let focusCount = 0;
  let state = initial();
  const session = {
    get state() {
      return state;
    },
    dispatch(action) {
      state = reducer(state, action);
    },
  };
  const hooks = {
    useState(value) {
      const slot = index++;
      if (!(slot in slots)) slots[slot] = typeof value === "function" ? value() : value;
      return [
        slots[slot],
        (next) => {
          slots[slot] = typeof next === "function" ? next(slots[slot]) : next;
        },
      ];
    },
    useId: () => "offline-id",
    useRef(value) {
      const slot = index++;
      if (!(slot in slots)) slots[slot] = { current: value };
      return slots[slot];
    },
    useEffect(callback, deps) {
      const slot = index++;
      const previous = slots[slot];
      if (!previous || deps.some((dep, i) => dep !== previous[i])) effects.push(callback);
      slots[slot] = deps;
    },
  };
  const exports = await load(`components/interview/${file}.tsx`, {
    react: hooks,
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "./PracticeSession": { usePractice: () => session },
    "lucide-react": Object.fromEntries(
      ["Search", "CheckCircle2", "CircleHelp", "RotateCcw"].map((name) => [name, "svg"]),
    ),
    "@/components/ui/button": { Button: "button" },
    "@/components/ui/input": { Input: "input" },
    "@/components/ui/progress": { Progress: "progress" },
    "@/components/ui/accordion": {
      Accordion: "div",
      AccordionItem: "article",
      AccordionTrigger: "button",
      AccordionContent: "section",
    },
  });
  return {
    render() {
      index = 0;
      effects = [];
      const tree = exports[component](props);
      for (const node of nodes(tree))
        if (node.props.ref)
          node.props.ref.current = {
            focus() {
              focusCount++;
            },
          };
      for (const callback of effects) callback();
      return tree;
    },
    session,
    get focusCount() {
      return focusCount;
    },
  };
}
test("question UI searches, clears filters and marks exact questions reviewed", async () => {
  const fixture = await ui("QuestionCollection", "QuestionCollection", {
    questions: content.allQuestions,
    label: "Test questions",
  });
  let tree = fixture.render();
  find(tree, (n) => n.type === "input" && n.props.type === "search").props.onChange({
    target: { value: "closure" },
  });
  tree = fixture.render();
  assert.match(text(tree), /1 of 42 questions/);
  find(tree, (n) => n.type === "input" && n.props.type === "checkbox").props.onChange({
    target: { checked: true },
  });
  assert.deepEqual(plain(fixture.session.state.reviewed), ["js-closure"]);
  button(tree, "Clear filters").props.onClick();
  assert.match(text(fixture.render()), /42 of 42 questions/);
});
test("question UI displays an honest empty state and accessible labels", async () => {
  const fixture = await ui("QuestionCollection", "QuestionCollection", {
    questions: content.hrQuestions,
    label: "HR",
  });
  let tree = fixture.render();
  const search = find(tree, (n) => n.type === "input" && n.props.type === "search");
  assert.equal(search.props.maxLength, 120);
  assert.ok(nodes(tree).some((n) => n.type === "label" && n.props.htmlFor === search.props.id));
  search.props.onChange({ target: { value: "nomatchesatall" } });
  tree = fixture.render();
  assert.match(text(tree), /No matching questions/);
  assert.equal(
    nodes(tree).filter((n) => n.type === "input" && n.props.type === "checkbox").length,
    0,
  );
});
test("quiz handlers require a choice and lock checked answers", async () => {
  const fixture = await ui("QuizPractice", "QuizPractice");
  let tree = fixture.render();
  assert.equal(button(tree, "Check answer").props.disabled, true);
  find(tree, (n) => n.type === "input" && n.props.value === 0).props.onChange();
  tree = fixture.render();
  assert.equal(button(tree, "Check answer").props.disabled, false);
  button(tree, "Check answer").props.onClick();
  tree = fixture.render();
  assert.match(text(tree), /Correct answer: ₹680/);
  assert.equal(fixture.session.state.answers["apt-percentage"], 0);
  assert.equal(button(tree, "Answer checked").props.disabled, true);
  assert.ok(
    nodes(tree)
      .filter((n) => n.type === "input")
      .every((n) => n.props.disabled),
  );
});
test("quiz gives explanatory feedback for wrong answers without false success", async () => {
  const fixture = await ui("QuizPractice", "QuizPractice");
  find(fixture.render(), (n) => n.type === "input" && n.props.value === 1).props.onChange();
  button(fixture.render(), "Check answer").props.onClick();
  const tree = fixture.render();
  assert.match(text(tree), /Not quite/);
  assert.match(text(tree), /800 − 120/);
  assert.match(text(tree), /0% accuracy/);
  assert.ok(nodes(tree).some((n) => n.props.role === "status"));
});
test("quiz next/previous, category changes and reset preserve consistent state", async () => {
  const fixture = await ui("QuizPractice", "QuizPractice");
  let tree = fixture.render();
  assert.equal(button(tree, "Previous question").props.disabled, true);
  find(tree, (n) => n.type === "input" && n.props.value === 0).props.onChange();
  button(fixture.render(), "Check answer").props.onClick();
  button(fixture.render(), "Next question").props.onClick();
  assert.match(text(fixture.render()), /Question 2 of 12/);
  button(fixture.render(), "Previous question").props.onClick();
  assert.equal(button(fixture.render(), "Answer checked").props.disabled, true);
  find(fixture.render(), (n) => n.type === "select").props.onChange({
    target: { value: "Logical" },
  });
  assert.match(text(fixture.render()), /Question 1 of 6/);
  button(fixture.render(), "Reset all quiz answers").props.onClick();
  assert.deepEqual(plain(fixture.session.state.answers), {});
  assert.match(text(fixture.render()), /Check an answer to see/);
});
test("question navigation focuses its new legend", async () => {
  const fixture = await ui("QuizPractice", "QuizPractice");
  let tree = fixture.render();
  assert.equal(fixture.focusCount, 0);
  assert.equal(find(tree, (n) => n.type === "legend").props.tabIndex, -1);
  button(tree, "Next question").props.onClick();
  tree = fixture.render();
  assert.equal(fixture.focusCount, 1);
  assert.match(text(find(tree, (n) => n.type === "legend")), /ratio/);
});
test("actual React and Radix SSR retain collapsed answers without disclosing practice state", async () => {
  const module = await load("components/interview/QuestionCollection.tsx", {
    react: React,
    "react/jsx-runtime": runtime,
    "./PracticeSession": { usePractice: () => ({ state: initial(), dispatch() {} }) },
    "lucide-react": { Search: (props) => React.createElement("svg", props) },
    "@/components/ui/button": { Button: (props) => React.createElement("button", props) },
    "@/components/ui/input": { Input: (props) => React.createElement("input", props) },
    "@/components/ui/accordion": {
      Accordion: accordion.Root,
      AccordionItem: accordion.Item,
      AccordionTrigger: accordion.Trigger,
      AccordionContent: accordion.Content,
    },
  });
  const html = renderToStaticMarkup(
    React.createElement(module.QuestionCollection, {
      questions: [content.hrQuestions[0]],
      label: "HR questions",
    }),
  );
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /hidden=""/);
  assert.match(html, /Sample answer — fictional fresher/);
  assert.doesNotMatch(html, /checked=""|"answers":|"ratings":/);
});
test("mock session reveals checklist, records only self-ratings and changes role safely", async () => {
  const fixture = await ui("MockInterview", "MockInterview");
  let tree = fixture.render();
  assert.match(text(tree), /no timer, microphone access or answer submission/i);
  button(tree, "Start Software Developer session").props.onClick();
  tree = fixture.render();
  assert.match(text(tree), /Prompt 1 of 5/);
  const reveal = button(tree, "Reveal the reflection checklist");
  assert.equal(reveal.props["aria-expanded"], false);
  reveal.props.onClick();
  tree = fixture.render();
  assert.equal(button(tree, "Hide the checklist").props["aria-expanded"], true);
  const reflection = nodes(tree).filter((n) => n.type === "input" && n.props.type === "radio")[1];
  reflection.props.onChange();
  assert.equal(fixture.session.state.ratings["mock-intro"], "developing");
  button(fixture.render(), "Next prompt").props.onClick();
  assert.equal(
    button(fixture.render(), "Reveal the reflection checklist").props["aria-expanded"],
    false,
  );
  find(fixture.render(), (n) => n.type === "select").props.onChange({
    target: { value: "data-engineer" },
  });
  assert.ok(button(fixture.render(), "Start Data Engineer session"));
  assert.equal(fixture.session.state.ratings["mock-intro"], "developing");
});
test("mock summary distinguishes unrated prompts and never claims an evaluation", async () => {
  const fixture = await ui("MockInterview", "MockInterview");
  button(fixture.render(), "Start Software Developer session").props.onClick();
  for (let i = 0; i < 4; i++) button(fixture.render(), "Next prompt").props.onClick();
  button(fixture.render(), "View my reflections").props.onClick();
  const tree = fixture.render();
  assert.match(text(tree), /0 of 5/);
  assert.match(text(tree), /Not self-rated yet/);
  assert.match(text(tree), /not measured skill levels/);
  button(tree, "Review prompts again").props.onClick();
  assert.match(text(fixture.render()), /Prompt 1 of 5/);
});
test("practice modules have no network, persistence, telemetry or server API integrations", () => {
  for (const folder of ["lib/interview", "components/interview"])
    for (const file of readdirSync(new URL(folder, base))) {
      if (!/\.tsx?$/.test(file)) continue;
      const code = source(`${folder}/${file}`);
      const forbidden = new Set([
        "fetch",
        "XMLHttpRequest",
        "WebSocket",
        "sendBeacon",
        "localStorage",
        "sessionStorage",
        "indexedDB",
        "console",
        "supabase",
        "createServerFn",
        "useQuery",
        "useMutation",
        "getUserMedia",
        "MediaRecorder",
        "dangerouslySetInnerHTML",
        "eval",
      ]);
      const ast = ts.createSourceFile(
        file,
        code,
        ts.ScriptTarget.Latest,
        true,
        file.endsWith("tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
      );
      function visit(node) {
        if (ts.isIdentifier(node))
          assert.ok(
            !forbidden.has(node.text),
            `${folder}/${file}: forbidden runtime identifier ${node.text}`,
          );
        ts.forEachChild(node, visit);
      }
      visit(ast);
    }
});
test("session provider owns ephemeral state and reset remounts child practice controls", () => {
  const code = source("components/interview/PracticeSession.tsx");
  assert.match(code, /useReducer\(reducer, undefined, emptyPractice\)/);
  assert.match(code, /key=\{revision\}/);
  assert.match(code, /dispatch\(\{ type: "reset" \}\)/);
  assert.doesNotMatch(code, /export const.*state\s*=/);
});
test("practice collects no free-text personal answers and form submission is absent", () => {
  for (const file of ["QuizPractice", "MockInterview"]) {
    const code = source(`components/interview/${file}.tsx`);
    assert.doesNotMatch(code, /<form|<textarea|type="(?:text|email|password)"|onSubmit/);
    assert.match(code, /<fieldset/);
    assert.match(code, /<legend/);
  }
});
test("dynamic route loaders reject invalid slugs and return only static content", async () => {
  for (const [file, param, good] of [
    ["technical.$subject", "subject", "javascript"],
    ["roles.$role", "role", "data-engineer"],
    ["guides.$slug", "slug", "answer-with-star"],
  ]) {
    let options;
    const route = await load(`routes/interview-preparation.${file}.tsx`, {
      "@tanstack/react-router": {
        createFileRoute: () => (value) => {
          options = value;
          return value;
        },
        notFound: () => Error("NOT_FOUND"),
        Link: "a",
      },
      "react/jsx-runtime": { jsx, jsxs: jsx },
      "@/components/ui/button": { Button: "button" },
      "@/components/interview/LearningLayout": { PageHeading: "header" },
      "@/components/interview/QuestionCollection": { QuestionCollection: "section" },
      "@/components/interview/GuideArticle": { GuideArticle: "article" },
      "@/lib/interview/seo": { interviewHead: () => ({}) },
    });
    assert.ok(route.Route);
    const value = options.loader({ params: { [param]: good } });
    assert.equal(value.slug, good);
    assert.throws(() => options.loader({ params: { [param]: "unknown" } }), /NOT_FOUND/);
    assert.doesNotMatch(JSON.stringify(value), /"answers"|"ratings"|"session"/);
  }
});
test("metadata uses canonical URLs, safe JSON-LD and development noindex", async () => {
  const seo = await load("lib/interview/seo.ts", {
    "@/lib/seo-schema": {
      SITE_URL: "https://careeralerts.co.in",
      breadcrumbSchema: (items) => ({ "@type": "BreadcrumbList", items }),
      safeJsonLd: (value) => JSON.stringify(value),
    },
  });
  const head = seo.interviewHead(
    "SQL Interview Preparation",
    "Practice SQL",
    "/interview-preparation/technical/sql",
  );
  assert.equal(
    head.links[0].href,
    "https://careeralerts.co.in/interview-preparation/technical/sql",
  );
  assert.ok(head.meta.some((m) => m.name === "robots" && m.content === "noindex, nofollow"));
  assert.equal(seo.interviewHeaders()["X-Robots-Tag"], "noindex, nofollow");
  assert.equal(JSON.parse(head.scripts[0].children)["@type"], "BreadcrumbList");
});
test("approved interview activation preserves prior tool privacy and preview restrictions", () => {
  assert.match(source("routes/sitemap[.]xml.ts"), /interviewSitemapPages/);
  assert.match(
    source("components/Header.tsx"),
    /to: "\/interview-preparation",[\s\S]*?label: "Interview Preparation",[\s\S]*?preview: false/,
  );
  const homepage = source("routes/index.tsx");
  assert.match(homepage, /"interview-preparation"/);
  assert.match(homepage, /to="\/interview-preparation"/);
  const parent = source("routes/interview-preparation.tsx");
  assert.match(parent, /headers: interviewHeaders/);
  assert.match(parent, /noindex, nofollow/);
  for (const path of [
    "tools/ats-resume-checker",
    "tools/cover-letter-generator",
    "tools/in-hand-salary-calculator",
  ])
    assert.ok(source("routes/__root.tsx").includes(path));
});
