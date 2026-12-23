// Synthetic/offline requests and React renders only; no gateway, email, database or browser.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import * as icons from "lucide-react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadBlog } from "../blog/test-support.mjs";

const env = { DEV: true, PROD: false, MODE: "development" };
const production = { DEV: false, PROD: true, MODE: "production" };
const path = "/career-services/checkout";
const origin = "http://127.0.0.1:8080";
const source = (file) => readFileSync(new URL("../../" + file, import.meta.url), "utf8");
const plain = (value) => JSON.parse(JSON.stringify(value));
const definitions = {
  react: React,
  "react/jsx-runtime": jsxRuntime,
  "lucide-react": icons,
  "@/components/ui/button": {
    Button: ({ asChild, children, variant: _variant, ...props }) =>
      asChild
        ? React.cloneElement(children, props)
        : React.createElement("button", props, children),
  },
  "@/components/ui/badge": {
    Badge: ({ variant: _variant, ...props }) => React.createElement("span", props),
  },
  "@tanstack/react-router": {
    Link: ({ to, params: _params, search: _search, children, ...props }) =>
      React.createElement("a", { ...props, href: to, "data-router": true }, children),
  },
};
const load = (file, options = {}) =>
  loadBlog(file, { env, ...options, definitions: { ...definitions, ...options.definitions } });
const checkout = await load("lib/services/checkout.ts");
const catalogue = await load("lib/services/catalogue.ts");
const privacy = await load("lib/services/checkout-document.ts");
const docs = await load("lib/advertising/documents.ts");
const valid = {
  offering: "resume-creation:fresher",
  name: "Alex Example",
  email: "candidate@example.invalid",
  requirements: "A fictional software project resume.",
  acceptance: true,
  fictional: true,
};
const nodes = (node) =>
  !node || typeof node !== "object"
    ? []
    : Array.isArray(node)
      ? node.flatMap(nodes)
      : [node, ...nodes(node.props?.children)];
const text = (node) =>
  Array.isArray(node)
    ? node.map(text).join("")
    : node && typeof node === "object"
      ? text(node.props?.children)
      : (node ?? "");

test("checkout accepts all six unchanged approved offerings and prices", () => {
  assert.deepEqual(
    plain(catalogue.serviceOfferings().map((o) => o.variant.pricing.amountPaise)),
    [49900, 99900, 29900, 49900, 199900, 39900],
  );
  for (const o of catalogue.serviceOfferings()) {
    assert.deepEqual(plain(checkout.validateCheckoutDraft({ ...valid, offering: o.key })), {});
    assert.equal(new URL(checkout.checkoutHref(o.key), origin).searchParams.get("offering"), o.key);
  }
});

test("production prices and purchasing stay unavailable", async () => {
  const c = await load("lib/services/catalogue.ts", { env: production });
  for (const o of c.serviceOfferings()) assert.equal(o.variant.pricing.amountPaise, null);
  const release = await load("lib/services/release.ts");
  for (const key of ["commercialEnabled", "bookingEnabled", "paymentsEnabled", "uploadsEnabled"])
    assert.equal(release.SERVICES_RELEASE[key], false);
});

test("checkout requires true development mode and the approved localhost origin", () => {
  assert.equal(privacy.checkoutDocumentAllowed(env, new URL(origin + path)), true);
  for (const mode of [
    production,
    { ...env, PROD: true },
    { ...env, MODE: "staging" },
    { ...env, DEV: false },
  ])
    assert.equal(privacy.checkoutDocumentAllowed(mode, new URL(origin + path)), false);
  for (const base of [
    "https://careeralerts.co.in",
    "http://localhost:8080",
    "http://127.0.0.1:8081",
    "https://127.0.0.1:8080",
  ])
    assert.equal(privacy.checkoutDocumentAllowed(env, new URL(base + path)), false);
});

test("routing accepts only a valid public offering and rejects injected selections", () => {
  assert.deepEqual(
    plain(
      checkout.validateCheckoutSearch({
        offering: valid.offering,
        email: valid.email,
        requirements: valid.requirements,
      }),
    ),
    { offering: valid.offering },
  );
  for (const offering of [
    null,
    {},
    [],
    "",
    "__proto__",
    "resume-creation:standard",
    "unknown",
    "SYNTHETIC_PERSONAL_TEXT",
  ]) {
    assert.deepEqual(plain(checkout.validateCheckoutSearch({ offering })), {});
    assert.equal(checkout.checkoutHref(offering), path);
  }
});

