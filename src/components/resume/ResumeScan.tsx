export function ResumeScan() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-2xl border border-border bg-secondary/40 p-6 text-center sm:p-8"
    >
      <svg
        viewBox="0 0 180 180"
        className="mx-auto h-40 w-40 text-primary dark:text-green-300"
        aria-hidden="true"
      >
        <rect x="40" y="16" width="100" height="148" rx="10" fill="currentColor" opacity="0.08" />
        <rect
          x="40"
          y="16"
          width="100"
          height="148"
          rx="10"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        />
        <path
          d="M58 44h42M58 62h64M58 80h52M58 98h64M58 116h56M58 134h40"
          fill="none"
          stroke="currentColor"
          strokeWidth="4"
          strokeLinecap="round"
          opacity="0.3"
        />
        <g className="motion-reduce:hidden">
          <rect x="30" y="0" width="120" height="14" rx="7" fill="currentColor" opacity="0.12" />
          <path d="M30 7h120" stroke="currentColor" strokeWidth="3" />
          <animateTransform
            attributeName="transform"
            type="translate"
            values="0 25;0 140;0 25"
            dur="1.5s"
            repeatCount="indefinite"
          />
        </g>
        <path
          d="M30 90h120"
          stroke="currentColor"
          strokeWidth="3"
          className="hidden motion-reduce:block"
        />
      </svg>
      <p className="mt-3 flex items-center justify-center gap-2 font-semibold">
        <span
          className="h-4 w-4 animate-spin rounded-full border-2 border-primary/25 border-t-primary motion-reduce:animate-none"
          aria-hidden="true"
        />
        Preparing your resume analysis
      </p>
      <p className="mt-2 text-sm text-muted-foreground">
        Skills alignment · Job keywords · Recommendations
      </p>
      <p className="mx-auto mt-3 max-w-md text-xs leading-relaxed text-muted-foreground">
        Visual scanning transition, not measured progress. All rule-based analysis happens locally;
        no AI service or upload is used.
      </p>
    </div>
  );
}
