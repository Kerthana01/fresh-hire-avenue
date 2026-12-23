import assert from "node:assert/strict";
import { test } from "node:test";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import { loadAdvertising } from "./test-support.mjs";

const plan = await loadAdvertising("lib/advertising/placements.ts");
const config = await loadAdvertising("lib/advertising/config.ts");
const policy = await loadAdvertising("lib/advertising/policy.ts");
const context = {
  environment: { DEV: false, PROD: true, MODE: "production" },
  hostname: "careeralerts.co.in",
  pathname: "/jobs/fictional-listing",
  hasSearch: false,
  responseStatus: 200,
  placement: "job-description",
  position: 1,
  content: {
    status: "ready",
    substantive: true,
    published: true,
    reviewed: true,
    articleBreakCount: 3,
  },
  session: "anonymous",
  consent: { status: "granted", verified: true, expiresAt: 2000 },
  now: 1000,
};
const configured = {
  serverActivated: true,
  emergencyDisabled: false,
  publisherVerified: true,
  accountApproved: true,
  runtimePrivacyVerified: true,
  publisherId: "ca-pub-0000000000000000",
  slots: { "job-description": "0000000000" },
};
const words = (n) => Array(n).fill("fictional").join(" ");
const plain = (v) => JSON.parse(JSON.stringify(v));