test("canonical requests strip unknown/private query parameters and duplicate selection values", () => {
  const url = new URL(origin + path);
  url.searchParams.set("offering", valid.offering);
  url.searchParams.set("email", valid.email);
  url.searchParams.set("requirements", "SYNTHETIC_PERSONAL_TEXT");
  assert.equal(checkout.canonicalCheckoutLocation(url), checkout.checkoutHref(valid.offering));
  url.searchParams.append("offering", "career-guidance:standard");
  assert.equal(checkout.canonicalCheckoutLocation(url), path);
});

test("empty fields produce accessible fixed messages without echoing submitted text", () => {
  const errors = checkout.validateCheckoutDraft({
    offering: "INVALID_PRIVATE_VALUE",
    name: "",
    email: "INVALID_PRIVATE_VALUE",
    requirements: "",
    acceptance: false,
    fictional: false,
  });
  assert.deepEqual(Object.keys(errors), ["offering", "name", "email", "acceptance", "fictional"]);
  assert.doesNotMatch(JSON.stringify(errors), /INVALID_PRIVATE_VALUE/);
});

test("name accepts Unicode and rejects controls and excessive length", () => {
  assert.equal(
    checkout.validateCheckoutDraft({ ...valid, name: "கற்பனை Example" }).name,
    undefined,
  );
  assert.equal(checkout.validateCheckoutDraft({ ...valid, name: "A".repeat(100) }).name, undefined);
  for (const name of [" ", "A".repeat(101), "Alex\nExample", "Alex\u0000"])
    assert.ok(checkout.validateCheckoutDraft({ ...valid, name }).name);
});

test("email validation is bounded and rejects invalid and control-bearing input", () => {
  for (const email of [
    "bad",
    "a@@b.invalid",
    "a b@example.invalid",
    "a\n@example.invalid",
    "a".repeat(255) + "@example.invalid",
  ])
    assert.ok(checkout.validateCheckoutDraft({ ...valid, email }).email);
  assert.equal(
    checkout.validateCheckoutDraft({ ...valid, email: "alex+preview@example.invalid" }).email,
    undefined,
  );
});

test("optional requirements allow paragraphs but enforce actual length and controls", () => {
  for (const requirements of ["", "Fictional brief.\nSecond paragraph.", "a".repeat(1000)])
    assert.equal(
      checkout.validateCheckoutDraft({ ...valid, requirements }).requirements,
      undefined,
    );
  for (const requirements of ["a".repeat(1001), "brief\u0000", "brief\u007f"])
    assert.ok(checkout.validateCheckoutDraft({ ...valid, requirements }).requirements);
});

test("scope acceptance and fictional-data acknowledgement are separately required", () => {
  assert.ok(checkout.validateCheckoutDraft({ ...valid, acceptance: false }).acceptance);
  assert.ok(checkout.validateCheckoutDraft({ ...valid, fictional: false }).fictional);
});

test("portfolio and guidance require their specific owner confirmation", () => {
  assert.match(
    checkout.ownerConfirmationNote("portfolio-development"),
    /confirm your portfolio scope before any future payment link/,
  );
  assert.match(
    checkout.ownerConfirmationNote("career-guidance"),
    /confirm session availability before any future payment link/,
  );
  assert.match(
    checkout.ownerConfirmationNote("resume-review"),
    /final written scope and quotation/,
  );
});

async function renderCheckout(offering) {
  const m = await load("components/services/ServiceCheckout.tsx", {
    definitions: {
      "@/components/services/ServiceContact": {
        ServiceContact: () => React.createElement("p", null, "Contact Career Alerts"),
      },
    },
  });
  return renderToStaticMarkup(
    React.createElement(m.ServiceCheckout, { initialOffering: offering }),
  );
}

test("all six summaries render exact scope, price, timing and revision allowance", async () => {
  for (const o of catalogue.serviceOfferings()) {
    const html = await renderCheckout(o.key);
    assert.ok(html.includes(catalogue.servicePriceLabel(o.service, o.variant)));
    assert.ok(html.includes(catalogue.deliveryLabel(o.variant)));
    assert.ok(html.includes(catalogue.revisionLabel(o.variant)));
    for (const deliverable of o.variant.deliverables)
      assert.ok(html.includes(deliverable.replaceAll("&", "&amp;")));
    assert.match(html, /Tax treatment pending/);
    assert.match(html, /No GST amount or final payable total is calculated/);
    assert.match(html, /disabled=""[^>]*>.*Payments unavailable/s);
  }
});

