import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import { loadBlog, source } from "../blog/test-support.mjs";

function loadThumbnail(file, options = {}) {
  return loadBlog(file, {
    ...options,
    definitions: {
      "@tanstack/react-start": { createClientOnlyFn: (fn) => fn },
      ...options.definitions,
    },
  });
}

const facts = Object.freeze({
  company_name: "Example Systems",
  job_title: "JavaScript / C++ Developer",
  location: "Chennai · Hybrid",
  experience: "1–3 years",
});
const model = await loadThumbnail("lib/job-thumbnails/model.ts");
const plain = (value) => JSON.parse(JSON.stringify(value));

test("five templates and both exact export dimensions are available", () => {
  assert.deepEqual(
    Array.from(model.THUMBNAIL_TEMPLATES, (t) => t.id),
    ["it", "freshers", "finance", "support", "internships"],
  );
  assert.deepEqual(plain(model.THUMBNAIL_SIZES.website), {
    width: 1200,
    height: 675,
    label: "Website · 1200 × 675",
  });
  assert.deepEqual(plain(model.THUMBNAIL_SIZES.social), {
    width: 1080,
    height: 1080,
    label: "Social · 1080 × 1080",
  });
});
test("facts preserve technical terms, omit absent facts and leave records untouched", () => {
  assert.deepEqual(plain(model.thumbnailFacts(facts).facts), facts);
  const result = model.thumbnailFacts({
    company_name: "  Example\nSystems  ",
    job_title: "SQL / .NET",
    salary: "DO NOT DRAW",
    experience: null,
  });
  assert.deepEqual(plain(result.facts), {
    company_name: "Example Systems",
    job_title: "SQL / .NET",
    location: "",
    experience: "",
  });
  assert.equal(
    model.thumbnailFacts({ ...facts, company_name: "x".repeat(12000) }).abbreviated,
    true,
  );
});
test("suggestions use supplied facts, with no invented experience", () => {
  const examples = [
    ["Software Engineer", null, "it"],
    ["Developer", "Fresher", "freshers"],
    ["Finance Analyst", null, "finance"],
    ["Customer Support", null, "support"],
    ["Design Internship", null, "internships"],
  ];
  for (const [job_title, experience, expected] of examples)
    assert.equal(model.suggestedTemplate({ ...facts, job_title, experience }), expected);
});
test("fitting contains long names, unbroken tokens and Unicode with explicit ellipsis", () => {
  const measure = (s, size) => Array.from(s).length * size * 0.6;
  for (const value of [
    "Very Long International Company ".repeat(30),
    "x".repeat(1000),
    "தமிழ் வேலை வாய்ப்பு ".repeat(25),
    "🚀".repeat(200),
  ]) {
    const layout = model.fitThumbnailText(value, 760, 3, 62, 34, measure);
    assert.ok(layout.lines.length <= 3);
    assert.ok(layout.lines.every((line) => measure(line, layout.fontSize) <= 760));
    assert.ok(layout.abbreviated);
    assert.ok(layout.lines.at(-1).endsWith("…"));
    assert.ok(!layout.lines.some((line) => /[\ud800-\udbff]$/.test(line)));
  }
  assert.equal(model.fitThumbnailText("C++ / SQL", 760, 3, 62, 34, measure).abbreviated, false);
});
test("export filenames cannot inject paths and keys invalidate on every drawing input", () => {
  assert.match(
    model.thumbnailFilename(
      { ...facts, company_name: "../../<script>?" },
      "finance",
      "social",
      "image/webp",
    ),
    /^career-alerts-[a-z0-9-]+-finance-social\.webp$/,
  );
  const key = model.thumbnailKey(facts, "it", "website");
  for (const name of ["company_name", "job_title", "location", "experience"])
    assert.notEqual(model.thumbnailKey({ ...facts, [name]: "changed" }, "it", "website"), key);
  assert.notEqual(model.thumbnailKey(facts, "finance", "website"), key);
  assert.notEqual(model.thumbnailKey(facts, "it", "social"), key);
});