test("feed budgets count visible items, retain tail content and never exceed three", () => {
  for (const [n, expected] of [
    [0, 0],
    [1, 0],
    [6, 0],
    [7, 0],
    [8, 1],
    [13, 1],
    [14, 2],
    [19, 2],
    [20, 3],
    [1000, 3],
  ])
    assert.equal(plan.feedPlacementBudget(n), expected);
  for (const [n, expected] of [
    [0, 0],
    [5, 0],
    [6, 1],
    [12, 2],
    [18, 3],
  ])
    assert.equal(plan.feedPlacementBudget(n, true), expected);
  for (const n of [undefined, null, NaN, Infinity, -1, 8.2, "20", 100001])
    assert.equal(plan.feedPlacementBudget(n), 0);
});
test("article breaks require text and multiple sections between ads and after the last ad", () => {
  const sections = Array(7).fill(words(225));
  const breaks = plain(plan.articleAdBreaks(sections));
  assert.deepEqual(
    breaks.map((b) => b.afterSection),
    [1, 3, 5],
  );
  assert.deepEqual(
    breaks.map((b) => b.position),
    [1, 2, 3],
  );
  assert.deepEqual(
    breaks.map((b) => b.wordsBefore),
    [450, 900, 1350],
  );
  assert.equal(plan.articleAdBreaks(Array(30).fill(words(225))).length, 3);
  for (const sections of [
    [],
    [words(3000)],
    [words(100), words(100)],
    [words(225), words(225), words(199)],
  ])
    assert.equal(plan.articleAdBreaks(sections).length, 0);
  assert.equal(
    plan.articleWordCount(
      "<script>" + words(1000) + "</script><!-- ignored --><p>Useful career text</p>",
    ),
    3,
  );
});
test("display, in-feed and in-article mappings have independently configurable numbered slots", () => {
  assert.equal(plan.manualFormat("home-content", 1), "in-feed");
  assert.equal(plan.manualFormat("home-content", 2), "display");
  assert.equal(plan.manualFormat("company-content"), "in-feed");
  assert.equal(plan.manualFormat("blog-article"), "in-article");
  assert.equal(config.manualSlotKey("job-description", 1), "job-description");
  assert.equal(config.manualSlotKey("job-description", 2), "job-description:2");
  assert.equal(
    policy.advertisingBlockReason({ ...context, position: 2 }, configured),
    "configuration",
  );
  const ready = {
    ...configured,
    slots: { ...configured.slots, "job-description:2": "1111111111" },
  };
  assert.equal(policy.advertisingBlockReason({ ...context, position: 2 }, ready), null);
  assert.equal(policy.canRequestLiveAdvertising({ ...context, position: 2 }, ready), false);
});
test("all public content families enforce density, canonical paths and a fourth-slot denial", () => {
  for (const [pathname, placement, content] of [
    ["/", "home-content", { itemCount: 18 }],
    ["/jobs", "job-results", { itemCount: 20 }],
    ["/company/fictional", "company-content", { itemCount: 20 }],
    ["/jobs/fictional", "job-description", { articleBreakCount: 3 }],
    ["/blog/fictional", "blog-article", { articleBreakCount: 3 }],
  ]) {
    const preview = {
      ...context,
      pathname,
      placement,
      environment: { DEV: true, PROD: false, MODE: "development" },
      hostname: "127.0.0.1",
      content: { ...context.content, ...content },
    };
    for (const position of [1, 2, 3])
      assert.equal(policy.canPreviewAdvertisement({ ...preview, position }), true);
    for (const position of [0, 4, -1, 1.5])
      assert.equal(policy.canPreviewAdvertisement({ ...preview, position }), false);
    assert.equal(policy.canPreviewAdvertisement({ ...preview, hasSearch: true }), false);
    assert.equal(policy.canPreviewAdvertisement({ ...preview, session: "authenticated" }), false);
  }
  for (const pathname of [
    "/contact",
    "/api/contact",
    "/blog",
    "/blog/",
    "/blog/%66ictional",
    "/company/fixture/unknown",
    "/advertising-preview",
    "/tools/resume-builder",
    "/dashboard",
    "/auth",
    "/admin",
    "/career-services",
    "/interview-preparation/mock-interview",
  ])
    assert.equal(policy.placementForPath(pathname), null);
});
test("unpublished or unreviewed blog content cannot show even an inert placement", () => {
  const preview = {
    ...context,
    environment: { DEV: true, PROD: false, MODE: "development" },
    hostname: "127.0.0.1",
    pathname: "/blog/fictional",
    placement: "blog-article",
  };
  for (const patch of [
    { published: false },
    { reviewed: false },
    { articleBreakCount: undefined },
    { articleBreakCount: NaN },
    { substantive: false },
    { status: "error" },
  ])
    assert.equal(
      policy.canPreviewAdvertisement({ ...preview, content: { ...context.content, ...patch } }),
      false,
    );
});
test("all official Auto Ads formats are independently off and immutable; 10 minutes is only an account recommendation", () => {
  assert.equal(config.AUTO_ADVERTISING_RELEASED, false);
  assert.equal(config.autoAdvertisingConfig.enabled, false);
  assert.equal(config.autoAdvertisingConfig.vignette.frequencyMinutes, 10);
  assert.equal(config.autoAdvertisingConfig.vignette.additionalTriggersEnabled, false);
  for (const format of ["vignette", "anchor", "sideRail"]) {
    assert.equal(config.autoAdvertisingConfig[format].enabled, false);
    assert.ok(Object.isFrozen(config.autoAdvertisingConfig[format]));
    assert.equal(
      policy.canRequestAutoAdvertising(context, configured, config.autoAdvertisingConfig, format),
      false,
    );
  }
});
const auto = {
  enabled: true,
  accountSettingsVerified: true,
  pageExclusionsVerified: true,
  essentialActionsReviewed: true,
  vignette: { enabled: true, frequencyMinutes: 10, additionalTriggersEnabled: false },
  anchor: { enabled: true },
  sideRail: { enabled: true },
};
const navigation = {
  destinationPath: "/jobs/another-fictional",
  reviewedPublicContent: true,
  essentialAction: false,
};
test("satisfying Auto Ads prerequisites never releases provider code", () => {
  for (const format of ["vignette", "anchor", "sideRail"]) {
    assert.equal(
      policy.autoAdvertisingBlockReason(context, configured, auto, format, navigation),
      null,
    );
    assert.equal(
      policy.canRequestAutoAdvertising(context, configured, auto, format, navigation),
      false,
    );
    assert.equal(
      policy.autoAdvertisingBlockReason(
        context,
        configured,
        { ...auto, [format]: { ...auto[format], enabled: false } },
        format,
        navigation,
      ),
      "auto-disabled",
    );
  }
  for (const patch of [
    { accountSettingsVerified: false },
    { pageExclusionsVerified: false },
    { essentialActionsReviewed: false },
  ])
    assert.equal(
      policy.autoAdvertisingBlockReason(
        context,
        configured,
        { ...auto, ...patch },
        "vignette",
        navigation,
      ),
      "auto-review",
    );
});
test("vignettes cannot target essential, unreviewed or excluded destinations or aggressive timing", () => {
  for (const nav of [
    undefined,
    { ...navigation, essentialAction: true },
    { ...navigation, reviewedPublicContent: false },
    ...[
      "/auth",
      "/contact",
      "/tools/ats-resume-checker",
      "/career-services/checkout",
      "/dashboard",
    ].map((destinationPath) => ({ ...navigation, destinationPath })),
  ])
    assert.equal(
      policy.autoAdvertisingBlockReason(context, configured, auto, "vignette", nav),
      "essential-navigation",
    );
  for (const frequencyMinutes of [0, 1, 9, 10.1, 61, NaN, Infinity])
    assert.equal(
      policy.autoAdvertisingBlockReason(
        context,
        configured,
        { ...auto, vignette: { ...auto.vignette, frequencyMinutes } },
        "vignette",
        navigation,
      ),
      "vignette-settings",
    );
  assert.equal(
    policy.autoAdvertisingBlockReason(
      context,
      configured,
      { ...auto, vignette: { ...auto.vignette, additionalTriggersEnabled: true } },
      "vignette",
      navigation,
    ),
    "vignette-settings",
  );
});
test("each format renders a labelled, responsive, non-interactive local placeholder", async () => {
  const m = await loadAdvertising("components/advertising/AdPlaceholder.tsx", {
    definitions: { "react/jsx-runtime": jsxRuntime },
  });
  for (const format of ["display", "in-feed", "in-article"]) {
    const html = renderToStaticMarkup(
      React.createElement(m.AdPlaceholder, { format, position: 2 }),
    );
    assert.match(html, /Advertisement · Local preview/);
    assert.match(html, new RegExp('data-ad-format="' + format + '"'));
    assert.match(html, /data-ad-position="2"/);
    assert.doesNotMatch(html, /<(?:script|iframe|ins|a|button|input|img)\b|tabindex|onclick/i);
  }
});

