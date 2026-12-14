import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { Briefcase, Menu, Moon, Sun, LogIn, LogOut, LayoutDashboard } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/lib/theme";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { getSupabaseRuntimeMode } from "@/lib/supabase-dev-guard";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { localServiceNavigationAllowed } from "@/lib/services/release";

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
    : ([{ to: "/", hash: "resume-services", label: "Resume Services", preview: true }] as const)),
] as const;

export function Header() {
  const { development } = getSupabaseRuntimeMode(import.meta.env);
  const { theme, toggle } = useTheme();
  const { user, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });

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
      <div className="mx-auto flex min-h-20 max-w-7xl items-center gap-4 px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex shrink-0 items-center gap-2.5 font-bold">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary text-primary-foreground">
            <Briefcase className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="text-lg tracking-tight">Career Alerts</span>
        </Link>

        <nav aria-label="Main navigation" className="ml-auto hidden items-center gap-1 xl:flex">
          {NAV.map((n) =>
            n.hash === "career-tools" ? (
              <details key={n.label} className="group relative">
                <summary className="cursor-pointer rounded-md px-2 py-2 text-[13px] font-medium text-muted-foreground hover:bg-secondary hover:text-secondary-foreground focus-visible:outline-2 focus-visible:outline-primary">
                  Career Tools
                </summary>
                <div className="absolute left-0 top-full z-50 mt-2 w-60 rounded-xl border border-border bg-background p-2 shadow-lg">
                  <a
                    href="/tools/ats-resume-checker"
                    className="block rounded-lg px-3 py-3 text-sm font-medium hover:bg-secondary focus-visible:outline-2 focus-visible:outline-primary"
                  >
                    ATS Resume Checker
                    <span className="mt-1 block text-xs font-normal text-muted-foreground">
                      Free · Local browser processing
                    </span>
                  </a>
                  <a
                    href="/tools/cover-letter-generator"
                    className="block rounded-lg px-3 py-3 text-sm font-medium hover:bg-secondary focus-visible:outline-2 focus-visible:outline-primary"
                  >
                    Free Cover Letter Builder
                    <span className="mt-1 block text-xs font-normal text-muted-foreground">
                      Free · Template-based · No account required
                    </span>
                  </a>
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
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-1 xl:ml-2">
          <Button variant="ghost" size="icon" aria-label="Toggle theme" onClick={toggle}>
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>

          {user ? (
            <>
              <span className="hidden border-l border-border pl-3 text-xs text-muted-foreground 2xl:block">
                My Dashboard
                <span className="mt-0.5 block text-[10px]">Coming soon</span>
              </span>
              {isAdmin && (
                <Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex">
                  <Link to="/admin">
                    <LayoutDashboard className="h-4 w-4" /> Admin
                  </Link>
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
              <Link to="/auth">
                <LogIn className="h-4 w-4" /> Sign in
              </Link>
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
                Career Alerts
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
                          onClick={() => setMenuOpen(false)}
                          className="ml-3 block min-h-11 rounded-lg px-3 py-3 text-sm font-medium text-primary hover:bg-secondary focus-visible:outline-2 focus-visible:outline-primary"
                        >
                          ATS Resume Checker
                        </a>
                        <a
                          href="/tools/cover-letter-generator"
                          onClick={() => setMenuOpen(false)}
                          className="ml-3 block min-h-11 rounded-lg px-3 py-3 text-sm font-medium text-primary hover:bg-secondary focus-visible:outline-2 focus-visible:outline-primary"
                        >
                          Free Cover Letter Builder
                        </a>
                      </>
                    )}
                  </div>
                ))}
              </nav>
              <div className="mt-6 space-y-2 border-t border-border pt-4">
                {user ? (
                  <p className="px-3 py-2 text-sm text-muted-foreground">
                    My Dashboard · Coming soon
                  </p>
                ) : (
                  <Button asChild className="w-full">
                    <Link to="/auth" onClick={() => setMenuOpen(false)}>
                      Sign in
                    </Link>
                  </Button>
                )}
                {isAdmin && (
                  <Link
                    to="/admin"
                    onClick={() => setMenuOpen(false)}
                    className="block rounded-lg px-3 py-3 text-sm font-medium hover:bg-secondary"
                  >
                    Admin dashboard
                  </Link>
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