function fakeCanvas() {
  const calls = [];
  const ctx = {
    font: "",
    measureText(s) {
      return {
        width: Array.from(s).length * (parseFloat(this.font.match(/(\d+)px/)?.[1]) || 20) * 0.55,
      };
    },
    createLinearGradient() {
      return { addColorStop() {} };
    },
  };
  for (const name of [
    "beginPath",
    "roundRect",
    "fill",
    "stroke",
    "moveTo",
    "lineTo",
    "arc",
    "save",
    "restore",
    "translate",
    "scale",
    "fillRect",
    "drawImage",
    "fillText",
    "rect",
    "clip",
  ])
    ctx[name] = (...args) => calls.push([name, ...args]);
  return { width: 0, height: 0, calls, getContext: () => ctx };
}
async function renderer({ brokenLogo = false } = {}) {
  const requested = [];
  class Image {
    set src(path) {
      if (!path) return;
      requested.push(path);
      queueMicrotask(() => (brokenLogo ? this.onerror?.() : this.onload?.()));
    }
  }
  const api = await loadThumbnail("lib/job-thumbnails/render.client.ts", {
    globals: { Image, window: { setTimeout, clearTimeout } },
  });
  return { ...api, requested };
}
test("all ten combinations draw distinct art, company-only website thumbnails and branded social posters", async () => {
  const api = await renderer();
  const designs = new Set();
  for (const template of model.THUMBNAIL_TEMPLATES)
    for (const format of ["website", "social"]) {
      const canvas = fakeCanvas();
      const result = await api.renderJobThumbnail(canvas, facts, template.id, format);
      assert.equal(canvas.width, model.THUMBNAIL_SIZES[format].width);
      assert.equal(canvas.height, model.THUMBNAIL_SIZES[format].height);
      assert.equal(result.abbreviated, false);
      const strings = canvas.calls.filter((c) => c[0] === "fillText").map((c) => c[1]);
      if (format === "website") {
        assert.equal(strings.join(" "), facts.company_name);
        assert.equal(canvas.calls.filter((c) => c[0] === "drawImage").length, 0);
      } else {
        for (const text of Object.values(facts)) assert.ok(strings.join(" ").includes(text));
        assert.ok(strings.includes("careeralerts.co.in"));
        assert.equal(canvas.calls.filter((c) => c[0] === "drawImage").length, 1);
      }
      assert.ok(
        !strings.some((text) => /hiring now|guaranteed|salary|eligibility|fresher/i.test(text)),
      );
      if (format === "website")
        designs.add(JSON.stringify(canvas.calls.filter((c) => c[0] !== "drawImage")));
    }
  assert.equal(designs.size, 5);
  assert.deepEqual(api.requested.sort(), [
    "/brand/career-alerts-dark.png",
    "/brand/career-alerts-light.png",
  ]);
});
test("renderer omits empty fields, flags clipped text and rejects incomplete input", async () => {
  const api = await renderer();
  const canvas = fakeCanvas();
  await api.renderJobThumbnail(
    canvas,
    { ...facts, location: null, experience: "" },
    "it",
    "website",
  );
  assert.ok(!canvas.calls.some((c) => c[0] === "fillText" && /LOCATION|EXPERIENCE/.test(c[1])));
  assert.equal(
    (
      await api.renderJobThumbnail(
        canvas,
        { ...facts, company_name: "Long company name ".repeat(500) },
        "it",
        "website",
      )
    ).abbreviated,
    true,
  );
  await assert.rejects(
    api.renderJobThumbnail(canvas, { ...facts, company_name: "" }, "it", "website"),
  );
  await assert.rejects(api.renderJobThumbnail(canvas, facts, "unknown", "website"));
});
test("website thumbnails require no brand asset; social logo failures and unavailable Canvas reject safely", async () => {
  const failed = await renderer({ brokenLogo: true });
  await failed.renderJobThumbnail(fakeCanvas(), facts, "it", "website");
  assert.deepEqual(failed.requested, []);
  await assert.rejects(
    failed.renderJobThumbnail(fakeCanvas(), facts, "it", "social"),
    /Local brand asset unavailable/,
  );
  const api = await renderer();
  await assert.rejects(
    api.renderJobThumbnail({ getContext: () => null }, facts, "it", "website"),
    /Canvas is unavailable/,
  );
});
test("PNG and optimized WebP encoding verifies actual MIME and never disguises a fallback PNG", async () => {
  const api = await renderer();
  const seen = [];
  const canvas = {
    toBlob(callback, mime, quality) {
      seen.push([mime, quality]);
      callback(new Blob(["synthetic"], { type: mime }));
    },
  };
  assert.equal((await api.encodeThumbnail(canvas, "image/png")).type, "image/png");
  assert.equal((await api.encodeThumbnail(canvas, "image/webp")).type, "image/webp");
  assert.deepEqual(seen, [
    ["image/png", undefined],
    ["image/webp", 0.86],
  ]);
  await assert.rejects(
    api.encodeThumbnail(
      {
        toBlob(cb) {
          cb(new Blob([], { type: "image/png" }));
        },
      },
      "image/webp",
    ),
  );
  await assert.rejects(
    api.encodeThumbnail(
      {
        toBlob(cb) {
          cb(null);
        },
      },
      "image/png",
    ),
  );
});

