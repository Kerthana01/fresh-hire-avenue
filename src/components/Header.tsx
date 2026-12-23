import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { Menu, Moon, Sun, LogIn, LogOut, LayoutDashboard, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/lib/theme";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { getSupabaseRuntimeMode } from "@/lib/supabase-dev-guard";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { localServiceNavigationAllowed } from "@/lib/services/release";
import { blogNavigationPreviewAllowed } from "@/lib/blog/release";
import { developmentDashboardNavigationAllowed } from "@/lib/dashboard/model";

const NAV = [
  { to: "/", hash: undefined, label: "Home", preview: false },
  { to: "/jobs", hash: undefined, label: "Find Jobs", preview: false },
  { to: "/", hash: "companies", label: "Companies", preview: false },
  { to: "/", hash: "career-tools", label: "Career Tools", preview: false },
  { to: "/interview-preparation", hash: undefined, label: "Interview Preparation", preview: false },
  ...(localServiceNavigationAllowed(import.meta.env)
    ? ([
        { to: "/career-services", hash: undefined, label: "Career Services", preview: false },
      ] as const)
    : []),
] as const;

export function Header() {
  const { development } = getSupabaseRuntimeMode(import.meta.env);
  const { theme, toggle } = useTheme();
  const { user, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const blogPreview = blogNavigationPreviewAllowed(import.meta.env);
  const blogActive = pathname === "/blog" || pathname.startsWith("/blog/");
  const dashboardPreview = developmentDashboardNavigationAllowed(import.meta.env);
  const salaryPreview =
    import.meta.env?.DEV === true &&
    import.meta.env?.PROD === false &&
    import.meta.env?.MODE === "development";

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-background/95 backdrop-blur">
      {development && (
        <div
          role="status"
          className="border-b border-amber-300 bg-amber-100 px-4 py-1 text-center text-xs font-semibold text-amber-950"
        >
          DEVELOPMENT · career-alerts-dev
        </div>
      )}
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-4 sm:h-[72px] sm:gap-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          aria-label="Career Alerts home"
          className="block w-[130px] min-w-[120px] shrink rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary sm:w-[160px] sm:shrink-0"
        >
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
        </Link>

        <nav
          aria-label="Main navigation"
          className="ml-auto hidden shrink-0 items-center gap-1 whitespace-nowrap xl:flex"
        >
          {NAV.map((n) =>
            n.hash === "career-tools" ? (
              <details key={n.label} className="group relative">
                <summary className="cursor-pointer rounded-md px-2 py-2 text-[13px] font-medium text-muted-foreground hover:bg-secondary hover:text-secondary-foreground focus-visible:outline-2 focus-visible:outline-primary">
                  Career Tools
                </summary>
                <div className="absolute left-0 top-full z-50 mt-2 w-60 rounded-xl border border-border bg-background p-2 shadow-lg">
                  <a
                    href="/tools/ats-resume-checker"
                    data-google-vignette="false"
                    className="block rounded-lg px-3 py-3 text-sm font-medium hover:bg-secondary focus-visible:outline-2 focus-visible:outline-primary"
                  >
                    ATS Resume Checker
                    <span className="mt-1 block text-xs font-normal text-muted-foreground">
                      Free · Local browser processing
                    </span>
                  </a>
                  <a
                    href="/tools/cover-letter-generator"
                    data-google-vignette="false"
                    className="block rounded-lg px-3 py-3 text-sm font-medium hover:bg-secondary focus-visible:outline-2 focus-visible:outline-primary"
                  >
                    Free Cover Letter Builder
                    <span className="mt-1 block text-xs font-normal text-muted-foreground">
                      Free · Template-based · No account required
                    </span>
                  </a>
                  {salaryPreview && (
                    <a
                      href="/tools/in-hand-salary-calculator"
                      data-google-vignette="false"
                      className="block rounded-lg px-3 py-3 text-sm font-medium hover:bg-secondary focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      Salary Calculator
                      <span className="mt-1 block text-xs font-normal text-muted-foreground">
                        Development preview · Local browser calculations
                      </span>
                    </a>
                  )}
                  <Link
                    to="/"
                    hash="career-tools"
                    className="block rounded-lg px-3 py-3 text-sm hover:bg-secondary"
                  >
                    All career tools &amp; coming-soon previews
                  </Link>
                </div>
              </details>
            ) : (
              <Link
                key={n.label}
                to={n.to}
                hash={n.hash}
                className="rounded-md px-2 py-2 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-secondary-foreground"
                activeProps={{ className: "text-primary bg-secondary" }}
                activeOptions={{
                  exact: n.to !== "/interview-preparation" && n.to !== "/career-services",
                  includeHash: n.to !== "/interview-preparation" && n.to !== "/career-services",
                }}
              >
                {n.label}
                {n.preview && <span className="sr-only"> — coming soon preview</span>}
              </Link>
            ),
          )}
          {blogPreview && (
            <a
              href="/blog"
              aria-current={blogActive ? "location" : undefined}
              className={`rounded-md px-2 py-2 text-[13px] font-medium hover:bg-secondary focus-visible:outline-2 focus-visible:outline-primary ${blogActive ? "bg-secondary text-primary" : "text-muted-foreground"}`}
            >
              Blog <span className="sr-only">· Editorial previews</span>
            </a>
          )}
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-1 xl:ml-2">
          <Button variant="ghost" size="icon" aria-label="Toggle theme" onClick={toggle}>
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>

          {user ? (
            <>
              {dashboardPreview ? (
                <details className="relative hidden sm:block">
                  <summary
                    aria-label="My account"
                    className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-md hover:bg-secondary focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden"
                  >
                    <UserRound className="h-4 w-4" aria-hidden="true" />
                  </summary>
                  <nav
                    aria-label="My account"
                    className="absolute right-0 top-full z-50 mt-2 w-56 rounded-xl border border-border bg-background p-2 shadow-lg"
                  >
                    {[
                      ["/dashboard", "My Dashboard"],
                      ["/dashboard/profile", "My profile"],
                      ["/dashboard/saved-jobs", "Saved jobs"],
                      ["/dashboard/applications", "Application tracker"],
                    ].map(([href, label]) => (
                      <a
                        key={href}
                        href={href}
                        data-google-vignette="false"
                        className="block rounded-lg px-3 py-3 text-sm font-medium hover:bg-secondary focus-visible:outline-2 focus-visible:outline-primary"
                      >
                        {label}
                      </a>
                    ))}
                    <p className="px-3 py-2 text-xs text-muted-foreground">
                      Private development preview
                    </p>
                  </nav>
                </details>
              ) : (
                <span className="hidden border-l border-border pl-3 text-xs text-muted-foreground 2xl:block">
                  My Dashboard
                  <span className="mt-0.5 block text-[10px]">Coming soon</span>
                </span>
              )}
              {isAdmin && (
                <Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex">
                  <a href="/admin" data-google-vignette="false">
                    <LayoutDashboard className="h-4 w-4" /> Admin
                  </a>
                </Button>
              )}
              <Button
                variant="ghost"
                size="icon"
                aria-label="Sign out"
                onClick={async () => {
                  await supabase.auth.signOut();
                  navigate({ to: "/" });
                }}
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </>
          ) : (
            <Button size="sm" asChild className="h-10 px-3 sm:px-4">
              <a href="/auth" data-google-vignette="false">
                <LogIn className="hidden h-4 w-4 sm:block" /> Sign in
              </a>
            </Button>
          )}

          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Open navigation menu"
                className="xl:hidden"
              >
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent
              side="right"
              className="w-[min(22rem,90vw)] overflow-y-auto"
              aria-labelledby="mobile-navigation-title"
              aria-describedby={undefined}
            >
              <h2 id="mobile-navigation-title" className="mt-6 text-lg font-semibold">
                <Link
                  to="/"
                  onClick={() => setMenuOpen(false)}
                  className="block w-[130px] rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
                >
                  <span className="sr-only">Career Alerts</span>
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
                </Link>
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">Your next step, with direction.</p>
              <nav aria-label="Mobile navigation" className="mt-6 flex flex-col gap-1">
                {NAV.map((n) => (
                  <div key={n.label}>
                    <Link
                      to={n.to}
                      hash={n.hash}
                      onClick={() => setMenuOpen(false)}
                      className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 py-3 text-sm font-medium hover:bg-secondary hover:text-secondary-foreground"
                      activeProps={{ className: "text-primary bg-secondary" }}
                      activeOptions={{
                        exact: n.to !== "/interview-preparation" && n.to !== "/career-services",
                        includeHash:
                          n.to !== "/interview-preparation" && n.to !== "/career-services",
                      }}
                    >
                      {n.label}
                      {n.preview && (
                        <span className="text-[10px] font-normal text-muted-foreground">
                          Coming soon
                        </span>
                      )}
                    </Link>
                    {n.hash === "career-tools" && (
                      <>
                        <a
                          href="/tools/ats-resume-checker"
                          data-google-vignette="false"
                          onClick={() => setMenuOpen(false)}
                          className="ml-3 block min-h-11 rounded-lg px-3 py-3 text-sm font-medium text-primary hover:bg-secondary focus-visible:outline-2 focus-visible:outline-primary"
                        >
                          ATS Resume Checker
                        </a>
                        <a
                          href="/tools/cover-letter-generator"
                          data-google-vignette="false"
                          onClick={() => setMenuOpen(false)}
                          className="ml-3 block min-h-11 rounded-lg px-3 py-3 text-sm font-medium text-primary hover:bg-secondary focus-visible:outline-2 focus-visible:outline-primary"
                        >
                          Free Cover Letter Builder
                        </a>
                        {salaryPreview && (
                          <a
                            href="/tools/in-hand-salary-calculator"
                            data-google-vignette="false"
                            onClick={() => setMenuOpen(false)}
                            className="ml-3 block min-h-11 rounded-lg px-3 py-3 text-sm font-medium text-primary hover:bg-secondary focus-visible:outline-2 focus-visible:outline-primary"
                          >
                            Salary Calculator
                            <span className="mt-1 block text-xs font-normal text-muted-foreground">
                              Development preview
                            </span>
                          </a>
                        )}
                      </>
                    )}
                  </div>
                ))}
                {blogPreview && (
                  <a
                    href="/blog"
                    aria-current={blogActive ? "location" : undefined}
                    onClick={() => setMenuOpen(false)}
                    className={`flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 py-3 text-sm font-medium hover:bg-secondary focus-visible:outline-2 focus-visible:outline-primary ${blogActive ? "bg-secondary text-primary" : "text-muted-foreground"}`}
                  >
                    Blog
                    <span className="text-xs font-normal text-muted-foreground">
                      Editorial previews
                    </span>
                  </a>
                )}
              </nav>
              <div className="mt-6 space-y-2 border-t border-border pt-4">
                {user ? (
                  dashboardPreview ? (
                    <nav aria-label="My account" className="space-y-1">
                      <p className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        My account · Development
                      </p>
                      {[
                        ["/dashboard", "My Dashboard"],
                        ["/dashboard/profile", "My profile"],
                        ["/dashboard/saved-jobs", "Saved jobs"],
                        ["/dashboard/applications", "Application tracker"],
                      ].map(([href, label]) => (
                        <a
                          key={href}
                          href={href}
                          onClick={() => setMenuOpen(false)}
                          className="flex min-h-11 items-center rounded-lg px-3 py-3 text-sm font-medium hover:bg-secondary focus-visible:outline-2 focus-visible:outline-primary"
                        >
                          {label}
                        </a>
                      ))}
                    </nav>
                  ) : (
                    <p className="px-3 py-2 text-sm text-muted-foreground">
                      My Dashboard · Coming soon
                    </p>
                  )
                ) : (
                  <Button asChild className="w-full">
                    <a href="/auth" data-google-vignette="false" onClick={() => setMenuOpen(false)}>
                      Sign in
                    </a>
                  </Button>
                )}
                {isAdmin && (
                  <a
                    href="/admin"
                    data-google-vignette="false"
                    onClick={() => setMenuOpen(false)}
                    className="block rounded-lg px-3 py-3 text-sm font-medium hover:bg-secondary"
                  >
                    Admin dashboard
                  </a>
                )}
                <Link
                  to="/contact"
                  onClick={() => setMenuOpen(false)}
                  className="block rounded-lg px-3 py-3 text-sm text-muted-foreground hover:text-primary"
                >
                  Contact us
                </Link>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
