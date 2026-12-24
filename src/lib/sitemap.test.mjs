// Synthetic offline requests only. No hosted database or credentials are used.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import { loadBlog, development, production } from "./blog/test-support.mjs";

const origin = "https://vaaotbjrtndrtijfsfqs.supabase.co";
const project = "vaaotbjrtndrtijfsfqs";
const key = "sb_publishable_offline_sitemap_only";
const flags = {
  ...development,
  SSR: true,
  VITE_SUPABASE_URL: origin,
  VITE_SUPABASE_PROJECT_ID: project,
  VITE_SUPABASE_PUBLISHABLE_KEY: key,
};
const jwt = (role, ref = project) =>
  ["e30", Buffer.from(JSON.stringify({ role, ref })).toString("base64url"), "offline"].join(".");

async function reader({ env = flags, processEnv = {}, sdk = createClient, transport } = {}) {
  const requests = [];
  const module = await loadBlog("lib/sitemap-client.server.ts", {
    env,
    globals: {
      process: { env: processEnv },
      atob,
      AbortSignal,
      console: { debug() {} },
      fetch: async (input, init) => {
        const request = new Request(input, init);
        requests.push(request);
        return transport
          ? transport(request)
          : Response.json([], { headers: { "Content-Range": "*/0" } });
      },
    },
    definitions: { "@supabase/supabase-js": { createClient: sdk } },
  });
  return { module, requests };
}

test("sitemap public reader works without privileged credentials and uses anonymous REST reads", async () => {
  const { module, requests } = await reader();
  const client = module.sitemapReadClient();
  assert.equal((await client.from("jobs").select("slug")).error, null);
  assert.equal((await client.from("categories").select("slug")).error, null);
  assert.equal(requests.length, 2);
  for (const request of requests) {
    assert.equal(new URL(request.url).origin, origin);
    assert.equal(request.method, "GET");
    assert.equal(request.headers.get("apikey"), key);
    assert.equal(request.headers.get("Authorization"), "Bearer " + key);
    assert.equal(request.headers.get("Cookie"), null);
    assert.equal(request.credentials, "omit");
    assert.equal(request.redirect, "error");
    assert.equal(request.cache, "no-store");
  }
});

test("sitemap creates isolated session-free clients and ignores unrelated server secrets", async () => {
  const calls = [];
  const { module } = await reader({
    processEnv: {
      SUPABASE_SERVICE_ROLE_KEY: "FORBIDDEN_PRIVILEGED_FIXTURE",
      SUPABASE_SECRET_KEY: "FORBIDDEN_SECRET_FIXTURE",
    },
    sdk: (...args) => {
      calls.push(args);
      return {};
    },
  });
  module.sitemapReadClient();
  module.sitemapReadClient();
  assert.equal(calls.length, 2);
  for (const [url, credential, options] of calls) {
    assert.equal(url, origin);
    assert.equal(credential, key);
    assert.deepEqual(JSON.parse(JSON.stringify(options.auth)), {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    });
    assert.equal(options.auth.storage, undefined);
    assert.equal(options.global.headers, undefined);
  }
});

test("sitemap rejects absent, inconsistent and non-server configuration before any request", async () => {
  for (const options of [
    { env: { ...flags, SSR: false } },
    { env: { ...flags, DEV: undefined } },
    { env: { ...flags, VITE_SUPABASE_PUBLISHABLE_KEY: undefined } },
    { processEnv: { SUPABASE_URL: "https://other-project.supabase.co" } },
    { processEnv: { SUPABASE_PROJECT_ID: "other-project" } },
    { processEnv: { SUPABASE_PUBLISHABLE_KEY: "sb_publishable_conflicting_offline" } },
    { processEnv: { SUPABASE_URL: "" } },
  ]) {
    const { module, requests } = await reader(options);
    assert.throws(() => module.sitemapReadClient());
    assert.equal(requests.length, 0);
  }
});

test("sitemap never accepts a secret/service-role credential as its public key in any build mode", async () => {
  for (const mode of [development, production]) {
    for (const credential of [
      "sb_secret_OFFLINE_ONLY",
      jwt("service_role"),
      jwt("authenticated"),
      jwt("anon", "wrong-project"),
    ]) {
      const { module, requests } = await reader({
        env: { ...flags, ...mode, VITE_SUPABASE_PUBLISHABLE_KEY: credential },
      });
      assert.throws(() => module.sitemapReadClient());
      assert.equal(requests.length, 0);
    }
  }
});

test("sitemap retains legacy anonymous key compatibility without granting a session", async () => {
  const anon = jwt("anon");
  const { module, requests } = await reader({
    env: { ...flags, VITE_SUPABASE_PUBLISHABLE_KEY: anon },
  });
  const response = await module.sitemapReadClient().from("jobs").select("slug");
  assert.equal(response.error, null);
  assert.equal(requests[0].headers.get("Authorization"), "Bearer " + anon);
});

