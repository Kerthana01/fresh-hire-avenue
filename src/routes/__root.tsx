import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { ThemeProvider } from "@/lib/theme";
import { organizationSchema, safeJsonLd } from "@/lib/seo-schema";

const GA_MEASUREMENT_ID = "G-4WMDBM31QK";
const CHECKER_PATH = "/tools/ats-resume-checker";
const SALARY_PATH = "/tools/in-hand-salary-calculator";
const COVER_PATH = "/tools/cover-letter-generator";
const isDashboardPath = (path: string) => {
  try {
    const normalized = decodeURIComponent(path)
      .replace(/\/+/g, "/")
      .replace(/\/+$/, "")
      .toLowerCase();
    return normalized === "/dashboard" || normalized.startsWith("/dashboard/");
  } catch {
    return false;
  }
};
const isCoverPath = (path: string) => {
  try {
    return (
      decodeURIComponent(path).replace(/\/+/g, "/").replace(/\/+$/, "").toLowerCase() === COVER_PATH
    );
  } catch {
    return false;
  }
};
const isSalaryPath = (path: string) => {
  try {
    return (
      decodeURIComponent(path).replace(/\/+/g, "/").replace(/\/+$/, "").toLowerCase() ===
      SALARY_PATH
    );
  } catch {
    return false;
  }
};
const isCheckerPath = (path: string) => {
  try {
    return (
      decodeURIComponent(path).replace(/\/+/g, "/").replace(/\/+$/, "").toLowerCase() ===
      CHECKER_PATH
    );
  } catch {
    return false;
  }
};
const isGaExcludedPath = (path: string) =>
  path.startsWith("/admin") ||
  path.startsWith("/auth") ||
  isDashboardPath(path) ||
  isCheckerPath(path) ||
  isSalaryPath(path) ||
  isCoverPath(path);

// Importing shared auth/UI eagerly initializes its SDK. Keep the ordinary shell
// behind a lazy boundary that is never rendered in a checker document.
const WebsiteShell = lazy(async () => {
  if (
    typeof document !== "undefined" &&
    document.documentElement.dataset.careerDashboard === "true"
  ) {
    const { DashboardWorkspace } = await import("@/components/dashboard/DashboardWorkspace");
    return { default: DashboardWorkspace };
  }
  const [{ AuthProvider }, { Header }, { Footer }, { Toaster }, { WhatsAppFloatingButton }] =
    await Promise.all([
      import("@/lib/auth"),
      import("@/components/Header"),
      import("@/components/Footer"),
      import("@/components/ui/sonner"),
      import("@/components/WhatsAppFloatingButton"),
    ]);
  return {
    default: function WebsiteShellContent() {
      return (
        <AuthProvider>
          <div className="flex min-h-screen flex-col bg-background pb-28 sm:pb-24">
            <Header />
            <main className="flex-1">
              <Outlet />
            </main>
            <Footer />
          </div>
          <Toaster richColors position="top-right" />
          <WhatsAppFloatingButton />
        </AuthProvider>
      );
    },
  };
});

function CheckerShell({
  salary = false,
  coverLetter = false,
}: { salary?: boolean; coverLetter?: boolean } = {}) {
  const { theme, toggle } = useCheckerTheme();
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {import.meta.env.MODE === "development" && (
        <div
          role="status"
          className="bg-amber-100 px-4 py-1 text-center text-xs font-semibold text-amber-950"
        >
          DEVELOPMENT · career-alerts-dev
        </div>
      )}
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-5 sm:px-6">
          <a href="/" className="font-bold tracking-tight">
            Career Alerts
          </a>
          <button
            type="button"
            className="rounded-md border border-border px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
            onClick={toggle}
          >
            Use {theme === "dark" ? "light" : "dark"} mode
          </button>
        </div>
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-border px-4 py-6 text-center text-sm text-muted-foreground">
        {coverLetter
          ? "Private cover letter builder"
          : salary
            ? "Private salary calculation"
            : "Private text analysis"}{" "}
        ·{" "}
        <a className="underline" href="/privacy">
          Privacy policy
        </a>{" "}
        ·{" "}
        <a className="underline" href="/">
          Back to Career Alerts
        </a>
      </footer>
    </div>
  );
}

