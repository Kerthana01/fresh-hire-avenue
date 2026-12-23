import assert from "node:assert/strict";
import { after, test } from "node:test";
import { loadAdvertising } from "./test-support.mjs";

const originalFetch = globalThis.fetch;
let requests = 0;
globalThis.fetch = () => {
  requests++;
  throw Error("Advertising tests forbid network");
};
after(() => {
  globalThis.fetch = originalFetch;
  assert.equal(requests, 0);
});
const config = await loadAdvertising("lib/advertising/config.ts");
const policy = await loadAdvertising("lib/advertising/policy.ts");
const consent = await loadAdvertising("lib/advertising/consent.client.ts");
const runtime = await loadAdvertising("lib/advertising/adsense.client.ts");
const candidate = {
  environment: { PROD: true, DEV: false, MODE: "production" },
  hostname: "careeralerts.co.in",
  pathname: "/jobs/synthetic-review-fixture",
  hasSearch: false,
  responseStatus: 200,
  placement: "job-description",
  content: {
    status: "ready",
    substantive: true,
    published: true,
    reviewed: true,
    articleBreakCount: 1,
    itemCount: 8,
  },
  session: "anonymous",
  consent: { status: "granted", verified: true, expiresAt: 2000 },
  now: 1000,
};
// Clearly synthetic configuration for pure tests; never used by an SDK.
const proposed = {
  serverActivated: true,
  emergencyDisabled: false,
  publisherVerified: true,
  accountApproved: true,
  runtimePrivacyVerified: true,
  publisherId: "ca-pub-0000000000000000",
  slots: { "job-description": "0000000000" },
};
test("all live, analytics and reporting release locks are disabled and configuration is frozen", () => {
  assert.equal(config.LIVE_ADVERTISING_RELEASED, false);
  assert.equal(config.ANALYTICS_RELEASED, false);
  assert.equal(config.EXTERNAL_ERROR_REPORTING_RELEASED, false);
  assert.equal(config.advertisingConfig.serverActivated, false);
  assert.equal(config.advertisingConfig.emergencyDisabled, true);
  assert.equal(config.advertisingConfig.publisherId, "");
  assert.ok(Object.isFrozen(config.advertisingConfig));
  assert.ok(Object.isFrozen(config.advertisingConfig.slots));
});
test("even satisfied future prerequisites cannot activate live advertising", () => {
  assert.equal(policy.advertisingBlockReason(candidate, proposed), null);
  assert.equal(policy.canRequestLiveAdvertising(candidate, proposed), false);
  assert.equal(runtime.requestAdvertising(candidate), false);
});
for (const [name, patch, reason] of [
  ["development", { environment: { DEV: true, PROD: false, MODE: "development" } }, "environment"],
  [
    "development production build",
    { environment: { PROD: true, MODE: "development" } },
    "environment",
  ],
  ["staging", { environment: { PROD: true, MODE: "staging" } }, "environment"],
  ["missing mode", { environment: { PROD: true } }, "environment"],
  ["unapproved hostname", { hostname: "other.example.invalid" }, "environment"],
  ["unknown session", { session: "unknown" }, "session"],
  ["authenticated session", { session: "authenticated" }, "session"],
  ["unknown consent", { consent: { status: "unknown" } }, "consent"],
  ["rejected consent", { consent: { status: "rejected" } }, "consent"],
  ["expired consent", { consent: { status: "expired" } }, "consent"],
  ["stale grant", { consent: { status: "granted", verified: true, expiresAt: 1000 } }, "consent"],
  [
    "unverified grant",
    { consent: { status: "granted", verified: false, expiresAt: 2000 } },
    "consent",
  ],
  ["query string", { hasSearch: true }, "content"],
  ["HTTP error", { responseStatus: 500 }, "content"],
  ["redirect", { responseStatus: 302 }, "content"],
  ["unapproved route", { pathname: "/contact" }, "content"],
  ["loading content", { content: { ...candidate.content, status: "loading" } }, "content"],
  ["empty content", { content: { ...candidate.content, status: "empty" } }, "content"],
  ["error content", { content: { ...candidate.content, status: "error" } }, "content"],
  ["thin content", { content: { ...candidate.content, substantive: false } }, "content"],
  ["unreviewed content", { content: { ...candidate.content, reviewed: false } }, "content"],
  ["draft job", { content: { ...candidate.content, published: false } }, "content"],
])
  test("fail closed: " + name, () => {
    const context = { ...candidate, ...patch };
    assert.equal(policy.advertisingBlockReason(context, proposed), reason);
    assert.equal(policy.canRequestLiveAdvertising(context, proposed), false);
    assert.equal(runtime.requestAdvertising(context), false);
  });
