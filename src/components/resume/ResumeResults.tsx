import type { Analysis } from "@/lib/resume/analysis";

// Presentation only: the analysis engine and its weighted scores remain unchanged.
function scoreStyle(score: number | null) {
  if (score === null || !Number.isFinite(score) || score < 0 || score > 100) {
    return {
      value: null,
      label: "Score unavailable",
      text: "text-muted-foreground",
      panel: "border-border bg-secondary/40",
      bar: "bg-muted-foreground",
      interpretation: "Add enough relevant text to receive an estimated compatibility score.",
    };
  }
  const value = Math.round(score);
  if (value < 50) {
    return {
      value,
      label: "Needs improvement",
      text: "text-red-800 dark:text-red-200",
      panel: "border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/30",
      bar: "bg-red-600 dark:bg-red-400",
      interpretation:
        "Limited text alignment was detected. Review missing terms and the recommendations below.",
    };
  }
  if (value < 75) {
    return {
      value,
      label: "Moderate match",
      text: "text-amber-800 dark:text-amber-200",
      panel: "border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30",
      bar: "bg-amber-600 dark:bg-amber-400",
      interpretation:
        "Some relevant alignment was detected. Check the remaining gaps and clarify relevant experience.",
    };
  }
  return {
    value,
    label: "Strong match",
    text: "text-green-800 dark:text-green-200",
    panel: "border-green-200 bg-green-50 dark:border-green-900 dark:bg-green-950/30",
    bar: "bg-green-600 dark:bg-green-400",
    interpretation:
      "Strong text alignment was detected. Review the details for accuracy before using your resume.",
  };
}