test("layout review route returns not-found outside the exact development origin and never enters production", async () => {
  for (const [env, href, permitted] of [
    [
      { DEV: true, PROD: false, MODE: "development" },
      "http://127.0.0.1:8080/advertising-preview",
      true,
    ],
    [
      { DEV: true, PROD: false, MODE: "development" },
      "http://localhost:8080/advertising-preview",
      false,
    ],
    [
      { DEV: true, PROD: false, MODE: "development" },
      "http://127.0.0.1:9090/advertising-preview",
      false,
    ],
    [
      { DEV: true, PROD: false, MODE: "development" },
      "https://careeralerts.co.in/advertising-preview",
      false,
    ],
    [
      { DEV: false, PROD: true, MODE: "production" },
      "http://127.0.0.1:8080/advertising-preview",
      false,
    ],
    [
      { DEV: false, PROD: true, MODE: "development" },
      "http://127.0.0.1:8080/advertising-preview",
      false,
    ],
    [{ DEV: true, MODE: "development" }, "http://127.0.0.1:8080/advertising-preview", false],
  ]) {
    const m = await loadAdvertising("routes/advertising-preview.tsx", {
      env,
      definitions: {
        "react/jsx-runtime": jsxRuntime,
        "@/components/advertising/AdPlaceholder": { AdPlaceholder: () => null },
        "@tanstack/react-router": {
          createFileRoute: () => (options) => options,
          notFound: () => new Error("NOT_FOUND_404"),
        },
      },
    });
    if (permitted) assert.doesNotThrow(() => m.Route.beforeLoad({ location: { href } }));
    else assert.throws(() => m.Route.beforeLoad({ location: { href } }), /NOT_FOUND_404/);
    assert.ok(
      m.Route.head().meta.some(
        (meta) => meta.name === "robots" && meta.content === "noindex, nofollow",
      ),
    );
  }
});
test("shared job grid preserves all cards and spaces ads between complete groups, with no empty SSR rows", async () => {
  const definitions = {
    "react/jsx-runtime": jsxRuntime,
    react: React,
    "@/components/JobCard": {
      JobCard: ({ job }) => React.createElement("article", { "data-job": job.slug }, job.slug),
    },
    "./AdSlot": {
      AdSlot: ({ position }) =>
        React.createElement("aside", { "data-test-position": position }, "Advertisement"),
    },
  };
  const m = await loadAdvertising("components/advertising/AdvertisingJobGrid.tsx", { definitions });
  for (const [n, expected] of [
    [0, 0],
    [1, 1],
    [7, 1],
    [8, 2],
    [14, 2],
    [20, 3],
    [36, 3],
  ]) {
    const jobs = Array.from({ length: n }, (_, i) => ({ slug: "fictional-" + i }));
    const html = renderToStaticMarkup(
      React.createElement(m.AdvertisingJobGrid, { jobs, placement: "job-results" }),
    );
    assert.equal((html.match(/data-job=/g) ?? []).length, n);
    assert.equal((html.match(/data-test-position=/g) ?? []).length, expected);
    if (expected)
      assert.ok(html.indexOf('data-job="fictional-0"') < html.indexOf('data-test-position="1"'));
  }
  const hidden = await loadAdvertising("components/advertising/AdvertisingJobGrid.tsx", {
    definitions: { ...definitions, "./AdSlot": { AdSlot: () => null } },
  });
  const html = renderToStaticMarkup(
    React.createElement(hidden.AdvertisingJobGrid, {
      jobs: Array.from({ length: 20 }, (_, i) => ({ slug: "fictional-" + i })),
      placement: "company-content",
    }),
  );
  assert.equal((html.match(/<div/g) ?? []).length, 1);
});