test("public fallback renders server-side without Canvas and does not duplicate accessible job content", async () => {
  const api = await loadThumbnail("components/job-thumbnails/JobThumbnail.tsx", {
    definitions: { react: React, "react/jsx-runtime": jsxRuntime },
  });
  const html = renderToStaticMarkup(React.createElement(api.JobThumbnail, { facts }));
  assert.match(html, /aria-hidden="true"/);
  assert.match(html, /aspect-video/);
  assert.match(html, /Example Systems/);
  assert.match(html, /width="1200" height="675"/);
  assert.doesNotMatch(html, /Career Alerts|careeralerts\.co\.in|JavaScript|Chennai|1–3 years/);
  assert.doesNotMatch(html, /<script|<img[^>]*https:/);
});
test("studio has accessible template/format controls, local-only notice and no accidental form submissions", async () => {
  const api = await loadThumbnail("components/job-thumbnails/JobThumbnailStudio.tsx", {
    definitions: {
      react: React,
      "react/jsx-runtime": jsxRuntime,
      "@/components/ui/button": {
        Button: ({ children, ...props }) => React.createElement("button", props, children),
      },
      "lucide-react": { Download: "svg", Image: "svg", Sparkles: "svg" },
    },
  });
  const html = renderToStaticMarkup(React.createElement(api.JobThumbnailStudio, { facts }));
  assert.equal((html.match(/type="radio"/g) ?? []).length, 8);
  assert.equal((html.match(/type="button"/g) ?? []).length, 2);
  assert.match(html, /Download PNG/);
  assert.match(html, /Export WebP/);
  assert.match(html, /does not upload an image or save your template selection/);
  assert.match(html, /<fieldset>/);
  assert.match(html, /role="status"/);
});

