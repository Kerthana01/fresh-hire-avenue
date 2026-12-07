import { HRA_CITIES, MONTHS, RULES, TAX_YEAR, type Regime } from "./rules";

export type SalaryInput = {
  ctc: number;
  taxYear: typeof TAX_YEAR;
  regime: Regime;
  location: "Karnataka" | "Maharashtra" | "Telangana" | "Manual";
  basicMode: "percent" | "amount";
  basic: number;
  da: number;
  variable: number;
  bonus: number;
  variablePayout: number;
  bonusPayout: number;
  employerNps: number;
  otherEmployer: number;
  pfMode: "none" | "confirmed" | "capped" | "full";
  pfConfirmed: boolean;
  pfWages: number;
  pfEmployeeAnnual: number;
  pfEmployerAnnual: number;
  pfEmployeeMonthly: number;
  pfEmployerMonthly: number;
  pfSeptemberEmployee: number;
  pfSeptemberEmployer: number;
  gratuityMode: "none" | "confirmed" | "formula";
  gratuity: number;
  gratuityWages: number;
  gratuityConfirmed: boolean;
  ptMode: "auto" | "manual" | "exempt";
  ptConfirmed: boolean;
  ptAnnual: number;
  ptMonthly: number;
  ptCategory: "men" | "women";
  hra: number;
  rent: number;
  hraCity: string;
  investments: number;
  personalNps: number;
  healthSelf: number;
  healthParents: number;
  seniorParents: boolean;
  otherPayrollAnnual: number;
  otherPayrollMonthly: number;
  month: number;
};
export const defaultSalaryInput = (): SalaryInput => ({
  ctc: 0,
  taxYear: TAX_YEAR,
  regime: "new",
  location: "Manual",
  basicMode: "percent",
  basic: 50,
  da: 0,
  variable: 0,
  bonus: 0,
  variablePayout: 100,
  bonusPayout: 100,
  employerNps: 0,
  otherEmployer: 0,
  pfMode: "none",
  pfConfirmed: false,
  pfWages: 0,
  pfEmployeeAnnual: 0,
  pfEmployerAnnual: 0,
  pfEmployeeMonthly: 0,
  pfEmployerMonthly: 0,
  pfSeptemberEmployee: Number.NaN,
  pfSeptemberEmployer: Number.NaN,
  gratuityMode: "none",
  gratuity: 0,
  gratuityWages: 0,
  gratuityConfirmed: false,
  ptMode: "manual",
  ptConfirmed: false,
  ptAnnual: 0,
  ptMonthly: 0,
  ptCategory: "men",
  hra: 0,
  rent: 0,
  hraCity: "Other",
  investments: 0,
  personalNps: 0,
  healthSelf: 0,
  healthParents: 0,
  seniorParents: false,
  otherPayrollAnnual: 0,
  otherPayrollMonthly: 0,
  month: 8,
});
export class SalaryInputError extends Error {}
function requireInput(condition: boolean, message: string): asserts condition {
  if (!condition) throw new SalaryInputError(message);
}
const amount = (n: number) => Number.isFinite(n) && n >= 0 && n <= 10_000_000_000;
const money = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const formatINR = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(n);
export function parseINR(value: string): number {
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d{1,2})?$/.test(value.trim()))
    return Number.NaN;
  return Number(value.replaceAll(",", "").trim());
}
// Section 516: discard paise, then round the rupee amount to the nearest ten.
export function statutoryRound(n: number) {
  requireInput(amount(n), "Amount is outside the supported range.");
  return Math.floor((Math.floor(n) + 5) / 10) * 10;
}
export function slabTax(income: number, regime: Regime) {
  requireInput(amount(income) && (regime === "old" || regime === "new"), "Invalid tax inputs.");
  let previous = 0,
    tax = 0;
  for (const [ceiling, rate] of regime === "new" ? RULES.newSlabs : RULES.oldSlabs) {
    tax += Math.max(0, Math.min(income, ceiling) - previous) * rate;
    previous = ceiling;
    if (income <= ceiling) break;
  }
  return tax;
}
function surchargeRate(income: number, regime: Regime) {
  let rate = 0;
  for (const [threshold, next] of RULES.surcharge) if (income > threshold) rate = next;
  return regime === "new" ? Math.min(rate, 0.25) : rate;
}
export function incomeTax(value: number, regime: Regime) {
  const taxable = statutoryRound(value),
    slab = slabTax(taxable, regime);
  const limits = RULES.rebate[regime];
  const rebate = taxable <= limits.threshold ? Math.min(slab, limits.max) : 0;
  const rebateRelief =
    regime === "new" && taxable > limits.threshold
      ? Math.max(0, slab - (taxable - limits.threshold))
      : 0;
  const base = Math.max(0, slab - rebate - rebateRelief);
  const surcharge = base * surchargeRate(taxable, regime);
  let beforeCess = base + surcharge;
  // Recursively use the threshold's already-relieved tax, never its higher next-band rate.
  const atThreshold = (n: number): number => {
    let result = slabTax(n, regime) * (1 + surchargeRate(n, regime));
    for (const [threshold] of RULES.surcharge) {
      if (threshold >= n || (regime === "new" && threshold === 50_000_000)) break;
      result = Math.min(result, atThreshold(threshold) + n - threshold);
    }
    return result;
  };
  for (const [threshold] of RULES.surcharge) {
    if (taxable <= threshold || (regime === "new" && threshold === 50_000_000)) break;
    beforeCess = Math.min(beforeCess, atThreshold(threshold) + taxable - threshold);
  }
  const surchargeRelief = Math.max(0, base + surcharge - beforeCess);
  const cess = beforeCess * RULES.cess;
  return {
    taxable,
    slab: money(slab),
    rebate,
    rebateRelief: money(rebateRelief),
    surcharge: money(surcharge),
    surchargeRelief: money(surchargeRelief),
    cess: money(cess),
    total: statutoryRound(beforeCess + cess),
  };
}
export function hraExemption(hra: number, rent: number, salary: number, city: string) {
  requireInput([hra, rent, salary].every(amount), "Invalid HRA amounts.");
  const percentage = HRA_CITIES.some((name) => name === city) ? 0.5 : 0.4;
  return money(Math.max(0, Math.min(hra, rent - salary * 0.1, salary * percentage)));
}
export function professionalTax(
  location: SalaryInput["location"],
  monthly: number,
  month: number,
  category: SalaryInput["ptCategory"],
) {
  requireInput(
    amount(monthly) && Number.isInteger(month) && month >= 0 && month < 12,
    "Invalid professional tax inputs.",
  );
  requireInput(
    category === "men" || category === "women",
    "Select the applicable professional tax category.",
  );
  if (location === "Karnataka") return monthly >= 25_000 ? (month === 10 ? 300 : 200) : 0;
  if (location === "Telangana") return monthly <= 15_000 ? 0 : monthly <= 20_000 ? 150 : 200;
  if (location === "Maharashtra") {
    if (category === "women" && monthly <= 25_000) return 0;
    if (category === "men" && monthly <= 7_500) return 0;
    if (category === "men" && monthly <= 10_000) return 175;
    return month === 10 ? 300 : 200;
  }
  throw new SalaryInputError(
    "Automatic professional tax is unavailable for this location. Enter confirmed amounts.",
  );
}
export function providentFund(input: SalaryInput) {
  if (input.pfMode === "none")
    return { employee: 0, employer: 0, monthlyEmployee: 0, monthlyEmployer: 0 };
  requireInput(
    input.pfConfirmed === true,
    "Confirm your PF arrangement and employer-provided statutory wage basis.",
  );
  if (input.pfMode === "confirmed") {
    const {
      pfEmployeeAnnual: employee,
      pfEmployerAnnual: employer,
      pfEmployeeMonthly: monthlyEmployee,
      pfEmployerMonthly: monthlyEmployer,
    } = input;
    requireInput(
      [employee, employer, monthlyEmployee, monthlyEmployer].every(amount),
      "Enter valid confirmed PF amounts.",
    );
    requireInput(
      monthlyEmployee <= employee && monthlyEmployer <= employer,
      "Monthly PF cannot exceed the annual contribution.",
    );
    return { employee, employer, monthlyEmployee, monthlyEmployer };
  }
  requireInput(
    (input.pfMode === "capped" || input.pfMode === "full") &&
      amount(input.pfWages) &&
      input.pfWages > 0,
    "Enter an employer-confirmed annual statutory PF wage base.",
  );
  const wages = input.pfWages / 12;
  if (input.pfMode === "full") {
    const monthly = money(wages * RULES.pfRate);
    return {
      employee: money(monthly * 12),
      employer: money(monthly * 12),
      monthlyEmployee: monthly,
      monthlyEmployer: monthly,
    };
  }
  requireInput(
    [input.pfSeptemberEmployee, input.pfSeptemberEmployer].every(amount),
    "September 2026 PF requires employer-confirmed employee and employer amounts; automatic proration is disabled.",
  );
  const before = money(Math.min(wages, RULES.priorPfCeiling) * RULES.pfRate);
  const after = money(Math.min(wages, RULES.currentPfCeiling) * RULES.pfRate);
  const monthlyEmployee =
    input.month < 5 ? before : input.month === 5 ? input.pfSeptemberEmployee : after;
  const monthlyEmployer =
    input.month < 5 ? before : input.month === 5 ? input.pfSeptemberEmployer : after;
  return {
    employee: money(5 * before + input.pfSeptemberEmployee + 6 * after),
    employer: money(5 * before + input.pfSeptemberEmployer + 6 * after),
    monthlyEmployee,
    monthlyEmployer,
  };
}
export function reconcileGross(ctc: number, employerCost: (gross: number) => number) {
  requireInput(amount(ctc) && ctc > 0, "Enter a positive annual CTC.");
  let low = 0,
    high = ctc;
  for (let i = 0; i < 80; i++) {
    const middle = (low + high) / 2,
      cost = employerCost(middle);
    requireInput(amount(cost), "Employer costs cannot be reconciled.");
    if (middle + cost > ctc) high = middle;
    else low = middle;
  }
  const gross = money((low + high) / 2);
  requireInput(
    Math.abs(gross + employerCost(gross) - ctc) <= 0.02,
    "Salary structure cannot be reconciled with CTC.",
  );
  return gross;
}
export function calculateSalary(input: SalaryInput) {
  requireInput(
    input.taxYear === TAX_YEAR && (input.regime === "new" || input.regime === "old"),
    "Only Tax Year 2026–27 is supported.",
  );
  requireInput(
    ["Karnataka", "Maharashtra", "Telangana", "Manual"].includes(input.location),
    "Choose a supported location or manual professional tax.",
  );
  requireInput(
    Number.isInteger(input.month) && input.month >= 0 && input.month < 12,
    "Select a valid payroll month.",
  );
  const amounts = [
    input.ctc,
    input.basic,
    input.da,
    input.variable,
    input.bonus,
    input.employerNps,
    input.otherEmployer,
    input.gratuity,
    input.hra,
    input.rent,
    input.investments,
    input.personalNps,
    input.healthSelf,
    input.healthParents,
    input.otherPayrollAnnual,
    input.otherPayrollMonthly,
  ];
  requireInput(
    amounts.every(amount) && input.ctc > 0,
    "Enter non-negative finite amounts and a positive CTC within the supported range.",
  );
  requireInput(
    Math.abs(input.ctc - money(input.ctc)) < 0.000001,
    "CTC must have no more than two decimal places.",
  );
  requireInput(
    (input.basicMode === "percent" || input.basicMode === "amount") &&
      (input.basicMode !== "percent" || input.basic <= 100),
    "Basic salary must be a fixed amount or 0–100% of fixed cash gross.",
  );
  requireInput(
    [input.variablePayout, input.bonusPayout].every(
      (n) => Number.isFinite(n) && n >= 0 && n <= 100,
    ),
    "Expected payout must be between 0% and 100%.",
  );
  requireInput(
    ["none", "confirmed", "formula"].includes(input.gratuityMode),
    "Select a valid gratuity mode.",
  );
  const pf = providentFund(input);
  if (input.gratuityMode === "formula")
    requireInput(
      input.gratuityConfirmed === true && amount(input.gratuityWages) && input.gratuityWages > 0,
      "Confirm an annual eligible gratuity wage base from your employer.",
    );
  const gratuity =
    input.gratuityMode === "none"
      ? 0
      : input.gratuityMode === "confirmed"
        ? input.gratuity
        : money((input.gratuityWages * 15) / 26 / 12);
  const costs = money(
    input.variable + input.bonus + pf.employer + gratuity + input.employerNps + input.otherEmployer,
  );
  requireInput(
    costs < input.ctc,
    "Employer costs and target variable pay must leave positive fixed cash salary.",
  );
  const fixedGross = reconcileGross(input.ctc, () => costs);
  const basic = money(
    input.basicMode === "percent" ? (fixedGross * input.basic) / 100 : input.basic,
  );
  requireInput(
    basic + input.da + input.hra <= fixedGross + 0.01,
    "Basic salary, DA and HRA must fit inside fixed cash gross; HRA is not additional salary.",
  );
  if (input.pfMode === "full" || input.pfMode === "capped")
    requireInput(
      input.pfWages <= fixedGross + 0.01,
      "The confirmed PF wage base exceeds supported fixed cash gross.",
    );
  if (input.gratuityMode === "formula")
    requireInput(
      input.gratuityWages <= fixedGross + 0.01,
      "The confirmed gratuity wage base exceeds supported fixed cash gross.",
    );
  requireInput(
    pf.employee + input.otherPayrollAnnual <= fixedGross + 0.01 &&
      pf.monthlyEmployee + input.otherPayrollMonthly <= fixedGross / 12 + 0.01,
    "Employee deductions exceed fixed cash payroll.",
  );
  requireInput(
    input.otherPayrollMonthly <= input.otherPayrollAnnual,
    "Selected-month payroll deductions cannot exceed the annual amount.",
  );
  // Taxable contribution excess and related accretions require a separate perquisite model.
  requireInput(
    pf.employer <= RULES.pfRate * (basic + input.da) + 0.01 &&
      pf.employer + input.employerNps <= RULES.retirementContributionLimit,
    "Taxable excess retirement contributions are outside this version. Confirm your structure with payroll.",
  );
  requireInput(
    ["auto", "manual", "exempt"].includes(input.ptMode),
    "Select a valid professional tax mode.",
  );
  let ptAnnual = 0,
    ptMonthly = 0;
  if (input.ptMode === "manual") {
    requireInput(
      input.ptConfirmed === true && [input.ptAnnual, input.ptMonthly].every(amount),
      "Enter and confirm professional tax amounts, including an explicitly confirmed zero where appropriate.",
    );
    requireInput(
      input.ptMonthly <= input.ptAnnual && input.ptAnnual <= 2_500,
      "Check professional tax: monthly cannot exceed annual, and the annual employee limit is ₹2,500.",
    );
    ptAnnual = input.ptAnnual;
    ptMonthly = input.ptMonthly;
  } else if (input.ptMode === "exempt") {
    requireInput(
      input.ptConfirmed === true,
      "Confirm your professional tax exemption with your employer.",
    );
  } else {
    requireInput(
      input.variable === 0 && input.bonus === 0,
      "Automatic professional tax supports fixed-pay structures only. Confirm annual and selected-month PT for bonus or variable-pay arrangements.",
    );
    const months = MONTHS.map((_, month) =>
      professionalTax(input.location, fixedGross / 12, month, input.ptCategory),
    );
    ptAnnual = months.reduce<number>((sum, n) => sum + n, 0);
    ptMonthly = months[input.month];
  }
  const expectedVariable = money((input.variable * input.variablePayout) / 100),
    expectedBonus = money((input.bonus * input.bonusPayout) / 100);
  const cashGross = money(fixedGross + expectedVariable + expectedBonus);
  const hra = hraExemption(input.hra, input.rent, basic + input.da, input.hraCity);
  const investment = Math.min(RULES.investmentLimit, pf.employee + input.investments);
  const health =
    Math.min(input.healthSelf, RULES.healthLimit) +
    Math.min(
      input.healthParents,
      input.seniorParents ? RULES.seniorParentHealthLimit : RULES.healthLimit,
    );
  const comparison = (regime: Regime) => {
    const standard = Math.min(cashGross + input.employerNps, RULES.standard[regime]);
    const employerNpsDeduction = Math.min(
      input.employerNps,
      (basic + input.da) * RULES.employerNpsLimit[regime],
    );
    const salaryIncome = Math.max(
      0,
      cashGross + input.employerNps - standard - (regime === "old" ? hra + ptAnnual : 0),
    );
    const personalDeductions =
      regime === "old"
        ? investment + Math.min(input.personalNps, RULES.personalNpsLimit) + health
        : 0;
    const tax = incomeTax(
      Math.max(0, salaryIncome - employerNpsDeduction - personalDeductions),
      regime,
    );
    const monthlyTds = tax.total / 12;
    return {
      regime,
      standard,
      employerNpsDeduction: money(employerNpsDeduction),
      hra: regime === "old" ? hra : 0,
      personalDeductions: money(personalDeductions),
      tax,
      monthlyTds: money(monthlyTds),
      monthlyNet: money(
        fixedGross / 12 - pf.monthlyEmployee - ptMonthly - input.otherPayrollMonthly - monthlyTds,
      ),
      annualNet: money(cashGross - pf.employee - ptAnnual - input.otherPayrollAnnual - tax.total),
    };
  };
  const old = comparison("old"),
    modern = comparison("new");
  requireInput(
    [old, modern].every((r) => r.monthlyNet >= 0 && r.annualNet >= 0),
    "Tax and deductions exceed available salary in a compared regime; this payroll allocation is unsupported.",
  );
  const breakdown = [
    { name: "Fixed cash gross", value: fixedGross },
    { name: "Target variable pay", value: input.variable },
    { name: "Target bonus", value: input.bonus },
    { name: "Employer PF", value: pf.employer },
    { name: "Employer NPS", value: input.employerNps },
    { name: "Gratuity provision", value: gratuity },
    { name: "Other employer costs", value: input.otherEmployer },
  ];
  const reconciledCtc = money(breakdown.reduce((sum, part) => sum + part.value, 0));
  requireInput(Math.abs(reconciledCtc - input.ctc) <= 0.02, "CTC breakdown did not reconcile.");
  const warnings = [
    "Estimate for a resident below 60, one employer, twelve months and ordinary salary only. Actual payroll and TDS may differ.",
    "ESI, LWF, insurance recoveries and other employee payroll arrangements are not calculated automatically. Enter their annual and selected-month totals in other payroll deductions; zero means excluded.",
    "Tax benefits for personal investments do not make them payroll deductions. Investment and premium eligibility must be confirmed separately; do not claim the same NPS contribution twice.",
    "HRA assumes one location and an unchanged rental arrangement for twelve months. Basic plus retirement-eligible DA is used; commission-based HRA cases are unsupported.",
    "Other employer costs are noncash and assumed nontaxable. Complex perquisites, ESOPs, taxable PF interest, arrears relief, foreign income and employer changes are unsupported.",
    "Annual expected take-home is not twelve times the selected-month result: PF, February professional tax and irregular payouts can differ.",
  ];
  if (input.pfMode === "none")
    warnings.push(
      "No employee or employer PF has been included. This is an explicit modelling assumption, not a finding that you are ineligible.",
    );
  if (input.pfMode === "capped")
    warnings.push(
      "September PF uses your confirmed amounts; April–August use the earlier ceiling and October–March use the revised ceiling. No September proration or recovery timing is inferred.",
    );
  if (input.gratuityMode === "none")
    warnings.push(
      "No gratuity provision has been allocated. Add your employer's CTC provision if applicable.",
    );
  if (
    input.investments + pf.employee > RULES.investmentLimit ||
    input.personalNps > RULES.personalNpsLimit ||
    input.healthSelf + input.healthParents > health
  )
    warnings.push(
      "Eligible personal deduction inputs have been capped at the supported statutory limits.",
    );
  return {
    input: { ...input },
    fixedGross,
    basic,
    cashGross,
    expectedVariable,
    expectedBonus,
    pf,
    gratuity,
    ptAnnual,
    ptMonthly,
    breakdown,
    reconciledCtc,
    old,
    new: modern,
    selected: input.regime === "old" ? old : modern,
    warnings,
  };
}
export type SalaryResult = ReturnType<typeof calculateSalary>;
