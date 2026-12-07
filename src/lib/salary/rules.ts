export const TAX_YEAR = "2026-27" as const;
export type Regime = "new" | "old";
export const MONTHS = [
  "April 2026",
  "May 2026",
  "June 2026",
  "July 2026",
  "August 2026",
  "September 2026",
  "October 2026",
  "November 2026",
  "December 2026",
  "January 2027",
  "February 2027",
  "March 2027",
] as const;
export const HRA_CITIES = [
  "Mumbai",
  "Kolkata",
  "Delhi",
  "Chennai",
  "Hyderabad",
  "Pune",
  "Ahmedabad",
  "Bengaluru",
] as const;

// Each entry is a dated calculation contract, not a live network dependency.
const verified = "2026-12-05";
const act =
  "https://www.incometaxindia.gov.in/documents/d/guest/income_tax_act_2025_as_amended_by_fa_act_2026-pdf";
const finance = "https://www.incometaxindia.gov.in/documents/d/guest/finance-act-2026-pdf-1";
const labour =
  "https://www.labour.gov.in/static/uploads/2026/11/da640b1558a315e81e22ce5ac12f463f.pdf";
const rule = (name: string, source: string, effective: string, assumptions: string) => ({
  name,
  source,
  effective,
  taxYear: TAX_YEAR,
  verified,
  assumptions,
});
export const SOURCES = [
  rule(
    "Salary deductions, rebates, new-regime slabs and rounding: sections 19, 156, 202, 516",
    act,
    "2026-04-01",
    "Resident individual below 60; ordinary salary only; no special-rate income. Round total income and final tax to ₹10 after discarding paise.",
  ),
  rule(
    "Old-regime slabs, surcharge, surcharge relief and 4% cess",
    finance,
    "2026-04-01",
    "Salary-only income; marginal relief before cess; no special-rate surcharge caps needed.",
  ),
  rule(
    "HRA: rule 279, Schedule III item 11",
    "https://www.incometaxindia.gov.in/documents/d/guest/en-notified-it-rules-2026-20-03-2026-pdf#page=244",
    "2026-04-01",
    "Same rental location and salary structure for twelve months; rent actually paid; basic plus retirement-eligible DA; turnover-based commission excluded from this tool.",
  ),
  rule(
    "Eligible investments, NPS and health premiums: sections 123, 124 and 126",
    act,
    "2026-04-01",
    "Recognised employee PF; eligible additional investments; personal NPS not claimed twice; health inputs are eligible premiums, not unverified expenses. Private-sector employer NPS limits apply.",
  ),
  rule(
    "EPF: 12% employee and employer contributions; statutory wages",
    labour,
    "2025-11-21",
    "Membership and statutory wage base must be employer-confirmed. Basic salary is not automatically statutory wages. Nonstandard contribution arrangements require confirmed amounts.",
  ),
  rule(
    "EPF ceiling: ₹25,000 from 17 September 2026",
    "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2313790&lang=2&reg=48",
    "2026-09-17",
    "₹15,000 before the change; ₹25,000 afterwards. September employee and employer contributions require manual confirmation; no invented proration.",
  ),
  rule(
    "Gratuity: section 53, explanation 3",
    "https://www.labour.gov.in/static/uploads/2025/07/b0620548445580767b5c0d18c95c26f7.pdf#page=42",
    "2025-11-21",
    "Monthly-rated employee, constant employer-confirmed eligible wage base. Annual CTC provision = monthly wages ×15/26; not a payout or eligibility determination.",
  ),
  rule(
    "Karnataka professional tax: threshold and February amendment",
    "https://ptax.karnataka.gov.in/ptemployer/documents/ptnotificationfeb%20-%2015.04.2025.pdf",
    "2025-04-01",
    "Ordinary employee at ≥₹25,000 monthly salary; ₹200 except ₹300 in February. Employer-confirmed exemptions override. Variable-pay structures require manual PT.",
  ),
  rule(
    "Karnataka salary threshold schedule",
    "https://ptax.karnataka.gov.in/documents/pt%20amendment%20bill.pdf",
    "2023-04-01",
    "₹25,000 and above, not strictly above. Read with the February amendment.",
  ),
  rule(
    "Maharashtra professional tax schedule",
    "https://www.mahagst.gov.in/public/uploads/menufiles/PT%20Rate%20Schedule%20updated%20upto%2031.03.2025%20(1)%20(1).pdf",
    "2023-04-01",
    "Men/women schedules; employer-confirmed exemption option. This tool excludes age 60+ and cannot determine every special exemption. Variable-pay PT requires manual confirmation.",
  ),
  rule(
    "Telangana professional tax schedule",
    "https://ptax.tgct.gov.in/tgportal/AllActs/APPT/APPTSchedule.aspx",
    "Current departmental schedule verified 2026-12-05; commencement date not stated on the page",
    "Nil through ₹15,000; ₹150 through ₹20,000; ₹200 above. Use employer-confirmed exemptions; variable-pay PT requires manual confirmation.",
  ),
] as const;

export const RULES = {
  newSlabs: [
    [400_000, 0],
    [800_000, 0.05],
    [1_200_000, 0.1],
    [1_600_000, 0.15],
    [2_000_000, 0.2],
    [2_400_000, 0.25],
    [Infinity, 0.3],
  ],
  oldSlabs: [
    [250_000, 0],
    [500_000, 0.05],
    [1_000_000, 0.2],
    [Infinity, 0.3],
  ],
  standard: { new: 75_000, old: 50_000 },
  rebate: { new: { threshold: 1_200_000, max: 60_000 }, old: { threshold: 500_000, max: 12_500 } },
  surcharge: [
    [5_000_000, 0.1],
    [10_000_000, 0.15],
    [20_000_000, 0.25],
    [50_000_000, 0.37],
  ],
  cess: 0.04,
  pfRate: 0.12,
  priorPfCeiling: 15_000,
  currentPfCeiling: 25_000,
  investmentLimit: 150_000,
  personalNpsLimit: 50_000,
  healthLimit: 25_000,
  seniorParentHealthLimit: 50_000,
  employerNpsLimit: { old: 0.1, new: 0.14 },
  retirementContributionLimit: 750_000,
} as const;
