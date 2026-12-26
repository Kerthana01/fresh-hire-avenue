// Synthetic/offline coverage only. No email is sent and no database is accessed.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { after, test } from "node:test";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";
import * as React from "react";
import {
  createRootRoute,
  createRoute,
  createRouter,
  HeadContent,
  notFound,
  Outlet,
} from "@tanstack/react-router";
import { createRequestHandler, defaultRenderHandler } from "@tanstack/react-router/ssr/server";
import ts from "typescript";

const base = new URL("../../", import.meta.url);
const source = (path) => readFileSync(new URL(path, base), "utf8");
const plain = (value) => JSON.parse(JSON.stringify(value));
const development = { DEV: true, PROD: false, MODE: "development" };
const production = { DEV: false, PROD: true, MODE: "production" };
const originalFetch = globalThis.fetch;
let networkRequests = 0;
globalThis.fetch = () => {
  networkRequests++;
  throw Error("Offline service tests forbid network.");
};
after(() => {
  globalThis.fetch = originalFetch;
  assert.equal(networkRequests, 0);
});

async function load(path, definitions = {}, { env = development } = {}) {
  definitions = {
    "@/components/advertising/AdSlot": { AdSlot: "advertising-slot" },
    "@/components/blog/HomepageBlogSection": { HomepageBlogSection: "blog-homepage" },
    ...definitions,
  };
  const context = createContext({ URL, Request, Response, Headers });
  const cache = new Map();
  function get(id) {
    if (cache.has(id)) return cache.get(id);
    let module;
    if (Object.hasOwn(definitions, id)) {
      const values = definitions[id];
      module = new SyntheticModule(
        Object.keys(values),
        function () {
          for (const [key, value] of Object.entries(values)) this.setExport(key, value);
        },
        { context, identifier: id },
      );
    } else {
      module = new SourceTextModule(
        ts.transpileModule(source(id), {
          compilerOptions: {
            module: ts.ModuleKind.ESNext,
            target: ts.ScriptTarget.ES2022,
            jsx: ts.JsxEmit.ReactJSX,
          },
        }).outputText,
        {
          context,
          identifier: id,
          initializeImportMeta(meta) {
            meta.env = env;
          },
        },
      );
    }
    cache.set(id, module);
    return module;
  }
  const module = get(path);
  await module.link((name, parent) => {
    if (Object.hasOwn(definitions, name)) return get(name);
    if (name.startsWith("@/lib/services/")) return get(name.replace("@/", "") + ".ts");
    if (name === "@/lib/seo-schema") return get("lib/seo-schema.ts");
    if (name === "@/lib/social-profiles") return get("lib/social-profiles.ts");
    if (name === "@/lib/blog/release") return get("lib/blog/release.ts");
    if (name === "@/lib/dashboard/model") return get("lib/dashboard/model.ts");
    assert.ok(name.startsWith("."), "Unapproved offline dependency: " + name);
    return get(
      new URL(name, new URL(parent.identifier, base)).pathname.slice(base.pathname.length) + ".ts",
    );
  });
  await module.evaluate();
  return module.namespace;
}
const catalogue = await load("lib/services/catalogue.ts");
const seo = await load("lib/services/seo.ts");
const slugs = [
  "resume-creation",
  "resume-review",
  "linkedin-optimization",
  "portfolio-development",
  "career-guidance",
];
const jsx = (type, props) => ({ type, props: props ?? {} });
const runtime = { jsx, jsxs: jsx, Fragment: "fragment" };
const icons = Object.fromEntries(
  [
    "ArrowRight",
    "ChevronDown",
    "ChevronRight",
    "Compass",
    "FileSearch",
    "FileText",
    "LayoutTemplate",
    "Linkedin",
    "ShieldCheck",
    "Check",
    "CircleHelp",
    "Mail",
    "MessageSquare",
  ].map((name) => [name, "svg"]),
);
const nodes = (node) =>
  !node || typeof node !== "object"
    ? []
    : Array.isArray(node)
      ? node.flatMap(nodes)
      : [node, ...nodes(node.props?.children)];
const text = (node) =>
  Array.isArray(node)
    ? node.map(text).join("")
    : node == null || typeof node === "boolean"
      ? ""
      : typeof node === "object"
        ? text(node.props?.children)
        : String(node);

