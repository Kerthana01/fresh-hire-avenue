// Synthetic offline inputs only; no mailbox, storage, database or external delivery.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";
import ts from "typescript";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import * as icons from "lucide-react";
import { renderToStaticMarkup } from "react-dom/server";

const originalFetch = globalThis.fetch;
let requests = 0;
globalThis.fetch = () => {
  requests++;
  throw new Error("Offline contact tests forbid network.");
};
after(() => {
  globalThis.fetch = originalFetch;
  assert.equal(requests, 0);
});
const source = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const plain = (value) => JSON.parse(JSON.stringify(value));
const socialModel = await load("./social-profiles.ts");
const vacancyModel = await load("./vacancy.ts");

async function load(path, dependencies = {}, globals = {}) {
  const context = createContext(globals);
  const module = new SourceTextModule(
    ts.transpileModule(source(path), {
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
      },
    }).outputText,
    { context },
  );
  await module.link((name) => {
    const values = ["@/lib/social-profiles", "./social-profiles"].includes(name)
      ? socialModel
      : name === "./vacancy"
        ? vacancyModel
        : dependencies[name];
    assert.ok(values, "Unexpected offline dependency: " + name);
    return new SyntheticModule(
      Object.keys(values),
      function () {
        for (const [key, value] of Object.entries(values)) this.setExport(key, value);
      },
      { context },
    );
  });
  await module.evaluate();
  return module.namespace;
}

const model = await load("./contact.ts");
const deliveryClient = await load("./contact-delivery-http.ts", { "./contact": model });
const validDraft = () => ({
  topic: "general",
  name: "Fictional Reader",
  email: "reader@example.invalid",
  subject: "Fictional enquiry",
  message: "Synthetic message for local testing only.",
});

test("approved introduction is exact and enquiry categories are distinct", () => {
  assert.equal(
    model.CONTACT_INTRODUCTION,
    "Career Alerts is an independent career platform founded and managed by Kerthana. Reach out for general enquiries, job listing requests, partnerships, collaborations or content corrections.",
  );
  assert.deepEqual(plain(model.CONTACT_TOPICS.map((item) => item.title)), [
    "General Enquiries",
    "Job Listing Requests",
    "Brand Partnerships & Collaborations",
    "Job Listing Corrections",
  ]);
  assert.equal(new Set(model.CONTACT_TOPICS.map((item) => item.id)).size, 4);
});

test("owner-approved public email is active and invalid or unapproved addresses still fail closed", () => {
  assert.equal(model.CONTACT_CHANNEL.email, "kerthana.careers@gmail.com");
  assert.equal(model.CONTACT_CHANNEL.verified, true);
  assert.equal(Object.isFrozen(model.CONTACT_CHANNEL), true);
  assert.equal(model.verifiedContactEmail(), "kerthana.careers@gmail.com");
  assert.equal(model.contactEmailHref(), "mailto:kerthana.careers@gmail.com");
  for (const channel of [
    { email: "owner@example.invalid", verified: false },
    { email: null, verified: true },
    { email: "invalid", verified: true },
    { email: "owner\u0000@example.invalid", verified: true },
    { email: "owner@example.invalid\r\nBcc:other@example.invalid", verified: true },
    { email: "a".repeat(255) + "@example.invalid", verified: true },
  ])
    assert.equal(model.contactEmailHref(channel), null);
});

test("a future verified mailbox link contains only the recipient, never draft input", () => {
  const href = model.contactEmailHref({ email: "owner+contact@example.invalid", verified: true });
  assert.equal(decodeURIComponent(href), "mailto:owner+contact@example.invalid");
  assert.doesNotMatch(href, /\?|subject=|body=|Fictional|reader@/);
});

