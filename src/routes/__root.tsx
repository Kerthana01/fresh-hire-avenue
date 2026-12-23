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
import { SERVICE_CHECKOUT_CSP } from "@/lib/services/checkout-document";
import { renderToolHeader, renderToolFooter } from "@/components/ToolNavigation";

import {
  documentClass,
  needsFreshDocument,
  installDocumentBoundary,
} from "../lib/advertising/documents";
const CHECKER_PATH = "/tools/ats-resume-checker";
const SALARY_PATH = "/tools/in-hand-salary-calculator";
const COVER_PATH = "/tools/cover-letter-generator";
const isCheckoutPath = (path: string) => documentClass(path) === "service-checkout";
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
  const [
    { AuthProvider },
    { Header },
    { Footer },
    { Toaster },
    { WhatsAppFloatingButton },
    { AdvertisingBoundary },
  ] = await Promise.all([
    import("@/lib/auth"),
    import("@/components/Header"),
    import("@/components/Footer"),
    import("@/components/ui/sonner"),
    import("@/components/WhatsAppFloatingButton"),
    import("@/components/advertising/AdvertisingBoundary"),
  ]);
  return {
    default: function WebsiteShellContent() {
      const adminDocument = useRouterState({
        select: (state) =>
          state.location.pathname === "/admin" || state.location.pathname.startsWith("/admin/"),
      });
      return (
        <AuthProvider>
          <AdvertisingBoundary />
          <div className="flex min-h-screen flex-col bg-background pb-28 sm:pb-24">
            <Header />
            <main className="flex-1">
              <Outlet />
            </main>
            <Footer />
          </div>
          <Toaster richColors position="top-right" />
          {!adminDocument && <WhatsAppFloatingButton />}
        </AuthProvider>
      );
    },
  };
});

function CheckerShell({
  salary = false,
  coverLetter = false,
  checkout = false,
}: { salary?: boolean; coverLetter?: boolean; checkout?: boolean } = {}) {
  const { theme, toggle } = useCheckerTheme();
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {renderToolHeader({ mode: import.meta.env, theme, toggle })}
      <main className="flex-1">
        <Outlet />
      </main>
      {renderToolFooter({
        mode: import.meta.env,
        disclosure: checkout
          ? "Local checkout preview · Private service requests · Payments unavailable"
          : coverLetter
            ? "Private cover letter builder"
            : salary
              ? "Private salary calculation"
              : "Private text analysis",
      })}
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
        isCheckoutPath(pathname) ||
        document.documentElement.dataset.serviceCheckout === "true" ||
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
      { rel: "icon", type: "image/png", sizes: "32x32", href: "/favicon-32.png" },
      { rel: "icon", type: "image/svg+xml", sizes: "any", href: "/favicon.svg" },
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
  const [advertisingDocument] = useState(() =>
    typeof document === "undefined"
      ? documentClass(pathname)
      : (document.documentElement.dataset.advertisingDocument ?? documentClass(pathname)),
  );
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
  const [checkoutDocument] = useState(() =>
    typeof document === "undefined"
      ? isCheckoutPath(pathname)
      : document.documentElement.dataset.serviceCheckout === "true",
  );

  return (
    <html
      lang="en"
      data-advertising-document={advertisingDocument}
      data-resume-checker={checkerDocument ? "true" : undefined}
      data-salary-calculator={salaryDocument ? "true" : undefined}
      data-cover-letter-builder={coverDocument ? "true" : undefined}
      data-career-dashboard={dashboardDocument ? "true" : undefined}
      data-service-checkout={checkoutDocument ? "true" : undefined}
    >
      <head>
        {checkoutDocument && (
          <meta httpEquiv="Content-Security-Policy" content={SERVICE_CHECKOUT_CSP} />
        )}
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
  const [checkoutDocument] = useState(() =>
    typeof document === "undefined"
      ? isCheckoutPath(pathname)
      : document.documentElement.dataset.serviceCheckout === "true",
  );
  const checkoutPath = isCheckoutPath(pathname);

  const [initialAdvertisingClass] = useState(() =>
    typeof document === "undefined"
      ? documentClass(pathname)
      : (document.documentElement.dataset.advertisingDocument ?? documentClass(pathname)),
  );
  const advertisingBoundaryChanged = needsFreshDocument(initialAdvertisingClass, pathname);
  useEffect(() => {
    if (typeof document === "undefined" || typeof window.addEventListener !== "function") return;
    return installDocumentBoundary(window, document, initialAdvertisingClass);
  }, [initialAdvertisingClass]);

  // A client-side route transition cannot unload previously executed scripts.
  // Render no private inputs until a full document navigation has completed.
  useEffect(() => {
    if (
      checkerPath !== checkerDocument ||
      salaryPath !== salaryDocument ||
      coverPath !== coverDocument ||
      dashboardPath !== dashboardDocument ||
      checkoutPath !== checkoutDocument ||
      advertisingBoundaryChanged
    )
      window.location.replace(
        checkerPath
          ? CHECKER_PATH
          : salaryPath
            ? SALARY_PATH
            : coverPath
              ? COVER_PATH
              : pathname + (window.location.search ?? "") + (window.location.hash ?? ""),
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
    checkoutPath,
    checkoutDocument,
    advertisingBoundaryChanged,
  ]);

  if (
    checkerPath !== checkerDocument ||
    salaryPath !== salaryDocument ||
    coverPath !== coverDocument ||
    dashboardPath !== dashboardDocument ||
    checkoutPath !== checkoutDocument ||
    advertisingBoundaryChanged
  )
    return (
      <p role="status" className="p-8">
        Opening a separate document…
      </p>
    );
  if (checkerDocument) return <CheckerShell />;
  if (salaryDocument) return <CheckerShell salary />;
  if (coverDocument) return <CheckerShell coverLetter />;
  if (checkoutDocument) return <CheckerShell checkout />;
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