test("checkout discloses the original seven-day window and remaining revision rights", async () => {
  const html = (await renderCheckout("resume-creation:fresher")).replace(/\s+/g, " ");
  assert.match(html, /seven calendar days of initial delivery/);
  assert.match(html, /Re-delivery does not restart this window/);
  assert.match(html, /remaining included revisions within the original window/);
  assert.match(html, /Payments unavailable/);
});

test("empty checkout is honest, accessible and disabled before hydration", async () => {
  const html = await renderCheckout();
  assert.match(html, /Choose your next step/);
  assert.match(html, /Use fictional details only/);
  assert.match(html, /fieldset disabled/);
  assert.equal((html.match(/<option/g) ?? []).length, 7);
  for (const limit of [100, 254, 1000]) assert.ok(html.includes('maxLength="' + limit + '"'));
  assert.match(html, /aria-live="polite"/);
  assert.doesNotMatch(html, /type="(?:file|password)"|<iframe|<script|action="/);
});

async function stateFixture(file, exportName, props = {}, extraGlobals = {}) {
  const state = [],
    refs = [],
    effects = [],
    listeners = new Map();
  let si = 0,
    ri = 0,
    ei = 0;
  const hooks = {
    useId: () => "checkout-test",
    useState(initial) {
      const i = si++;
      if (!(i in state)) state[i] = typeof initial === "function" ? initial() : initial;
      return [
        state[i],
        (next) => {
          state[i] = typeof next === "function" ? next(state[i]) : next;
        },
      ];
    },
    useRef(initial) {
      const i = ri++;
      return (refs[i] ??= { current: initial });
    },
    useEffect(effect) {
      const i = ei++;
      effects[i] ??= effect;
    },
  };
  const m = await load(file, {
    definitions: {
      react: hooks,
      "@/components/services/ServiceContact": { ServiceContact: "service-contact" },
    },
    globals: {
      window: {
        location: { href: origin + path },
        addEventListener: (name, fn) => listeners.set(name, fn),
        removeEventListener: (name) => listeners.delete(name),
      },
      ...extraGlobals,
    },
  });
  const fixture = {
    refs,
    listeners,
    render() {
      si = ri = ei = 0;
      return m[exportName](props);
    },
    mount() {
      return effects.map((fn) => fn());
    },
  };
  fixture.render();
  return fixture;
}

async function formFixture() {
  const f = await stateFixture("components/services/ServiceCheckout.tsx", "ServiceCheckout", {
    initialOffering: valid.offering,
  });
  const focused = [];
  f.refs[0].current = {
    reset() {
      for (const ref of f.refs.slice(1))
        if (ref.current) {
          ref.current.value = "";
          ref.current.checked = false;
        }
    },
  };
  for (let i = 1; i < f.refs.length; i++)
    f.refs[i].current = { value: "", checked: false, focus: () => focused.push(i) };
  f.refs[1].current.value = valid.name;
  f.refs[2].current.value = valid.email;
  f.refs[3].current.value = valid.requirements;
  f.refs[4].current.checked = f.refs[5].current.checked = true;
  f.mount();
  return { ...f, focused };
}

test("review is local-only and does not echo customer values or simulate an order", async () => {
  const f = await formFixture();
  let prevented = false;
  nodes(f.render())
    .find((n) => n.type === "form")
    .props.onSubmit({
      preventDefault() {
        prevented = true;
      },
    });
  const tree = f.render();
  assert.equal(prevented, true);
  assert.match(text(tree), /Preview details checked locally/);
  assert.match(text(tree), /No order, appointment or payment link has been created/);
  assert.doesNotMatch(text(tree), /Alex Example|candidate@example.invalid(?! \(maximum)/);
  assert.ok(
    nodes(tree).find(
      (n) =>
        n.type === definitions["@/components/ui/button"].Button &&
        /Payments unavailable/.test(text(n)),
    ).props.disabled,
  );
});

test("validation focuses the first failing field and associates its error", async () => {
  const f = await formFixture();
  f.refs[1].current.value = "";
  nodes(f.render())
    .find((n) => n.type === "form")
    .props.onSubmit({ preventDefault() {} });
  const tree = f.render();
  const input = nodes(tree).find((n) => n.props?.name === "preview-name");
  assert.equal(input.props["aria-invalid"], true);
  assert.ok(nodes(tree).some((n) => n.props?.id === input.props["aria-describedby"]));
  assert.deepEqual(f.focused, [1]);
});

test("an incomplete local check always gives visible feedback beside the button without submitting", async () => {
  const f = await formFixture();
  f.refs[4].current.checked = false;
  f.refs[5].current.checked = false;
  const before = f.render();
  nodes(before)
    .find((n) => n.type === "form")
    .props.onSubmit({ preventDefault() {} });
  const tree = f.render();
  const status = nodes(tree).find((n) => n.props?.role === "status");
  assert.match(text(status), /Please review the highlighted fields above/);
  assert.match(text(status), /required acknowledgements/);
  assert.match(text(status), /Nothing was submitted/);
  assert.doesNotMatch(text(status), /Alex Example|candidate@example.invalid/);
});

test("editing invalidates preview feedback; changing service invalidates scope acceptance", async () => {
  const f = await formFixture();
  nodes(f.render())
    .find((n) => n.type === "form")
    .props.onSubmit({ preventDefault() {} });
  nodes(f.render())
    .find((n) => n.type === "form")
    .props.onChange();
  assert.doesNotMatch(text(f.render()), /Preview details checked locally/);
  nodes(f.render())
    .find((n) => n.type === "select")
    .props.onChange({ target: { value: "career-guidance:standard" } });
  assert.equal(f.refs[4].current.checked, false);
  assert.match(text(f.render()), /confirm session availability/);
});

test("Clear removes DOM field values, selection, acceptance and feedback", async () => {
  const f = await formFixture();
  nodes(f.render())
    .find((n) => n.type === "form")
    .props.onSubmit({ preventDefault() {} });
  nodes(f.render())
    .find(
      (n) => n.type === definitions["@/components/ui/button"].Button && text(n) === "Clear preview",
    )
    .props.onClick();
  assert.equal(f.refs[1].current.value, "");
  assert.equal(f.refs[2].current.value, "");
  assert.equal(f.refs[3].current.value, "");
  assert.equal(f.refs[4].current.checked, false);
  assert.equal(nodes(f.render()).find((n) => n.type === "select").props.value, "");
  assert.doesNotMatch(text(f.render()), /Preview details checked locally/);
});

test("leaving the document clears form references and resets preview state", async () => {
  const f = await formFixture();
  f.listeners.get("pagehide")();
  assert.equal(f.refs[1].current.value, "");
  assert.equal(f.refs[3].current.value, "");
  assert.equal(nodes(f.render()).find((n) => n.type === "select").props.value, "");
});

test("unexpected form-read failures produce a sanitized local message", async () => {
  const f = await formFixture();
  Object.defineProperty(f.refs[1].current, "value", {
    get() {
      throw Error("SYNTHETIC_PRIVATE_VALUE");
    },
  });
  nodes(f.render())
    .find((n) => n.type === "form")
    .props.onSubmit({ preventDefault() {} });
  assert.match(text(f.render()), /The preview could not be checked/);
  assert.doesNotMatch(text(f.render()), /SYNTHETIC_PRIVATE_VALUE/);
});

test("Copy Email copies only the public address and reports success", async () => {
  const writes = [];
  const f = await stateFixture(
    "components/services/ServiceContact.tsx",
    "ServiceContact",
    {},
    { navigator: { clipboard: { writeText: async (value) => writes.push(value) } } },
  );
  await nodes(f.render())
    .find((n) => n.type === definitions["@/components/ui/button"].Button)
    .props.onClick();
  assert.deepEqual(writes, ["kerthana.careers@gmail.com"]);
  assert.match(text(f.render()), /Email address copied/);
});

test("Copy Email handles rejection and unavailable clipboard without raw errors", async () => {
  for (const navigator of [
    {},
    {
      clipboard: {
        writeText: async () => {
          throw Error("SENSITIVE_INTERNAL_MESSAGE");
        },
      },
    },
  ]) {
    const f = await stateFixture(
      "components/services/ServiceContact.tsx",
      "ServiceContact",
      {},
      { navigator },
    );
    await nodes(f.render())
      .find((n) => n.type === definitions["@/components/ui/button"].Button)
      .props.onClick();
    assert.match(text(f.render()), /Select and copy the email address below/);
    assert.doesNotMatch(text(f.render()), /SENSITIVE_INTERNAL_MESSAGE/);
    assert.ok(
      !nodes(f.render()).find((n) => n.type === definitions["@/components/ui/button"].Button).props
        .disabled,
    );
  }
});

test("service cards and detail variants use native Book Now anchors only in development", async () => {
  for (const mode of [env, production, { DEV: false, PROD: true, MODE: "development" }]) {
    const card = await load("components/services/ServiceCard.tsx", { env: mode });
    const detail = await load("components/services/ServiceDetail.tsx", { env: mode });
    for (const o of catalogue.serviceOfferings()) {
      for (const Component of [card.ServiceCard, detail.ServiceDetail]) {
        const html = renderToStaticMarkup(
          React.createElement(Component, {
            service: o.service,
            variant: o.variant,
            initialVariant: o.variant.id,
          }),
        );
        if (mode === env) {
          assert.ok(html.includes(checkout.checkoutHref(o.key).replaceAll("&", "&amp;")));
          assert.match(html, />Book Now/);
        } else assert.doesNotMatch(html, /Book Now|career-services\/checkout/);
      }
    }
  }
});

test("checkout is a separate document class, including entry, exit and history guards", () => {
  assert.equal(docs.documentClass(path), "service-checkout");
  assert.equal(docs.needsFreshDocument("ad-free", path), true);
  assert.equal(docs.needsFreshDocument("service-checkout", "/career-services"), true);
  assert.equal(docs.needsFreshDocument("public-content", path), true);
  const root = source("routes/__root.tsx");
  assert.match(root, /checkoutPath !== checkoutDocument/);
  assert.match(root, /data-service-checkout=\{checkoutDocument/);
  assert.match(root, /checkoutDocument\) return <CheckerShell checkout/);
  assert.match(source("lib/advertising/documents.ts"), /pageshow[\s\S]*persisted/);
});

test("private response headers allow only same-origin API and development Auth, blocking forms, frames and persistence", () => {
  const h = privacy.protectCheckoutResponse(new Response("Preview")).headers;
  for (const directive of [
    "connect-src 'self' https://vaaotbjrtndrtijfsfqs.supabase.co",
    "form-action 'none'",
    "frame-src 'none'",
    "worker-src 'none'",
    "frame-ancestors 'none'",
  ])
    assert.ok(h.get("content-security-policy").includes(directive));
  assert.equal(h.get("cache-control"), "private, no-store");
  assert.equal(h.get("x-robots-tag"), "noindex, nofollow");
  assert.equal(h.get("referrer-policy"), "no-referrer");
  assert.match(source("routes/__root.tsx"), /content=\{SERVICE_CHECKOUT_CSP\}/);
});

test("actual root SSR renders checkout without importing shared auth, ads or persistent theme", async () => {
  let sharedShellLoads = 0;
  const m = await load("routes/__root.tsx", {
    definitions: {
      react: {
        ...React,
        lazy: (loader) =>
          React.lazy(() => {
            sharedShellLoads++;
            return loader();
          }),
      },
      "../styles.css?url": { default: "/assets/local.css" },
      "../lib/lovable-error-reporting": {
        reportLovableError() {
          throw Error("Reporting is forbidden");
        },
      },
      "@/lib/theme": {
        ThemeProvider() {
          throw Error("Persistent theme is forbidden");
        },
      },
      "@tanstack/react-query": {
        QueryClient: class {},
        QueryClientProvider() {
          throw Error("Shared query cache is forbidden");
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
        Outlet: () => React.createElement("p", null, "Checkout content"),
        HeadContent: () => null,
        Scripts: () => null,
      },
    },
  });
  const html = renderToStaticMarkup(
    React.createElement(m.Route.shellComponent, null, React.createElement(m.Route.component)),
  );
  assert.match(html, /data-service-checkout="true"/);
  assert.match(html, /Local checkout preview/);
  assert.match(html, /connect-src &#x27;self&#x27; https:\/\/vaaotbjrtndrtijfsfqs\.supabase\.co/);
  assert.match(html, /Checkout content/);
  assert.equal(sharedShellLoads, 0);
});

async function server(mode = env, handler = () => new Response("Synthetic checkout")) {
  return (
    await load("server.ts", {
      env: mode,
      definitions: {
        "./lib/error-capture": { consumeLastCapturedError: () => null },
        "./lib/error-page": { renderErrorPage: () => "Generic error" },
      },
      dynamic: async (name) => {
        assert.equal(name, "@tanstack/react-start/server-entry");
        return { default: { fetch: handler } };
      },
    })
  ).default;
}

test("deactivated checkout rejects local GET/HEAD before SSR with private headers", async () => {
  let calls = 0;
  const entry = await server(env, () => {
    calls++;
    return new Response("Synthetic checkout");
  });
  for (const method of ["GET", "HEAD"]) {
    const r = await entry.fetch(
      new Request(origin + checkout.checkoutHref(valid.offering), { method }),
      {},
      {},
    );
    assert.equal(r.status, 404);
    assert.equal(r.headers.get("cache-control"), "private, no-store");
  }
  assert.equal(calls, 0);
});

test("server blocks production, foreign hosts and mutation methods before SSR", async () => {
  const entry = await server(env, () => {
    throw Error("SSR must not execute");
  });
  for (const method of ["POST", "PUT", "DELETE"]) {
    const r = await entry.fetch(
      new Request(origin + path, { method, body: "SYNTHETIC_PRIVATE_BODY" }),
      {},
      {},
    );
    assert.equal(r.status, 404);
    assert.doesNotMatch(await r.text(), /SYNTHETIC_PRIVATE_BODY/);
  }
  const prod = await server(production, () => {
    throw Error("SSR must not execute");
  });
  assert.equal((await prod.fetch(new Request(origin + path), {}, {})).status, 404);
  assert.equal(
    (await entry.fetch(new Request("https://careeralerts.co.in" + path), {}, {})).status,
    404,
  );
});

test("server strips personal query fields before any SSR and sanitizes unexpected errors", async () => {
  let calls = 0;
  const entry = await server(env, () => {
    calls++;
    throw Error("SENSITIVE_INTERNAL_MESSAGE");
  });
  const redirect = await entry.fetch(
    new Request(origin + path + "?email=fictional@example.invalid"),
    {},
    {},
  );
  assert.equal(redirect.status, 404);
  assert.equal(redirect.headers.get("location"), null);
  assert.equal(calls, 0);
  const failed = await entry.fetch(new Request(origin + path), {}, {});
  assert.equal(failed.status, 404);
  assert.equal(await failed.text(), "Career Services are temporarily unavailable.");
  assert.equal(calls, 0);
  assert.equal(failed.headers.get("cache-control"), "private, no-store");
});

test("route metadata and loader gate stay noindex and unavailable in production", async () => {
  for (const mode of [env, production]) {
    const m = await load("routes/career-services_.checkout.tsx", {
      env: mode,
      definitions: {
        "@/components/services/ServiceCheckout": { ServiceCheckout: "checkout" },
        "@tanstack/react-router": {
          createFileRoute: () => (options) => options,
          notFound: () => new Error("NOT_FOUND"),
        },
      },
    });
    assert.throws(() => m.Route.beforeLoad(), /NOT_FOUND/);
    assert.ok(
      m.Route.head().meta.some(
        (item) => item.name === "robots" && item.content === "noindex, nofollow",
      ),
    );
    assert.ok(
      m.Route.head().links.some(
        (item) => item.rel === "canonical" && item.href === "https://careeralerts.co.in" + path,
      ),
    );
  }
  assert.doesNotMatch(source("routes/sitemap[.]xml.ts"), /career-services/);
});

test("checkout components have no data transport, persistence, telemetry or payment embedding", () => {
  for (const file of [
    "components/services/ServiceCheckout.tsx",
    "components/services/ServiceContact.tsx",
    "lib/services/checkout.ts",
    "routes/career-services_.checkout.tsx",
  ]) {
    assert.doesNotMatch(
      source(file),
      /\b(?:fetch|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|indexedDB|console|supabase|createServerFn|useQuery|useMutation)\b|<iframe|<script|type="file"|dangerouslySetInnerHTML/,
    );
  }
  assert.doesNotMatch(
    source("components/services/ServiceCheckout.tsx"),
    /URLSearchParams|pushState|replaceState|JSON\.stringify/,
  );
});
