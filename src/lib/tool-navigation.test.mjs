// Offline tests render the real private navigation/root; no network, sessions or database.
import assert from "node:assert/strict";
import { test, after } from "node:test";
import { readFileSync } from "node:fs";
import * as React from "react";
import * as jsx from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { loadBlog, development, production } from "./blog/test-support.mjs";

const definitions = { react: React, "react/jsx-runtime": jsx };
const module = await loadBlog("components/ToolNavigation.tsx", { definitions });
const originalFetch = globalThis.fetch;
let requests = 0;
globalThis.fetch = () => {
  requests++;
  throw Error("Offline navigation test: network forbidden");
};
after(() => {
  globalThis.fetch = originalFetch;
  assert.equal(requests, 0);
});
const header = (mode, theme = "light") =>
  renderToStaticMarkup(module.renderToolHeader({ mode, theme, toggle() {} }));
const footer = (mode) =>
  renderToStaticMarkup(module.renderToolFooter({ mode, disclosure: "Private browser processing" }));
const hrefs = (html) => [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);

for (const mode of [development, production]) {
  test(`private header and footer expose enabled public navigation and no service/auth links: ${mode.MODE}`, () => {
    for (const html of [header(mode), footer(mode)]) {
      for (const href of [
        "/",
        "/jobs",
        "/#companies",
        "/#career-tools",
        "/interview-preparation",
        "/tools/ats-resume-checker",
        "/tools/cover-letter-generator",
      ])
        assert.ok(hrefs(html).includes(href), href);
      assert.equal(hrefs(html).includes("/blog"), mode.DEV);
      assert.equal(hrefs(html).includes("/tools/in-hand-salary-calculator"), mode.DEV);
      assert.doesNotMatch(
        html,
        /career-services|resume-builder|\/auth|\/admin|\/dashboard|<script|<iframe|<form|<input|https?:\/\//,
      );
      assert.ok(
        hrefs(html).every(
          (href) => href.startsWith("/") && !href.startsWith("//") && !href.includes("?"),
        ),
      );
    }
  });
}

test("ambiguous/non-release modes do not expose gated Blog or Salary links", () => {
  for (const mode of [
    {},
    { DEV: true, PROD: true, MODE: "development" },
    { DEV: true, PROD: false, MODE: "production" },
  ]) {
    for (const html of [header(mode), footer(mode)]) {
      assert.equal(hrefs(html).includes("/blog"), false);
      assert.equal(hrefs(html).includes("/tools/in-hand-salary-calculator"), false);
    }
  }
});