test("catalogue preserves five categories and six approved offerings", () => {
  assert.deepEqual(plain(catalogue.services.map((s) => s.slug)), slugs);
  assert.equal(new Set(catalogue.services.map((s) => s.title)).size, 5);
  assert.equal(catalogue.serviceOfferings().length, 6);
  for (const s of catalogue.services) {
    assert.ok(s.summary.length > 70);
    assert.ok(s.introduction.length > 100);
    assert.equal(s.benefits.length, 3);
    assert.equal(s.faqs.length, 3);
    for (const v of s.variants) assert.ok(v.deliverables.length >= 3);
  }
});
test("commercial and production gates stay closed while local previews are enabled", () => {
  for (const flag of [
    "publicNavigationEnabled",
    "commercialEnabled",
    "bookingEnabled",
    "paymentsEnabled",
    "uploadsEnabled",
    "comboPackagesEnabled",
    "subscriptionsEnabled",
    "discountsEnabled",
  ])
    assert.equal(catalogue.SERVICES_RELEASE[flag], false, flag);
  for (const flag of ["localEnquiryPreview", "localPricingPreview", "localNavigationPreview"])
    assert.equal(catalogue.SERVICES_RELEASE[flag], true);
  assert.equal(Object.isFrozen(catalogue.SERVICES_RELEASE), true);
});
test("owner-approved scope and six prices are represented only in development data", async () => {
  assert.deepEqual(
    plain(catalogue.serviceOfferings().map((o) => o.variant.pricing.amountPaise)),
    [49900, 99900, 29900, 49900, 199900, 39900],
  );
  for (const s of catalogue.services) {
    assert.equal(s.deliverablesApproval, "approved");
    assert.equal(s.policiesApproval, "approved");
    for (const v of s.variants) {
      assert.equal(v.pricing.ownerApproved, true);
      assert.equal(v.pricing.taxDisclosure, null);
    }
  }
  const published = await load("lib/services/catalogue.ts", {}, { env: production });
  for (const o of published.serviceOfferings()) assert.equal(o.variant.pricing.amountPaise, null);
});
test("pricing requires approved scope and true development mode", () => {
  const s = catalogue.services[0],
    v = s.variants[0];
  assert.equal(catalogue.servicePriceLabel(s, v, development), "₹499");
  assert.equal(catalogue.servicePriceLabel(s, v, production), catalogue.ENQUIRE_PRICE_LABEL);
  assert.equal(
    catalogue.servicePriceLabel({ ...s, deliverablesApproval: "draft" }, v),
    catalogue.ENQUIRE_PRICE_LABEL,
  );
  assert.equal(
    catalogue.servicePriceLabel({ ...s, policiesApproval: "draft" }, v),
    catalogue.ENQUIRE_PRICE_LABEL,
  );
  assert.equal(
    catalogue.servicePriceLabel(s, { ...v, pricing: { ...v.pricing, ownerApproved: false } }),
    catalogue.ENQUIRE_PRICE_LABEL,
  );
});
test("invalid amounts and currencies never appear as free or approved prices", () => {
  const s = catalogue.services[0],
    v = s.variants[0];
  for (const amountPaise of [null, 0, -1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])
    assert.equal(
      catalogue.servicePriceLabel(s, { ...v, pricing: { ...v.pricing, amountPaise } }),
      catalogue.ENQUIRE_PRICE_LABEL,
    );
  assert.equal(
    catalogue.servicePriceLabel(s, { ...v, pricing: { ...v.pricing, currency: "USD" } }),
    catalogue.ENQUIRE_PRICE_LABEL,
  );
});
test("service lookup rejects malformed and unknown identifiers without fallback to another product", () => {
  for (const invalid of [
    undefined,
    null,
    {},
    [],
    "",
    "__proto__",
    "Resume-Creation",
    "unknown",
    "resume-creation/../career-guidance",
  ])
    assert.equal(catalogue.getService(invalid), undefined);
  for (const slug of slugs) assert.equal(catalogue.getService(slug).slug, slug);
});
test("enquiry search accepts only a public service slug and drops unrelated fields", () => {
  assert.deepEqual(
    plain(
      catalogue.validateServiceSearch({
        service: "resume-review",
        email: "fictional@example.invalid",
        name: "Fictional Person",
        message: "SYNTHETIC_PRIVATE_TEXT",
      }),
    ),
    { service: "resume-review" },
  );
  for (const service of ["unknown", ["resume-review"], 123, null])
    assert.deepEqual(plain(catalogue.validateServiceSearch({ service })), {});
});
test("email subjects resolve to exactly one of the six approved offering names", () => {
  for (const { service, variant } of catalogue.serviceOfferings()) {
    const url = new URL(catalogue.serviceEnquiryHref(service.slug, variant.id));
    assert.equal(url.protocol, "mailto:");
    assert.equal(url.pathname, "kerthana.careers@gmail.com");
    assert.deepEqual([...url.searchParams.keys()], ["subject"]);
    assert.equal(url.searchParams.get("subject"), variant.title);
    assert.equal(url.hash, "");
    assert.doesNotMatch(url.href, /[?&](body|cc|bcc)=/i);
  }
});
test("unknown or injected service identifiers cannot create email URLs", () => {
  for (const slug of [
    "unknown",
    "resume-creation%0d%0aBcc:other@example.invalid",
    "mailto:other@example.invalid",
    {},
    null,
  ])
    assert.equal(catalogue.serviceEnquiryHref(slug), undefined);
});
test("email action is enabled only in genuine development mode", () => {
  assert.equal(catalogue.localEnquiryPreviewAllowed(development), true);
  for (const mode of [
    production,
    { DEV: false, PROD: true, MODE: "development" },
    { DEV: true, PROD: false, MODE: "production" },
    { DEV: true, PROD: true, MODE: "development" },
    { DEV: true, PROD: false, MODE: "staging" },
  ])
    assert.equal(catalogue.localEnquiryPreviewAllowed(mode), false);
});
test("approved policies distinguish operating commitments from pending readiness", async () => {
  const p = await load("lib/services/policies.ts");
  assert.equal(p.servicePolicies.length, 8);
  assert.equal(p.policyRules.revisionRequestCalendarDays, 7);
  assert.deepEqual(plain(p.policyRules.refundInitiationWorkingDays), { minimum: 5, maximum: 7 });
  assert.equal(p.policyRules.freeSessionReschedules, 1);
  assert.equal(p.policyRules.rescheduleNoticeHours, 24);
  assert.equal(p.policyRules.proposedWorkingDocumentRetentionDays, 30);
  assert.equal(p.policyRules.automatedRetentionEnforced, false);
  assert.equal(catalogue.launchReadiness.length, 6);
});
test("LinkedIn guidance explicitly forbids credentials and direct account access", () => {
  const service = catalogue.getService("linkedin-optimization");
  assert.match(service.exclusions.join(" "), /password, OTP, session token or account credentials/);
  assert.match(service.faqs.map((q) => q.answer).join(" "), /Never/);
  assert.match(service.exclusions.join(" "), /No account login/);
});

