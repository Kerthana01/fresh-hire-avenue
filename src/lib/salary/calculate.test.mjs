// Pure synthetic calculations, no browser, server, payroll or external calculator requests.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";
import ts from "typescript";
const originalFetch = globalThis.fetch;
let network = 0;
globalThis.fetch = () => {
  network++;
  throw Error("Offline tests forbid network.");
};
after(() => {
  globalThis.fetch = originalFetch;
  assert.equal(network, 0);
});
const compile = (file) =>
  ts.transpileModule(readFileSync(new URL(file, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
const rulesUrl =
  "data:text/javascript;base64," + Buffer.from(compile("./rules.ts")).toString("base64");
const code = compile("./calculate.ts").replace('"./rules"', JSON.stringify(rulesUrl));
const engine = await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));
const {
  calculateSalary,
  defaultSalaryInput,
  incomeTax,
  slabTax,
  hraExemption,
  professionalTax,
  providentFund,
  reconcileGross,
  statutoryRound,
  formatINR,
  parseINR,
  SalaryInputError,
} = engine;
const { RULES, SOURCES, HRA_CITIES } = await import(rulesUrl);
const input = (changes) => ({
  ...defaultSalaryInput(),
  ctc: 1_500_000,
  ptConfirmed: true,
  ...changes,
});
const close = (actual, expected, epsilon = 0.011) =>
  assert.ok(Math.abs(actual - expected) <= epsilon, `${actual} != ${expected}`);

test("rule records have official sources, dates, tax year and explicit assumptions", () => {
  for (const rule of SOURCES) {
    assert.match(new URL(rule.source).hostname, /(?:gov\.in|karnataka\.gov\.in)$/);
    assert.equal(rule.taxYear, "2026-27");
    assert.equal(rule.verified, "2026-12-05");
    assert.ok(rule.effective && rule.assumptions);
  }
});
for (const bad of [0, -1, NaN, Infinity, "1200000", 10_000_000_001, 123.456])
  test(`invalid CTC ${String(bad)} is rejected`, () =>
    assert.throws(() => calculateSalary(input({ ctc: bad })), SalaryInputError));
test("unsupported year, nonfinite deductions, percentages and impossible basic are rejected", () => {
  for (const change of [
    { taxYear: "2025-26" },
    { regime: "invalid" },
    { otherEmployer: NaN },
    { variablePayout: 101 },
    { bonusPayout: -1 },
    { basic: 101 },
    { basicMode: "amount", basic: 2_000_000 },
    { month: 12 },
    { month: 1.5 },
    { location: "unknown" },
  ])
    assert.throws(() => calculateSalary(input(change)), SalaryInputError);
});
test("slab tax independent known boundary values", () => {
  for (const [regime, cases] of [
    [
      "new",
      [
        [0, 0],
        [400000, 0],
        [800000, 20000],
        [1200000, 60000],
        [1600000, 120000],
        [2000000, 200000],
        [2400000, 300000],
      ],
    ],
    [
      "old",
      [
        [0, 0],
        [250000, 0],
        [500000, 12500],
        [1000000, 112500],
      ],
    ],
  ])
    for (const [income, expected] of cases) close(slabTax(income, regime), expected);
});
for (const [regime, points] of [
  [
    "new",
    [
      [400000, 0, 0.05],
      [800000, 0.05, 0.1],
      [1200000, 0.1, 0.15],
      [1600000, 0.15, 0.2],
      [2000000, 0.2, 0.25],
      [2400000, 0.25, 0.3],
    ],
  ],
  [
    "old",
    [
      [250000, 0, 0.05],
      [500000, 0.05, 0.2],
      [1000000, 0.2, 0.3],
    ],
  ],
]) {
  for (const [boundary, below, above] of points)
    test(`${regime} slab ${boundary}: both adjacent slices`, () => {
      close(slabTax(boundary, regime) - slabTax(boundary - 10, regime), below * 10);
      close(slabTax(boundary + 10, regime) - slabTax(boundary, regime), above * 10);
    });
}
test("resident rebate boundaries and new-regime relief", () => {
  assert.equal(incomeTax(500000, "old").total, 0);
  assert.equal(incomeTax(500010, "old").total, 13000);
  assert.equal(incomeTax(1200000, "new").total, 0);
  assert.equal(incomeTax(1200010, "new").total, 10);
  const relieved = incomeTax(1260000, "new");
  assert.equal(relieved.rebateRelief, 9000);
  assert.equal(relieved.total, 62400);
  assert.equal(incomeTax(1300000, "new").rebateRelief, 0);
});
for (const regime of ["old", "new"])
  for (const threshold of regime === "old"
    ? [5_000_000, 10_000_000, 20_000_000, 50_000_000]
    : [5_000_000, 10_000_000, 20_000_000])
    test(`${regime} surcharge marginal relief at ${threshold}`, () => {
      const before = incomeTax(threshold, regime),
        after = incomeTax(threshold + 10, regime);
      assert.ok(after.surchargeRelief > 0);
      close(after.total - before.total, 10, 10);
      close(
        after.slab - after.rebate - after.rebateRelief + after.surcharge - after.surchargeRelief,
        before.slab + before.surcharge - before.surchargeRelief + 10,
      );
    });
test("surcharge rates, new-regime cap and cess", () => {
  for (const [n, rate] of [
    [6_000_000, 0.1],
    [12_000_000, 0.15],
    [30_000_000, 0.25],
    [60_000_000, 0.37],
  ])
    close(incomeTax(n, "old").surcharge, slabTax(n, "old") * rate);
  close(incomeTax(60_000_000, "new").surcharge, slabTax(60_000_000, "new") * 0.25);
  assert.equal(incomeTax(1_425_000, "new").cess, 3750);
  assert.equal(incomeTax(1_425_000, "new").total, 97500);
});
test("section 516 rounding discards paise before ten-rupee rounding", () => {
  for (const [value, expected] of [
    [104.99, 100],
    [105, 110],
    [109.99, 110],
    [0, 0],
    [1200004.99, 1200000],
    [1200005, 1200010],
  ])
    assert.equal(statutoryRound(value), expected);
  assert.throws(() => statutoryRound(-1), SalaryInputError);
});
test("all eight HRA cities and the other-location cap", () => {
  for (const city of HRA_CITIES) assert.equal(hraExemption(400000, 500000, 600000, city), 300000);
  assert.equal(hraExemption(400000, 500000, 600000, "Other"), 240000);
  assert.equal(hraExemption(400000, 60000, 600000, "Delhi"), 0);
  assert.equal(hraExemption(100000, 500000, 600000, "Delhi"), 100000);
  assert.throws(() => hraExemption(-1, 0, 0, "Other"), SalaryInputError);
});
test("common deduction caps include employee PF only once", () => {
  const r = calculateSalary(
    input({
      pfMode: "confirmed",
      pfConfirmed: true,
      pfEmployeeAnnual: 100000,
      pfEmployerAnnual: 50000,
      pfEmployeeMonthly: 8000,
      pfEmployerMonthly: 4000,
      investments: 200000,
      personalNps: 100000,
      healthSelf: 60000,
      healthParents: 80000,
      seniorParents: true,
    }),
  );
  assert.equal(r.old.personalDeductions, 275000);
  assert.equal(r.new.personalDeductions, 0);
  assert.ok(r.warnings.some((s) => s.includes("capped")));
});
test("employer NPS is included in salary before its regime-specific deduction", () => {
  const r = calculateSalary(
    input({ ctc: 2000000, basicMode: "amount", basic: 500000, employerNps: 100000 }),
  );
  assert.equal(r.fixedGross, 1900000);
  assert.equal(r.old.employerNpsDeduction, 50000);
  assert.equal(r.new.employerNpsDeduction, 70000);
  assert.equal(r.new.tax.taxable, 1855000);
});
test("PF default does not infer membership from CTC", () => {
  const r = calculateSalary(input());
  assert.equal(r.pf.employee, 0);
  assert.ok(r.warnings.some((s) => s.includes("not a finding")));
});
test("confirmed PF separates annual and selected-month values", () => {
  const pf = providentFund(
    input({
      pfMode: "confirmed",
      pfConfirmed: true,
      pfEmployeeAnnual: 28000,
      pfEmployerAnnual: 28000,
      pfEmployeeMonthly: 3000,
      pfEmployerMonthly: 3000,
    }),
  );
  assert.equal(pf.employee, 28000);
  assert.equal(pf.monthlyEmployee, 3000);
});
test("full-wage PF requires a confirmed base and arrangement", () => {
  assert.throws(() => providentFund(input({ pfMode: "full", pfWages: 600000 })), SalaryInputError);
  const pf = providentFund(input({ pfMode: "full", pfConfirmed: true, pfWages: 600000 }));
  assert.equal(pf.employee, 72000);
  assert.equal(pf.employer, 72000);
  assert.equal(pf.monthlyEmployee, 6000);
});
test("capped PF never invents September or applies the new ceiling to April", () => {
  const base = input({ pfMode: "capped", pfConfirmed: true, pfWages: 600000 });
  assert.throws(() => providentFund(base), /September/);
  // Explicit synthetic employer-confirmed September values, not an assertion of statutory proration.
  const confirmed = { ...base, pfSeptemberEmployee: 2200, pfSeptemberEmployer: 2250 };
  assert.equal(providentFund({ ...confirmed, month: 0 }).monthlyEmployee, 1800);
  assert.equal(providentFund({ ...confirmed, month: 5 }).monthlyEmployer, 2250);
  assert.equal(providentFund({ ...confirmed, month: 6 }).monthlyEmployee, 3000);
  assert.equal(providentFund(confirmed).employee, 29200);
  assert.equal(providentFund(confirmed).employer, 29250);
});
test("PF invalid confirmed values and monthly excess fail", () => {
  assert.throws(
    () =>
      providentFund(
        input({
          pfMode: "confirmed",
          pfConfirmed: true,
          pfEmployeeAnnual: 1,
          pfEmployeeMonthly: 2,
        }),
      ),
    SalaryInputError,
  );
  assert.throws(
    () => providentFund(input({ pfMode: "full", pfConfirmed: true, pfWages: 0 })),
    SalaryInputError,
  );
});
test("gratuity provision uses confirmed wages and is removed from CTC once", () => {
  const r = calculateSalary(
    input({ gratuityMode: "formula", gratuityConfirmed: true, gratuityWages: 624000 }),
  );
  assert.equal(r.gratuity, 30000);
  assert.equal(r.fixedGross, 1470000);
  assert.equal(r.new.annualNet, r.fixedGross - r.new.tax.total);
  assert.throws(
    () => calculateSalary(input({ gratuityMode: "formula", gratuityWages: 624000 })),
    SalaryInputError,
  );
  assert.equal(
    calculateSalary(input({ gratuityMode: "confirmed", gratuity: 12345 })).gratuity,
    12345,
  );
});
test("Karnataka thresholds include exactly ₹25,000 and February", () => {
  assert.equal(professionalTax("Karnataka", 24999, 0, "men"), 0);
  assert.equal(professionalTax("Karnataka", 25000, 0, "men"), 200);
  assert.equal(professionalTax("Karnataka", 25000, 10, "women"), 300);
});
test("Maharashtra threshold categories and February", () => {
  for (const [salary, category, ordinary, feb] of [
    [7500, "men", 0, 0],
    [7501, "men", 175, 175],
    [10000, "men", 175, 175],
    [10001, "men", 200, 300],
    [25000, "women", 0, 0],
    [25001, "women", 200, 300],
  ]) {
    assert.equal(professionalTax("Maharashtra", salary, 0, category), ordinary);
    assert.equal(professionalTax("Maharashtra", salary, 10, category), feb);
  }
});
test("Telangana threshold boundaries", () => {
  for (const [salary, expected] of [
    [15000, 0],
    [15001, 150],
    [20000, 150],
    [20001, 200],
  ])
    assert.equal(professionalTax("Telangana", salary, 0, "men"), expected);
});
test("unsupported PT requires explicit confirmation including zero", () => {
  assert.throws(() => calculateSalary(input({ ptMode: "auto" })), /unavailable/);
  assert.throws(() => calculateSalary(input({ ptConfirmed: false })), /confirm/);
  assert.equal(calculateSalary(input()).ptAnnual, 0);
  assert.throws(
    () => calculateSalary(input({ ptMode: "exempt", ptConfirmed: false })),
    /exemption/,
  );
  assert.equal(calculateSalary(input({ ptMode: "exempt" })).ptAnnual, 0);
  assert.throws(() => calculateSalary(input({ ptAnnual: 2600 })), /2,500/);
});
test("PT annual totals, cash deductions and old-regime deduction", () => {
  const r = calculateSalary(input({ location: "Karnataka", ptMode: "auto", month: 10 }));
  assert.equal(r.ptAnnual, 2500);
  assert.equal(r.ptMonthly, 300);
  assert.equal(r.old.tax.taxable, 1447500);
  assert.equal(r.new.tax.taxable, 1425000);
  close(r.new.monthlyNet, r.fixedGross / 12 - 300 - r.new.tax.total / 12);
});
test("variable-pay PT falls back to confirmed amounts", () => {
  assert.throws(
    () => calculateSalary(input({ location: "Karnataka", ptMode: "auto", bonus: 10000 })),
    /fixed-pay/,
  );
  assert.doesNotThrow(() =>
    calculateSalary(input({ bonus: 10000, ptMode: "manual", ptAnnual: 2500, ptMonthly: 200 })),
  );
});
test("variable payout reduction never inflates fixed gross", () => {
  const full = calculateSalary(input({ variable: 200000, bonus: 100000 }));
  const reduced = calculateSalary(
    input({ variable: 200000, bonus: 100000, variablePayout: 50, bonusPayout: 0 }),
  );
  assert.equal(full.fixedGross, reduced.fixedGross);
  assert.equal(full.fixedGross, 1200000);
  assert.equal(reduced.cashGross, 1300000);
  assert.equal(full.cashGross, 1500000);
  assert.equal(reduced.expectedVariable, 100000);
  assert.equal(reduced.expectedBonus, 0);
  assert.equal(reduced.reconciledCtc, 1500000);
});
test("personal investments are not deducted as payroll expenditure", () => {
  const a = calculateSalary(input({ investments: 0 })),
    b = calculateSalary(input({ investments: 100000 }));
  assert.equal(a.new.annualNet, b.new.annualNet);
  assert.equal(b.old.annualNet - b.fixedGross, -b.old.tax.total);
});
test("employer PF and gratuity are not deducted twice", () => {
  const r = calculateSalary(
    input({
      pfMode: "confirmed",
      pfConfirmed: true,
      pfEmployeeAnnual: 24000,
      pfEmployerAnnual: 24000,
      pfEmployeeMonthly: 2000,
      pfEmployerMonthly: 2000,
      gratuityMode: "confirmed",
      gratuity: 30000,
    }),
  );
  assert.equal(r.fixedGross, 1446000);
  assert.equal(r.new.annualNet, r.fixedGross - 24000 - r.new.tax.total);
  close(r.new.monthlyNet, r.fixedGross / 12 - 2000 - r.new.tax.total / 12);
});
test("HRA is inside gross and unavailable in new regime", () => {
  const r = calculateSalary(input({ hra: 200000, rent: 300000 }));
  assert.equal(r.fixedGross, 1500000);
  assert.equal(r.cashGross, 1500000);
  assert.equal(r.new.hra, 0);
  assert.equal(r.old.hra, 200000);
  assert.throws(() => calculateSalary(input({ hra: 1000000 })), /fit inside/);
});
test("impossible structures and unsupported taxable contributions fail safely", () => {
  for (const change of [
    { bonus: 2000000 },
    { otherPayrollAnnual: 2000000 },
    { otherPayrollAnnual: 100, otherPayrollMonthly: 200 },
    { pfMode: "full", pfConfirmed: true, pfWages: 2000000 },
    { gratuityMode: "formula", gratuityConfirmed: true, gratuityWages: 2000000 },
    { employerNps: 750001 },
  ])
    assert.throws(() => calculateSalary(input(change)), SalaryInputError);
});
test("bounded solver rejects non-convergent costs", () => {
  close(
    reconcileGross(1000, (gross) => gross * 0.1),
    909.09,
  );
  assert.throws(() => reconcileGross(1000, () => 2000), SalaryInputError);
  assert.throws(() => reconcileGross(1000, () => NaN), SalaryInputError);
});
test("fractional-rupee CTC reconciliation and chart data remain balanced", () => {
  const r = calculateSalary(
    input({
      ctc: 1234567.89,
      otherEmployer: 1234.56,
      gratuityMode: "confirmed",
      gratuity: 2345.67,
      variable: 10000.12,
    }),
  );
  close(
    r.breakdown.reduce((sum, p) => sum + p.value, 0),
    1234567.89,
    0.000001,
  );
});
test("input is not mutated or retained by reference", () => {
  const values = input(),
    original = { ...values };
  const r = calculateSalary(values);
  assert.deepEqual(values, original);
  values.ctc = 1;
  assert.equal(r.input.ctc, 1500000);
});
test("Indian amount parsing and formatting avoid ambiguous input", () => {
  for (const text of ["12,00,000", "1,200,000", "1200000", "12,00,000.50"])
    assert.ok(Number.isFinite(parseINR(text)));
  for (const text of ["", "1e6", "-100", "12,0000", "Infinity", "₹1200", "1.234"])
    assert.ok(Number.isNaN(parseINR(text)));
  assert.equal(formatINR(1200000), "₹12,00,000");
  assert.equal(formatINR(123.45), "₹123.45");
});
test("representative salary-only tax fixtures derived independently from statutory slabs", () => {
  for (const [gross, newTax, oldTax] of [
    [1275000, 0, 187200],
    [1335000, 62400, 205920],
    [1500000, 97500, 257400],
  ]) {
    // These are gross-salary fixtures without employer costs, HRA, PF, PT or personal deductions.
    const r = calculateSalary(input({ ctc: gross }));
    assert.equal(r.new.tax.total, newTax);
    assert.equal(r.old.tax.total, oldTax);
  }
});