test("compact logos retain local light/dark assets, dimensions and labelled homepage links", () => {
  const html = header(development) + footer(development);
  assert.equal((html.match(/aria-label="Career Alerts home"/g) ?? []).length, 3);
  for (const theme of ["light", "dark"])
    assert.equal(
      (html.match(new RegExp(`src="/brand/career-alerts-${theme}.png"`, "g")) ?? []).length,
      3,
    );
  assert.match(html, /w-\[130px\] sm:w-\[160px\]/);
  assert.match(html, /h-16[^\"]*sm:h-\[72px\]/);
  assert.match(html, /height="129"/);
  assert.match(html, /dark:hidden/);
  assert.match(html, /dark:block/);
  assert.match(header(development, "dark"), /title="Use light mode"/);
  assert.match(header(development, "light"), /title="Use dark mode"/);
});

test("all entry/exit links are native anchors without router preloading or private query forwarding", () => {
  const source = readFileSync(new URL("../components/ToolNavigation.tsx", import.meta.url), "utf8");
  const ast = ts.createSourceFile(
    "ToolNavigation.tsx",
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  let links = 0;
  function inspect(node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      for (const attr of node.attributes.properties) {
        assert.equal(ts.isJsxSpreadAttribute(attr), false);
        if (!ts.isJsxAttribute(attr)) continue;
        assert.doesNotMatch(attr.name.getText(ast), /preload|prefetch|onMouseEnter|onFocus/);
        if (attr.name.getText(ast) === "href") {
          links++;
          assert.equal(node.tagName.getText(ast), "a");
        }
      }
    }
    ts.forEachChild(node, inspect);
  }
  inspect(ast);
  assert.ok(links > 10);
  assert.doesNotMatch(
    source,
    /preventDefault|navigate\(|searchParams|location\.search|location\.hash/,
  );
});

test("mobile disclosure Escape closes and restores keyboard focus without touching private state", async () => {
  const shallow = (type, props) => ({ type, props: props ?? {} });
  const m = await loadBlog("components/ToolNavigation.tsx", {
    definitions: { "react/jsx-runtime": { jsx: shallow, jsxs: shallow, Fragment: "fragment" } },
  });
  const tree = m.renderToolHeader({ mode: development, theme: "light", toggle() {} });
  function nodes(n) {
    return !n || typeof n !== "object"
      ? []
      : Array.isArray(n)
        ? n.flatMap(nodes)
        : [n, ...nodes(n.props?.children)];
  }
  const menus = nodes(tree).filter((n) => n.type === "details");
  assert.equal(menus.length, 2);
  for (const menu of menus) {
    let focused = 0,
      stopped = 0;
    const target = {
      open: true,
      querySelector: (selector) => {
        assert.equal(selector, "summary");
        return {
          focus() {
            focused++;
          },
        };
      },
    };
    menu.props.onKeyDown({
      key: "Tab",
      currentTarget: target,
      stopPropagation() {
        stopped++;
      },
    });
    assert.equal(target.open, true);
    menu.props.onKeyDown({
      key: "Escape",
      currentTarget: target,
      stopPropagation() {
        stopped++;
      },
    });
    assert.equal(target.open, false);
    assert.equal(focused, 1);
    assert.equal(stopped, 1);
  }
});

test("private navigation runtime dependencies are restricted to pure editorial gate helpers", () => {
  for (const [file, allowed] of [
    ["../components/ToolNavigation.tsx", ["@/lib/blog/release"]],
    ["./blog/release.ts", ["./model"]],
    ["./blog/model.ts", []],
  ]) {
    const source = readFileSync(new URL(file, import.meta.url), "utf8");
    const ast = ts.createSourceFile(
      file,
      source,
      ts.ScriptTarget.Latest,
      true,
      file.endsWith("tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    );
    for (const node of ast.statements)
      if (ts.isImportDeclaration(node) && !node.importClause?.isTypeOnly)
        assert.ok(allowed.includes(node.moduleSpecifier.text), node.moduleSpecifier.text);
    assert.doesNotMatch(
      source,
      /\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|indexedDB|console\.|createServerFn|dangerouslySetInnerHTML|supabase|analytics|gtag\(|import\(/i,
    );
  }
});

for (const path of [
  "/tools/ats-resume-checker",
  "/tools/cover-letter-generator",
  "/tools/in-hand-salary-calculator",
]) {
  test(`real protected root SSR includes navigation without loading authenticated website shell: ${path}`, async () => {
    let shellLoads = 0;
    const m = await loadBlog("routes/__root.tsx", {
      env: development,
      definitions: {
        ...definitions,
        react: {
          ...React,
          lazy: (loader) =>
            React.lazy(() => {
              shellLoads++;
              return loader();
            }),
        },
        "../styles.css?url": { default: "/assets/local.css" },
        "../lib/lovable-error-reporting": {
          reportLovableError() {
            throw Error("Forbidden reporting");
          },
        },
        "@/lib/theme": {
          ThemeProvider() {
            throw Error("Forbidden persistent theme");
          },
        },
        "@tanstack/react-query": {
          QueryClient: class {},
          QueryClientProvider() {
            throw Error("Forbidden query provider");
          },
        },
        "@tanstack/react-router": {
          createRootRouteWithContext: () => (options) => ({
            ...options,
            useRouteContext: () => ({ queryClient: {} }),
          }),
          useRouterState: ({ select }) => select({ location: { pathname: path } }),
          useRouter: () => ({}),
          Link: "a",
          Outlet: () => React.createElement("p", null, "Tool content"),
          HeadContent: () => null,
          Scripts: () => null,
        },
      },
      dynamic() {
        throw Error("No shared modules may execute");
      },
    });
    const html = renderToStaticMarkup(
      React.createElement(m.Route.shellComponent, null, React.createElement(m.Route.component)),
    );
    assert.match(html, /aria-label="Main navigation"/);
    assert.match(html, /aria-label="Mobile navigation"/);
    assert.match(html, /connect-src &#x27;none&#x27;/);
    assert.match(html, /Tool content/);
    assert.match(html, /Back to Career Alerts/);
    assert.match(html, /\/brand\/career-alerts-dark.png/);
    assert.doesNotMatch(html, /<script|gtag|adsbygoogle|\/auth|career-services/);
    assert.equal(shellLoads, 0);
  });
}