async function hookHarness({ lazy = false } = {}) {
  const slots = [];
  let cursor = 0;
  const effects = [];
  const timers = new Map();
  let timerId = 0;
  const pending = [];
  const target = fakeCanvas();
  let observe;
  const react = {
    useRef(value) {
      const i = cursor++;
      return (slots[i] ??= { current: value });
    },
    useState(value) {
      const i = cursor++;
      slots[i] ??= { value };
      return [
        slots[i].value,
        (next) => {
          slots[i].value = next;
        },
      ];
    },
    useEffect(fn, deps) {
      const i = cursor++;
      const old = slots[i];
      if (!old || deps.some((d, n) => d !== old.deps[n])) {
        old?.cleanup?.();
        const entry = { deps };
        slots[i] = entry;
        effects.push(() => (entry.cleanup = fn()));
      }
    },
  };
  class Observer {
    constructor(fn) {
      observe = fn;
    }
    observe() {}
    disconnect() {}
  }
  const api = await loadThumbnail("components/job-thumbnails/useJobThumbnail.ts", {
    definitions: { react },
    globals: {
      document: { createElement: () => fakeCanvas() },
      setTimeout(fn) {
        timers.set(++timerId, fn);
        return timerId;
      },
      clearTimeout(id) {
        timers.delete(id);
      },
      IntersectionObserver: Observer,
    },
    dynamic: () => ({
      renderJobThumbnail(canvas) {
        return new Promise((resolve) =>
          pending.push(() => {
            canvas.width = 1200;
            canvas.height = 675;
            resolve({ abbreviated: false });
          }),
        );
      },
    }),
  });
  const render = (input = facts) => {
    cursor = 0;
    const result = api.useJobThumbnail(input, "it", "website", lazy);
    result.canvasRef.current = target;
    effects.splice(0).forEach((fn) => fn());
    return result;
  };
  const tick = async () => {
    const callbacks = [...timers.values()];
    timers.clear();
    for (const fn of callbacks) void fn();
    for (let n = 0; n < 10; n++) await new Promise((resolve) => setImmediate(resolve));
  };
  return {
    render,
    tick,
    target,
    pending,
    intersect() {
      observe([{ isIntersecting: true }]);
    },
    unmount() {
      slots.forEach((s) => s.cleanup?.());
    },
  };
}
test("offscreen cards defer generation until intersection", async () => {
  const h = await hookHarness({ lazy: true });
  h.render();
  await h.tick();
  assert.equal(h.pending.length, 0);
  h.intersect();
  await h.tick();
  assert.equal(h.pending.length, 1);
  h.pending[0]();
  await h.tick();
  assert.equal(h.render().status, "ready");
});
test("late drawings cannot overwrite newer job facts and unmounted work cannot commit", async () => {
  const h = await hookHarness();
  h.render();
  await h.tick();
  const newer = { ...facts, job_title: "Newer title" };
  assert.equal(h.render(newer).status, "loading");
  await h.tick();
  assert.equal(h.pending.length, 2);
  h.pending[1]();
  await h.tick();
  assert.equal(h.render(newer).status, "ready");
  h.pending[0]();
  await h.tick();
  assert.equal(h.target.calls.filter((c) => c[0] === "drawImage").length, 1);
  h.render(facts);
  await h.tick();
  h.unmount();
  h.pending[2]();
  await h.tick();
  assert.equal(h.target.calls.filter((c) => c[0] === "drawImage").length, 1);
});
test("integration shares existing job facts without schema, SEO, application-link or save-payload additions", () => {
  assert.match(source("components/JobForm.tsx"), /<JobThumbnailStudio facts=\{v\}/);
  assert.match(source("components/JobCard.tsx"), /<CompanyThumbnail facts=\{job\}/);
  assert.doesNotMatch(source("routes/jobs.$slug.tsx"), /\bJobThumbnail\b/);
  assert.match(source("routes/jobs.$slug.tsx"), /<JobCard/);
  for (const route of ["routes/admin.jobs.new.tsx", "routes/admin.jobs.$id.tsx"])
    assert.doesNotMatch(source(route), /thumbnail|storage\.from/);
  assert.doesNotMatch(source("lib/job-queries.ts"), /thumbnail/i);
  const implementation = [
    "lib/job-thumbnails/render.client.ts",
    "components/job-thumbnails/useJobThumbnail.ts",
    "components/job-thumbnails/JobThumbnailStudio.tsx",
  ]
    .map(source)
    .join("\n");
  assert.doesNotMatch(
    implementation,
    /\bfetch\s*\(|localStorage|sessionStorage|indexedDB|supabase|console\.|https?:\/\//,
  );
});
