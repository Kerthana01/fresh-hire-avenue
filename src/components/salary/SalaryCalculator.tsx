import { Component, useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  calculateSalary,
  defaultSalaryInput,
  formatINR,
  parseINR,
  SalaryInputError,
  type SalaryInput,
  type SalaryResult,
} from "@/lib/salary/calculate";
import { HRA_CITIES, MONTHS, SOURCES, TAX_YEAR } from "@/lib/salary/rules";
import { SalaryResults } from "./SalaryResults";

const selectClass =
  "mt-2 min-h-11 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-primary";
type NumberKey = {
  [K in keyof SalaryInput]: SalaryInput[K] extends number ? K : never;
}[keyof SalaryInput];
type BooleanKey = {
  [K in keyof SalaryInput]: SalaryInput[K] extends boolean ? K : never;
}[keyof SalaryInput];
type Section = "pf" | "gratuity" | "deductions" | "hra" | "structure";
type Issue = { field: string; message: string; section?: Section };
const closedSections = (): Record<Section, boolean> => ({
  pf: false,
  gratuity: false,
  deductions: false,
  hra: false,
  structure: false,
});
function sectionFor(field: string): Section | undefined {
  if (field.startsWith("pf")) return "pf";
  if (field.startsWith("gratuity")) return "gratuity";
  if (field.startsWith("pt") || field.startsWith("otherPayroll") || field === "month")
    return "deductions";
  if (
    [
      "hra",
      "rent",
      "hraCity",
      "investments",
      "personalNps",
      "healthSelf",
      "healthParents",
      "seniorParents",
    ].includes(field)
  )
    return "hra";
  if (
    [
      "basicMode",
      "da",
      "variable",
      "variablePayout",
      "bonusPayout",
      "employerNps",
      "otherEmployer",
    ].includes(field)
  )
    return "structure";
}
function issueFor(field: string, message: string, input: SalaryInput): Issue {
  return {
    field,
    message,
    section: field === "basic" && input.basicMode === "amount" ? "structure" : sectionFor(field),
  };
}
// Only inactive arrangement values are neutralised. Closing an accordion never changes inputs.
function effectiveInput(input: SalaryInput): SalaryInput {
  const next = { ...input };
  if (input.pfMode !== "confirmed")
    Object.assign(next, {
      pfEmployeeAnnual: 0,
      pfEmployerAnnual: 0,
      pfEmployeeMonthly: 0,
      pfEmployerMonthly: 0,
    });
  if (input.pfMode === "none" || input.pfMode === "confirmed") next.pfWages = 0;
  if (input.pfMode !== "capped")
    Object.assign(next, { pfSeptemberEmployee: Number.NaN, pfSeptemberEmployer: Number.NaN });
  if (input.gratuityMode !== "confirmed") next.gratuity = 0;
  if (input.gratuityMode !== "formula") next.gratuityWages = 0;
  if (input.ptMode !== "manual") Object.assign(next, { ptAnnual: 0, ptMonthly: 0 });
  if (input.variable === 0) next.variablePayout = 100;
  if (input.bonus === 0) next.bonusPayout = 100;
  if (input.hra === 0) Object.assign(next, { rent: 0, hraCity: "Other" });
  if (input.healthParents === 0) next.seniorParents = false;
  return next;
}
function exclusions(input: SalaryInput): string[] {
  return [
    ...(input.pfMode === "none" ? ["PF"] : []),
    ...(input.gratuityMode === "none" ? ["gratuity"] : []),
    ...(input.otherPayrollAnnual === 0 && input.otherPayrollMonthly === 0
      ? ["other payroll deductions (including ESI/LWF, if applicable)"]
      : []),
  ];
}
function inputIssue(input: SalaryInput): Issue | undefined {
  const fields: [NumberKey, string][] = [
    ["ctc", "Annual CTC"],
    ["basic", input.basicMode === "percent" ? "Basic salary percentage" : "Annual basic salary"],
    ["bonus", "Annual bonus"],
    ["da", "Dearness Allowance"],
    ["variable", "Annual variable pay"],
    ["variablePayout", "Expected variable payout percentage"],
    ["bonusPayout", "Expected bonus payout percentage"],
    ["employerNps", "Employer NPS"],
    ["otherEmployer", "Other employer costs"],
    ["hra", "Annual HRA"],
    ["rent", "Annual rent"],
    ["investments", "Tax-saving investments"],
    ["personalNps", "Personal NPS"],
    ["healthSelf", "Self and family health insurance"],
    ["healthParents", "Parent health insurance"],
    ["otherPayrollAnnual", "Other annual payroll deductions"],
    ["otherPayrollMonthly", "Other selected-month deductions"],
  ];
  if (input.pfMode === "confirmed")
    fields.push(
      ["pfEmployeeAnnual", "Annual employee PF"],
      ["pfEmployerAnnual", "Annual employer PF"],
      ["pfEmployeeMonthly", "Selected-month employee PF"],
      ["pfEmployerMonthly", "Selected-month employer PF"],
    );
  if (input.pfMode === "capped" || input.pfMode === "full")
    fields.push(["pfWages", "Confirmed annual PF wage base"]);
  if (input.pfMode === "capped")
    fields.push(
      ["pfSeptemberEmployee", "Employer-confirmed September employee PF"],
      ["pfSeptemberEmployer", "Employer-confirmed September employer PF"],
    );
  if (input.gratuityMode === "confirmed") fields.push(["gratuity", "Annual gratuity provision"]);
  if (input.gratuityMode === "formula")
    fields.push(["gratuityWages", "Confirmed annual gratuity wage base"]);
  if (input.ptMode === "manual")
    fields.push(
      ["ptAnnual", "Annual professional tax"],
      ["ptMonthly", "Selected-month professional tax"],
    );
  for (const [key, label] of fields) {
    if (!Number.isFinite(input[key]) || input[key] < 0 || input[key] > 10_000_000_000)
      return issueFor(key, `Enter a valid non-negative amount for ${label.toLowerCase()}.`, input);
  }
  if (input.ctc === 0)
    return issueFor(
      "ctc",
      "Enter an annual CTC greater than zero, or choose an LPA preset.",
      input,
    );
  for (const key of [
    "variablePayout",
    "bonusPayout",
    ...(input.basicMode === "percent" ? (["basic"] as const) : []),
  ] as const)
    if (input[key] > 100) return issueFor(key, "Enter a percentage between 0 and 100.", input);
  if (input.pfMode !== "none" && !input.pfConfirmed)
    return issueFor(
      "pfConfirmed",
      "Confirm your PF arrangement with your employer, or explicitly exclude PF for this estimate.",
      input,
    );
  if (input.gratuityMode !== "none" && !input.gratuityConfirmed)
    return issueFor(
      "gratuityConfirmed",
      input.gratuityMode === "formula"
        ? "Confirm the eligible gratuity wage base with your employer."
        : "Confirm the annual gratuity provision with your employer, including a confirmed zero if appropriate.",
      input,
    );
  if (input.ptMode !== "auto" && !input.ptConfirmed)
    return issueFor(
      "ptConfirmed",
      "Confirm professional tax with payroll, including a confirmed zero or exemption where applicable.",
      input,
    );
  if (input.ptMode === "auto" && (input.bonus > 0 || input.variable > 0))
    return issueFor(
      "ptMode",
      "Bonus or variable pay needs employer-confirmed professional tax. Choose manual amounts rather than the fixed-pay schedule.",
      input,
    );
}
function calculationIssue(error: unknown, input: SalaryInput): Issue {
  if (!(error instanceof SalaryInputError))
    return {
      field: "error",
      message: "Calculation unavailable. Check your salary settings and try again.",
    };
  const message = error.message;
  const field = /September/.test(message)
    ? "pfSeptemberEmployee"
    : /Monthly PF/.test(message)
      ? "pfEmployeeMonthly"
      : /PF wage base/.test(message)
        ? "pfWages"
        : /retirement contributions/.test(message)
          ? "pfMode"
          : /gratuity wage/.test(message)
            ? "gratuityWages"
            : /Basic salary, DA and HRA/.test(message)
              ? "hra"
              : /professional tax|professional-tax|Professional tax|Check professional tax/.test(
                    message,
                  )
                ? "ptAnnual"
                : /Employee deductions|Selected-month payroll|Tax and deductions/.test(message)
                  ? "otherPayrollAnnual"
                  : /Basic salary/.test(message)
                    ? "basic"
                    : /Employer costs|reconciled|CTC breakdown/.test(message)
                      ? "otherEmployer"
                      : "ctc";
  return issueFor(field, message, input);
}
function SalarySection({
  section,
  title,
  open,
  setOpen,
  children,
}: {
  section: Section;
  title: string;
  open: boolean;
  setOpen: (section: Section, open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <details
      id={`salary-section-${section}`}
      open={open}
      onToggle={(e) => setOpen(section, e.currentTarget.open)}
      className="rounded-xl border border-border bg-background p-4 sm:p-5"
    >
      <summary className="cursor-pointer font-semibold focus-visible:outline-2 focus-visible:outline-primary">
        {title}
      </summary>
      {open && <div className="mt-5">{children}</div>}
    </details>
  );
}
function AmountField({
  name,
  label,
  input,
  update,
  hint,
  invalid,
}: {
  name: NumberKey;
  label: string;
  input: SalaryInput;
  update: <K extends keyof SalaryInput>(key: K, value: SalaryInput[K]) => void;
  hint?: string;
  invalid?: boolean;
}) {
  return (
    <label htmlFor={`salary-${name}`} className="block text-sm font-medium">
      {label}
      <Input
        id={`salary-${name}`}
        aria-invalid={invalid || undefined}
        className="mt-2 min-h-11"
        inputMode="decimal"
        autoComplete="off"
        value={Number.isFinite(input[name]) ? input[name] : ""}
        onChange={(e) => update(name, parseINR(e.target.value))}
        aria-describedby={
          [hint ? `hint-${name}` : "", invalid ? "salary-error" : ""].filter(Boolean).join(" ") ||
          undefined
        }
      />
      {hint && (
        <span
          id={`hint-${name}`}
          className="mt-1.5 block text-xs font-normal leading-5 text-muted-foreground"
        >
          {hint}
        </span>
      )}
    </label>
  );
}
function Confirm({
  name,
  children,
  input,
  update,
  invalid,
}: {
  name: BooleanKey;
  children: ReactNode;
  input: SalaryInput;
  update: <K extends keyof SalaryInput>(key: K, value: SalaryInput[K]) => void;
  invalid?: boolean;
}) {
  return (
    <label className="flex items-start gap-3 text-sm leading-6">
      <input
        id={`salary-${name}`}
        type="checkbox"
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? "salary-error" : undefined}
        checked={input[name]}
        onChange={(e) => update(name, e.target.checked)}
        className="mt-1 h-4 w-4 accent-primary"
      />
      {children}
    </label>
  );
}
class SalaryBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    /* Private inputs and errors are deliberately not reported. */
  }
  render() {
    return this.state.failed ? (
      <p role="alert" className="rounded-xl border border-border p-6">
        The calculator could not display this result. Reload this page to start again. No salary
        information has been saved by this tool.
      </p>
    ) : (
      this.props.children
    );
  }
}
export function SalaryCalculator() {
  return (
    <SalaryBoundary>
      <CalculatorForm />
    </SalaryBoundary>
  );
}
function CalculatorForm() {
  const [input, setInput] = useState(defaultSalaryInput);
  const [ctcText, setCtcText] = useState("");
  const [result, setResult] = useState<SalaryResult | null>(null);
  const [issue, setIssue] = useState<Issue | null>(null);
  const [advanced, setAdvanced] = useState(false);
  const [sections, setSections] = useState(closedSections);
  const [acceptedExclusions, setAcceptedExclusions] = useState(false);
  useEffect(() => {
    if (issue) document.getElementById(`salary-${issue.field}`)?.focus();
  }, [issue]);
  function setSectionOpen(section: Section, open: boolean) {
    setSections((current) =>
      current[section] === open ? current : { ...current, [section]: open },
    );
  }
  function reveal(section: Section) {
    setAdvanced(true);
    setSectionOpen(section, true);
  }
  function showIssue(next: Issue) {
    if (next.section) reveal(next.section);
    setIssue(next);
  }
  function update<K extends keyof SalaryInput>(key: K, value: SalaryInput[K]) {
    setInput((current) => ({ ...current, [key]: value }));
    setResult(null);
    setIssue(null);
    if (["pfMode", "gratuityMode", "otherPayrollAnnual", "otherPayrollMonthly"].includes(key))
      setAcceptedExclusions(false);
  }
  function setCtc(value: number) {
    update("ctc", value);
    setCtcText(new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(value));
  }
  const field = (name: NumberKey, label: string, hint?: string) => (
    <AmountField
      key={name}
      name={name}
      label={label}
      input={input}
      update={update}
      hint={hint}
      invalid={issue?.field === name}
    />
  );
  const confirm = (name: BooleanKey, text: string) => (
    <Confirm name={name} input={input} update={update} invalid={issue?.field === name}>
      {text}
    </Confirm>
  );
  const omitted = exclusions(input);
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <form
        autoComplete="off"
        noValidate
        className="min-w-0 space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          setResult(null);
          setIssue(null);
          const effective = effectiveInput(input);
          const invalid = inputIssue(effective);
          if (invalid) {
            showIssue(invalid);
            return;
          }
          try {
            const next = calculateSalary(effective);
            if (omitted.length > 0 && !acceptedExclusions) {
              showIssue({
                field: "exclusions",
                message:
                  "Confirm the deductions excluded from this estimate, or customize them below.",
              });
              return;
            }
            setResult(next);
          } catch (caught) {
            showIssue(calculationIssue(caught, effective));
          }
        }}
      >
        <section
          className="rounded-2xl border border-border bg-card p-5 sm:p-7"
          aria-labelledby="salary-input-heading"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="salary-input-heading" className="text-xl font-semibold">
              Understand your offer
            </h2>
            <span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
              Tax Year {TAX_YEAR} · Act 2025
            </span>
          </div>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            Start with your CTC. Adjust the assumptions to match your offer.
          </p>
          <label htmlFor="salary-ctc" className="mt-6 block text-sm font-medium">
            Annual CTC (INR)
          </label>
          <Input
            id="salary-ctc"
            className="mt-2 h-14 text-2xl font-semibold"
            inputMode="decimal"
            placeholder="e.g. 8,00,000"
            autoComplete="off"
            value={ctcText}
            aria-invalid={issue?.field === "ctc" || undefined}
            onChange={(e) => {
              setCtcText(e.target.value);
              update("ctc", parseINR(e.target.value));
            }}
            onBlur={() => {
              if (Number.isFinite(input.ctc) && input.ctc >= 0)
                setCtcText(
                  new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(input.ctc),
                );
            }}
            aria-describedby="salary-ctc-hint"
          />
          <p id="salary-ctc-hint" className="mt-2 text-xs text-muted-foreground">
            CTC includes employer costs and target bonus or variable pay. It is not cash salary.
          </p>
          <div className="mt-4 flex flex-wrap gap-2" aria-label="Annual CTC examples">
            {[3, 5, 8, 12, 20].map((lpa) => (
              <Button
                type="button"
                key={lpa}
                variant="outline"
                size="sm"
                onClick={() => setCtc(lpa * 100_000)}
              >
                {lpa} LPA
              </Button>
            ))}
          </div>
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <label className="text-sm font-medium">
              Tax regime
              <select
                id="salary-regime"
                className={selectClass}
                value={input.regime}
                onChange={(e) => update("regime", e.target.value === "old" ? "old" : "new")}
              >
                <option value="new">New regime</option>
                <option value="old">Old regime</option>
              </select>
            </label>
            {input.basicMode === "percent" ? (
              field(
                "basic",
                "Basic salary (%)",
                "Percentage of annual fixed cash gross, after target bonus, variable pay and employer costs. 50% is an editable assumption.",
              )
            ) : (
              <div className="text-sm">
                <p className="font-medium">Basic salary</p>
                <p className="mt-2">
                  Annual amount mode:{" "}
                  {Number.isFinite(input.basic) ? formatINR(input.basic) : "amount needed"}
                </p>
                <button
                  type="button"
                  className="mt-2 text-primary underline dark:text-foreground"
                  onClick={() => reveal("structure")}
                >
                  Edit amount or switch to percentage
                </button>
              </div>
            )}
            {field(
              "bonus",
              "Annual bonus (INR)",
              "Target discretionary/performance bonus inside CTC, not statutory bonus. Expected payout can be adjusted below.",
            )}
            <label className="text-sm font-medium">
              Work location
              <select
                id="salary-location"
                className={selectClass}
                value={input.location}
                onChange={(e) => {
                  const location = e.target.value;
                  if (
                    location === "Manual" ||
                    location === "Karnataka" ||
                    location === "Maharashtra" ||
                    location === "Telangana"
                  ) {
                    update("location", location);
                    update("ptMode", location === "Manual" ? "manual" : "auto");
                    update("ptConfirmed", false);
                  }
                }}
              >
                <option value="Manual">Tamil Nadu / other · manual PT</option>
                <option>Karnataka</option>
                <option>Maharashtra</option>
                <option>Telangana</option>
              </select>
            </label>
          </div>
          <div className="mt-6 rounded-xl border border-primary/15 bg-secondary/50 p-4 text-sm leading-6">
            <p className="font-semibold">Assumptions for your estimate</p>
            <p className="mt-2 text-muted-foreground">
              Resident below 60 · one employer · twelve months. PF:{" "}
              {input.pfMode === "none" ? "excluded" : input.pfMode}. Gratuity:{" "}
              {input.gratuityMode === "none" ? "excluded" : input.gratuityMode}. Professional tax:{" "}
              {input.ptMode === "auto"
                ? `${input.location} schedule${input.location === "Maharashtra" ? ` (${input.ptCategory})` : ""}`
                : input.ptConfirmed
                  ? "employer-confirmed"
                  : "confirmation needed"}
              .
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              These are modelling choices, not universal employer rules. Missing deductions may
              overstate take-home. ESI/LWF and other recoveries need your payroll figures.
            </p>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs font-medium">
              <button type="button" onClick={() => reveal("pf")} className="underline">
                Customize PF
              </button>
              <button type="button" onClick={() => reveal("gratuity")} className="underline">
                Customize gratuity
              </button>
              <button type="button" onClick={() => reveal("deductions")} className="underline">
                {input.ptMode !== "auto" && !input.ptConfirmed
                  ? "Confirm professional tax"
                  : "Review deductions"}
              </button>
            </div>
            {omitted.length > 0 && (
              <label className="mt-4 flex items-start gap-3 text-xs leading-5">
                <input
                  id="salary-exclusions"
                  type="checkbox"
                  checked={acceptedExclusions}
                  className="mt-1 h-4 w-4 shrink-0 accent-primary"
                  onChange={(e) => {
                    setAcceptedExclusions(e.target.checked);
                    setResult(null);
                    setIssue(null);
                  }}
                />
                <span>
                  Use an estimate excluding {omitted.join(", ")}. I understand these may apply to my
                  salary and that actual take-home may be lower.
                </span>
              </label>
            )}
          </div>
        </section>
        <details
          id="salary-customize"
          open={advanced}
          onToggle={(e) => setAdvanced(e.currentTarget.open)}
          className="rounded-2xl border border-border bg-card p-5 sm:p-6"
        >
          <summary className="cursor-pointer text-base font-semibold focus-visible:outline-2 focus-visible:outline-primary">
            <span>Customize salary deductions</span>
            <span className="mt-2 block text-sm font-normal text-muted-foreground">
              Optional — personalize your salary structure for a more accurate estimate.
            </span>
          </summary>
          {advanced && (
            <div className="mt-5 space-y-3">
              <SalarySection
                section="pf"
                title="Provident Fund (PF)"
                open={sections.pf}
                setOpen={setSectionOpen}
              >
                <fieldset className="space-y-4">
                  <label className="block text-sm font-medium">
                    PF arrangement
                    <select
                      id="salary-pfMode"
                      className={selectClass}
                      value={input.pfMode}
                      onChange={(e) => {
                        const mode = e.target.value;
                        if (
                          mode === "none" ||
                          mode === "confirmed" ||
                          mode === "capped" ||
                          mode === "full"
                        ) {
                          update("pfMode", mode);
                          update("pfConfirmed", false);
                        }
                      }}
                    >
                      <option value="none">
                        Not included / not applicable — explicit assumption
                      </option>
                      <option value="confirmed">Employer-confirmed amounts</option>
                      <option value="capped">Applicable capped contribution</option>
                      <option value="full">Eligible full-wage contribution</option>
                    </select>
                  </label>
                  {input.pfMode !== "none" && (
                    <>
                      {confirm(
                        "pfConfirmed",
                        "I confirm the PF membership, contribution arrangement and applicable statutory wage basis with my employer. This is not inferred from CTC or basic percentage.",
                      )}
                      {input.pfMode === "confirmed" ? (
                        <div className="grid gap-4 sm:grid-cols-2">
                          {field("pfEmployeeAnnual", "Annual employee PF (INR)")}
                          {field("pfEmployerAnnual", "Annual employer PF including EPS (INR)")}
                          {field("pfEmployeeMonthly", "Selected-month employee PF (INR)")}
                          {field("pfEmployerMonthly", "Selected-month employer PF (INR)")}
                        </div>
                      ) : (
                        <>
                          {field(
                            "pfWages",
                            "Confirmed annual statutory PF wages (INR)",
                            "Constant monthly wage base, with required labour-code add-backs already considered by your employer; do not substitute basic salary automatically.",
                          )}
                          {input.pfMode === "capped" && (
                            <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
                              <p className="mb-3 text-sm leading-6">
                                The ceiling changed on 17 September 2026. Automatic September
                                proration is disabled. Confirm both September amounts, including any
                                recovery timing, with payroll.
                              </p>
                              <div className="grid gap-4 sm:grid-cols-2">
                                {field("pfSeptemberEmployee", "September employee PF (INR)")}
                                {field("pfSeptemberEmployer", "September employer PF (INR)")}
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </>
                  )}
                </fieldset>
              </SalarySection>
              <SalarySection
                section="gratuity"
                title="Gratuity"
                open={sections.gratuity}
                setOpen={setSectionOpen}
              >
                <fieldset className="space-y-4">
                  <label className="block text-sm font-medium">
                    Gratuity arrangement
                    <select
                      id="salary-gratuityMode"
                      className={selectClass}
                      value={input.gratuityMode}
                      onChange={(e) => {
                        const mode = e.target.value;
                        if (mode === "none" || mode === "confirmed" || mode === "formula") {
                          update("gratuityMode", mode);
                          update("gratuityConfirmed", false);
                        }
                      }}
                    >
                      <option value="none">Not included</option>
                      <option value="confirmed">Employer-confirmed annual CTC provision</option>
                      <option value="formula">Illustrative provision using confirmed wages</option>
                    </select>
                  </label>
                  {input.gratuityMode === "confirmed" &&
                    field("gratuity", "Annual gratuity provision (INR)")}
                  {input.gratuityMode === "confirmed" &&
                    confirm(
                      "gratuityConfirmed",
                      "My employer confirmed this annual gratuity provision, including zero if appropriate. It is a CTC provision, not monthly cash or a guaranteed payout.",
                    )}
                  {input.gratuityMode === "formula" && (
                    <>
                      {field("gratuityWages", "Confirmed annual eligible gratuity wages (INR)")}
                      {confirm(
                        "gratuityConfirmed",
                        "My employer confirmed this constant eligible wage base. The estimate uses monthly wages ×15/26 for one annual provision; it does not establish gratuity eligibility or a payout.",
                      )}
                    </>
                  )}
                </fieldset>
              </SalarySection>
              <SalarySection
                section="deductions"
                title="Professional Tax and Other Deductions"
                open={sections.deductions}
                setOpen={setSectionOpen}
              >
                <fieldset className="space-y-4">
                  <label className="block text-sm font-medium">
                    Professional tax treatment
                    <select
                      id="salary-ptMode"
                      className={selectClass}
                      value={input.ptMode}
                      onChange={(e) => {
                        const mode = e.target.value;
                        if (mode === "auto" || mode === "manual" || mode === "exempt") {
                          update("ptMode", mode);
                          update("ptConfirmed", false);
                        }
                      }}
                    >
                      <option
                        value="auto"
                        disabled={
                          input.location === "Manual" || input.bonus > 0 || input.variable > 0
                        }
                      >
                        Supported location schedule — fixed pay only
                      </option>
                      <option value="manual">Employer-confirmed annual and monthly amounts</option>
                      <option value="exempt">Employer-confirmed exemption</option>
                    </select>
                  </label>
                  {input.location === "Maharashtra" && input.ptMode === "auto" && (
                    <label className="block text-sm font-medium">
                      Applicable statutory PT schedule
                      <select
                        id="salary-ptCategory"
                        className={selectClass}
                        value={input.ptCategory}
                        onChange={(e) =>
                          update("ptCategory", e.target.value === "women" ? "women" : "men")
                        }
                      >
                        <option value="men">Men&apos;s schedule</option>
                        <option value="women">Women&apos;s schedule</option>
                      </select>
                    </label>
                  )}
                  {input.ptMode !== "auto" &&
                    confirm(
                      "ptConfirmed",
                      input.ptMode === "exempt"
                        ? "My employer has confirmed an applicable professional tax exemption."
                        : "These PT amounts are confirmed with payroll, including an explicitly confirmed zero if appropriate.",
                    )}
                  {input.ptMode === "manual" && (
                    <div className="grid gap-4 sm:grid-cols-2">
                      {field("ptAnnual", "Annual professional tax (INR)")}
                      {field("ptMonthly", "Selected-month professional tax (INR)")}
                    </div>
                  )}
                  <div className="grid gap-4 sm:grid-cols-2">
                    {field(
                      "otherPayrollAnnual",
                      "Other annual payroll deductions (INR)",
                      "Include ESI, LWF and other recoveries if applicable. Do not include PF, PT or TDS again.",
                    )}
                    {field("otherPayrollMonthly", "Other selected-month deductions (INR)")}
                  </div>
                  <label className="block text-sm font-medium">
                    Selected payroll month
                    <select
                      id="salary-month"
                      className={selectClass}
                      value={input.month}
                      onChange={(e) => update("month", Number(e.target.value))}
                    >
                      {MONTHS.map((month, index) => (
                        <option key={month} value={index}>
                          {month}
                        </option>
                      ))}
                    </select>
                  </label>
                </fieldset>
              </SalarySection>
              <SalarySection
                section="hra"
                title="HRA and Tax-Saving Investments"
                open={sections.hra}
                setOpen={setSectionOpen}
              >
                <fieldset className="space-y-4">
                  <p className="text-xs leading-5 text-muted-foreground">
                    Used for the old-regime comparison. Employer NPS is treated separately in both
                    regimes. All amounts below are annual and must be eligible; investment
                    expenditure is not an extra payroll deduction.
                  </p>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {field("hra", "HRA inside fixed gross (INR)")}
                    {input.hra > 0 && field("rent", "Rent actually paid (annual INR)")}
                  </div>
                  {input.hra > 0 && (
                    <label className="block text-sm font-medium">
                      Rental location for HRA
                      <select
                        id="salary-hraCity"
                        className={selectClass}
                        value={input.hraCity}
                        onChange={(e) => update("hraCity", e.target.value)}
                      >
                        <option value="Other">Other location · 40% salary cap</option>
                        {HRA_CITIES.map((city) => (
                          <option key={city} value={city}>
                            {city} · 50% salary cap
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <div className="grid gap-4 sm:grid-cols-2">
                    {field(
                      "investments",
                      "Tax-saving investments (annual INR)",
                      "Exclude employee PF: it is included automatically within the combined ₹1.5 lakh limit.",
                    )}
                    {field(
                      "personalNps",
                      "Personal NPS (annual INR)",
                      "Separate ₹50,000 limit; do not also include this amount in investments.",
                    )}
                    {field(
                      "healthSelf",
                      "Health insurance — self and family (annual INR)",
                      "Non-senior self/family only; ₹25,000 supported limit.",
                    )}
                    {field("healthParents", "Health insurance — parents (annual INR)")}
                  </div>
                  {input.healthParents > 0 &&
                    confirm(
                      "seniorParents",
                      "The covered parent group qualifies for the senior-citizen health-premium limit. This changes the parent limit from ₹25,000 to ₹50,000.",
                    )}
                </fieldset>
              </SalarySection>
              <SalarySection
                section="structure"
                title="Detailed Salary Structure"
                open={sections.structure}
                setOpen={setSectionOpen}
              >
                <fieldset className="space-y-4">
                  <label className="block text-sm font-medium">
                    Basic salary basis
                    <select
                      id="salary-basicMode"
                      className={selectClass}
                      value={input.basicMode}
                      onChange={(e) => {
                        update("basicMode", e.target.value === "amount" ? "amount" : "percent");
                        update("basic", e.target.value === "amount" ? 0 : 50);
                      }}
                    >
                      <option value="percent">Percentage of annual fixed cash gross</option>
                      <option value="amount">Annual amount in INR</option>
                    </select>
                  </label>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {input.basicMode === "amount" &&
                      field(
                        "basic",
                        "Annual basic salary (INR)",
                        "Part of fixed cash gross, not an additional allowance.",
                      )}
                    {field(
                      "da",
                      "Dearness Allowance (DA), if applicable (annual INR)",
                      "Only the portion eligible for retirement benefits; used with basic salary for supported tax calculations.",
                    )}
                    {field("variable", "Annual variable pay (INR)")}
                    {input.variable > 0 && field("variablePayout", "Expected variable payout (%)")}
                    {input.bonus > 0 && field("bonusPayout", "Expected bonus payout (%)")}
                    {field(
                      "employerNps",
                      "Annual employer NPS (INR)",
                      "Included in taxable salary, then eligible deduction applied separately.",
                    )}
                    {field(
                      "otherEmployer",
                      "Other annual employer costs (INR)",
                      "Nontaxable noncash costs only; complex perquisites are unsupported.",
                    )}
                  </div>
                </fieldset>
              </SalarySection>
            </div>
          )}
        </details>
        {issue && (
          <p
            id="salary-error"
            tabIndex={-1}
            role="alert"
            className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-950 dark:border-red-900 dark:bg-red-950/30 dark:text-red-100"
          >
            {issue.message}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" size="lg">
            Calculate My Salary
          </Button>
          <Button
            type="button"
            size="lg"
            variant="outline"
            onClick={() => {
              setInput(defaultSalaryInput());
              setCtcText("");
              setResult(null);
              setIssue(null);
              setAdvanced(false);
              setSections(closedSections());
              setAcceptedExclusions(false);
            }}
          >
            Reset
          </Button>
        </div>
        <p className="text-xs leading-5 text-muted-foreground">
          Calculations stay in this document. No salary inputs are stored, sent to an API, added to
          the address or logged by this tool. Reset removes input and result references from
          application state. Browser extensions and device security remain outside our control.
        </p>
      </form>
      <div className="min-w-0 space-y-6">
        {result ? (
          <>
            {exclusions(result.input).length > 0 && (
              <p
                role="status"
                className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm leading-6 text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100"
              >
                <strong>Estimate with exclusions.</strong> {exclusions(result.input).join(", ")} not
                included, as acknowledged. Actual payroll may differ.
              </p>
            )}
            <SalaryResults result={result} />
          </>
        ) : (
          <section
            className="rounded-2xl border border-border bg-secondary/40 p-7 sm:p-9"
            aria-label="Salary results"
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-primary dark:text-foreground">
              Your salary, clearly explained
            </p>
            <h2 className="mt-4 text-2xl font-semibold tracking-tight">
              See the difference between CTC and take-home.
            </h2>
            <p className="mt-4 text-sm leading-7 text-muted-foreground">
              Calculate to see your fixed monthly salary, annual expected payouts and a transparent
              old-versus-new tax comparison. Changing any input clears previous results.
            </p>
            <ul className="mt-6 space-y-3 text-sm">
              <li>✓ Employer costs separated from payroll deductions</li>
              <li>✓ Bonuses kept out of monthly fixed take-home</li>
              <li>✓ Assumptions and manual amounts explained</li>
            </ul>
          </section>
        )}
        <details className="rounded-2xl border border-border p-5">
          <summary className="cursor-pointer font-semibold">
            Statutory rules, sources and supported scope
          </summary>
          <p className="mt-4 text-sm leading-6 text-muted-foreground">
            Tax Year 2026–27 is 1 April 2026–31 March 2027, not AY 2026–27. Supported: resident
            below 60, one private-sector employer, twelve months, ordinary salary. No automatic
            ESI/LWF, foreign income, capital gains, complex perquisites, ESOPs, arrears or employer
            changes. Rules last verified 5 December 2026.
          </p>
          <ul className="mt-4 space-y-4 text-xs leading-6 text-muted-foreground">
            {SOURCES.map((source) => (
              <li key={source.name}>
                <a
                  href={source.source}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-primary underline dark:text-foreground"
                >
                  {source.name}
                </a>
                <p>
                  Effective: {source.effective} · TY {source.taxYear} · Verified: {source.verified}
                </p>
                <p>{source.assumptions}</p>
              </li>
            ))}
          </ul>
        </details>
      </div>
    </div>
  );
}
