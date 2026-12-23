import type { KeyboardEvent } from "react";
import { blogNavigationPreviewAllowed, type BlogMode } from "@/lib/blog/release";

// Pure, public markup only. Never import the website's authenticated/data-fetching shell here.
// Every navigation link is a native anchor: no router interception, prefetch or private state.
const publicLinks = [
  { label: "Home", href: "/" },
  { label: "Find Jobs", href: "/jobs" },
  { label: "Companies", href: "/#companies" },
  { label: "Career Tools", href: "/#career-tools" },
  { label: "Interview Preparation", href: "/interview-preparation" },
];
function navigation(mode: BlogMode) {
  return blogNavigationPreviewAllowed(mode)
    ? [...publicLinks, { label: "Blog", href: "/blog" }]
    : publicLinks;
}
function tools(mode: BlogMode) {
  return [
    { label: "ATS Resume Checker", href: "/tools/ats-resume-checker" },
    { label: "Free Cover Letter Builder", href: "/tools/cover-letter-generator" },
    ...(mode.DEV === true && mode.PROD === false && mode.MODE === "development"
      ? [
          {
            label: "Salary Calculator · Development preview",
            href: "/tools/in-hand-salary-calculator",
          },
        ]
      : []),
  ];
}
function logo(className: string) {
  return (
    <span className={`block ${className}`}>
      <img
        src="/brand/career-alerts-light.png"
        alt=""
        width={720}
        height={129}
        className="block h-auto w-full dark:hidden"
      />
      <img
        src="/brand/career-alerts-dark.png"
        alt=""
        width={720}
        height={129}
        className="hidden h-auto w-full dark:block"
      />
    </span>
  );
}
function closeOnEscape(event: KeyboardEvent<HTMLDetailsElement>) {
  if (event.key !== "Escape") return;
  event.currentTarget.open = false;
  event.currentTarget.querySelector("summary")?.focus();
  event.stopPropagation();
}
const focus =
  "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary";
const desktopLink = `rounded-md px-2 py-2 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-secondary-foreground ${focus}`;
const mobileLink = `flex min-h-11 items-center rounded-lg px-3 py-3 text-sm font-medium hover:bg-secondary hover:text-secondary-foreground ${focus}`;

// These render helpers intentionally have no hooks, session access or persistent theme provider.
export function renderToolHeader({
  mode,
  theme,
  toggle,
}: {
  mode: BlogMode;
  theme: "light" | "dark";
  toggle: () => void;
}) {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-background/95 backdrop-blur">
      {mode.MODE === "development" && (
        <div
          role="status"
          className="border-b border-amber-300 bg-amber-100 px-4 py-1 text-center text-xs font-semibold text-amber-950"
        >
          DEVELOPMENT · career-alerts-dev
        </div>
      )}
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-4 sm:h-[72px] sm:gap-4 sm:px-6 lg:px-8">
        <a
          href="/"
          aria-label="Career Alerts home"
          className={`min-w-[120px] shrink rounded-sm sm:shrink-0 ${focus}`}
        >
          {logo("w-[130px] sm:w-[160px]")}
        </a>
        <nav
          aria-label="Main navigation"
          className="ml-auto hidden shrink-0 items-center gap-1 whitespace-nowrap xl:flex"
        >
          {navigation(mode).map((link) =>
            link.label === "Career Tools" ? (
              <details key={link.href} onKeyDown={closeOnEscape} className="group relative">
                <summary
                  className={`cursor-pointer rounded-md bg-secondary px-2 py-2 text-[13px] font-medium text-primary ${focus}`}
                >
                  Career Tools
                </summary>
                <div className="absolute left-0 top-full z-50 mt-2 w-60 rounded-xl border border-border bg-background p-2 shadow-lg">
                  {tools(mode).map((tool) => (
                    <a
                      key={tool.href}
                      href={tool.href}
                      className={`block whitespace-normal rounded-lg px-3 py-3 text-sm font-medium hover:bg-secondary ${focus}`}
                    >
                      {tool.label}
                    </a>
                  ))}
                  <a
                    href="/#career-tools"
                    className={`block rounded-lg px-3 py-3 text-sm hover:bg-secondary ${focus}`}
                  >
                    All career tools
                  </a>
                </div>
              </details>
            ) : (
              <a key={link.href} href={link.href} className={desktopLink}>
                {link.label}
              </a>
            ),
          )}
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-1 xl:ml-2">
          <button
            type="button"
            aria-label="Toggle theme"
            title={`Use ${theme === "dark" ? "light" : "dark"} mode`}
            onClick={toggle}
            className={`inline-flex h-10 w-10 items-center justify-center rounded-md hover:bg-secondary ${focus}`}
          >
            <svg
              aria-hidden="true"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {theme === "dark" ? (
                <>
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-16.2-1.4 1.4M6.3 17.7l-1.4 1.4" />
                </>
              ) : (
                <path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z" />
              )}
            </svg>
          </button>
          <details onKeyDown={closeOnEscape} className="group relative xl:hidden">
            <summary
              aria-label="Open navigation menu"
              className={`flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-md hover:bg-secondary [&::-webkit-details-marker]:hidden ${focus}`}
            >
              <svg
                aria-hidden="true"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </summary>
            <div className="absolute right-0 top-full z-50 mt-2 max-h-[calc(100dvh-7rem)] w-[min(22rem,90vw)] overflow-y-auto rounded-xl border border-border bg-background p-6 shadow-lg">
              <a
                href="/"
                aria-label="Career Alerts home"
                className={`inline-block rounded-sm ${focus}`}
              >
                {logo("w-[130px]")}
              </a>
              <p className="mt-2 text-sm text-muted-foreground">Your next step, with direction.</p>
              <nav aria-label="Mobile navigation" className="mt-5 flex flex-col gap-1">
                {navigation(mode).map((link) => (
                  <div key={link.href}>
                    <a href={link.href} className={mobileLink}>
                      {link.label}
                    </a>
                    {link.label === "Career Tools" &&
                      tools(mode).map((tool) => (
                        <a
                          key={tool.href}
                          href={tool.href}
                          className={`ml-3 text-primary ${mobileLink}`}
                        >
                          {tool.label}
                        </a>
                      ))}
                  </div>
                ))}
              </nav>
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}

