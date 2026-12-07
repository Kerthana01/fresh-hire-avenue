import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";
import { Component } from "react";
import ts from "typescript";
const previousFetch = globalThis.fetch;
let requests = 0;
globalThis.fetch = () => {
  requests++;
  throw Error("Offline UI tests forbid network.");
};
after(() => {
  globalThis.fetch = previousFetch;
  assert.equal(requests, 0);
});
const compile = (file, append = "") =>
  ts.transpileModule(readFileSync(new URL(file, import.meta.url), "utf8") + append, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
const e = await import(
  "data:text/javascript;base64," + Buffer.from(compile("generate.ts")).toString("base64")
);
const jsx = (type, props) => ({ type, props: props ?? {} });
const walk = (node) =>
  !node || typeof node !== "object"
    ? []
    : Array.isArray(node)
      ? node.flatMap(walk)
      : [node, ...walk(node.props?.children)];
async function fixture({ copy, createDocx, printFailure = false } = {}) {
  const state = [],
    refs = [],
    effectDeps = [],
    confirmations = [],
    focus = [],
    copied = [],
    downloads = [],
    exportImports = [];
  let cursor = 0,
    refCursor = 0,
    effectCursor = 0,
    effects = [],
    tree,
    approve = false,
    prints = 0;
  const useState = (init) => {
    const i = cursor++;
    if (!(i in state)) state[i] = typeof init === "function" ? init() : init;
    return [
      state[i],
      (next) => {
        state[i] = typeof next === "function" ? next(state[i]) : next;
      },
    ];
  };
  const useRef = (init) => {
    const i = refCursor++;
    return (refs[i] ??= { current: init });
  };
  const useEffect = (fn, deps) => {
    const i = effectCursor++;
    if (!effectDeps[i] || deps.some((dep, j) => !Object.is(dep, effectDeps[i][j]))) {
      effectDeps[i] = deps;
      effects.push(fn);
    }
  };
  const defs = {
    "react/jsx-runtime": { jsx, jsxs: jsx, Fragment: "fragment" },
    react: { Component, useState, useRef, useEffect },
    "@tanstack/react-start": { createClientOnlyFn: (fn) => fn },
    "@/components/ui/button": { Button: "button" },
    "@/components/ui/input": { Input: "input" },
    "./CoverLetterPreview": { CoverLetterPreview: "preview" },
    "@/lib/cover-letter/generate": e,
  };
  const context = createContext({
    Intl,
    Number,
    document: {
      getElementById(id) {
        focus.push(id);
        return { focus() {} };
      },
    },
    window: {
      confirm(message) {
        confirmations.push(message);
        return approve;
      },
      print() {
        prints++;
        if (printFailure) throw Error("SYNTHETIC_PERSONAL_CONTENT");
      },
    },
  });
  const synthetic = async (values) => {
    const m = new SyntheticModule(
      Object.keys(values),
      function () {
        for (const [key, value] of Object.entries(values)) this.setExport(key, value);
      },
      { context },
    );
    await m.link(() => assert.fail("Unexpected import"));
    await m.evaluate();
    return m;
  };
  const m = new SourceTextModule(
    compile("../../components/cover-letter/CoverLetterGenerator.tsx", "\nexport {BuilderForm};"),
    {
      context,
      importModuleDynamically: async (name) => {
        assert.equal(name, "@/lib/cover-letter/export.client");
        exportImports.push(name);
        return synthetic({
          copyLetter: async (text) => {
            if (copy) await copy(text);
            copied.push(text);
          },
          createDocx: async (text) => (createDocx ? createDocx(text) : new Blob([text])),
          saveDocx: (blob) => downloads.push(blob),
        });
      },
    },
  );
  await m.link((name) => {
    assert.ok(Object.hasOwn(defs, name));
    return synthetic(defs[name]);
  });
  await m.evaluate();
  const render = () => {
    cursor = 0;
    refCursor = 0;
    effectCursor = 0;
    effects = [];
    tree = m.namespace.BuilderForm();
    effects.forEach((fn) => fn());
    return tree;
  };
  const nodes = (predicate) => walk(tree).filter(predicate);
  const control = (field) => {
    const node = nodes((n) => n.props.id === `cover-${field}`)[0];
    assert.ok(node, `Missing ${field}`);
    return node;
  };
  const change = (field, value) => {
    control(field).props.onChange({ target: { value } });
    render();
  };
  const generate = () => {
    nodes((n) => n.type === "form")[0].props.onSubmit({ preventDefault() {} });
    render();
  };
  const preview = () => nodes((n) => n.type === "preview")[0].props;
  const edit = (text) => {
    preview().onEdit(text);
    render();
  };
  const fresh = () => {
    nodes((n) => n.type === "button" && n.props.children === "Start New")[0].props.onClick();
    render();
  };
  const ready = () => {
    change("fullName", "Alex Example");
    change("jobTitle", "Developer");
    change("company", "Example Company");
    change("facts", "Used C++ and Git.");
    generate();
  };
  render();
  return {
    render,
    nodes,
    control,
    change,
    generate,
    preview,
    edit,
    fresh,
    ready,
    confirmations,
    focus,
    copied,
    downloads,
    exportImports,
    approve: (value) => {
      approve = value;
    },
    prints: () => prints,
  };
}
const settle = () => new Promise((resolve) => setImmediate(resolve));
test("initial UI has eight primary fields, collapsed customization and no export initialization", async () => {
  const f = await fixture(),
    section = f.nodes((n) => n.type === "section")[0];
  assert.equal(
    walk(section).filter((n) => ["input", "select", "textarea"].includes(n.type)).length,
    8,
  );
  assert.equal(f.nodes((n) => n.type === "details")[0].props.open, false);
  assert.equal(f.preview().generated, null);
  assert.deepEqual(f.exportImports, []);
});
test("invalid primary and optional values have field-specific guidance and focus", async () => {
  const f = await fixture();
  f.generate();
  assert.equal(f.focus.at(-1), "cover-fullName");
  f.ready();
  for (const [field, value] of [
    ["recipient", "r".repeat(1000)],
    ["subject", "s".repeat(1000)],
    ["motivation", "m"],
  ])
    f.change(field, value);
  f.generate();
  assert.equal(f.nodes((n) => n.type === "details")[0].props.open, true);
  assert.equal(f.focus.at(-1), "cover-motivation");
});
test("oversized field changes are rejected without silently truncating or replacing prior text", async () => {
  const f = await fixture();
  f.change("fullName", "Alex Example");
  f.change("fullName", "x".repeat(121));
  assert.equal(f.control("fullName").props.value, "Alex Example");
  assert.match(f.nodes((n) => n.props.role === "alert")[0].props.children, /Change not applied/);
});
test("manual edits survive regeneration and Generate unless replacement is confirmed", async () => {
  const f = await fixture();
  f.ready();
  f.edit("Manually edited fictional letter");
  f.preview().onRegenerate();
  f.render();
  assert.equal(f.preview().letter, "Manually edited fictional letter");
  f.generate();
  assert.equal(f.preview().letter, "Manually edited fictional letter");
  assert.equal(f.confirmations.length, 2);
  f.approve(true);
  f.preview().onRegenerate();
  f.render();
  assert.notEqual(f.preview().letter, "Manually edited fictional letter");
  assert.equal(f.preview().edited, false);
});
test("regeneration creates alternate wording using the same supplied facts", async () => {
  const f = await fixture();
  f.ready();
  const old = f.preview().letter;
  f.preview().onRegenerate();
  f.render();
  assert.notEqual(f.preview().letter, old);
  assert.ok(f.preview().letter.includes("I used C++ and Git."));
});
test("changed inputs preserve the draft, mark it outdated and block stale exports", async () => {
  const f = await fixture();
  f.ready();
  const original = f.preview().letter;
  f.change("company", "Another Example");
  assert.equal(f.preview().letter, original);
  assert.equal(f.preview().stale, true);
  f.preview().onRegenerate();
  f.preview().onCopy();
  f.preview().onDownload();
  f.preview().onPrint();
  await settle();
  assert.deepEqual(f.exportImports, []);
  assert.equal(f.prints(), 0);
  f.generate();
  assert.equal(f.preview().stale, false);
  assert.match(f.preview().letter, /Another Example/);
});
test("copy uses the current edited text and reports success only after resolution", async () => {
  let resolve;
  const pending = new Promise((done) => {
    resolve = done;
  });
  const f = await fixture({ copy: () => pending });
  f.ready();
  f.edit("Edited fictional letter");
  f.preview().onCopy();
  f.render();
  await settle();
  assert.equal(f.preview().status, "");
  assert.equal(f.preview().busy, true);
  resolve();
  await settle();
  f.render();
  assert.deepEqual(f.copied, ["Edited fictional letter"]);
  assert.match(f.preview().status, /copied/);
  assert.equal(f.preview().busy, false);
});
test("clipboard failure never reports success or exposes private diagnostics", async () => {
  const f = await fixture({
    copy: async () => {
      throw Error("SYNTHETIC_PERSONAL_CONTENT", { cause: Error("PRIVATE_CAUSE") });
    },
  });
  f.ready();
  f.preview().onCopy();
  await settle();
  f.render();
  assert.equal(f.preview().status, "");
  const alert = f.nodes((n) => n.props.role === "alert")[0].props.children;
  assert.match(alert, /Copy did not complete/);
  assert.doesNotMatch(alert, /SYNTHETIC|PRIVATE/);
  assert.equal(f.preview().busy, false);
});
test("DOCX export uses edited text and reports a request, not verified file saving", async () => {
  const values = [];
  const f = await fixture({
    createDocx: async (text) => {
      values.push(text);
      return new Blob([text]);
    },
  });
  f.ready();
  f.edit("Edited fictional application");
  f.preview().onDownload();
  await settle();
  f.render();
  assert.deepEqual(values, ["Edited fictional application"]);
  assert.equal(f.downloads.length, 1);
  assert.match(f.preview().status, /download requested/);
});
test("Start New preserves manual edits on cancel and clears all state after confirmation", async () => {
  const f = await fixture();
  f.ready();
  f.edit("Edited fictional letter");
  f.fresh();
  assert.equal(f.preview().letter, "Edited fictional letter");
  f.approve(true);
  f.fresh();
  assert.equal(f.preview().generated, null);
  assert.equal(f.preview().letter, "");
  assert.equal(f.preview().edited, false);
  assert.equal(f.preview().stale, false);
  assert.equal(f.control("fullName").props.value, "");
  assert.equal(f.nodes((n) => n.type === "details")[0].props.open, false);
  assert.match(f.confirmations.at(-1), /will not be erased/);
});
test("overlong manual edits are rejected and an empty edited letter cannot be exported", async () => {
  const f = await fixture();
  f.ready();
  const before = f.preview().letter;
  f.edit("x".repeat(8001));
  assert.equal(f.preview().letter, before);
  f.edit("");
  f.preview().onCopy();
  await settle();
  f.render();
  assert.equal(f.exportImports.length, 0);
});
test("print requests are user-triggered and failures remain sanitized", async () => {
  const f = await fixture();
  f.ready();
  f.preview().onPrint();
  f.render();
  assert.equal(f.prints(), 1);
  assert.match(f.preview().status, /Print dialog requested/);
  const bad = await fixture({ printFailure: true });
  bad.ready();
  bad.preview().onPrint();
  bad.render();
  assert.equal(bad.preview().status, "");
  assert.doesNotMatch(bad.nodes((n) => n.props.role === "alert")[0].props.children, /SYNTHETIC/);
});
test("preview renders hostile text as plain text and print styling excludes non-letter UI", async () => {
  const context = createContext({});
  const m = new SourceTextModule(compile("../../components/cover-letter/CoverLetterPreview.tsx"), {
    context,
  });
  const defs = {
    "react/jsx-runtime": { jsx, jsxs: jsx, Fragment: "fragment" },
    "lucide-react": Object.fromEntries(
      ["FileText", "Check", "Copy", "Download", "Printer", "RefreshCw", "Pencil"].map((n) => [
        n,
        "icon",
      ]),
    ),
    "@/components/ui/button": { Button: "button" },
    "@/lib/cover-letter/generate": e,
  };
  await m.link(async (name) => {
    const values = defs[name];
    assert.ok(values);
    const d = new SyntheticModule(
      Object.keys(values),
      function () {
        for (const [k, v] of Object.entries(values)) this.setExport(k, v);
      },
      { context },
    );
    await d.link(() => assert.fail());
    await d.evaluate();
    return d;
  });
  await m.evaluate();
  const text = "<script>synthetic</script>\n\nC++ .NET";
  const tree = m.namespace.CoverLetterPreview({
    generated: { usedFacts: [text], totalFacts: 1, notices: [] },
    letter: text,
    edited: true,
    editing: false,
    stale: false,
    busy: false,
    status: "",
  });
  assert.equal(walk(tree).find((n) => n.props.id === "cover-letter-print").props.children, text);
  assert.equal(walk(tree).filter((n) => n.props.dangerouslySetInnerHTML).length, 0);
  const css = m.namespace.PRINT_STYLES;
  assert.match(css, /@media print/);
  assert.match(css, /@page/);
  assert.match(css, /\[data-cover-letter-ui\].*display: none/s);
  assert.match(css, /#cover-letter-print.*display: block/s);
  assert.match(css, /overflow: visible/);
});