test("sitemap transport rejects mutations and all non-collection APIs before network access", async () => {
  const { module, requests } = await reader();
  const client = module.sitemapReadClient();
  for (const query of [
    () => client.from("jobs").insert({ slug: "never-written" }),
    () => client.from("jobs").delete().eq("slug", "never-deleted"),
    () => client.from("categories").update({ slug: "never-updated" }).eq("id", "offline"),
    () => client.from("user_profiles").select("*"),
    () => client.rpc("never-executed"),
  ]) {
    const response = await query();
    assert.ok(response.error);
    assert.equal(requests.length, 0);
  }
});

test("sitemap development transport rejects redirects instead of following them", async () => {
  const { module, requests } = await reader({
    transport: () =>
      new Response(null, { status: 302, headers: { Location: "https://other.invalid" } }),
  });
  const result = await module.sitemapReadClient().from("jobs").select("slug");
  assert.ok(result.error);
  assert.ok(requests.length > 0);
  // The installed SDK may retry the same safe GET; it must never follow Location.
  for (const request of requests) {
    assert.equal(new URL(request.url).origin, origin);
    assert.equal(new URL(request.url).pathname, "/rest/v1/jobs");
    assert.equal(request.redirect, "error");
  }
});

async function render({
  env = production,
  factoryError = false,
  badTable,
  incomplete = false,
} = {}) {
  const seen = [];
  const client = createClient("https://offline-sitemap.invalid", key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input, init) => {
        const url = new URL(new Request(input, init).url);
        seen.push(url);
        const jobs = url.pathname.endsWith("/jobs");
        if (badTable === (jobs ? "jobs" : "categories"))
          return Response.json({ message: "PRIVATE_ERROR_MUST_NOT_ESCAPE" }, { status: 500 });
        const data = jobs
          ? [
              {
                slug: "eligible-job",
                updated_at: "2026-12-20",
                company_name: "Example Company",
                category_id: "active",
              },
            ]
          : [
              { id: "active", slug: "software" },
              { id: "empty", slug: "empty-category" },
            ];
        return Response.json(data, {
          headers: {
            "Content-Range": `0-${data.length - 1}/${incomplete ? data.length + 1 : data.length}`,
          },
        });
      },
    },
  });
  const module = await loadBlog("routes/sitemap[.]xml.ts", {
    env,
    definitions: { "@tanstack/react-router": { createFileRoute: () => (options) => options } },
    dynamic: (name) => {
      assert.equal(name, "@/lib/sitemap-client.server");
      return {
        sitemapReadClient: () => {
          if (factoryError) throw Error("PRIVATE_ERROR_MUST_NOT_ESCAPE");
          return client;
        },
      };
    },
  });
  return { response: await module.Route.server.handlers.GET(), seen };
}

test("sitemap remains fail-closed for configuration, either collection and truncated results", async () => {
  for (const options of [
    { factoryError: true },
    { badTable: "jobs" },
    { badTable: "categories" },
    { incomplete: true },
  ]) {
    const { response } = await render(options);
    assert.equal(response.status, 503);
    assert.equal(await response.text(), "Sitemap temporarily unavailable.");
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.equal(response.headers.get("X-Robots-Tag"), "noindex, nofollow");
    assert.equal(response.headers.get("Retry-After"), "60");
  }
});

test("sitemap uses canonical public URLs, explicit publication/deadline filters and approved release gates", async () => {
  const { SITE_URL } = await loadBlog("lib/seo-schema.ts");
  const robots = readFileSync(new URL("../../public/robots.txt", import.meta.url), "utf8");
  assert.ok(robots.includes(`Sitemap: ${SITE_URL}/sitemap.xml`));
  for (const env of [development, production]) {
    const { response, seen } = await render({ env });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Content-Type"), "application/xml");
    const xml = await response.text();
    const locations = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
    assert.ok(locations.length > 10);
    assert.equal(new Set(locations).size, locations.length);
    for (const location of locations) {
      const url = new URL(location);
      assert.equal(url.origin, SITE_URL);
      assert.equal(url.search, "");
      assert.equal(url.hash, "");
    }
    assert.match(xml, /\/jobs\/eligible-job/);
    assert.match(xml, /\/company\/example-company/);
    assert.match(xml, /\/categories\/software/);
    assert.doesNotMatch(
      xml,
      /empty-category|\/blog|\/dashboard|\/admin|\/auth|\/career-services|in-hand-salary|aptitude|mock-interview|\/results/,
    );
    const jobs = seen.find((url) => url.pathname.endsWith("/jobs"));
    assert.equal(jobs.searchParams.get("is_published"), "eq.true");
    assert.match(
      jobs.searchParams.get("or"),
      /^\(last_date.is.null,last_date.gte.\d{4}-\d{2}-\d{2}\)$/,
    );
    assert.equal(xml.includes("/interview-preparation/hr"), env.PROD);
  }
});
