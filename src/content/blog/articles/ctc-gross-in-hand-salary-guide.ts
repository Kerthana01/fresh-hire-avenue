import { draft, p, list, table, example, note, ref } from "../draft";

export default draft({
  id: "blog-salary",
  slug: "ctc-gross-in-hand-salary-guide",
  title: "CTC vs Gross Salary vs In-Hand Salary: A Beginner's Guide",
  summary:
    "Read an offer’s pay components, separate fixed cash from conditional amounts and avoid treating annual employer cost as monthly take-home.",
  category: "salary-career-growth",
  tags: ["CTC", "gross salary", "in-hand", "fixed pay", "variable pay", "salary"],
  featured: false,
  relatedIds: ["blog-first-role", "blog-fake-offers", "blog-weekly-search"],
  sections: [
    {
      id: "three-different-numbers",
      heading: "Three numbers that answer different questions",
      blocks: [
        p(
          "CTC is commonly used in Indian offers to describe an employer’s stated annual cost package. It may include cash pay, employer contributions, benefits and conditional amounts. Gross salary generally describes pay before employee deductions for a period. In-hand or take-home is the cash paid after the applicable employee deductions. These are general compensation conventions, not universal statutory definitions. Employers can label components differently, so ask for the written breakup rather than relying on a headline figure.",
        ),
        p(
          "Annual CTC divided by twelve is not automatically monthly take-home. A target bonus may not be paid monthly or in full, and a benefit or provision included in CTC may not be cash available to spend. Compare amounts for the same period and separate guaranteed fixed pay from amounts with conditions.",
        ),
        note(
          "Educational estimate only",
          "This article is not a tax, payroll or legal calculation. It deliberately does not prescribe PF rates, wage ceilings, gratuity entitlements, tax slabs or deductions. Applicable rules, year, eligibility and the employer’s confirmed payroll treatment matter.",
        ),
        p(
          "Statutory wages can use a different basis from an employer’s CTC labels. The Ministry of Labour & Employment’s FAQs discuss wage components separately from total CTC. Ask payroll to explain the applicable basis; this distinction alone does not determine your deductions or entitlements.",
        ),
      ],
    },
    {
      id: "worked-example",
      heading: "Walk through a fictional offer",
      blocks: [
        table(
          "Fictional annual package — amounts chosen for arithmetic only",
          ["Component", "Annual amount", "Treatment in this example"],
          [
            ["Fixed cash gross", "₹4,80,000", "₹40,000 before employee deductions each month"],
            [
              "Target variable compensation",
              "₹60,000",
              "Conditional; excluded from fixed monthly pay",
            ],
            [
              "Employer contribution budget",
              "₹36,000",
              "Included in stated CTC, not fixed cash paid to the employee",
            ],
            [
              "Other employer benefit/provision budget",
              "₹24,000",
              "Included in stated CTC; not assumed immediately payable",
            ],
            ["Stated CTC", "₹6,00,000", "Sum of the four components above"],
          ],
        ),
        example(
          "monthly cash arithmetic",
          "Assume, only for illustration, that the ₹40,000 fixed monthly gross has ₹2,000 of total employee deductions confirmed by payroll. The resulting fixed take-home would be ₹38,000. The ₹2,000 is an invented combined deduction, not a PF or income-tax formula. The same CTC can produce a different actual take-home.",
        ),
        p(
          "The employer contribution and benefit budgets were already excluded when identifying the ₹4,80,000 fixed cash component. Subtracting them again from ₹40,000 would count them twice. If the variable payout is lower than target, total cash compensation falls; the fixed gross does not automatically increase to keep CTC unchanged.",
        ),
      ],
    },
    {
      id: "read-each-line",
      heading: "Ask what each component means",
      blocks: [
        list(
          "Which amounts are guaranteed, which are targets, and when are they paid?",
          "Does the stated fixed amount include employer costs or only employee cash gross?",
          "What employee deductions will payroll apply, and on what confirmed basis?",
          "Are joining or retention amounts subject to repayment conditions?",
          "Which benefits are reimbursements, insurance or provisions rather than cash salary?",
          "What changes after probation, relocation or a performance review, if anything is actually committed?",
        ),
        p(
          "Do not infer your personal tax from a friend’s payslip. Income, declarations, applicable year and payroll information may differ. Use current Income Tax Department information for the relevant period and obtain a payroll explanation of deductions. Where PF treatment is uncertain, request employer-confirmed amounts instead of substituting an old rate or threshold from a social post.",
        ),
      ],
    },
    {
      id: "compare-offers",
      heading: "Compare offers using consistent assumptions",
      blocks: [
        p(
          "Put fixed annual gross, expected payment frequency, conditional cash and employer costs in separate columns. Compare the same assumptions for both offers. Then consider travel, rent, working arrangements and learning opportunities without pretending those personal trade-offs have a universal monetary value.",
        ),
        p(
          "A higher CTC with a larger uncertain component may provide less predictable monthly cash than a lower headline package. That is a question to examine, not proof that one offer is always better. Ask for a sample payroll illustration if available, and check what it includes before treating it as your actual payslip.",
        ),
        list(
          "Keep the complete offer and any clarifications securely.",
          "Mark assumptions as unknown until confirmed; do not fill missing values with invented deductions.",
          "Distinguish an annual tax estimate from the deduction in a particular month.",
          "Review the real payslip after joining and ask about unexplained differences.",
        ),
        p(
          "The useful outcome is a clear set of verified components and remaining questions, not a falsely precise take-home figure.",
        ),
      ],
    },
  ],
  references: [
    ref(
      "income-tax",
      "Salaried Individuals for AY 2026-27",
      "Income Tax Department, Government of India",
      "https://www.incometax.gov.in/iec/foportal/help/individual/return-applicable-1",
      "Checked the department’s salaried-individual information page, labelled AY 2026–27 at review. It is not used here to assert rules for another tax year or calculate tax. All package arithmetic is fictional.",
    ),
    ref(
      "mole-wages-ctc",
      "Compilation of FAQs on Four Labour Codes & Central Rules (As on 25.10.2026)",
      "Ministry of Labour & Employment, Government of India",
      "https://www.labour.gov.in/static/uploads/2026/11/da640b1558a315e81e22ce5ac12f463f.pdf",
      "Checked questions 1–2 and 111 for the distinction between statutory wages, their components and total CTC. No rates, ceilings, entitlement rules or personal payroll calculation are adopted from this source.",
    ),
  ],
});