export function renderToolFooter({ mode, disclosure }: { mode: BlogMode; disclosure: string }) {
  return (
    <footer className="border-t border-border bg-muted/50">
      <div className="mx-auto grid max-w-7xl gap-9 px-4 py-10 sm:grid-cols-2 sm:px-6 lg:grid-cols-[1.4fr_1fr_1fr_1fr] lg:px-8 lg:py-12">
        <div>
          <a
            href="/"
            aria-label="Career Alerts home"
            className={`inline-block max-w-full rounded-sm ${focus}`}
          >
            {logo("w-[150px] max-w-full sm:w-[160px]")}
          </a>
          <p className="mt-4 max-w-xs text-sm leading-6 text-muted-foreground">
            Opportunities for today. Direction for what comes next. Helping students, freshers and
            professionals take their next career step.
          </p>
        </div>
        <nav aria-label="Explore careers">
          <h2 className="mb-4 text-sm font-semibold">Find your opportunity</h2>
          <ul className="space-y-3 text-sm text-muted-foreground">
            {publicLinks.slice(0, 3).map((link) => (
              <li key={link.href}>
                <a href={link.href} className={`hover:text-primary ${focus}`}>
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label="Career resources">
          <h2 className="mb-4 text-sm font-semibold">Build your career</h2>
          <ul className="space-y-3 text-sm text-muted-foreground">
            {[...tools(mode), ...navigation(mode).slice(3)].map((link) => (
              <li key={link.href}>
                <a href={link.href} className={`hover:text-primary ${focus}`}>
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label="About Career Alerts">
          <h2 className="mb-4 text-sm font-semibold">Connect with us</h2>
          <ul className="space-y-3 text-sm text-muted-foreground">
            {[
              { label: "About Career Alerts", href: "/about" },
              { label: "Contact us", href: "/contact" },
              { label: "Editorial policy", href: "/editorial-policy" },
            ].map((link) => (
              <li key={link.href}>
                <a href={link.href} className={`hover:text-primary ${focus}`}>
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="border-t border-border">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6 text-sm text-muted-foreground sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <p>{disclosure} · Leaving this page clears unsaved tool inputs.</p>
          <nav aria-label="Legal policies" className="flex flex-wrap gap-x-5 gap-y-3">
            <a href="/privacy" className={`hover:text-primary ${focus}`}>
              Privacy policy
            </a>
            <a href="/terms" className={`hover:text-primary ${focus}`}>
              Terms &amp; conditions
            </a>
            <a href="/disclaimer" className={`hover:text-primary ${focus}`}>
              Disclaimer
            </a>
            <a href="/" className={`underline hover:text-primary ${focus}`}>
              Back to Career Alerts
            </a>
          </nav>
        </div>
      </div>
    </footer>
  );
}