test("validation rejects blank, invalid, oversized and header-control inputs", () => {
  assert.deepEqual(plain(model.validateContactDraft(validDraft())), {});
  for (const [field, value] of [
    ["name", "  "],
    ["name", "a".repeat(101)],
    ["name", "A\nB"],
    ["email", "not-an-email"],
    ["email", "x".repeat(255)],
    ["email", "a\u0000@example.invalid"],
    ["subject", "a".repeat(151)],
    ["subject", "Subject\r\nBcc:invalid"],
    ["message", "\n \t"],
    ["message", "a".repeat(2001)],
    ["message", "message\u0000"],
    ["topic", "unexpected"],
  ]) {
    const draft = { ...validDraft(), [field]: value };
    assert.ok(model.validateContactDraft(draft)[field], field);
    assert.throws(() => model.contactDraftText(draft), /Review the draft fields/);
  }
});

test("valid bounded multiline content is preserved and a blank subject uses the selected category", () => {
  const draft = {
    ...validDraft(),
    topic: "correction",
    name: "a".repeat(100),
    subject: "",
    message: "Original details\n\nKeep this fictional URL: https://example.invalid/job",
  };
  assert.deepEqual(plain(model.validateContactDraft(draft)), {});
  const text = model.contactDraftText(draft);
  assert.match(text, /Subject: Job Listing Corrections/);
  assert.ok(text.endsWith(draft.message));
  assert.deepEqual(
    plain(
      model.validateContactDraft({ ...draft, message: "a".repeat(2000), subject: "a".repeat(150) }),
    ),
    {},
  );
});

test("control-character checks reject every unsafe ASCII control and allow ordinary message whitespace", () => {
  for (const code of [...Array.from({ length: 32 }, (_, i) => i), 127]) {
    const character = String.fromCharCode(code);
    for (const field of ["name", "email", "subject"])
      assert.ok(
        model.validateContactDraft({
          ...validDraft(),
          [field]: "a" + character + "b@example.invalid",
        })[field],
      );
    const error = model.validateContactDraft({
      ...validDraft(),
      message: "First" + character + "second",
    }).message;
    assert.equal(Boolean(error), ![9, 10, 13].includes(code));
  }
});

const ui = {
  "react/jsx-runtime": jsxRuntime,
  "lucide-react": Object.fromEntries(
    [
      "ArrowUpRight",
      "Instagram",
      "Linkedin",
      "MessageCircle",
      "Twitter",
      "Youtube",
      "Briefcase",
      "Copy",
      "FileCheck2",
      "Handshake",
      "Mail",
      "MessageSquare",
      "RotateCcw",
      "ShieldCheck",
      "ShieldAlert",
    ].map((name) => [name, icons[name]]),
  ),
  react: React,
  "@/lib/contact": model,
  "@/lib/contact-delivery-http": deliveryClient,
  "@/components/ui/button": {
    Button: ({ asChild, children, size: _size, variant: _variant, ...props }) =>
      asChild
        ? React.cloneElement(children, props)
        : React.createElement("button", props, children),
  },
  "@/components/ui/input": { Input: (props) => React.createElement("input", props) },
  "@/components/ui/textarea": { Textarea: (props) => React.createElement("textarea", props) },
  "@/components/ui/label": { Label: (props) => React.createElement("label", props) },
};
const composer = await load("../components/ContactComposer.tsx", ui);
const warning = await load("../components/ScamWarning.tsx", ui);
let routeOptions;
await load("../routes/contact.tsx", {
  ...ui,
  "@/components/ContactComposer": composer,
  "@/components/ScamWarning": warning,
  "@/lib/seo-schema": { SITE_URL: "https://careeralerts.co.in" },
  "@tanstack/react-router": {
    createFileRoute: (path) => (options) => {
      assert.equal(path, "/contact");
      routeOptions = options;
      return {};
    },
    Link: ({ to, children, ...props }) =>
      React.createElement("a", { ...props, href: to }, children),
  },
});

