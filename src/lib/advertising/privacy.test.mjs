import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import { advertisingDocuments as docs, loadAdvertising } from "./test-support.mjs";
const source = (path) => readFileSync(new URL("../../" + path, import.meta.url), "utf8");

test("document classes isolate auth/admin, private tools, services, legal and practice", () => {
  assert.equal(docs.needsFreshDocument("public-content", "/jobs/example"), false);
  for (const path of [
    "/auth",
    "/admin",
    "/dashboard",
    "/tools/ats-resume-checker",
    "/tools/in-hand-salary-calculator",
    "/tools/cover-letter-generator",
    "/interview-preparation/aptitude",
    "/career-services/enquire",
    "/privacy",
    "/unknown",
  ])
    assert.equal(docs.needsFreshDocument("public-content", path), true, path);
  for (const path of ["/AUTH/", "/%61uth", "/admin//jobs", "/DASHBOARD/saved-jobs"])
    assert.notEqual(docs.documentClass(path), "public-content");
  for (const path of [
    "//auth",
    "/jobs/%",
    "/jobs/../auth",
    "/jobs/a%3Fb",
    "/jobs/a%5Cb",
    "/jobs/a%00",
  ])
    assert.notEqual(docs.documentClass(path), "public-content");
});
function navigationFixture(initial = "public-content") {
  const windowListeners = new Map(),
    documentListeners = new Map(),
    replacements = [],
    assignments = [];
  class Element {
    closest() {
      return this;
    }
  }
  class HTMLAnchorElement extends Element {
    constructor(href) {
      super();
      this.href = href;
      this.target = "";
    }
    hasAttribute() {
      return false;
    }
  }
  const win = {
    location: {
      origin: "http://127.0.0.1:8080",
      href: "http://127.0.0.1:8080/jobs",
      pathname: "/jobs",
      search: "",
      hash: "",
      replace: (value) => replacements.push(value),
      assign: (value) => assignments.push(value),
    },
    addEventListener: (name, fn) => windowListeners.set(name, fn),
    removeEventListener: (name) => windowListeners.delete(name),
  };
  const doc = {
    addEventListener: (name, fn) => documentListeners.set(name, fn),
    removeEventListener: (name) => documentListeners.delete(name),
  };
  return {
    win,
    doc,
    replacements,
    assignments,
    windowListeners,
    documentListeners,
    Element,
    HTMLAnchorElement,
    initial,
  };
}
test("capture-phase navigation opens a new document before router handlers expose protected content", async () => {
  const f = navigationFixture();
  const m = await loadAdvertising("lib/advertising/documents.ts", {
    globals: { Element: f.Element, HTMLAnchorElement: f.HTMLAnchorElement },
  });
  const dispose = m.installDocumentBoundary(f.win, f.doc, f.initial);
  for (const path of [
    "/auth",
    "/admin/jobs",
    "/privacy",
    "/tools/ats-resume-checker",
    "/career-services",
  ]) {
    let prevented = 0,
      stopped = 0;
    f.documentListeners.get("click")({
      button: 0,
      target: new f.HTMLAnchorElement(f.win.location.origin + path),
      preventDefault() {
        prevented++;
      },
      stopPropagation() {
        stopped++;
      },
    });
    assert.equal(prevented, 1);
    assert.equal(stopped, 1);
    assert.equal(f.assignments.at(-1), path);
  }
  const count = f.assignments.length;
  for (const [url, patch] of [
    ["/jobs/another", {}],
    ["https://external.example.invalid/", {}],
    ["/auth", { ctrlKey: true }],
    ["/auth", { defaultPrevented: true }],
  ]) {
    f.documentListeners.get("click")({
      button: 0,
      target: new f.HTMLAnchorElement(url.startsWith("http") ? url : f.win.location.origin + url),
      ...patch,
      preventDefault() {
        assert.fail();
      },
      stopPropagation() {
        assert.fail();
      },
    });
  }
  assert.equal(f.assignments.length, count);
  dispose();
  assert.equal(f.windowListeners.size + f.documentListeners.size, 0);
});
test("back/forward mismatches and all bfcache restores require fresh documents", () => {
  const f = navigationFixture();
  docs.installDocumentBoundary(f.win, f.doc, f.initial);
  f.windowListeners.get("pageshow")({ type: "pageshow", persisted: false });
  assert.equal(f.replacements.length, 0);
  f.windowListeners.get("pageshow")({ type: "pageshow", persisted: true });
  assert.deepEqual(f.replacements, ["/jobs"]);
  f.win.location.pathname = "/auth";
  f.windowListeners.get("popstate")({ type: "popstate" });
  assert.equal(f.replacements.at(-1), "/auth");
});
test("public responses block third-party scripts/frames and preserve upstream CSP and indexing directives", () => {
  const response = docs.protectAdvertisingResponse(
    new Response("safe", {
      headers: {
        "Content-Security-Policy": "connect-src 'none'",
        "X-Robots-Tag": "noindex",
        "Cache-Control": "no-store",
      },
    }),
  );
  assert.match(response.headers.get("Content-Security-Policy"), /connect-src 'none'/);
  assert.match(
    response.headers.get("Content-Security-Policy"),
    /script-src 'self' 'unsafe-inline'/,
  );
  assert.match(response.headers.get("Content-Security-Policy"), /frame-src 'none'/);
  assert.equal(response.headers.get("X-Robots-Tag"), "noindex");
  assert.equal(response.headers.get("Cache-Control"), "no-store");
});
test("protected tool CSPs retain connect-none and workers; dashboard retains its separate guarded origin", () => {
  const server = source("server.ts"),
    root = source("routes/__root.tsx");
  for (const code of [server, root]) {
    assert.match(
      code,
      /connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; worker-src blob:/,
    );
    assert.match(
      code,
      /connect-src 'self' ws:\/\/127\.0\.0\.1:8080 https:\/\/vaaotbjrtndrtijfsfqs\.supabase\.co/,
    );
  }
  assert.match(root, /advertisingBoundaryChanged[\s\S]*Opening a separate document/);
  assert.match(root, /data-advertising-document=\{advertisingDocument\}/);
});
test("unconditional analytics, ad script URLs, raw query forwarding and external queues are removed", () => {
  const root = source("routes/__root.tsx");
  assert.doesNotMatch(
    root,
    /googlesyndication|googletagmanager|gtag|dataLayer|GA_MEASUREMENT_ID|page_location|window\.location\.href/,
  );
  assert.match(root, /AdvertisingBoundary/);
  for (const file of readdirSync(new URL("./", import.meta.url)).filter((name) =>
    name.endsWith(".ts"),
  ))
    assert.doesNotMatch(
      source("lib/advertising/" + file),
      /fetch\(|sendBeacon|XMLHttpRequest|localStorage|sessionStorage|indexedDB|console\.|createElement\(["']script|adsbygoogle\.push/,
    );
});
test("optional external error hook cannot be called or even read while disabled", async () => {
  let accesses = 0;
  const win = Object.defineProperty({}, "__lovableEvents", {
    get() {
      accesses++;
      throw Error("Must not inspect host hook");
    },
  });
  const m = await loadAdvertising("lib/lovable-error-reporting.ts", { globals: { window: win } });
  m.reportLovableError("synthetic", {});
  assert.equal(accesses, 0);
});
test("placeholder is neutral, non-interactive, responsive and clearly local", async () => {
  const m = await loadAdvertising("components/advertising/AdPlaceholder.tsx", {
    definitions: { "react/jsx-runtime": jsxRuntime },
  });
  const html = renderToStaticMarkup(React.createElement(m.AdPlaceholder));
  assert.match(html, /Local preview/);
  assert.match(html, /Live advertising is disabled/);
  assert.doesNotMatch(html, /<(?:script|iframe|ins|button|a)\b/);
  assert.match(html, /min-w-0/);
  const css = source("styles.css");
  assert.match(css, /\.advertisement-preview\s*\{\s*min-height: 104px/);
  assert.match(css, /@media \(min-width: 640px\)[\s\S]*min-height: 128px/);
});

test("actual preview component renders nothing in SSR before browser/session restoration", async () => {
  let mounted;
  const m = await loadAdvertising("components/advertising/AdSlot.tsx", {
    env: { DEV: true, MODE: "development", PROD: false },
    definitions: {
      "react/jsx-runtime": jsxRuntime,
      react: {
        useEffect() {},
        useState: (value) => [
          value,
          (next) => {
            mounted = next;
          },
        ],
      },
      "@tanstack/react-router": {
        useRouterState: ({ select }) => select({ location: { pathname: "/", searchStr: "" } }),
      },
      "@/lib/auth": { useAuth: () => ({ loading: true, user: null }) },
      "./AdPlaceholder": { AdPlaceholder: "preview" },
    },
  });
  assert.equal(
    m.AdSlot({ placement: "home-content", content: { status: "ready", substantive: true } }),
    null,
  );
  assert.equal(mounted, undefined);
});

test("removed script tags cannot conceal a previously executed legacy advertising environment", async () => {
  const m = await loadAdvertising("lib/advertising/adsense.client.ts");
  for (const marker of ["gtag", "__gaLoaded", "adsbygoogle"]) {
    let replaced = false;
    assert.equal(
      m.discardLegacyAdvertisingEnvironment(
        {
          [marker]: true,
          location: {
            pathname: "/",
            search: "",
            hash: "",
            replace: () => {
              replaced = true;
            },
          },
        },
        { querySelector: () => null },
      ),
      true,
    );
    assert.equal(replaced, true);
  }
});

test("auth/admin entry anchors are native in both menus and programmatic redirects preserve return parameters", () => {
  const header = source("components/Header.tsx");
  assert.equal((header.match(/<a\s+href="\/auth"/g) ?? []).length, 2);
  assert.equal((header.match(/<a\s+href="\/admin"/g) ?? []).length, 2);
  assert.doesNotMatch(header, /<Link\s+to="\/(?:auth|admin)"/);
  assert.match(
    source("routes/__root.tsx"),
    /pathname \+ \(window\.location\.search \?\? ""\) \+ \(window\.location\.hash \?\? ""\)/,
  );
});
test("planned slots are capped and separated from application controls", () => {
  assert.equal((source("routes/index.tsx").match(/<AdSlot\b/g) ?? []).length, 3);
  for (const file of ["jobs.index", "company.$slug"])
    assert.match(source("routes/" + file + ".tsx"), /AdvertisingJobGrid/);
  const detail = source("routes/jobs.$slug.tsx");
  assert.match(detail, /articleAdBreaks/);
  assert.match(detail, /afterSection=/);
  assert.doesNotMatch(detail, /before-first-apply|after-overview|before-related/);
  assert.match(detail, /data-google-vignette="false"/);
  const slot = source("components/advertising/AdSlot.tsx");
  assert.match(slot, /if\s*\(\s*!mounted/);
  assert.match(slot, /loading \? "unknown" : user \? "authenticated" : "anonymous"/);
  assert.doesNotMatch(slot, /fetch\(|createElement|\.push\(|localStorage|console\./);
});
test("consent withdrawal and genuine auth session changes discard contaminated documents", async () => {
  const callbacks = new Map();
  let discarded = 0,
    dependencies;
  const m = await loadAdvertising("components/advertising/AdvertisingBoundary.tsx", {
    definitions: {
      react: {
        useEffect: (fn, deps) => {
          dependencies = deps;
          const clean = fn();
          callbacks.set("cleanup", clean);
        },
      },
      "@/lib/auth": { useAuth: () => ({ user: { id: "synthetic-owner" }, loading: false }) },
      "@/lib/advertising/documents": {
        discardLegacyAdvertisingEnvironment: () => discarded++,
      },
    },
    globals: {
      document: {},
      window: {
        addEventListener: (key, fn) => callbacks.set(key, fn),
        removeEventListener: (key) => callbacks.delete(key),
      },
    },
  });
  assert.equal(m.AdvertisingBoundary(), null);
  assert.equal(discarded, 1);
  assert.equal(dependencies[0].id, "synthetic-owner");
  assert.equal(dependencies[1], false);
  callbacks.get("career-alerts:advertising-consent-changed")();
  assert.equal(discarded, 2);
  callbacks.get("cleanup")();
  assert.equal(callbacks.has("career-alerts:advertising-consent-changed"), false);
});
test("policy disclosures describe disabled behavior rather than claiming active Google consent", () => {
  assert.match(source("routes/privacy.tsx"), /No advertising consent platform is integrated/);
  assert.match(
    source("routes/privacy.tsx"),
    /Live advertising, website analytics and optional third-party error reporting are disabled/,
  );
  assert.match(source("routes/terms.tsx"), /Live advertising and analytics remain disabled/);
  assert.doesNotMatch(
    source("routes/privacy.tsx"),
    /We never sell or share your data with third parties/,
  );
});