const routeDefinitions = {
  "@tanstack/react-router": {
    createFileRoute: () => (options) => options,
    notFound,
    Outlet: "outlet",
    Link: "link",
  },
  "react/jsx-runtime": runtime,
  "@/components/services/ServiceCard": {
    ServiceCard: "service-card",
    ServiceIcon: "service-icon",
    ServiceFAQs: "faqs",
    ServicesBreadcrumbs: "breadcrumbs",
    ServiceTrustNote: "trust-note",
  },
  "@/components/services/ServiceDetail": { ServiceDetail: "detail" },
  "@/components/services/ServiceEnquiry": { ServiceEnquiry: "enquiry" },
  "@/components/services/ServiceContact": { ServiceContact: "service-contact" },
  "@/components/ui/button": { Button: "button" },
  "@/components/ui/badge": { Badge: "badge" },
  "lucide-react": icons,
};
test("all eight pages retain unique metadata and noindex in every build mode", async () => {
  for (const env of [development, production]) {
    const index = await load("routes/career-services.index.tsx", routeDefinitions, { env }),
      enquiry = await load("routes/career-services.enquire.tsx", routeDefinitions, { env }),
      policy = await load("routes/career-services.policies.tsx", routeDefinitions, { env }),
      detail = await load("routes/career-services.$service.tsx", routeDefinitions, { env });
    const heads = [
      index.Route.head(),
      enquiry.Route.head(),
      policy.Route.head(),
      ...slugs.map((slug) =>
        detail.Route.head({ loaderData: detail.Route.loader({ params: { service: slug } }) }),
      ),
    ];
    for (const values of [
      heads.map((h) => h.meta.find((m) => m.title).title),
      heads.map((h) => h.meta.find((m) => m.name === "description").content),
      heads.map((h) => h.links[0].href),
    ])
      assert.equal(new Set(values).size, 8);
    for (const h of heads) {
      assert.equal(h.meta.find((m) => m.name === "robots").content, "noindex, nofollow");
      assert.ok(!h.links[0].href.includes("?"));
    }
  }
});
test("structured data contains no prices or offers even for owner-approved previews", () => {
  for (const s of catalogue.services) {
    const schemas = seo
      .servicePreviewHead(s.title, s.summary, "/career-services/" + s.slug, s)
      .scripts.map((script) => JSON.parse(script.children));
    assert.equal(schemas[0]["@type"], "BreadcrumbList");
    assert.equal(schemas[1]["@type"], "Service");
    assert.match(schemas[1].description, /Owner-approved service catalogue/);
    assert.doesNotMatch(
      JSON.stringify(schemas),
      /"(offers|price|aggregateRating|review|ratingValue|availability|JobPosting|FAQPage)"/,
    );
  }
});
test("JSON-LD safely escapes markup-like content", () => {
  const service = {
    ...catalogue.services[0],
    title: "SYNTHETIC </script><script>example</script>",
  };
  const head = seo.servicePreviewHead(
    service.title,
    "Synthetic metadata",
    "/career-services/resume-creation",
    service,
  );
  for (const script of head.scripts) {
    assert.doesNotMatch(script.children, /<\/script>/i);
    assert.doesNotThrow(() => JSON.parse(script.children));
  }
});
test("invalid detail slugs throw the real framework not-found signal", async () => {
  const detail = await load("routes/career-services.$service.tsx", routeDefinitions);
  for (const service of ["unknown", "__proto__", "Resume-Creation"])
    assert.throws(
      () => detail.Route.loader({ params: { service } }),
      (error) => error.isNotFound === true,
    );
  assert.equal(detail.Route.loader({ params: { service: "resume-review" } }).slug, "resume-review");
});
test("real TanStack SSR rejects all deactivated service children with HTTP 404 and noindex", async () => {
  const parentOptions = (await load("routes/career-services.tsx", routeDefinitions)).Route;
  const indexOptions = (await load("routes/career-services.index.tsx", routeDefinitions)).Route;
  const detailOptions = (await load("routes/career-services.$service.tsx", routeDefinitions)).Route;
  const enquiryOptions = (await load("routes/career-services.enquire.tsx", routeDefinitions)).Route;
  for (const slug of [...slugs, "unknown", "__proto__", "enquire"]) {
    const root = createRootRoute({
      component: () =>
        React.createElement(
          "html",
          null,
          React.createElement("head", null, React.createElement(HeadContent)),
          React.createElement("body", null, React.createElement(Outlet)),
        ),
    });
    const parent = createRoute({
      getParentRoute: () => root,
      path: "/career-services",
      component: () => React.createElement(Outlet),
      headers: () => plain(parentOptions.headers()),
      beforeLoad: parentOptions.beforeLoad,
      head: () => plain(parentOptions.head()),
      notFoundComponent: () => React.createElement("h1", null, "Service not found"),
    });
    const index = createRoute({
      getParentRoute: () => parent,
      path: "/",
      head: () => plain(indexOptions.head()),
      component: () => React.createElement("p", null, "Service overview"),
    });
    const detail = createRoute({
      getParentRoute: () => parent,
      path: "$service",
      loader: ({ params }) => plain(detailOptions.loader({ params })),
      head: ({ loaderData }) => plain(detailOptions.head({ loaderData })),
      component: () => React.createElement("p", null, "Service proposal"),
    });
    const enquiry = createRoute({
      getParentRoute: () => parent,
      path: "enquire",
      head: () => plain(enquiryOptions.head()),
      validateSearch: enquiryOptions.validateSearch,
      component: () => React.createElement("p", null, "Enquiry preview"),
    });
    const response = await createRequestHandler({
      createRouter: () =>
        createRouter({
          routeTree: root.addChildren([parent.addChildren([index, detail, enquiry])]),
          isServer: true,
        }),
      request: new Request(`http://127.0.0.1:8080/career-services/${slug}`),
    })(defaultRenderHandler);
    assert.equal(response.status, 404);
    assert.equal(response.headers.get("X-Robots-Tag"), "noindex, nofollow");
    const html = await response.text();
    assert.match(html, /name="robots" content="noindex, nofollow"/);
    assert.match(html, /Service not found/);
  }
});