test("real page SSR preserves the introduction, policies and all five existing social channels", () => {
  const html = renderToStaticMarkup(React.createElement(routeOptions.component));
  assert.ok(html.includes(model.CONTACT_INTRODUCTION));
  assert.match(html, /href="\/editorial-policy"/);
  assert.match(html, /href="\/privacy"/);
  assert.match(html, /Beware of recruitment scams/);
  for (const origin of [
    "linkedin.com",
    "x.com",
    "instagram.com",
    "youtube.com",
    "whatsapp.com/channel/",
  ])
    assert.ok(html.includes(origin));
  assert.equal((html.match(/<h1\b/g) ?? []).length, 1);
  assert.match(html, /kerthana\.careers@gmail\.com/);
  assert.match(html, /href="mailto:kerthana\.careers@gmail\.com"/);
  assert.doesNotMatch(
    html,
    /hello@careeralerts|Business email verification pending|<script|type="file"|action=/,
  );
  const copyEmailButton = html
    .match(/<button\b[^>]*>[\s\S]*?<\/button>/g)
    .find((button) => button.includes("Copy Email"));
  assert.ok(copyEmailButton);
  assert.doesNotMatch(copyEmailButton, /\bdisabled=/);
  assert.match(html, /Direct sending setup pending/);
  assert.match(html, /type="submit"[^>]*disabled/);
});

test("metadata keeps the canonical route and avoids invented team, email and delivery claims", () => {
  const head = routeOptions.head();
  assert.equal(head.links[0].href, "https://careeralerts.co.in/contact");
  assert.ok(head.meta.some((entry) => entry.title === "Contact Us | Career Alerts"));
  assert.doesNotMatch(JSON.stringify(head), /team|hello@|delivered|response within/i);
});

function nodes(node) {
  if (Array.isArray(node)) return node.flatMap(nodes);
  if (!node || typeof node !== "object") return [];
  return [node, ...nodes(node.props?.children)];
}
function text(node) {
  if (Array.isArray(node)) return node.map(text).join("");
  return node && typeof node === "object" ? text(node.props?.children) : String(node ?? "");
}

async function fixture({ writeText, available = false, send } = {}) {
  const slots = [],
    writes = [],
    sent = [],
    effects = [],
    cleanups = [];
  let index = 0,
    tree;
  function slot(kind, value) {
    const current = index++;
    slots[current] ??= { kind, value };
    assert.equal(slots[current].kind, kind);
    return slots[current];
  }
  const jsx = (type, props) => ({ type, props: props ?? {} });
  const module = await load(
    "../components/ContactComposer.tsx",
    {
      ...ui,
      "react/jsx-runtime": { jsx, jsxs: jsx },
      react: {
        useEffect(callback) {
          const item = slot("effect", false);
          if (!item.value) {
            item.value = true;
            effects.push(callback);
          }
        },
        useState(initial) {
          const item = slot("state", initial);
          return [
            item.value,
            (value) => {
              item.value = typeof value === "function" ? value(item.value) : value;
            },
          ];
        },
        useRef(initial) {
          return slot("ref", { current: initial }).value;
        },
      },
      "@/components/ui/button": { Button: "button" },
      "@/components/ui/input": { Input: "input" },
      "@/components/ui/textarea": { Textarea: "textarea" },
      "@/components/ui/label": { Label: "label" },
      "@/lib/contact-delivery-http": {
        contactDeliveryAvailable: async () => available,
        sendContactDraft: async (...args) => {
          sent.push(args);
          return send
            ? send(...args)
            : { outcome: "received", message: model.CONTACT_DELIVERY_MESSAGES.received };
        },
      },
    },
    {
      AbortController,
      crypto: { randomUUID: () => "00000000-0000-4000-8000-000000000007" },
      navigator: {
        clipboard: {
          writeText: (value) => {
            writes.push(value);
            return writeText ? writeText(value) : Promise.resolve();
          },
        },
      },
    },
  );
  const render = () => {
    index = 0;
    tree = module.ContactComposer();
    while (effects.length) {
      const cleanup = effects.shift()();
      if (cleanup) cleanups.push(cleanup);
    }
    return tree;
  };
  const find = (predicate) => nodes(tree).find(predicate);
  const button = (label) => find((node) => node.type === "button" && text(node).includes(label));
  render();
  await new Promise((resolve) => setImmediate(resolve));
  render();
  return {
    writes,
    sent,
    render,
    button,
    tree: () => tree,
    fill(key, value) {
      find((node) => node.props?.name === key).props.onChange({ target: { value } });
      render();
    },
    choose(value) {
      find((node) => node.type === "input" && node.props?.value === value).props.onChange();
      render();
    },
    form: () => find((node) => node.type === "form"),
    feedback: () => text(find((node) => node.props?.role === "status")),
    unmount: () => cleanups.forEach((cleanup) => cleanup()),
  };
}

