import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { formatINR, type SalaryResult } from "@/lib/salary/calculate";
import { MONTHS } from "@/lib/salary/rules";

const COLORS = ["#166534", "#15803d", "#4d7c0f", "#0f766e", "#475569", "#a16207", "#7c3aed"];
export function SalaryResults({ result }: { result: SalaryResult }) {
  const r = result.selected;
  const rows = [
    ["Fixed cash gross", result.fixedGross / 12, result.fixedGross],
    ["Employee PF", result.pf.monthlyEmployee, result.pf.employee],
    ["Professional tax", result.ptMonthly, result.ptAnnual],
    ["Other payroll deductions", result.input.otherPayrollMonthly, result.input.otherPayrollAnnual],
    ["Estimated TDS / income tax", r.monthlyTds, r.tax.total],
    ["Fixed monthly / annual expected take-home", r.monthlyNet, r.annualNet],
  ] as const;
  return (
    <section aria-labelledby="salary-results-heading" className="space-y-6">
      <div className="rounded-2xl border border-primary/20 bg-secondary p-6 sm:p-8">
        <p className="text-sm font-medium text-secondary-foreground">
          {MONTHS[result.input.month]} · {r.regime === "new" ? "New" : "Old"} regime
        </p>
        <h2 id="salary-results-heading" className="mt-3 text-base font-semibold">
          Estimated monthly fixed in-hand salary
        </h2>
        <p
          className="mt-2 break-words text-4xl font-bold tracking-tight text-primary dark:text-foreground"
          aria-live="polite"
        >
          {formatINR(r.monthlyNet)}
        </p>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          Excludes bonus and variable payouts. TDS is spread evenly over twelve months for this
          estimate.
        </p>
        <div className="mt-6 grid gap-4 border-t border-primary/15 pt-5 sm:grid-cols-2">
          <div>
            <p className="text-sm text-muted-foreground">Annual expected take-home</p>
            <p className="mt-1 text-2xl font-semibold">{formatINR(r.annualNet)}</p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Monthly fixed gross</p>
            <p className="mt-1 text-2xl font-semibold">{formatINR(result.fixedGross / 12)}</p>
          </div>
        </div>
      </div>
      <div className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <h3 className="font-semibold">Where your annual CTC goes</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Target allocation, not expected bank credits. Employer costs are outside cash gross.
        </p>
        <div className="mx-auto h-56 max-w-sm" aria-hidden="true">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={result.breakdown.filter((part) => part.value > 0)}
                dataKey="value"
                nameKey="name"
                innerRadius={60}
                outerRadius={90}
                isAnimationActive={false}
              >
                {result.breakdown
                  .filter((part) => part.value > 0)
                  .map((part, index) => (
                    <Cell key={part.name} fill={COLORS[index % COLORS.length]} />
                  ))}
              </Pie>
              <Tooltip formatter={(value) => formatINR(Number(value))} />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <dl className="divide-y divide-border text-sm">
          {result.breakdown.map((part) => (
            <div key={part.name} className="flex items-start justify-between gap-4 py-2.5">
              <dt>{part.name}</dt>
              <dd className="shrink-0 font-medium tabular-nums">{formatINR(part.value)}</dd>
            </div>
          ))}
          <div className="flex justify-between gap-4 pt-3 font-semibold">
            <dt>Reconciled CTC</dt>
            <dd>{formatINR(result.reconciledCtc)}</dd>
          </div>
        </dl>
      </div>
      <div className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <h3 className="font-semibold">Payroll breakdown</h3>
        <div
          className="mt-4 overflow-x-auto"
          role="region"
          aria-label="Salary breakdown table"
          tabIndex={0}
        >
          <table className="w-full min-w-80 text-left text-sm">
            <caption className="sr-only">
              Selected-month fixed salary versus full-year expected compensation
            </caption>
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className="py-3 pr-3">
                  Component
                </th>
                <th scope="col" className="px-3 py-3 text-right">
                  Selected month
                </th>
                <th scope="col" className="py-3 pl-3 text-right">
                  Annual
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, monthly, annual]) => (
                <tr key={label} className="border-b border-border last:border-0">
                  <th scope="row" className="py-3 pr-3 font-normal">
                    {label}
                  </th>
                  <td className="px-3 py-3 text-right tabular-nums">{formatINR(monthly)}</td>
                  <td className="py-3 pl-3 text-right tabular-nums">{formatINR(annual)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-sm text-muted-foreground">
          Expected variable pay: {formatINR(result.expectedVariable)} of{" "}
          {formatINR(result.input.variable)} target. Expected bonus:{" "}
          {formatINR(result.expectedBonus)} of {formatINR(result.input.bonus)} target.
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          Employer PF for the selected month: {formatINR(result.pf.monthlyEmployer)}. Annual
          employer PF and gratuity are shown above and are not deducted from payroll again.
        </p>
      </div>
      <div className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <h3 className="font-semibold">Compare tax regimes</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Same CTC and salary structure in both calculations.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {[result.old, result.new].map((regime) => (
            <div key={regime.regime} className="rounded-xl border border-border p-4">
              <h4 className="font-semibold">{regime.regime === "new" ? "New" : "Old"} regime</h4>
              <dl className="mt-3 space-y-2 text-sm">
                {[
                  ["Taxable income", regime.tax.taxable],
                  ["Standard deduction", regime.standard],
                  ["HRA exemption", regime.hra],
                  ["Personal deductions", regime.personalDeductions],
                  ["Employer NPS deduction", regime.employerNpsDeduction],
                  ["Annual income tax", regime.tax.total],
                  ["Monthly fixed take-home", regime.monthlyNet],
                  ["Annual expected take-home", regime.annualNet],
                ].map(([label, value]) => (
                  <div key={String(label)} className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="text-right font-medium">{formatINR(Number(value))}</dd>
                  </div>
                ))}
              </dl>
              <details className="mt-4 text-xs">
                <summary className="cursor-pointer font-medium">Tax calculation details</summary>
                <dl className="mt-3 space-y-2">
                  {[
                    ["Slab tax", regime.tax.slab],
                    ["Rebate", regime.tax.rebate],
                    ["Rebate marginal relief", regime.tax.rebateRelief],
                    ["Surcharge before relief", regime.tax.surcharge],
                    ["Surcharge marginal relief", regime.tax.surchargeRelief],
                    ["Health and education cess", regime.tax.cess],
                  ].map(([label, value]) => (
                    <div key={String(label)} className="flex justify-between gap-3">
                      <dt>{label}</dt>
                      <dd>{formatINR(Number(value))}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            </div>
          ))}
        </div>
        <p className="mt-4 text-sm font-medium">
          {result.new.tax.total === result.old.tax.total
            ? "Both regimes have the same estimated tax."
            : `${result.new.tax.total < result.old.tax.total ? "New" : "Old"} regime has ${formatINR(Math.abs(result.new.tax.total - result.old.tax.total))} lower annual tax and higher annual take-home.`}
        </p>
        <p className="mt-2 text-xs text-muted-foreground">
          Comparison covers the stated deductions and supported salary scenario, not every possible
          tax benefit.
        </p>
      </div>
      <details className="rounded-2xl border border-border bg-card p-5" open>
        <summary className="cursor-pointer font-semibold">
          Assumptions, manual amounts and exclusions
        </summary>
        <ul className="mt-4 list-disc space-y-3 pl-5 text-sm leading-6 text-muted-foreground">
          {result.warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      </details>
    </section>
  );
}
