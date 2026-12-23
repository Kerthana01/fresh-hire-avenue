import assert from "node:assert/strict";
import { test } from "node:test";
import * as jsxRuntime from "react/jsx-runtime";
import { loadAdvertising } from "./test-support.mjs";

const policy = await loadAdvertising("lib/advertising/policy.ts");
const plan = await loadAdvertising("lib/advertising/placements.ts");
const config = await loadAdvertising("lib/advertising/config.ts");
const environment = { DEV: true, PROD: false, MODE: "development" };
const context = {
  environment,
  hostname: "127.0.0.1",
  pathname: "/jobs",
  hasSearch: false,
  responseStatus: 200,
  placement: "job-results",
  position: 1,
  content: { status: "ready", substantive: true, itemCount: 1, previewPlacementCount: 1 },
  session: "authenticated",
  administrator: true,
  consent: { status: "unknown" },
  now: 1000,
};
const words = (count) => Array(count).fill("Example").join(" ");

test("local public-page placeholders allow a restored administrator, never ordinary or unknown sessions", () => {
  assert.equal(policy.canPreviewAdvertisement(context), true);
  for (const patch of [
    { administrator: false },
    { administrator: undefined },
    { session: "unknown" },
    { hostname: "careeralerts.co.in" },
    { hasSearch: true },
    { responseStatus: 404 },
    { environment: { DEV: false, PROD: true, MODE: "production" } },
    { environment: { DEV: true, PROD: true, MODE: "development" } },
  ])
    assert.equal(policy.canPreviewAdvertisement({ ...context, ...patch }), false);
  assert.equal(
    policy.canPreviewAdvertisement({ ...context, session: "anonymous", administrator: false }),
    true,
  );
});

test("preview budgets reject invalid counts, empty content and protected routes even for administrators", () => {
  for (const count of [0, 4, -1, NaN, Infinity, 1.5, "3"])
    assert.equal(
      policy.canPreviewAdvertisement({
        ...context,
        content: { ...context.content, previewPlacementCount: count },
      }),
      false,
    );
  for (const patch of [
    { substantive: false },
    { status: "loading" },
    { status: "empty" },
    { status: "error" },
  ])
    assert.equal(
      policy.canPreviewAdvertisement({ ...context, content: { ...context.content, ...patch } }),
      false,
    );
  for (const pathname of [
    "/auth",
    "/admin",
    "/dashboard",
    "/contact",
    "/career-services/checkout",
    "/tools/ats-resume-checker",
    "/tools/in-hand-salary-calculator",
    "/tools/cover-letter-generator",
    "/interview-preparation/mock-interview",
  ])
    assert.equal(policy.canPreviewAdvertisement({ ...context, pathname }), false);
});

test("editorial previews may show inert placeholders to administrators without publishing drafts", () => {
  const draft = {
    ...context,
    pathname: "/blog/example",
    placement: "blog-article",
    content: { ...context.content, published: false, reviewed: false, editorialPreview: true },
  };
  assert.equal(policy.canPreviewAdvertisement(draft), true);
  assert.equal(policy.canPreviewAdvertisement({ ...draft, session: "anonymous" }), false);
  assert.equal(
    policy.canPreviewAdvertisement({
      ...draft,
      content: { ...draft.content, editorialPreview: false },
    }),
    false,
  );
  assert.equal(
    policy.canPreviewAdvertisement({
      ...draft,
      pathname: "/jobs/example",
      placement: "job-description",
    }),
    false,
  );
  assert.equal(draft.content.published, false);
  assert.equal(draft.content.reviewed, false);
  assert.equal(policy.canRequestLiveAdvertising(draft, config.advertisingConfig), false);
  assert.equal(config.LIVE_ADVERTISING_RELEASED, false);
});