test("invalid drafts show accessible errors and never invoke clipboard or transmission", async () => {
  const f = await fixture();
  await f.button("Copy message").props.onClick();
  f.render();
  assert.equal(f.writes.length, 0);
  assert.match(text(f.tree()), /Review the highlighted fields/);
  for (const field of ["name", "email", "message"])
    assert.equal(
      nodes(f.tree()).find((node) => node.props?.name === field).props["aria-invalid"],
      true,
    );
});

test("copy feedback appears only after clipboard confirmation and never claims message delivery", async () => {
  let complete;
  const f = await fixture({
    writeText: () =>
      new Promise((resolve) => {
        complete = resolve;
      }),
  });
  for (const [key, value] of Object.entries(validDraft()).filter(([key]) => key !== "topic"))
    f.fill(key, value);
  f.button("Copy message").props.onClick();
  f.render();
  assert.equal(f.feedback(), "");
  assert.ok(f.writes[0].includes("reader@example.invalid"));
  complete();
  await new Promise((resolve) => setImmediate(resolve));
  f.render();
  assert.equal(f.feedback(), "Message copied. Nothing has been sent.");
});

test("clipboard rejection retains a manually selectable draft without exposing the raw error", async () => {
  const f = await fixture({
    writeText: () => Promise.reject(new Error("private diagnostic marker")),
  });
  for (const [key, value] of Object.entries(validDraft()).filter(([key]) => key !== "topic"))
    f.fill(key, value);
  f.button("Copy message").props.onClick();
  await new Promise((resolve) => setImmediate(resolve));
  f.render();
  assert.match(f.feedback(), /Copy is unavailable/);
  assert.doesNotMatch(text(f.tree()), /private diagnostic marker/);
  assert.equal(
    nodes(f.tree()).find((node) => node.props?.id === "copyable-contact-draft").props.value,
    model.contactDraftText(validDraft()),
  );
});

test("copy lock prevents duplicate operations and clearing suppresses stale completion feedback", async () => {
  let complete;
  const f = await fixture({
    writeText: () =>
      new Promise((resolve) => {
        complete = resolve;
      }),
  });
  for (const [key, value] of Object.entries(validDraft()).filter(([key]) => key !== "topic"))
    f.fill(key, value);
  const button = f.button("Copy message");
  button.props.onClick();
  button.props.onClick();
  assert.equal(f.writes.length, 1);
  f.form().props.onReset();
  f.render();
  complete();
  await new Promise((resolve) => setImmediate(resolve));
  f.render();
  assert.equal(f.feedback(), "");
  assert.equal(nodes(f.tree()).find((node) => node.props?.name === "message").props.value, "");
  assert.equal(
    nodes(f.tree()).some((node) => node.props?.id === "copyable-contact-draft"),
    false,
  );
});

test("enquiry selection changes relevant guidance without discarding entered text", async () => {
  const f = await fixture();
  f.fill("message", "Keep this fictional explanation.");
  f.choose("correction");
  assert.ok(text(f.tree()).includes(model.CONTACT_TOPICS[3].prompt));
  assert.equal(
    nodes(f.tree()).find((node) => node.props?.name === "message").props.value,
    "Keep this fictional explanation.",
  );
  assert.equal(
    nodes(f.tree()).find((node) => node.props?.value === "correction").props.checked,
    true,
  );
});