// Checker theme is deliberately in memory: no browser storage in this document.
function useCheckerTheme() {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);
  return {
    theme,
    toggle: () => setTheme((value) => (value === "dark" ? "light" : "dark")),
  };
}

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  const router = useRouter();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  useEffect(() => {
    try {
      if (
        isCheckerPath(pathname) ||
        isSalaryPath(pathname) ||
        isCoverPath(pathname) ||
        isDashboardPath(pathname) ||
        document.documentElement.dataset.careerDashboard === "true" ||
        document.documentElement.dataset.resumeChecker === "true" ||
        document.documentElement.dataset.salaryCalculator === "true" ||
        document.documentElement.dataset.coverLetterBuilder === "true"
      )
        return;
      // Classify only; messages, stacks, causes and custom properties stay private.
      const diagnostic =
        error instanceof Error ? "Page rendering failed." : "An unexpected page error occurred.";
      console.error(diagnostic);
      reportLovableError(diagnostic, { boundary: "tanstack_root_error_component" });
    } catch {
      // Diagnostic hooks and unusual thrown values must not trigger another boundary failure.
    }
  }, [error, pathname]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "author", content: "Career Alerts" },
      { property: "og:site_name", content: "Career Alerts" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        property: "og:image",
        content: "https://careeralerts.co.in/og-image.jpg",
      },
      {
        name: "twitter:image",
        content: "https://careeralerts.co.in/og-image.jpg",
      },
      {
        name: "google-site-verification",
        content: "J6OmqDzP5GueBu6v2TSe0T_TxuNMkqvuTz2MrgyUn68",
      },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
    ],
    scripts: [
      {
        type: "application/ld+json",
        children: safeJsonLd(organizationSchema()),
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [dashboardDocument] = useState(() =>
    typeof document === "undefined"
      ? isDashboardPath(pathname)
      : document.documentElement.dataset.careerDashboard === "true",
  );
  const [checkerDocument] = useState(() =>
    typeof document === "undefined"
      ? isCheckerPath(pathname)
      : document.documentElement.dataset.resumeChecker === "true",
  );
  const [salaryDocument] = useState(() =>
    typeof document === "undefined"
      ? isSalaryPath(pathname)
      : document.documentElement.dataset.salaryCalculator === "true",
  );
  const [coverDocument] = useState(() =>
    typeof document === "undefined"
      ? isCoverPath(pathname)
      : document.documentElement.dataset.coverLetterBuilder === "true",
  );
  const showAdSense =
    import.meta.env.PROD &&
    !checkerDocument &&
    !salaryDocument &&
    !coverDocument &&
    !dashboardDocument &&
    !isGaExcludedPath(pathname);

  return (
    <html
      lang="en"
      data-resume-checker={checkerDocument ? "true" : undefined}
      data-salary-calculator={salaryDocument ? "true" : undefined}
      data-cover-letter-builder={coverDocument ? "true" : undefined}
      data-career-dashboard={dashboardDocument ? "true" : undefined}
    >
      <head>
        {dashboardDocument && (
          <meta
            httpEquiv="Content-Security-Policy"
            content="default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' ws://127.0.0.1:8080 https://vaaotbjrtndrtijfsfqs.supabase.co; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; worker-src 'none'"
          />
        )}
        {(checkerDocument || salaryDocument || coverDocument) && (
          <meta
            httpEquiv="Content-Security-Policy"
            content="default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; worker-src blob:"
          />
        )}
        {showAdSense && (
          <script
            async
            src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-4059609532130306"
            crossOrigin="anonymous"
          />
        )}
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [dashboardDocument] = useState(() =>
    typeof document === "undefined"
      ? isDashboardPath(pathname)
      : document.documentElement.dataset.careerDashboard === "true",
  );
  const dashboardPath = isDashboardPath(pathname);
  const [checkerDocument] = useState(() =>
    typeof document === "undefined"
      ? isCheckerPath(pathname)
      : document.documentElement.dataset.resumeChecker === "true",
  );
  const checkerPath = isCheckerPath(pathname);
  const [salaryDocument] = useState(() =>
    typeof document === "undefined"
      ? isSalaryPath(pathname)
      : document.documentElement.dataset.salaryCalculator === "true",
  );
  const salaryPath = isSalaryPath(pathname);
  const [coverDocument] = useState(() =>
    typeof document === "undefined"
      ? isCoverPath(pathname)
      : document.documentElement.dataset.coverLetterBuilder === "true",
  );
  const coverPath = isCoverPath(pathname);

  // A client-side route transition cannot unload previously executed scripts.
  // Render no private inputs until a full document navigation has completed.
  useEffect(() => {
    if (
      checkerPath !== checkerDocument ||
      salaryPath !== salaryDocument ||
      coverPath !== coverDocument ||
      dashboardPath !== dashboardDocument
    )
      window.location.replace(
        checkerPath ? CHECKER_PATH : salaryPath ? SALARY_PATH : coverPath ? COVER_PATH : pathname,
      );
  }, [
    checkerPath,
    checkerDocument,
    salaryPath,
    salaryDocument,
    coverPath,
    coverDocument,
    pathname,
    dashboardPath,
    dashboardDocument,
  ]);

  useEffect(() => {
    if (!import.meta.env.PROD) return;
    if (checkerDocument || salaryDocument || coverDocument || dashboardDocument) return;
    if (typeof window === "undefined") return;
    if (isGaExcludedPath(pathname)) return;

    const w = window as unknown as {
      dataLayer?: unknown[];
      gtag?: (...args: unknown[]) => void;
      __gaLoaded?: boolean;
    };

    if (!w.__gaLoaded) {
      w.__gaLoaded = true;
      w.dataLayer = w.dataLayer || [];
      // Standard gtag snippet — must push `arguments` (not a rest array)
      // so Google's tag library receives the expected arguments-shaped object.
      w.gtag = function gtag() {
        // eslint-disable-next-line prefer-rest-params
        (w.dataLayer as unknown[]).push(arguments);
      };
      w.gtag("js", new Date());
      w.gtag("config", GA_MEASUREMENT_ID, { send_page_view: false });

      const s = document.createElement("script");
      s.async = true;
      s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`;
      document.head.appendChild(s);
    }

    w.gtag?.("event", "page_view", {
      send_to: GA_MEASUREMENT_ID,
      page_path: pathname + window.location.search,
      page_location: window.location.href,
      page_title: document.title,
    });
  }, [pathname, checkerDocument, salaryDocument, coverDocument, dashboardDocument]);

  if (
    checkerPath !== checkerDocument ||
    salaryPath !== salaryDocument ||
    coverPath !== coverDocument ||
    dashboardPath !== dashboardDocument
  )
    return (
      <p role="status" className="p-8">
        Opening a separate document…
      </p>
    );
  if (checkerDocument) return <CheckerShell />;
  if (salaryDocument) return <CheckerShell salary />;
  if (coverDocument) return <CheckerShell coverLetter />;
  if (dashboardDocument) return <DashboardDocument />;

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <Suspense
          fallback={
            <p role="status" className="p-8">
              Loading Career Alerts…
            </p>
          }
        >
          <WebsiteShell />
        </Suspense>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

// Match the static server shell during hydration; private queries never run in SSR.
function DashboardDocument() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted)
    return (
      <p role="status" className="p-8">
        Opening private dashboard…
      </p>
    );
  return (
    <Suspense
      fallback={
        <p role="status" className="p-8">
          Loading private workspace…
        </p>
      }
    >
      <WebsiteShell />
    </Suspense>
  );
}