test("compact preview feed plans fit real nonempty feeds and never exceed three", () => {
  for (const [count, expected] of [
    [0, 0],
    [1, 1],
    [7, 1],
    [8, 2],
    [15, 2],
    [16, 3],
    [100, 3],
  ]) {
    const breaks = plan.previewFeedBreaks(count);
    assert.equal(breaks.length, expected);
    assert.ok(breaks.every((entry) => entry.afterItem >= 0 && entry.afterItem < count));
    assert.equal(new Set(breaks.map((entry) => entry.afterItem)).size, expected);
  }
  assert.equal(plan.feedPlacementBudget(1), 0);
  for (const count of [-1, NaN, Infinity, 1.5])
    assert.equal(plan.previewFeedBreaks(count).length, 0);
});

test("only harmless job-list pagination may bypass local preview query exclusion, never live exclusion", () => {
  assert.equal(plan.isPreviewPagination("?sort=newest&page=1", "job-results"), true);
  for (const search of [
    "?q=personal",
    "?page=1&q=personal",
    "?page=0",
    "?page=1&page=2",
    "?sort=unknown",
    "?returnTo=/dashboard",
  ])
    assert.equal(plan.isPreviewPagination(search, "job-results"), false);
  assert.equal(plan.isPreviewPagination("?page=1", "blog-article"), false);
  const paged = { ...context, hasSearch: true, previewPagination: true };
  assert.equal(policy.canPreviewAdvertisement(paged), true);
  assert.equal(
    policy.canPreviewAdvertisement({ ...paged, placement: "home-content", pathname: "/" }),
    false,
  );
  const production = {
    ...paged,
    environment: { DEV: false, PROD: true, MODE: "production" },
    hostname: "careeralerts.co.in",
    session: "anonymous",
    content: { ...context.content, itemCount: 20, reviewed: true },
  };
  const configured = {
    serverActivated: true,
    emergencyDisabled: false,
    publisherVerified: true,
    accountApproved: true,
    runtimePrivacyVerified: true,
    publisherId: "ca-pub-0000000000000000",
    slots: { "job-results": "0000000000" },
  };
  assert.equal(policy.advertisingBlockReason(production, configured), "content");
});

test("compact article previews use complete sections and retain a substantive tail", () => {
  assert.equal(plan.previewArticleBreaks([]).length, 0);
  assert.equal(plan.previewArticleBreaks([words(1000)]).length, 0);
  assert.equal(plan.previewArticleBreaks([words(19), words(20)]).length, 0);
  assert.equal(plan.previewArticleBreaks([words(20), words(20)]).length, 1);
  assert.equal(plan.previewArticleBreaks(Array(6).fill(words(20))).length, 1);
  assert.equal(plan.previewArticleBreaks([words(60), words(60)]).length, 1);
  const sections = Array(10).fill(words(100));
  const breaks = plan.previewArticleBreaks(sections);
  assert.equal(breaks.length, 3);
  assert.ok(breaks.every((entry) => entry.afterSection < sections.length - 1));
  assert.equal(plan.articleAdBreaks([words(60), words(60)]).length, 0);
});

test("the mounted AdSlot consumes verified admin state without allowing unknown, ordinary or production sessions", async () => {
  for (const [auth, env, visible] of [
    [{ loading: false, user: { id: "fictional" }, isAdmin: true }, environment, true],
    [{ loading: true, user: { id: "fictional" }, isAdmin: true }, environment, false],
    [{ loading: false, user: { id: "fictional" }, isAdmin: false }, environment, false],
    [
      { loading: false, user: { id: "fictional" }, isAdmin: true },
      { DEV: false, PROD: true, MODE: "production" },
      false,
    ],
  ]) {
    const module = await loadAdvertising("components/advertising/AdSlot.tsx", {
      env,
      globals: { window: { location: { hostname: "127.0.0.1" } } },
      definitions: {
        "react/jsx-runtime": jsxRuntime,
        react: { useState: () => [true, () => {}], useEffect: () => {} },
        "@/lib/auth": { useAuth: () => auth },
        "@tanstack/react-router": {
          useRouterState: ({ select }) =>
            select({ location: { pathname: "/jobs", searchStr: "" } }),
        },
        "./AdPlaceholder": { AdPlaceholder: "aside" },
      },
    });
    assert.equal(
      module.AdSlot({ placement: context.placement, content: context.content }) !== null,
      visible,
    );
  }
});
