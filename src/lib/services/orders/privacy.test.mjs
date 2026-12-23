import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import * as React from "react";
import * as jsx from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import { loadBlog, development, production } from "../../blog/test-support.mjs";
const source = (file) => readFileSync(new URL("../../../" + file, import.meta.url), "utf8");
test("checkout and orders use isolated class while auth/admin/public transitions require documents", async () => {
  const docs = await loadBlog("lib/advertising/documents.ts");
  for (const path of ["/career-services/checkout", "/career-services/orders"]) {
    assert.equal(docs.documentClass(path), "service-checkout");
    for (const other of ["/", "/auth", "/admin", "/tools/ats-resume-checker", "/dashboard"])
      assert.equal(docs.needsFreshDocument("service-checkout", other), true);
  }
});
test("checkout/order CSP permits only approved API/Auth destinations and keeps all embedding disabled", async () => {
  const doc = await loadBlog("lib/services/checkout-document.ts");
  const h = doc.checkoutPreviewHeaders();
  assert.match(
    h["Content-Security-Policy"],
    /connect-src 'self' https:\/\/vaaotbjrtndrtijfsfqs.supabase.co;/,
  );
  for (const directive of [
    "frame-src 'none'",
    "form-action 'none'",
    "worker-src 'none'",
    "frame-ancestors 'none'",
  ])
    assert.ok(h["Content-Security-Policy"].includes(directive));
  assert.equal(h["Cache-Control"], "private, no-store");
  assert.equal(h["X-Robots-Tag"], "noindex, nofollow");
  assert.doesNotMatch(h["Content-Security-Policy"], /google|report-uri|report-to|https:\s|\*/);
});
test("My Orders SSR is a signed-out shell without private loader data, SDK or catalogue requests", async () => {
  let network = 0;
  const module = await loadBlog("components/services/ServiceOrders.tsx", {
    definitions: { react: React, "react/jsx-runtime": jsx },
    globals: {
      fetch: () => {
        network++;
        throw Error("Network forbidden");
      },
    },
    dynamic: () => {
      throw Error("No SSR private modules");
    },
  });
  const html = renderToStaticMarkup(React.createElement(module.ServiceOrders));
  assert.match(html, /My Orders/);
  assert.match(html, /Sign in to My Orders/);
  assert.doesNotMatch(
    html,
    /CA-[a-z0-9]{32}|@example.invalid|contact_email|requirements|provider_payment/,
  );
  assert.equal(network, 0);
  assert.doesNotMatch(
    source("routes/career-services_.orders.tsx"),
    /loader:|localStorage|sessionStorage|createServerFn/,
  );
});
test("production service request route remains unavailable and noindex", async () => {
  let route;
  await loadBlog("routes/career-services_.orders.tsx", {
    env: production,
    definitions: {
      "react/jsx-runtime": jsx,
      "@tanstack/react-router": {
        createFileRoute: () => (options) => {
          route = options;
          return options;
        },
        notFound: () => Error("404"),
      },
      "@/components/services/ServiceOrders": { ServiceOrders: () => null },
    },
  });
  assert.throws(() => route.beforeLoad(), /404/);
  assert.ok(route.head().meta.some((m) => m.name === "robots" && m.content.includes("noindex")));
});
test("new order modules do not persist or log private input and have no gateway integration", () => {
  for (const name of readdirSync(new URL("./", import.meta.url)).filter((n) => n.endsWith(".ts"))) {
    const code = readFileSync(new URL(name, import.meta.url), "utf8");
    assert.doesNotMatch(
      code,
      /console\.|localStorage|sessionStorage|indexedDB|sendBeacon|sentry|adsbygoogle|razorpay\.com|cashfree\.com/,
    );
  }
  const session = source("lib/services/orders/session.ts");
  assert.match(session, /credentials: "omit"/);
  assert.match(session, /cache: "no-store"/);
  assert.match(session, /this\.pending\.forEach/);
  assert.match(session, /generation !== this\.generation/);
});
test("server service creation is off by default and does not infer consent from an administrator", () => {
  const handlers = source("lib/services/orders/handlers.server.ts"),
    repo = source("lib/services/orders/repository.server.ts");
  assert.match(handlers, /SERVICE_ORDER_CREATION_ENABLED === "true"/);
  assert.ok(
    handlers.indexOf('request.method === "POST" && !deps.enabled()') <
      handlers.indexOf("const transport = deps.transport()"),
  );
  assert.match(repo, /finalQuotationAccepted: false/);
  assert.match(repo, /scopeAcknowledged: true/);
  assert.doesNotMatch(
    repo,
    /set_config|last_admin_actor:|quote_state: "accepted"|scope_confirmed_at:|tax_amount_paise:/,
  );
});
test("private links and records have no order identity or personal details in URLs", () => {
  for (const file of [
    "components/services/ServiceOrderControls.tsx",
    "components/services/ServiceOrders.tsx",
  ]) {
    const code = source(file);
    assert.doesNotMatch(code, /href=\{[^}]*reference|href=\{[^}]*\.id|searchParams|navigate\(/);
    assert.match(code, /href="\/career-services\/(?:checkout|orders)"/);
  }
});

async function serverEntry(env, dynamic) {
  return (
    await loadBlog("server.ts", {
      env,
      definitions: {
        "./lib/error-capture": { consumeLastCapturedError: () => null },
        "./lib/error-page": { renderErrorPage: () => "Generic failure" },
      },
      dynamic,
    })
  ).default;
}
test("deactivated server rejects API before importing its handler or SSR", async () => {
  let calls = 0;
  const server = await serverEntry(development, async (name) => {
    assert.equal(name, "./lib/services/orders/handlers.server");
    return {
      handleServiceOrders: (request) => {
        calls++;
        assert.equal(request.method, "POST");
        return Response.json({ synthetic: true });
      },
    };
  });
  const response = await server.fetch(
    new Request("http://127.0.0.1:8080/api/service-orders", {
      method: "POST",
      body: "FICTIONAL_PRIVATE_BODY",
    }),
    {},
    {},
  );
  assert.equal(response.status, 404);
  assert.equal(calls, 0);
  assert.doesNotMatch(await response.text(), /FICTIONAL_PRIVATE_BODY/);
});
test("actual server rejects production API before loading any credential module", async () => {
  const server = await serverEntry(production, () => {
    throw Error("Must not load");
  });
  const response = await server.fetch(
    new Request("http://127.0.0.1:8080/api/service-orders", {
      method: "POST",
      body: "FICTIONAL_PRIVATE_BODY",
    }),
    {},
    {},
  );
  assert.equal(response.status, 404);
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
});
test("actual My Orders page rejects private queries and uses private response boundaries", async () => {
  let ssr = 0;
  const server = await serverEntry(development, async (name) => {
    assert.equal(name, "@tanstack/react-start/server-entry");
    return {
      default: {
        fetch: () => {
          ssr++;
          return new Response("Public signed-out shell");
        },
      },
    };
  });
  const redirect = await server.fetch(
    new Request("http://127.0.0.1:8080/career-services/orders?reference=FICTIONAL_PRIVATE"),
    {},
    {},
  );
  assert.equal(redirect.status, 404);
  assert.equal(redirect.headers.get("Location"), null);
  assert.equal(ssr, 0);
  const response = await server.fetch(
    new Request("http://127.0.0.1:8080/career-services/orders"),
    {},
    {},
  );
  assert.equal(response.status, 404);
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  assert.equal(response.headers.get("X-Robots-Tag"), "noindex, nofollow");
  assert.equal(ssr, 0);
});
