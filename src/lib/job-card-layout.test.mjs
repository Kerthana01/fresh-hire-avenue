import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import * as runtime from "react/jsx-runtime";
import * as icons from "lucide-react";
import { renderToStaticMarkup } from "react-dom/server";
import { formatDistanceToNow } from "date-fns";
import { loadBlog, source } from "./blog/test-support.mjs";

const { JobCard } = await loadBlog("components/JobCard.tsx", {
  definitions: {
    "react/jsx-runtime": runtime,
    "lucide-react": icons,
    "date-fns": { formatDistanceToNow },
    "@tanstack/react-router": {
      Link: ({ to, params, children, ...props }) =>
        React.createElement("a", { ...props, href: to.replace("$slug", params.slug) }, children),
    },
    "@/components/ui/badge": {
      Badge: ({ children, variant, ...props }) => React.createElement("span", props, children),
    },
  },
});
const job = {
  slug: "fictional-software-engineer",
  company_name: "Example Systems",
  company_logo: null,
  job_title: "Software Engineer",
  location: "Chennai",
  experience: "0–2 years",
  qualification: "B.E. / B.Tech",
  salary: "₹6 LPA",
  created_at: "2026-12-20T06:00:00Z",
  is_featured: true,
};
const render = (input) => renderToStaticMarkup(React.createElement(JobCard, { job: input }));

test("compact cards put one 100 × 76 company tile beside the complete job details", () => {
  const html = render(job);
  assert.match(html, /h-\[76px\] w-\[100px\]/);
  assert.match(html, /text-base font-semibold leading-5/);
  assert.match(html, /text-\[13px\]/);
  assert.match(html, /min-h-\[144px\]/);
  for (const text of [
    job.job_title,
    job.company_name,
    job.location,
    job.experience,
    job.qualification,
    job.salary,
    "View Job",
    "Featured",
  ])
    assert.ok(html.includes(text));
  assert.equal((html.match(/<a /g) ?? []).length, 1);
  assert.match(html, /href="\/jobs\/fictional-software-engineer"/);
  assert.doesNotMatch(html, /<img|<canvas|CompanyLogo|self-center/);
});
test("long titles and company names stay complete outside the bounded decorative tile", () => {
  const long = {
    ...job,
    job_title: "Principal Platform Engineering and Integration Specialist ".repeat(5).trim(),
    company_name: "ExampleInternationalCompany".repeat(15),
  };
  const html = render(long);
  assert.ok(html.includes(long.job_title));
  assert.ok(html.includes(long.company_name));
  assert.match(html, /\[overflow-wrap:anywhere\]/);
  assert.doesNotMatch(html.match(/<h3[\s\S]*?<\/h3>/)?.[0] ?? "", /line-clamp|truncate/);
  assert.doesNotMatch(source("components/JobCard.tsx"), /h-\[1[456]0px\]/);
});
test("missing supporting facts are omitted without invented eligibility, location or salary", () => {
  const html = render({
    ...job,
    qualification: null,
    experience: null,
    salary: null,
    location: null,
    is_featured: false,
  });
  for (const label of ["Qualification", "Experience", "Location", "Salary", "Featured"])
    assert.ok(!html.includes(label));
  assert.match(html, /Software Engineer/);
});
test("all five original category tiles remain local, decorative and free of logo recreations", () => {
  for (const title of [
    "Software Engineer",
    "Graduate Engineer",
    "Finance Analyst",
    "Customer Support Associate",
    "Design Intern",
  ]) {
    const html = render({ ...job, job_title: title });
    assert.match(html, /aria-hidden="true"/);
    assert.match(html, /<svg/);
    assert.doesNotMatch(html, /<img|<script|<canvas|careeralerts\.co\.in/);
  }
  assert.doesNotMatch(
    source("components/job-thumbnails/CompanyThumbnail.tsx"),
    /fetch|supabase|localStorage|sessionStorage|https?:/,
  );
});
test("home, Find Jobs, related and category listings use one mobile column and two desktop columns", () => {
  for (const path of [
    "routes/index.tsx",
    "routes/jobs.index.tsx",
    "routes/jobs.$slug.tsx",
    "routes/categories.$slug.tsx",
    "routes/company.$slug.tsx",
  ]) {
    const route = source(path);
    const text = route.includes("<AdvertisingJobGrid")
      ? source("components/advertising/AdvertisingJobGrid.tsx")
      : route;
    assert.match(text, /grid gap-4 md:grid-cols-2[\s\S]{0,180}<JobCard/);
    assert.doesNotMatch(text, /grid gap-4 md:grid-cols-2 xl:grid-cols-3[\s\S]{0,100}<JobCard/);
  }
});