for (const [name, patch, reason] of [
  ["server off", { serverActivated: false }, "server-disabled"],
  ["emergency off switch", { emergencyDisabled: true }, "emergency-disabled"],
  ["unknown emergency configuration", { emergencyDisabled: undefined }, "emergency-disabled"],
  ["missing publisher", { publisherId: "" }, "configuration"],
  ["malformed publisher", { publisherId: "not-a-publisher" }, "configuration"],
  ["unverified publisher", { publisherVerified: false }, "configuration"],
  ["account not approved", { accountApproved: false }, "account-approval"],
  ["privacy review missing", { runtimePrivacyVerified: undefined }, "privacy-review"],
  ["missing slot", { slots: {} }, "configuration"],
  ["invalid slot", { slots: { "job-description": "download-now" } }, "configuration"],
])
  test("configuration guard: " + name, () => {
    assert.equal(policy.advertisingBlockReason(candidate, { ...proposed, ...patch }), reason);
  });
test("homepage cannot pass live prerequisites until newsletter isolation is reviewed", () => {
  assert.equal(
    policy.advertisingBlockReason(
      { ...candidate, pathname: "/", placement: "home-content" },
      { ...proposed, slots: { "home-content": "0000000000" } },
    ),
    "newsletter-isolation",
  );
});
const excluded = [
  "/tools/ats-resume-checker",
  "/tools/in-hand-salary-calculator",
  "/tools/cover-letter-generator",
  "/dashboard",
  "/dashboard/profile",
  "/auth",
  "/auth/callback",
  "/admin",
  "/admin/jobs",
  "/career-services",
  "/career-services/enquire",
  "/privacy",
  "/terms",
  "/disclaimer",
  "/interview-preparation",
  "/interview-preparation/hr",
  "/interview-preparation/technical/javascript",
  "/interview-preparation/aptitude",
  "/interview-preparation/mock-interview",
  "/interview-preparation/guides/answer-with-star",
  "/company/example/unknown",
  "/categories/it",
  "/unknown",
  "/jobs/",
  "/JOBS/test",
  "/jobs/%74est",
  "//jobs/test",
  "/jobs/test?resume=private",
  "/jobs/%",
  "/jobs/a/b",
];
test("only explicit placement patterns exist; all protected and unapproved paths are excluded", () => {
  for (const path of excluded) assert.equal(policy.placementForPath(path), null, path);
  assert.equal(policy.placementForPath("/"), "home-content");
  assert.equal(policy.placementForPath("/jobs"), "job-results");
  assert.equal(policy.placementForPath(candidate.pathname), "job-description");
  assert.equal(policy.placementForPath("/company/example"), "company-content");
  assert.equal(policy.placementForPath("/blog/example"), "blog-article");
});
const preview = {
  ...candidate,
  environment: { DEV: true, PROD: false, MODE: "development" },
  hostname: "127.0.0.1",
};
test("local preview is inert, anonymous and restricted to populated successful documents", () => {
  assert.equal(policy.canPreviewAdvertisement(preview), true);
  for (const patch of [
    { session: "unknown" },
    { session: "authenticated" },
    { hasSearch: true },
    { content: { status: "empty", substantive: false } },
    { hostname: "careeralerts.co.in" },
    { environment: { DEV: false, PROD: true, MODE: "development" } },
    { responseStatus: 404 },
  ])
    assert.equal(policy.canPreviewAdvertisement({ ...preview, ...patch }), false);
  for (const path of excluded)
    assert.equal(policy.canPreviewAdvertisement({ ...preview, pathname: path }), false);
});
test("no real CMP approval or storage is simulated, and non-finite consent timestamps fail closed", () => {
  assert.equal(consent.getAdvertisingConsent().status, "unknown");
  for (const value of [NaN, Infinity, -Infinity]) {
    assert.equal(
      consent.hasValidAdvertisingConsent(
        { status: "granted", verified: true, expiresAt: value },
        0,
      ),
      false,
    );
    assert.equal(consent.hasValidAdvertisingConsent(candidate.consent, value), false);
  }
});
test("a contaminated document is discarded, not cleaned by removing script elements", () => {
  const replaced = [];
  const win = {
    location: { pathname: "/auth", search: "", hash: "", replace: (path) => replaced.push(path) },
  };
  assert.equal(
    runtime.discardLegacyAdvertisingEnvironment(win, { querySelector: () => ({}) }),
    true,
  );
  assert.deepEqual(replaced, ["/auth"]);
  assert.equal(
    runtime.discardLegacyAdvertisingEnvironment(win, { querySelector: () => null }),
    false,
  );
  assert.equal(replaced.length, 1);
});