async function enquiryFixture(env = development, initialService, initialVariant) {
  const slots = [];
  let index = 0;
  const hooks = {
    useId: () => "service-test",
    useState(initial) {
      const slot = index++;
      if (!(slot in slots)) slots[slot] = initial;
      return [
        slots[slot],
        (next) => {
          slots[slot] = next;
        },
      ];
    },
  };
  const module = await load(
    "components/services/ServiceEnquiry.tsx",
    {
      ...routeDefinitions,
      react: hooks,
      "./ServiceCard": routeDefinitions["@/components/services/ServiceCard"],
    },
    { env },
  );
  return {
    render() {
      index = 0;
      return module.ServiceEnquiry({ initialService, initialVariant });
    },
  };
}
test("enquiry starts with an honest selection state and no enabled email action", async () => {
  const fixture = await enquiryFixture();
  const tree = fixture.render();
  assert.ok(nodes(tree).some((node) => node.type === "button" && node.props.disabled));
  assert.equal(nodes(tree).filter((node) => node.type === "a").length, 0);
  assert.match(text(tree), /No personal information is requested here/);
});
test("selection enables the exact offering email and clearing removes the reference", async () => {
  const f = await enquiryFixture();
  const select = nodes(f.render()).find((n) => n.type === "select");
  select.props.onChange({ target: { value: "linkedin-optimization:standard" } });
  let tree = f.render();
  const link = nodes(tree).find((n) => n.type === "a");
  assert.equal(link.props.href, catalogue.serviceEnquiryHref("linkedin-optimization", "standard"));
  assert.equal(link.props.onClick, undefined);
  assert.equal(text(link).trim(), "Open email app");
  assert.match(text(tree), /does not send a message or confirm a booking/);
  select.props.onChange({ target: { value: "" } });
  assert.equal(nodes(f.render()).filter((n) => n.type === "a").length, 0);
});
test("preselected offering is catalogue-scoped and does not reflect invalid input", async () => {
  const f = await enquiryFixture(development, "resume-review");
  assert.equal(
    nodes(f.render()).find((n) => n.type === "select").props.value,
    "resume-review:standard",
  );
  const bad = await enquiryFixture(development, "SYNTHETIC_PRIVATE_TEXT");
  assert.equal(nodes(bad.render()).find((n) => n.type === "select").props.value, "");
  assert.doesNotMatch(text(bad.render()), /SYNTHETIC_PRIVATE_TEXT/);
  assert.match(source("routes/career-services.enquire.tsx"), /variant/);
});
test("production and development-mode builds never enable the email preview", async () => {
  for (const mode of [production, { DEV: false, PROD: true, MODE: "development" }]) {
    const fixture = await enquiryFixture(mode, "resume-creation");
    const tree = fixture.render();
    assert.equal(nodes(tree).filter((node) => node.type === "a").length, 0);
    assert.match(text(tree), /Enquiries are not publicly activated/);
    assert.ok(nodes(tree).some((node) => node.type === "button" && node.props.disabled));
  }
});
test("enquiry offers six choices and accurately discloses external email handling", async () => {
  const tree = (await enquiryFixture(development, "career-guidance")).render(),
    select = nodes(tree).find((n) => n.type === "select");
  assert.ok(nodes(tree).some((n) => n.type === "label" && n.props.htmlFor === select.props.id));
  assert.equal(nodes(tree).filter((n) => n.type === "option").length, 7);
  assert.match(text(tree), /your email provider handles delivery/);
  assert.match(text(tree), /WhatsApp channel is for broadcast updates, not service bookings/);
  assert.doesNotMatch(text(tree), /Enquiry sent|Booking confirmed|Payment received/);
});
test("service cards and details show approved local scope with commercial gates intact", async () => {
  const card = await load("components/services/ServiceCard.tsx", routeDefinitions);
  const detail = await load("components/services/ServiceDetail.tsx", {
    ...routeDefinitions,
    react: { useState: (initial) => [initial, () => {}] },
    "./ServiceCard": routeDefinitions["@/components/services/ServiceCard"],
  });
  for (const s of catalogue.services) {
    const tree = card.ServiceCard({ service: s });
    assert.match(text(tree), /Optional paid service · Local preview/);
    assert.match(text(tree), /₹/);
    const d = detail.ServiceDetail({ service: s });
    assert.match(text(d), /Approved scope/);
    assert.match(text(d), /Commercial activation remains disabled/);
    assert.ok(
      nodes(d).some(
        (n) =>
          n.type === "link" &&
          n.props.to === "/career-services/enquire" &&
          n.props.search.service === s.slug,
      ),
    );
  }
});
test("native FAQ controls preserve keyboard-accessible questions and explanations", async () => {
  const m = await load("components/services/ServiceCard.tsx", routeDefinitions),
    tree = m.ServiceFAQs({ items: catalogue.services[0].faqs });
  assert.equal(nodes(tree).filter((n) => n.type === "details").length, 3);
  assert.equal(nodes(tree).filter((n) => n.type === "summary").length, 3);
  assert.match(text(tree), /Employer systems/);
});
test("service preview links preserve fresh-document boundaries for the free private tools", async () => {
  const module = await load("routes/career-services.index.tsx", routeDefinitions);
  const tree = module.Route.component();
  for (const href of ["/tools/ats-resume-checker", "/tools/cover-letter-generator"])
    assert.ok(nodes(tree).some((node) => node.type === "a" && node.props.href === href));
  assert.equal(nodes(tree).filter((node) => node.type === "service-card").length, 5);
  assert.ok(
    nodes(tree).some((node) => node.type === "link" && node.props.to === "/interview-preparation"),
  );
  assert.doesNotMatch(JSON.stringify(tree), /in-hand-salary-calculator|\/dashboard/);
});
test("service trust copy preserves free applications and strong recruitment-scam warnings", async () => {
  const module = await load("components/services/ServiceCard.tsx", routeDefinitions);
  const copy = text(module.ServiceTrustNote());
  assert.match(copy, /Job applications, job alerts and existing free career tools remain free/);
  assert.match(copy, /never a condition of applying for a job/);
  assert.match(copy, /Never pay for a job offer/);
  assert.match(copy, /No interview, ATS score or employment outcome is guaranteed/);
});
test("public services forbid network, persistence and telemetry; only isolated checkout restores existing Auth", () => {
  const forbidden = new Set([
    "fetch",
    "XMLHttpRequest",
    "WebSocket",
    "sendBeacon",
    "localStorage",
    "sessionStorage",
    "indexedDB",
    "console",
    "supabase",
    "createServerFn",
    "useQuery",
    "useMutation",
    "getUserMedia",
    "MediaRecorder",
    "dangerouslySetInnerHTML",
    "eval",
  ]);
  const files = [
    ...["lib/services", "components/services"].flatMap((folder) =>
      readdirSync(new URL(folder, base))
        .filter((name) => /\.tsx?$/.test(name))
        .map((name) => `${folder}/${name}`),
    ),
    ...[
      "career-services.tsx",
      "career-services.index.tsx",
      "career-services.$service.tsx",
      "career-services.enquire.tsx",
      "career-services.policies.tsx",
    ].map((name) => `routes/${name}`),
  ];
  for (const file of files) {
    const code = source(file);
    const ast = ts.createSourceFile(
      file,
      code,
      ts.ScriptTarget.Latest,
      true,
      file.endsWith("tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    );
    function visit(node) {
      if (ts.isIdentifier(node)) {
        const isolatedAuthAdapter =
          file === "components/services/useServiceOrders.ts" && node.text === "supabase";
        assert.ok(
          !forbidden.has(node.text) || isolatedAuthAdapter,
          `${file}: forbidden runtime identifier ${node.text}`,
        );
      }
      ts.forEachChild(node, visit);
    }
    visit(ast);
    assert.doesNotMatch(
      code,
      /<input[^>]*type="(?:file|password)"|<iframe|api\.openai|checkout\.stripe|razorpay\.com/,
    );
    if (file !== "components/services/ServiceCheckout.tsx")
      assert.doesNotMatch(code, /<form|<input[^>]*type="(?:text|email)"|<textarea|onSubmit/);
  }
});
test("homepage service activation is development-gated and sitemap stays excluded", () => {
  assert.match(source("components/Header.tsx"), /localServiceNavigationAllowed\(import.meta.env\)/);
  assert.match(source("components/Footer.tsx"), /localServiceNavigationAllowed\(import.meta.env\)/);
  assert.match(
    source("components/services/ProfessionalServicesSection.tsx"),
    /if \(!localServiceNavigationAllowed\(import.meta.env\)\) return null/,
  );
  assert.ok(!source("routes/sitemap[.]xml.ts").includes("/career-services"));
  assert.match(source("lib/dashboard/model.ts"), /DASHBOARD_LIVE_ACCESS = false/);
});

test("six approved prices, delivery windows and revision allowances match the owner approval", () => {
  const offerings = catalogue.serviceOfferings();
  assert.deepEqual(
    plain(
      offerings.map((o) => [
        o.variant.title,
        o.variant.pricing.amountPaise,
        o.variant.deliveryWorkingDays,
        o.variant.revisions,
        o.variant.sessionMinutes,
      ]),
    ),
    [
      ["Fresher Resume Creation", 49900, [2, 3], { rounds: 2, kind: "revision" }, null],
      ["Experienced Resume Creation", 99900, [3, 4], { rounds: 2, kind: "revision" }, null],
      ["Resume Review & Optimization", 29900, [1, 2], { rounds: 1, kind: "clarification" }, null],
      ["LinkedIn Profile Optimization", 49900, [2, 3], { rounds: 2, kind: "revision" }, null],
      ["Portfolio Development", 199900, [5, 7], { rounds: 2, kind: "revision" }, null],
      ["1:1 Career Guidance", 39900, null, null, 30],
    ],
  );
  assert.deepEqual(plain(offerings.map((o) => catalogue.servicePriceLabel(o.service, o.variant))), [
    "₹499",
    "₹999",
    "₹299",
    "₹499",
    "₹1,999",
    "₹399",
  ]);
});
test("resume variants preserve the category URL and reject unrelated selections", () => {
  const s = catalogue.getService("resume-creation");
  assert.equal(s.variants.length, 2);
  assert.equal(catalogue.getVariant(s, "experienced").title, "Experienced Resume Creation");
  assert.equal(catalogue.getVariant(s, "standard"), undefined);
  assert.deepEqual(
    plain(
      catalogue.validateServiceSearch({
        service: s.slug,
        variant: "experienced",
        email: "fictional@example.invalid",
      }),
    ),
    { service: s.slug, variant: "experienced" },
  );
  assert.deepEqual(
    plain(catalogue.validateServiceSearch({ service: "career-guidance", variant: "experienced" })),
    { service: "career-guidance" },
  );
  assert.equal(catalogue.serviceEnquiryHref(s.slug, "standard"), undefined);
});
test("all required refund, correction, timing and rescheduling protections are retained", async () => {
  const p = await load("lib/services/policies.ts"),
    copy = p.servicePolicies.flatMap((s) => s.paragraphs).join(" ");
  for (const phrase of [
    "Enquiries are free",
    "written service scope and quotation must be accepted before payment",
    "Payment confirmation and receipt",
    "seven calendar days",
    "before work begins qualifies for a full refund",
    "fair assessment of completed work",
    "Undelivered services cancelled by Career Alerts qualify for a full refund",
    "Deficient or incomplete services qualify for correction or an appropriate refund",
    "initiated within 5–7 working days",
    "or sooner where legally required",
    "One free session rescheduling",
    "24 hours",
    "statutory consumer rights",
  ])
    assert.ok(copy.includes(phrase), phrase);
  assert.doesNotMatch(
    copy,
    /non-refundable deposit|cancellation fee|GSTIN|tax included|tax exclusive/i,
  );
});

test("approved revision policy uses the initial delivery window and preserves remaining included rounds", async () => {
  const policies = await load("lib/services/policies.ts");
  assert.equal(policies.policyRules.revisionRequestCalendarDays, 7);
  assert.equal(policies.policyRules.revisionWindowStart, "initial_delivery");
  assert.equal(policies.policyRules.redeliveryRestartsRevisionWindow, false);
  const revisionCopy = policies.servicePolicies
    .find((p) => p.id === "revisions")
    .paragraphs.join(" ");
  assert.match(revisionCopy, /seven calendar days of initial delivery/);
  assert.match(revisionCopy, /Re-delivery does not restart/);
  assert.match(
    revisionCopy,
    /remaining included revisions or clarifications within the original window/,
  );
  for (const slug of ["resume-creation", "linkedin-optimization", "portfolio-development"]) {
    const copy = catalogue
      .getService(slug)
      .faqs.map((f) => f.answer)
      .join(" ");
    assert.match(copy, /seven calendar days of initial delivery/);
    assert.match(copy, /remaining included revisions may be requested within the original window/);
  }
});

test("retained service detail preserves the initial-delivery policy and included allowances", () => {
  for (const file of ["components/services/ServiceDetail.tsx"]) {
    const copy = source(file).replace(/\s+/g, " ");
    assert.match(copy, /seven calendar days of initial delivery/);
    assert.match(copy, /Re-delivery does not restart this window/);
    assert.match(copy, /remaining included revisions/);
  }
  assert.deepEqual(plain(catalogue.serviceOfferings().map((o) => o.variant.revisions)), [
    { rounds: 2, kind: "revision" },
    { rounds: 2, kind: "revision" },
    { rounds: 1, kind: "clarification" },
    { rounds: 2, kind: "revision" },
    { rounds: 2, kind: "revision" },
    null,
  ]);
});
test("retention is a proposed manual policy without invented automation or backup guarantees", async () => {
  const p = await load("lib/services/policies.ts"),
    copy = p.servicePolicies.flatMap((s) => s.paragraphs).join(" ");
  assert.equal(p.policyRules.proposedWorkingDocumentRetentionDays, 30);
  assert.equal(p.policyRules.automatedRetentionEnforced, false);
  for (const phrase of [
    "30 days after completion",
    "legal retention requirements",
    "disclosed backup practices",
    "not an automated deletion feature",
    "must not be published without authorization",
    "not sold or used for unrelated marketing without appropriate consent",
    "Website-based document uploads remain disabled",
  ])
    assert.ok(copy.includes(phrase), phrase);
});
test("production and development-mode builds redact all approved price data", async () => {
  for (const env of [
    production,
    { DEV: false, PROD: true, MODE: "development" },
    { DEV: true, PROD: false, MODE: "staging" },
  ]) {
    const m = await load("lib/services/catalogue.ts", {}, { env });
    assert.equal(m.serviceOfferings().length, 6);
    for (const o of m.serviceOfferings()) {
      assert.equal(o.variant.pricing.amountPaise, null);
      assert.equal(m.servicePriceLabel(o.service, o.variant), m.ENQUIRE_PRICE_LABEL);
    }
  }
});
test("deactivated homepage service section renders nothing in every mode", async () => {
  for (const env of [development, production, { DEV: false, PROD: true, MODE: "development" }]) {
    const m = await load(
      "components/services/ProfessionalServicesSection.tsx",
      {
        ...routeDefinitions,
        "./ServiceCard": routeDefinitions["@/components/services/ServiceCard"],
      },
      { env },
    );
    const tree = m.ProfessionalServicesSection();
    assert.equal(tree, null);
  }
});
async function globalPreview(file, env) {
  return load(
    file,
    {
      ...routeDefinitions,
      react: { useEffect() {}, useState: (v) => [v, () => {}] },
      "lucide-react": {
        ...icons,
        ...Object.fromEntries(
          [
            "Briefcase",
            "Menu",
            "Moon",
            "Sun",
            "LogIn",
            "LogOut",
            "LayoutDashboard",
            "UserRound",
            "Instagram",
            "MessageCircle",
            "Twitter",
            "Youtube",
          ].map((n) => [n, "svg"]),
        ),
      },
      "@tanstack/react-router": {
        Link: "link",
        useNavigate: () => () => {},
        useRouterState: ({ select }) =>
          select({ location: { pathname: "/career-services/resume-creation" } }),
      },
      "@/lib/theme": { useTheme: () => ({ theme: "light", toggle() {} }) },
      "@/lib/auth": { useAuth: () => ({ user: null, isAdmin: false }) },
      "@/integrations/supabase/client": { supabase: {} },
      "@/lib/supabase-dev-guard": {
        getSupabaseRuntimeMode: () => ({ development: env.DEV === true }),
      },
      "@/components/ui/sheet": {
        Sheet: "sheet",
        SheetContent: "sheet-content",
        SheetTitle: "sheet-title",
        SheetTrigger: "sheet-trigger",
      },
      "@tanstack/react-query": { useQuery: () => ({ data: [] }) },
      "@/lib/job-queries": { categoryCountsQuery: {} },
    },
    { env },
  );
}
test("desktop and mobile service navigation stays absent while deactivated", async () => {
  for (const env of [development, production, { DEV: false, PROD: true, MODE: "development" }]) {
    const m = await globalPreview("components/Header.tsx", env),
      tree = m.Header(),
      links = nodes(tree).filter((n) => n.type === "link" && n.props.to === "/career-services");
    assert.equal(links.length, 0);
    for (const href of ["/tools/ats-resume-checker", "/tools/cover-letter-generator"])
      assert.ok(nodes(tree).some((n) => n.type === "a" && n.props.href === href));
  }
});
test("footer hides deactivated services and existing free tools stay native anchors", async () => {
  for (const env of [development, production]) {
    const m = await globalPreview("components/Footer.tsx", env),
      tree = m.Footer();
    assert.equal(
      nodes(tree).filter((n) => n.type === "link" && n.props.to === "/career-services").length,
      0,
    );
    for (const href of ["/tools/ats-resume-checker", "/tools/cover-letter-generator"])
      assert.ok(nodes(tree).some((n) => n.type === "a" && n.props.href === href));
  }
});
test("experienced resume selection changes visible scope, price and enquiry targeting", async () => {
  let selected;
  const m = await load("components/services/ServiceDetail.tsx", {
    ...routeDefinitions,
    "./ServiceCard": routeDefinitions["@/components/services/ServiceCard"],
    react: {
      useState(initial) {
        selected ??= initial;
        return [
          selected,
          (value) => {
            selected = value;
          },
        ];
      },
    },
  });
  const s = catalogue.getService("resume-creation");
  let tree = m.ServiceDetail({ service: s });
  assert.match(text(tree), /₹499/);
  const options = nodes(tree).filter((n) => n.type === "input" && n.props.type === "radio");
  assert.equal(options.length, 2);
  options[1].props.onChange();
  tree = m.ServiceDetail({ service: s });
  assert.match(text(tree), /₹999/);
  assert.match(text(tree), /Experience and achievement-focused content/);
  assert.ok(
    nodes(tree).some(
      (n) =>
        n.type === "link" &&
        n.props.to === "/career-services/enquire" &&
        n.props.search.variant === "experienced",
    ),
  );
  const f = await enquiryFixture(development, s.slug, "experienced");
  assert.equal(
    new URL(nodes(f.render()).find((n) => n.type === "a").props.href).searchParams.get("subject"),
    "Experienced Resume Creation",
  );
});
test("production SSR payload and HTML contain no catalogue amounts", async () => {
  const env = production,
    options = (await load("routes/career-services.$service.tsx", routeDefinitions, { env })).Route;
  const root = createRootRoute({ component: () => React.createElement(Outlet) });
  const parent = createRoute({
    getParentRoute: () => root,
    path: "/career-services",
    component: () => React.createElement(Outlet),
    headers: seo.servicePreviewHeaders,
  });
  const detail = createRoute({
    getParentRoute: () => parent,
    path: "$service",
    loader: ({ params }) => plain(options.loader({ params })),
    component: () => React.createElement("p", null, "Service preview"),
  });
  const response = await createRequestHandler({
    createRouter: () =>
      createRouter({ routeTree: root.addChildren([parent.addChildren([detail])]), isServer: true }),
    request: new Request("http://127.0.0.1:8080/career-services/resume-creation"),
  })(defaultRenderHandler);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("X-Robots-Tag"), "noindex, nofollow");
  assert.doesNotMatch(await response.text(), /49900|99900|29900|199900|39900|₹/);
});
test("privacy and terms disclose deactivation while recruitment warnings remain intact", () => {
  const privacy = source("routes/privacy.tsx").replace(/\s+/g, " "),
    terms = source("routes/terms.tsx").replace(/\s+/g, " "),
    warning = source("components/ScamWarning.tsx").replace(/\s+/g, " ");
  for (const phrase of [
    "Professional Career Services are temporarily deactivated",
    "Deactivation does not delete",
    "existing access controls",
    "Existing account and free career-tool privacy protections remain unchanged",
  ])
    assert.ok(privacy.includes(phrase), phrase);
  for (const phrase of [
    "Professional Career Services are temporarily deactivated",
    "does not accept new service enquiries",
    "existing free career tools remain free",
    "requires separately approved scope",
  ])
    assert.ok(terms.includes(phrase), phrase);
  assert.match(warning, /No genuine employer asks you to pay money to get a job/);
  assert.match(warning, /Never share bank details, OTPs/);
  assert.match(warning, /never a condition of applying for a job/);
  assert.match(
    source("routes/editorial-policy.tsx"),
    /does not sell jobs or charge for job applications/,
  );
});
test("portfolio exclusions and guidance scope contain no invented tax or expanded service commitments", () => {
  const portfolio = catalogue.getService("portfolio-development"),
    guidance = catalogue.getService("career-guidance");
  assert.match(
    portfolio.exclusions.join(" "),
    /Domain registration, hosting and advanced custom features are excluded and quoted separately/,
  );
  assert.equal(guidance.variants[0].sessionMinutes, 30);
  assert.equal(guidance.variants[0].revisions, null);
  for (const o of catalogue.serviceOfferings()) assert.equal(o.variant.pricing.taxDisclosure, null);
  assert.match(guidance.exclusions.join(" "), /No employment, interview or referral guarantees/);
  assert.ok(!source("routes/sitemap[.]xml.ts").includes("/career-services"));
});
