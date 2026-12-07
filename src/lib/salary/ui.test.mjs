import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";
import { Component } from "react";
import ts from "typescript";

// Existing in-memory component-test convention: real engine, synthetic UI events, no network.
const originalFetch = globalThis.fetch;
let requests = 0;
globalThis.fetch = () => {
  requests++;
  throw Error("Offline UI tests forbid network.");
};
after(() => {
  globalThis.fetch = originalFetch;
  assert.equal(requests, 0);
});
const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
const compile = (file, append = "") =>
  ts.transpileModule(read(file) + append, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
const url = (code) => "data:text/javascript;base64," + Buffer.from(code).toString("base64");
const rules = await import(url(compile("./rules.ts")));
const engine = await import(
  url(compile("./calculate.ts").replace('"./rules"', JSON.stringify(url(compile("./rules.ts")))))
);
const jsx = (type, props) => ({ type, props: props ?? {} });
const walk = (node) => {
  if (!node || typeof node !== "object") return [];
  if (Array.isArray(node)) return node.flatMap(walk);
  return [node, ...walk(node.props?.children)];
};
function expand(node) {
  if (Array.isArray(node)) return node.map(expand);
  if (!node || typeof node !== "object") return node;
  if (typeof node.type === "function") return expand(node.type(node.props));
  return { ...node, props: { ...node.props, children: expand(node.props?.children) } };
}
async function harness({ failure } = {}) {
  const states = [],
    focuses = [],
    calculations = [];
  let cursor = 0,
    tree,
    effects = [];
  const useState = (initial) => {
    const slot = cursor++;
    if (!(slot in states)) states[slot] = typeof initial === "function" ? initial() : initial;
    return [
      states[slot],
      (next) => {
        states[slot] = typeof next === "function" ? next(states[slot]) : next;
      },
    ];
  };
  const defs = {
    "react/jsx-runtime": { jsx, jsxs: jsx, Fragment: "fragment" },
    react: { Component, useState, useEffect: (fn) => effects.push(fn) },
    "@/components/ui/button": { Button: "button" },
    "@/components/ui/input": { Input: "input" },
    "@/lib/salary/calculate": {
      ...engine,
      calculateSalary: (input) => {
        calculations.push(input);
        if (failure) throw failure;
        return engine.calculateSalary(input);
      },
    },
    "@/lib/salary/rules": rules,
    "./SalaryResults": { SalaryResults: "results" },
  };
  const context = createContext({
    Intl,
    Number,
    document: {
      getElementById(id) {
        // An invalid focus destination fails rather than silently passing the test.
        const control = walk(tree).find((node) => node.props?.id === id);
        assert.ok(control, `Focus target must be mounted: ${id}`);
        return { focus: () => focuses.push(id) };
      },
    },
  });
  const module = new SourceTextModule(
    compile(
      "../../components/salary/SalaryCalculator.tsx",
      "\nexport { CalculatorForm, effectiveInput, inputIssue, calculationIssue };",
    ),
    { context },
  );
  await module.link(async (name) => {
    assert.ok(Object.hasOwn(defs, name), "Unexpected dependency");
    const values = defs[name];
    const dependency = new SyntheticModule(
      Object.keys(values),
      function () {
        for (const [key, value] of Object.entries(values)) this.setExport(key, value);
      },
      { context },
    );
    await dependency.link(() => assert.fail("Unexpected nested import"));
    await dependency.evaluate();
    return dependency;
  });
  await module.evaluate();
  const render = () => {
    cursor = 0;
    effects = [];
    tree = expand(module.namespace.CalculatorForm());
    effects.forEach((fn) => fn());
    return tree;
  };
  const nodes = (predicate) => walk(tree).filter(predicate);
  const control = (id) => {
    const n = nodes((n) => n.props?.id === `salary-${id}`)[0];
    assert.ok(n, `Missing control: ${id}`);
    return n;
  };
  const change = (id, value) => {
    control(id).props.onChange({ target: { value: String(value) } });
    render();
  };
  const check = (id, checked = true) => {
    control(id).props.onChange({ target: { checked } });
    render();
  };
  const toggle = (id, open) => {
    control(id).props.onToggle({ currentTarget: { open } });
    render();
  };
  const open = (section) => {
    toggle("customize", true);
    toggle(`section-${section}`, true);
  };
  const submit = () => {
    nodes((n) => n.type === "form")[0].props.onSubmit({ preventDefault() {} });
    render();
  };
  const ready = () => {
    change("ctc", 1_500_000);
    change("location", "Karnataka");
    check("exclusions");
  };
  render();
  return {
    nodes,
    control,
    change,
    check,
    toggle,
    open,
    submit,
    ready,
    render,
    focuses,
    calculations,
    helpers: module.namespace,
    result: () => nodes((n) => n.type === "results")[0]?.props.result,
    alert: () => nodes((n) => n.props?.role === "alert")[0]?.props.children,
  };
}

test("default form has only five primary fields, a fixed tax-year label and requested presets", async () => {
  const h = await harness();
  const ids = h
    .nodes((n) => ["input", "select"].includes(n.type) && n.props.type !== "checkbox")
    .map((n) => n.props.id)
    .sort();
  assert.deepEqual(ids, [
    "salary-basic",
    "salary-bonus",
    "salary-ctc",
    "salary-location",
    "salary-regime",
  ]);
  const presets = h
    .nodes((n) => n.type === "button" && typeof n.props.children === "object")
    .filter((n) => Array.isArray(n.props.children) && n.props.children.includes(" LPA"));
  assert.deepEqual(
    presets.map((n) => n.props.children[0]),
    [3, 5, 8, 12, 20],
  );
  presets[2].props.onClick();
  h.render();
  assert.equal(h.control("ctc").props.value, "8,00,000");
  assert.equal(h.control("customize").props.open, false);
});
test("opening Customize reveals five closed groups and no advanced input controls", async () => {
  const h = await harness();
  h.toggle("customize", true);
  const sections = h.nodes(
    (n) => n.type === "details" && n.props.id?.startsWith("salary-section-"),
  );
  assert.equal(sections.length, 5);
  assert.ok(sections.every((n) => n.props.open === false));
  assert.equal(h.nodes((n) => n.props.id === "salary-pfMode").length, 0);
});
test("collapse and reopen preserve entered values and other groups remain closed", async () => {
  const h = await harness();
  h.open("structure");
  h.change("variable", 120000);
  h.toggle("section-structure", false);
  h.toggle("customize", false);
  h.open("structure");
  assert.equal(h.control("variable").props.value, 120000);
  assert.equal(h.control("section-pf").props.open, false);
});
test("PF modes show only matching contribution and September fields", async () => {
  const h = await harness();
  h.open("pf");
  assert.equal(h.nodes((n) => n.props.id === "salary-pfEmployeeAnnual").length, 0);
  for (const [mode, expected, absent] of [
    ["confirmed", "pfEmployeeAnnual", "pfWages"],
    ["capped", "pfSeptemberEmployee", "pfEmployeeAnnual"],
    ["full", "pfWages", "pfSeptemberEmployee"],
  ]) {
    h.change("pfMode", mode);
    h.control(expected);
    assert.equal(h.nodes((n) => n.props.id === `salary-${absent}`).length, 0);
  }
});
test("gratuity and professional tax controls follow the chosen arrangement", async () => {
  const h = await harness();
  h.open("gratuity");
  assert.equal(h.nodes((n) => n.props.id === "salary-gratuity").length, 0);
  h.change("gratuityMode", "confirmed");
  h.control("gratuity");
  h.change("gratuityMode", "formula");
  h.control("gratuityWages");
  assert.equal(h.nodes((n) => n.props.id === "salary-gratuity").length, 0);
  h.open("deductions");
  h.control("ptAnnual");
  h.change("ptMode", "exempt");
  h.control("ptConfirmed");
  assert.equal(h.nodes((n) => n.props.id === "salary-ptAnnual").length, 0);
});
test("rent fields require HRA and senior-parent confirmation requires parent premiums", async () => {
  const h = await harness();
  h.open("hra");
  assert.equal(h.nodes((n) => n.props.id === "salary-rent").length, 0);
  assert.equal(h.nodes((n) => n.props.id === "salary-seniorParents").length, 0);
  h.change("hra", 200000);
  h.control("rent");
  h.control("hraCity");
  h.change("healthParents", 30000);
  h.control("seniorParents");
});
test("inactive variable and bonus payout fields do not remain visible", async () => {
  const h = await harness();
  h.open("structure");
  assert.equal(h.nodes((n) => n.props.id === "salary-variablePayout").length, 0);
  assert.equal(h.nodes((n) => n.props.id === "salary-bonusPayout").length, 0);
  h.change("variable", 10000);
  h.control("variablePayout");
  h.change("bonus", 5000);
  h.control("bonusPayout");
});
test("missing manual PT opens only the relevant group and focuses confirmation", async () => {
  const h = await harness();
  h.change("ctc", 1200000);
  h.submit();
  assert.match(h.alert(), /Confirm professional tax/);
  assert.equal(h.control("customize").props.open, true);
  assert.equal(h.control("section-deductions").props.open, true);
  assert.equal(h.control("section-pf").props.open, false);
  assert.equal(h.focuses.at(-1), "salary-ptConfirmed");
  assert.equal(h.result(), undefined);
});
test("blank active advanced field opens its closed group and receives focus", async () => {
  const h = await harness();
  h.ready();
  h.open("structure");
  h.change("da", "");
  h.toggle("section-structure", false);
  h.toggle("customize", false);
  h.submit();
  assert.match(h.alert(), /dearness allowance/);
  assert.equal(h.control("section-structure").props.open, true);
  assert.equal(h.focuses.at(-1), "salary-da");
});
test("missing September employer amount focuses that exact field", async () => {
  const h = await harness();
  h.ready();
  h.open("pf");
  h.change("pfMode", "capped");
  h.change("pfWages", 600000);
  h.check("pfConfirmed");
  h.change("pfSeptemberEmployee", 2400);
  h.toggle("section-pf", false);
  h.submit();
  assert.equal(h.focuses.at(-1), "salary-pfSeptemberEmployer");
  assert.match(h.alert(), /September employer PF/i);
});
test("bonus with automatic PT directs the user to manual treatment without changing tax rules", async () => {
  const h = await harness();
  h.ready();
  h.change("bonus", 100000);
  h.submit();
  assert.match(h.alert(), /Bonus or variable pay needs employer-confirmed/);
  assert.equal(h.focuses.at(-1), "salary-ptMode");
  assert.equal(h.calculations.length, 0);
});
test("exclusions require explicit acknowledgement and label the resulting estimate", async () => {
  const h = await harness();
  h.change("ctc", 1200000);
  h.change("location", "Karnataka");
  h.submit();
  assert.equal(h.result(), undefined);
  assert.equal(h.focuses.at(-1), "salary-exclusions");
  h.check("exclusions");
  h.submit();
  assert.ok(h.result());
  assert.ok(h.nodes((n) => n.props.role === "status").length > 0);
});
test("zero manual PT and gratuity provisions require explicit employer confirmation", async () => {
  const h = await harness();
  h.change("ctc", 1200000);
  h.submit();
  h.check("ptConfirmed");
  h.open("gratuity");
  h.change("gratuityMode", "confirmed");
  h.submit();
  assert.equal(h.result(), undefined);
  assert.equal(h.focuses.at(-1), "salary-gratuityConfirmed");
  h.check("gratuityConfirmed");
  h.check("exclusions");
  h.submit();
  assert.ok(h.result());
  assert.equal(h.result().ptAnnual, 0);
  assert.equal(h.result().gratuity, 0);
});
test("primary invalid inputs receive field-specific errors without opening unrelated groups", async () => {
  const h = await harness();
  h.submit();
  assert.equal(h.focuses.at(-1), "salary-ctc");
  assert.match(h.alert(), /greater than zero/);
  assert.equal(h.control("customize").props.open, false);
  h.change("ctc", 1500000);
  h.change("basic", 101);
  h.submit();
  assert.equal(h.focuses.at(-1), "salary-basic");
  assert.match(h.alert(), /between 0 and 100/);
});
test("changing exclusions revokes acknowledgement and invalidates results", async () => {
  const h = await harness();
  h.ready();
  h.submit();
  assert.ok(h.result());
  h.open("gratuity");
  h.change("gratuityMode", "confirmed");
  assert.equal(h.result(), undefined);
  assert.equal(h.control("exclusions").props.checked, false);
});
test("every financial edit clears results while accordion toggles do not", async () => {
  const h = await harness();
  h.ready();
  h.submit();
  h.open("hra");
  assert.ok(h.result());
  h.toggle("section-hra", false);
  assert.ok(h.result());
  h.change("basic", 40);
  assert.equal(h.result(), undefined);
  h.submit();
  assert.ok(h.result());
  h.change("regime", "old");
  assert.equal(h.result(), undefined);
});
test("annual-basic mode keeps its amount out of the percentage field", async () => {
  const h = await harness();
  h.ready();
  h.open("structure");
  h.change("basicMode", "amount");
  h.change("basic", 600000);
  h.toggle("section-structure", false);
  h.submit();
  assert.equal(h.result().basic, 600000);
  assert.equal(h.nodes((n) => n.props.id === "salary-basic").length, 0);
});
test("engine cross-field validation still blocks invalid structures and directs focus", async () => {
  const h = await harness();
  h.ready();
  h.open("hra");
  h.change("hra", 1000000);
  h.submit();
  assert.equal(h.result(), undefined);
  assert.match(h.alert(), /must fit inside fixed cash gross/);
  assert.equal(h.focuses.at(-1), "salary-hra");
});
test("unexpected errors remain sanitized and focus the accessible error message", async () => {
  const h = await harness({
    failure: Error("SYNTHETIC_PRIVATE_MARKER", { cause: Error("SECRET_CAUSE") }),
  });
  h.ready();
  h.submit();
  assert.equal(h.result(), undefined);
  assert.doesNotMatch(h.alert(), /SYNTHETIC|SECRET/);
  assert.equal(h.focuses.at(-1), "salary-error");
});
test("reset clears inputs, results, acknowledgements and all accordion state", async () => {
  const h = await harness();
  h.ready();
  h.submit();
  h.open("pf");
  h.nodes((n) => n.type === "button" && n.props.children === "Reset")[0].props.onClick();
  h.render();
  assert.equal(h.control("ctc").props.value, "");
  assert.equal(h.result(), undefined);
  assert.equal(h.control("exclusions").props.checked, false);
  assert.equal(h.control("customize").props.open, false);
  h.toggle("customize", true);
  assert.equal(h.control("section-pf").props.open, false);
});
test("inactive hidden amounts cannot affect effective inputs or calculation output", async () => {
  const h = await harness();
  const baseline = {
    ...engine.defaultSalaryInput(),
    ctc: 1500000,
    location: "Karnataka",
    ptMode: "auto",
  };
  const dirty = {
    ...baseline,
    pfEmployeeAnnual: 800000,
    pfEmployerAnnual: 800000,
    pfWages: 9000000,
    gratuity: Number.NaN,
    gratuityWages: Number.NaN,
    ptAnnual: Number.NaN,
    ptMonthly: Number.NaN,
    variablePayout: Number.NaN,
    bonusPayout: Number.NaN,
    rent: Number.NaN,
    seniorParents: true,
  };
  const expected = engine.calculateSalary(baseline);
  const actual = engine.calculateSalary(h.helpers.effectiveInput(dirty));
  assert.equal(actual.selected.tax.total, expected.selected.tax.total);
  assert.equal(actual.fixedGross, expected.fixedGross);
  assert.equal(actual.selected.annualNet, expected.selected.annualNet);
  assert.equal(actual.selected.monthlyNet, expected.selected.monthlyNet);
  assert.ok(Number.isNaN(dirty.gratuity)); // Adapter does not mutate the user's retained state.
});
test("identical active salary structures retain exact old/new engine outputs", async () => {
  const h = await harness();
  for (const overrides of [
    {},
    {
      pfMode: "confirmed",
      pfConfirmed: true,
      pfEmployeeAnnual: 36000,
      pfEmployerAnnual: 36000,
      pfEmployeeMonthly: 3000,
      pfEmployerMonthly: 3000,
    },
    {
      gratuityMode: "formula",
      gratuityConfirmed: true,
      gratuityWages: 400000,
      hra: 100000,
      rent: 240000,
      investments: 40000,
      personalNps: 30000,
    },
    { variable: 100000, variablePayout: 50, bonus: 20000, bonusPayout: 75, employerNps: 10000 },
  ]) {
    const input = { ...engine.defaultSalaryInput(), ctc: 1500000, ptConfirmed: true, ...overrides };
    const expected = engine.calculateSalary(input),
      actual = engine.calculateSalary(h.helpers.effectiveInput(input));
    for (const regime of ["old", "new"]) assert.deepEqual(actual[regime], expected[regime]);
    assert.deepEqual(actual.breakdown, expected.breakdown);
  }
});
