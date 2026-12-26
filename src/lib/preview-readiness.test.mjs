// Offline synthetic server responses and shallow component trees only.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as icons from "lucide-react";
import { loadBlog, production } from "./blog/test-support.mjs";

async function app(stage, { status = 200, fail = false, upstream } = {}) {
  const module = await loadBlog("server.ts", {
    env: production,
    globals: { process: { env: { VERCEL_ENV: stage } }, console: { error() {} } },
    definitions: {
      "./lib/error-capture": { consumeLastCapturedError() {} },
      "./lib/error-page": { renderErrorPage: () => "Unavailable" },
    },
    dynamic: (name) => {
      assert.equal(name, "@tanstack/react-start/server-entry");
      return {
        default: {
          fetch: () => {
            if (fail) throw Error("SYNTHETIC_FAILURE");
            return new Response(status === 303 ? null : "Public content", {
              status,
              headers: {
                ...(upstream ? { "X-Robots-Tag": upstream } : {}),
                ...(status === 303 ? { Location: "/jobs" } : {}),
              },
            });
          },
        },
      };
    },
  });
  return module.default;
}

test("Vercel Preview noindexes public HTML, sitemap, redirects and handled errors in production builds", async () => {
  for (const options of [{}, { status: 303 }, { fail: true }]) {
    for (const path of ["/", "/sitemap.xml", "/interview-preparation/hr"]) {
      const response = await (
        await app("preview", options)
      ).fetch(new Request("https://preview.example.invalid" + path));
      assert.match(response.headers.get("X-Robots-Tag"), /noindex, nofollow/);
      assert.equal(response.status, options.fail ? 500 : (options.status ?? 200));
      if (options.status === 303) assert.equal(response.headers.get("Location"), "/jobs");
      assert.match(response.headers.get("Content-Security-Policy"), /frame-src 'none'/);
    }
  }
});

test("Preview noindex covers isolated tools and rejected features without changing their CSP or cache policies", async () => {
  for (const path of [
    "/tools/ats-resume-checker",
    "/tools/cover-letter-generator",
    "/tools/in-hand-salary-calculator",
    "/dashboard",
    "/blog",
    "/career-services",
    "/api/service-orders",
    "/admin",
  ]) {
    const preview = await (
      await app("preview")
    ).fetch(new Request("https://preview.example.invalid" + path));
    const original = await (
      await app("production")
    ).fetch(new Request("https://careeralerts.co.in" + path));
    assert.match(preview.headers.get("X-Robots-Tag"), /noindex/);
    for (const header of ["Content-Security-Policy", "Cache-Control", "Referrer-Policy"])
      assert.equal(preview.headers.get(header), original.headers.get(header));
    assert.equal(preview.status, original.status);
    assert.equal(await preview.text(), await original.text());
  }
});

test("Preview protection is server-controlled and leaves production SEO and upstream directives intact", async () => {
  for (const stage of ["production", undefined]) {
    for (const upstream of [undefined, "noindex, follow, noarchive"]) {
      const response = await (
        await app(stage, { upstream })
      ).fetch(
        new Request("https://preview.example.invalid/?VERCEL_ENV=preview", {
          headers: { "X-Vercel-Env": "preview" },
        }),
      );
      assert.equal(response.headers.get("X-Robots-Tag"), upstream ?? null);
    }
  }
  const response = await (
    await app("preview", { upstream: "noarchive, noimageindex" })
  ).fetch(
    new Request("https://careeralerts.co.in/?VERCEL_ENV=production", {
      headers: { "X-Vercel-Env": "production" },
    }),
  );
  for (const directive of ["noarchive", "noimageindex", "noindex", "nofollow"])
    assert.ok(response.headers.get("X-Robots-Tag").includes(directive));
});

test("mobile drawer uses the shared dialog title with its existing accessible name and branding", async () => {
  const jsx = (type, props) => ({ type, props: props ?? {} });
  const module = await loadBlog("components/Header.tsx", {
    env: { ...production, SSR: true },
    definitions: {
      react: { useEffect() {}, useState: () => [true, () => {}] },
      "react/jsx-runtime": { jsx, jsxs: jsx, Fragment: "fragment" },
      "lucide-react": icons,
      "@tanstack/react-router": {
        Link: "link",
        useNavigate: () => () => {},
        useRouterState: ({ select }) => select({ location: { pathname: "/" } }),
      },
      "@/lib/theme": { useTheme: () => ({ theme: "light", toggle() {} }) },
      "@/lib/auth": { useAuth: () => ({ user: null, isAdmin: false }) },
      "@/integrations/supabase/client": { supabase: {} },
      "@/components/ui/button": { Button: "button" },
      "@/components/ui/sheet": {
        Sheet: "sheet",
        SheetContent: "sheet-content",
        SheetTitle: "sheet-title",
        SheetTrigger: "sheet-trigger",
      },
    },
  });
  const walk = (n) =>
    !n || typeof n !== "object"
      ? []
      : Array.isArray(n)
        ? n.flatMap(walk)
        : [n, ...walk(n.props?.children)];
  const nodes = walk(module.Header());
  const drawer = nodes.find((n) => n.type === "sheet-content");
  const title = walk(drawer).find((n) => n.type === "sheet-title");
  // Radix generates the linked IDs. Manually overriding them triggers its title warning.
  assert.equal(title.props.id, undefined);
  assert.equal(drawer.props["aria-labelledby"], undefined);
  assert.equal(title.props.className, "mt-6 text-lg font-semibold");
  assert.ok(walk(title).some((n) => n.type === "span" && n.props.children === "Career Alerts"));
  assert.equal(walk(title).filter((n) => n.type === "img").length, 2);
  assert.equal(walk(drawer).filter((n) => n.type === "h2").length, 0);
});