test("direct form submission is prevented while the approved email actions work", async () => {
  const f = await fixture();
  let prevented = false;
  f.form().props.onSubmit({
    preventDefault() {
      prevented = true;
    },
  });
  assert.equal(prevented, true);
  assert.equal(f.form().props.action, undefined);
  assert.equal(f.button("Copy Email").props.disabled, false);
  assert.equal(
    nodes(f.tree()).find((node) => node.type === "a").props.href,
    "mailto:kerthana.careers@gmail.com",
  );
  f.button("Copy Email").props.onClick();
  await new Promise((resolve) => setImmediate(resolve));
  f.render();
  assert.deepEqual(f.writes, ["kerthana.careers@gmail.com"]);
  assert.equal(f.feedback(), "Email address copied. Nothing has been sent.");
});

test("public contact and organization metadata share the approved address", async () => {
  const seo = await load("./seo-schema.ts");
  assert.equal(seo.CONTACT_EMAIL, model.verifiedContactEmail());
  assert.equal(seo.organizationSchema().email, "kerthana.careers@gmail.com");
  assert.equal(seo.organizationSchema().contactPoint[0].email, "kerthana.careers@gmail.com");
});

test("contact inputs have no persistence, logging, tracking or input-to-URL path", () => {
  const implementation =
    source("./contact.ts") +
    source("../components/ContactComposer.tsx") +
    source("../routes/contact.tsx");
  assert.doesNotMatch(
    implementation,
    /\bfetch\s*\(|supabase|localStorage|sessionStorage|indexedDB|console\.|window\.location|location\.assign|URLSearchParams|<script|<iframe|dangerouslySetInnerHTML/,
  );
  assert.doesNotMatch(implementation, /successfully sent|message delivered|submission successful/i);
});

test("available sending validates before transport and does not require an email application", async () => {
  const f = await fixture({ available: true });
  await f.form().props.onSubmit({ preventDefault() {} });
  f.render();
  assert.equal(f.sent.length, 0);
  for (const [key, value] of Object.entries(validDraft()).filter(([key]) => key !== "topic"))
    f.fill(key, value);
  await f.form().props.onSubmit({ preventDefault() {} });
  f.render();
  assert.equal(f.sent.length, 1);
  assert.deepEqual(plain(f.sent[0][0]), validDraft());
  assert.equal(f.sent[0][2], "00000000-0000-4000-8000-000000000007");
  assert.ok(text(f.tree()).includes(model.CONTACT_DELIVERY_MESSAGES.received));
  assert.equal(nodes(f.tree()).find((node) => node.props?.name === "message").props.value, "");
});

test("sending blocks same-frame duplicates and clears form only after a confirmed provider acceptance", async () => {
  let finish;
  const f = await fixture({
    available: true,
    send: () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  });
  for (const [key, value] of Object.entries(validDraft()).filter(([key]) => key !== "topic"))
    f.fill(key, value);
  const sending = f.form().props.onSubmit({ preventDefault() {} });
  await f.form().props.onSubmit({ preventDefault() {} });
  f.render();
  assert.equal(f.sent.length, 1);
  assert.equal(
    nodes(f.tree()).find((node) => node.props?.name === "message").props.value,
    validDraft().message,
  );
  assert.ok(text(f.tree()).includes("Sending…"));
  finish({ outcome: "received", message: model.CONTACT_DELIVERY_MESSAGES.received });
  await sending;
  f.render();
  assert.equal(nodes(f.tree()).find((node) => node.props?.name === "message").props.value, "");
});

test("uncertain delivery retains content and blocks blind repeat submissions", async () => {
  const f = await fixture({
    available: true,
    send: async () => ({
      outcome: "uncertain",
      message: model.CONTACT_DELIVERY_MESSAGES.uncertain,
    }),
  });
  for (const [key, value] of Object.entries(validDraft()).filter(([key]) => key !== "topic"))
    f.fill(key, value);
  await f.form().props.onSubmit({ preventDefault() {} });
  f.render();
  await f.form().props.onSubmit({ preventDefault() {} });
  assert.equal(f.sent.length, 1);
  assert.equal(f.button("Send Message").props.disabled, true);
  assert.equal(
    nodes(f.tree()).find((node) => node.props?.name === "message").props.value,
    validDraft().message,
  );
  assert.ok(text(f.tree()).includes("Do not send the same message again yet"));
});
