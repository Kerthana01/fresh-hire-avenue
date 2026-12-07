import { createFileRoute } from "@tanstack/react-router";
import { SalaryCalculator } from "@/components/salary/SalaryCalculator";
import { SITE_URL } from "@/lib/seo-schema";

export const Route = createFileRoute("/tools/in-hand-salary-calculator")({
  head: () => ({
    meta: [
      { title: "In-hand Salary Calculator — Career Alerts" },
      {
        name: "description",
        content:
          "Estimate Indian monthly fixed take-home and annual salary. Compare old and new tax regimes with transparent assumptions for Tax Year 2026–27.",
      },
      { name: "robots", content: "noindex, nofollow" },
    ],
    links: [{ rel: "canonical", href: `${SITE_URL}/tools/in-hand-salary-calculator` }],
  }),
  component: SalaryPage,
});
function SalaryPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <header className="mb-9 max-w-3xl">
        <p className="text-sm font-semibold text-primary dark:text-foreground">
          Career Alerts · Career tools · Preview
        </p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
          What will actually reach your bank account?
        </h1>
        <p className="mt-4 text-base leading-7 text-muted-foreground">
          Turn your annual CTC into an estimated in-hand salary. Understand employer costs, compare
          tax regimes and see the assumptions behind every number.
        </p>
        <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium text-primary dark:text-foreground">
          <li>Free · No sign-up</li>
          <li>Local browser calculations</li>
          <li>Tax Year 2026–27</li>
        </ul>
      </header>
      <SalaryCalculator />
    </div>
  );
}