export function ResumeResults({ result }: { result: Analysis }) {
  if (result.status === "insufficient") {
    return (
      <div role="status" className="rounded-2xl border border-border bg-secondary/40 p-6">
        <h2 className="font-semibold">Score unavailable</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{result.message}</p>
      </div>
    );
  }
  const overall = scoreStyle(result.score);
  const termComponents = result.components.filter((item) => item.key !== "structure");
  const applicableWeight = result.components.reduce(
    (sum, item) => sum + (item.score === null ? 0 : item.weight),
    0,
  );
  const structure = result.components.find((item) => item.key === "structure");
  return (
    <section aria-labelledby="resume-results-title" className="space-y-6">
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div
          className={`flex flex-col gap-6 border-b p-6 sm:flex-row sm:items-center sm:p-8 ${overall.panel}`}
        >
          <div
            className={`relative grid h-32 w-32 shrink-0 place-content-center text-center ${overall.text}`}
            role="img"
            aria-label={
              overall.value === null
                ? "Score unavailable"
                : `Estimated compatibility ${overall.value} out of 100: ${overall.label}`
            }
          >
            <svg
              viewBox="0 0 120 120"
              className="absolute inset-0 h-full w-full -rotate-90"
              aria-hidden="true"
            >
              <circle
                cx="60"
                cy="60"
                r="53"
                fill="none"
                stroke="currentColor"
                strokeWidth="8"
                className="opacity-15"
              />
              {overall.value !== null && (
                <circle
                  cx="60"
                  cy="60"
                  r="53"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="8"
                  pathLength="100"
                  strokeDasharray="100"
                  strokeDashoffset={100 - overall.value}
                  strokeLinecap="round"
                />
              )}
            </svg>
            <span className="text-4xl font-bold tracking-tight">{overall.value ?? "—"}</span>
            <span className="text-xs">out of 100</span>
          </div>
          <div className="min-w-0 flex-1">
            <h2
              id="resume-results-title"
              className="text-xl font-semibold tracking-tight sm:text-2xl"
            >
              Estimated resume–job compatibility
            </h2>
            <p className={`mt-3 text-sm font-semibold ${overall.text}`}>{overall.label}</p>
            <p className={`mt-2 max-w-2xl text-sm leading-relaxed ${overall.text}`}>
              {overall.interpretation}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{result.message}</p>
            {result.recommendations[0] && (
              <p className="mt-3 text-sm leading-relaxed">
                <strong>Start here:</strong> {result.recommendations[0]}
              </p>
            )}
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
              Transparent rubric v{result.version} · Higher is closer text alignment, not a hiring
              prediction.
            </p>
          </div>
        </div>
        <div className="p-6 sm:p-8">
          <h3 className="text-sm font-semibold">Your score breakdown</h3>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {result.components.map((item) => {
              const style = scoreStyle(item.score);
              return (
                <div
                  key={item.key}
                  className="min-w-0 rounded-xl border border-border bg-background p-4"
                >
                  <h3 className="text-sm font-semibold">{item.label}</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Base weight {item.weight}%
                    {item.score !== null &&
                      applicableWeight > 0 &&
                      ` · Applied weight ${((item.weight / applicableWeight) * 100).toFixed(1)}%`}
                  </p>
                  {style.value === null ? (
                    <p className="mt-3 text-sm text-muted-foreground">
                      Not applicable; weight redistributed.
                    </p>
                  ) : (
                    <>
                      <p className={`mt-3 text-2xl font-semibold ${style.text}`}>
                        {style.value}
                        <span className="text-xs font-normal text-muted-foreground"> / 100</span>
                      </p>
                      <p className={`mt-1 text-xs font-medium ${style.text}`}>{style.label}</p>
                      <div
                        role="progressbar"
                        aria-label={item.label}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={style.value}
                        aria-valuetext={`${style.value} out of 100: ${style.label}`}
                        className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted"
                      >
                        <div
                          className={`h-full rounded-full ${style.bar}`}
                          style={{ width: `${style.value}%` }}
                        />
                      </div>
                    </>
                  )}
                  <p className="mt-3 text-xs text-muted-foreground">
                    {item.matched.length} detected · {item.missing.length} not detected
                  </p>
                </div>
              );
            })}
          </div>
          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
            Final score = weighted average of applicable components. Skills and other keywords are
            counted separately; repeated terms count once.
          </p>
        </div>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        {(["missing", "matched"] as const).map((kind) => (
          <section key={kind} className="min-w-0 rounded-2xl border border-border bg-card p-6">
            <h3 className="font-semibold">
              <span
                aria-hidden="true"
                className={
                  kind === "matched"
                    ? "mr-2 text-primary dark:text-foreground"
                    : "mr-2 text-red-700 dark:text-red-200"
                }
              >
                {kind === "matched" ? "✓" : "!"}
              </span>
              {kind === "matched" ? "Matched keywords" : "Missing keywords"}{" "}
              <span className="text-sm font-normal text-muted-foreground">
                ({termComponents.reduce((sum, item) => sum + item[kind].length, 0)})
              </span>
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              {kind === "matched"
                ? "Terms detected in both texts. A text match does not establish proficiency."
                : "Not detected in your resume. Add relevant keywords only when they accurately represent your skills and experience."}
            </p>
            {termComponents.map((item) => {
              const terms = item[kind];
              return (
                <div key={item.key} className="mt-5">
                  <h4 className="text-sm font-medium">
                    {item.label} <span className="text-muted-foreground">({terms.length})</span>
                  </h4>
                  {terms.length ? (
                    <ul className="mt-2 flex flex-wrap gap-2">
                      {terms.map((term) => (
                        <li
                          key={term}
                          className={`max-w-full break-all rounded-md border px-2.5 py-1.5 text-xs ${kind === "matched" ? "border-green-200 bg-green-50 text-green-800 dark:border-green-900 dark:bg-green-950/30 dark:text-green-200" : "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200"}`}
                        >
                          {term}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-sm text-muted-foreground">None in this category.</p>
                  )}
                </div>
              );
            })}
          </section>
        ))}
        {structure && (
          <section className="min-w-0 rounded-2xl border border-border bg-card p-6">
            <h3 className="font-semibold">{structure.label}</h3>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Observable text signals, not a visual layout or ATS parsing assessment.
            </p>
            {(["matched", "missing"] as const).map((kind) => (
              <div key={kind} className="mt-5">
                <h4 className="text-sm font-medium">
                  {kind === "matched" ? "Detected" : "Not detected"}
                </h4>
                <ul className="mt-2 space-y-2 text-sm text-muted-foreground">
                  {structure[kind].length ? (
                    structure[kind].map((term) => (
                      <li key={term} className="break-words">
                        {term}
                      </li>
                    ))
                  ) : (
                    <li>None in this category.</li>
                  )}
                </ul>
              </div>
            ))}
          </section>
        )}
        <section className="min-w-0 rounded-2xl border border-border bg-card p-6">
          <h3 className="font-semibold">How to improve your resume</h3>
          <ol className="mt-4 list-decimal space-y-3 pl-5 text-sm leading-relaxed text-muted-foreground">
            {result.recommendations.map((tip) => (
              <li key={tip} className="break-words pl-1">
                {tip}
              </li>
            ))}
          </ol>
        </section>
      </div>
    </section>
  );
}
