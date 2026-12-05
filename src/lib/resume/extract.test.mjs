import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";
import { Worker as NodeWorker } from "node:worker_threads";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";
import ts from "typescript";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import mammoth from "mammoth";
import { createRequire } from "node:module";

const JSZip = createRequire(import.meta.resolve("mammoth"))("jszip");
let network = 0;
const originalFetch = globalThis.fetch;
globalThis.fetch = () => {
  network++;
  throw Error("Offline tests forbid network.");
};
after(() => {
  globalThis.fetch = originalFetch;
  assert.equal(network, 0);
});
const jsx = (type, props) => ({ type, props: props ?? {} });
async function load(file, definitions, { globals = {}, dynamic } = {}) {
  const context = createContext({
    ArrayBuffer,
    Uint8Array,
    TextDecoder,
    TextEncoder,
    AbortController,
    Error,
    URL,
    Blob,
    Object,
    Promise,
    ...globals,
  });
  const synthetic = async (values) => {
    const m = new SyntheticModule(
      Object.keys(values),
      function () {
        for (const [k, v] of Object.entries(values)) this.setExport(k, v);
      },
      { context },
    );
    await m.link(() => assert.fail("Unexpected import"));
    await m.evaluate();
    return m;
  };
  const source = ts.transpileModule(readFileSync(new URL(file, import.meta.url), "utf8"), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  const module = new SourceTextModule(source, {
    context,
    importModuleDynamically: async (name) =>
      synthetic(await (dynamic ? dynamic(name) : definitions[name])),
  });
  await module.link((name) => {
    assert.ok(Object.hasOwn(definitions, name), "Unexpected import: " + name);
    return synthetic(definitions[name]);
  });
  await module.evaluate();
  return module.namespace;
}
function pdfFixture(pages = 1, text = "Synthetic resume with Python SQL education and projects") {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Count ${pages} /Kids [${Array.from({ length: pages }, (_, i) => `${4 + i * 2} 0 R`).join(" ")}] >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  for (let i = 0; i < pages; i++) {
    const stream = `BT /F1 12 Tf 20 100 Td (${text}) Tj ET`;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`,
      `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
    );
  }
  let output = "%PDF-1.7\n";
  const offsets = [0];
  objects.forEach((object, i) => {
    offsets.push(Buffer.byteLength(output));
    output += `${i + 1} 0 obj\n${object}\nendobj\n`;
  });
  const start = Buffer.byteLength(output);
  output +=
    `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n` +
    offsets
      .slice(1)
      .map((n) => `${String(n).padStart(10, "0")} 00000 n \n`)
      .join("") +
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
  return new TextEncoder().encode(output).buffer;
}
async function nativePdfPort() {
  const code = `const {parentPort}=require('node:worker_threads');const callbacks=new Map();Object.assign(globalThis,{postMessage:(d,t)=>parentPort.postMessage(d,t),addEventListener:(type,fn)=>{if(type==='message'){const cb=data=>fn({data});callbacks.set(fn,cb);parentPort.on('message',cb);}},removeEventListener:(type,fn)=>{parentPort.off('message',callbacks.get(fn));callbacks.delete(fn);}});globalThis.self=globalThis;import(${JSON.stringify(import.meta.resolve("pdfjs-dist/legacy/build/pdf.worker.min.mjs"))}).then(m=>{m.WorkerMessageHandler.initializeFromPort(self);parentPort.postMessage('offline-ready');});`;
  const thread = new NodeWorker(code, { eval: true });
  await new Promise((resolve, reject) => {
    thread.on("message", (data) => {
      if (data === "offline-ready") resolve();
    });
    thread.once("error", reject);
  });
  const listeners = new Map();
  return {
    postMessage: (d, t) => thread.postMessage(d, t),
    addEventListener(type, fn) {
      if (type === "message") {
        const cb = (data) => fn({ data });
        listeners.set(fn, cb);
        thread.on("message", cb);
      }
    },
    removeEventListener(type, fn) {
      const cb = listeners.get(fn);
      if (cb) thread.off("message", cb);
      listeners.delete(fn);
    },
    terminate: () => thread.terminate(),
  };
}
async function controller({
  pdf = pdfjs,
  hang = false,
  late = false,
  asset = "/assets/trusted-worker.js",
} = {}) {
  const workers = [],
    revoked = [],
    timers = [],
    imports = [];
  const fakeUrl = class extends URL {
    static createObjectURL() {
      return "blob:https://local.invalid/fixed";
    }
    static revokeObjectURL(url) {
      revoked.push(url);
    }
  };
  class Worker {
    listeners = new Map();
    dead = false;
    constructor(url, options) {
      assert.equal(url, "blob:https://local.invalid/fixed");
      assert.equal(options.type, "module");
      workers.push(this);
      queueMicrotask(() => {
        if (!hang) this.emit({ type: "bootstrap-ready" });
      });
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type).add(fn);
    }
    removeEventListener(type, fn) {
      this.listeners.get(type)?.delete(fn);
    }
    emit(data) {
      for (const fn of this.listeners.get("message") ?? []) fn({ data });
      this.onmessage?.({ data });
    }
    postMessage() {
      if (!late)
        queueMicrotask(() => this.emit({ type: "result", text: "Synthetic extracted resume" }));
    }
    terminate() {
      this.dead = true;
    }
  }
  const module = await load(
    "extract.client.ts",
    { "./analysis": { RESUME_LIMIT: 50000 } },
    {
      globals: {
        window: {
          location: {
            href: "https://local.invalid/tools/ats-resume-checker",
            origin: "https://local.invalid",
          },
        },
        URL: fakeUrl,
        Worker,
        setTimeout: (fn, delay) => {
          assert.equal(delay, 10000);
          timers.push(fn);
          return timers.length;
        },
        clearTimeout() {},
      },
      dynamic: async (name) => {
        imports.push(name);
        if (name === "pdfjs-dist/legacy/build/pdf.mjs") return pdf;
        assert.ok(
          [
            "./resume.worker.ts?worker&url",
            "pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker&url",
          ].includes(name),
        );
        return { default: asset };
      },
    },
  );
  return { module, workers, revoked, timers, imports };
}
test("file structure and extension must agree; OLE-encrypted DOCX is identified", async () => {
  const { module: m } = await controller();
  assert.equal(m.identifyDocument("resume.PDF", new Uint8Array(pdfFixture())), "pdf");
  assert.equal(m.identifyDocument("resume.docx", new Uint8Array([80, 75, 3, 4])), "docx");
  for (const name of ["a.doc", "a.docm", "a.html", "a.docx"])
    assert.throws(() => m.identifyDocument(name, new Uint8Array(pdfFixture())));
  assert.throws(
    () => m.identifyDocument("a.docx", new Uint8Array([208, 207, 17, 224])),
    (e) => e.code === "ENCRYPTED",
  );
});
test("oversize, empty, disguised and unsupported files stop before loading parsers", async () => {
  const f = await controller();
  for (const file of [
    { name: "a.pdf", size: 5242881 },
    { name: "a.pdf", size: 0 },
    { name: "a.exe", size: 20 },
    {
      name: "a.docx",
      size: 8,
      arrayBuffer: async () => new TextEncoder().encode("%PDF-1.7").buffer,
    },
  ])
    await assert.rejects(f.module.startExtraction(file, () => {}).promise);
  assert.equal(f.imports.length, 0);
});
test("valid synthetic PDF extracts through the actual PDF.js worker, not fake-worker fallback", async () => {
  const { module: m } = await controller();
  const port = await nativePdfPort();
  const cleanups = [];
  const progress = [];
  try {
    const text = await m.extractPdf(
      pdfFixture(),
      port,
      (done, total) => progress.push([done, total]),
      (fn) => cleanups.push(fn),
    );
    assert.match(text, /Synthetic resume with Python SQL/);
    assert.deepEqual(progress, [[1, 1]]);
  } finally {
    for (const fn of cleanups.reverse()) fn();
    await port.terminate();
  }
});
test("actual PDF worker rejects eleven pages, malformed data and scanned/image-only pages", async () => {
  const { module: m } = await controller();
  for (const [bytes, expected] of [
    [pdfFixture(11), "PAGE_LIMIT"],
    [new TextEncoder().encode("%PDF-1.7\ninvalid").buffer, null],
    [pdfFixture(1, ""), "NO_TEXT"],
  ]) {
    const port = await nativePdfPort();
    const cleanups = [];
    try {
      await assert.rejects(
        m.extractPdf(
          bytes,
          port,
          () => {},
          (fn) => cleanups.push(fn),
        ),
        (e) => !expected || e.code === expected,
      );
    } finally {
      for (const fn of cleanups.reverse()) fn();
      await port.terminate();
    }
  }
});
test("PDF extraction passes a real port and disables auxiliary I/O, scripting surfaces and rendering", async () => {
  let params;
  const worker = { destroy() {} };
  const fake = {
    PDFWorker: {
      create(p) {
        assert.ok(p.port);
        worker.port = p.port;
        return worker;
      },
    },
    getDocument(p) {
      params = p;
      return {
        destroy: async () => {},
        promise: Promise.resolve({
          numPages: 1,
          getPermissions: async () => null,
          hasJSActions: async () => false,
          getPage: async () => ({
            streamTextContent: () =>
              new ReadableStream({
                start(c) {
                  c.enqueue({ items: [{ str: "hello", hasEOL: false }] });
                  c.close();
                },
              }),
            cleanup() {},
          }),
        }),
      };
    },
  };
  const { module: m } = await controller({ pdf: fake });
  assert.equal(
    await m.extractPdf(
      pdfFixture(),
      {},
      () => {},
      () => {},
    ),
    "hello",
  );
  assert.equal(params.worker, worker);
  assert.equal(params.useWorkerFetch, false);
  assert.equal(params.useWasm, false);
  assert.equal(params.enableXfa, false);
  assert.equal(params.disableFontFace, true);
  assert.equal(params.disableWorkerRendering, true);
  assert.equal(params.stopAtErrors, true);
  assert.ok(params.data instanceof Uint8Array);
  assert.ok(!params.url);
  await assert.rejects(new params.BinaryDataFactory().fetch());
});
test("PDF encrypted, JavaScript-action and excessive-text results are rejected", async () => {
  for (const kind of ["encrypted", "script", "long"]) {
    const fake = {
      PDFWorker: { create: (p) => ({ port: p.port, destroy() {} }) },
      getDocument: () => ({
        destroy: async () => {},
        promise: Promise.resolve({
          numPages: 1,
          getPermissions: async () => (kind === "encrypted" ? new Set() : null),
          hasJSActions: async () => kind === "script",
          getPage: async () => ({
            streamTextContent: () =>
              new ReadableStream({
                start(c) {
                  c.enqueue({ items: [{ str: "x".repeat(50001) }] });
                  c.close();
                },
              }),
            cleanup() {},
          }),
        }),
      }),
    };
    const { module: m } = await controller({ pdf: fake });
    await assert.rejects(
      m.extractPdf(
        pdfFixture(),
        {},
        () => {},
        () => {},
      ),
      (e) => e.code === { encrypted: "ENCRYPTED", script: "UNSUPPORTED", long: "TEXT_LIMIT" }[kind],
    );
  }
});
test("DOCX controller lazy-loads the worker asset, transfers bytes and releases workers/URLs", async () => {
  const f = await controller();
  assert.equal(f.imports.length, 0);
  const file = new File([new Uint8Array([80, 75, 3, 4, 0])], "resume.docx");
  assert.equal(
    await f.module.startExtraction(file, () => {}).promise,
    "Synthetic extracted resume",
  );
  assert.deepEqual(f.imports, ["./resume.worker.ts?worker&url"]);
  assert.ok(f.workers[0].dead);
  assert.ok(f.revoked.length > 0);
});
test("cancel and ten-second timeout reject with fixed diagnostics and terminate workers", async () => {
  for (const timeout of [false, true]) {
    const f = await controller({ hang: true });
    const task = f.module.startExtraction(
      new File([new Uint8Array([80, 75, 3, 4, 0])], "resume.docx"),
      () => {},
    );
    await new Promise((resolve) => setImmediate(resolve));
    if (timeout) f.timers[0]();
    else task.cancel();
    await assert.rejects(task.promise, (e) => e.code === (timeout ? "TIMEOUT" : "CANCELLED"));
    assert.ok(f.workers[0].dead);
    assert.ok(f.revoked.length > 0);
  }
});
test("late worker results and sensitive error messages cannot escape a cancelled extraction", async () => {
  const f = await controller({ late: true });
  const task = f.module.startExtraction(
    new File([new Uint8Array([80, 75, 3, 4, 0])], "private-name.docx"),
    () => {},
  );
  await new Promise((resolve) => setImmediate(resolve));
  task.cancel();
  f.workers[0].emit({ type: "result", text: "PRIVATE_MARKER" });
  await assert.rejects(
    task.promise,
    (e) => !e.message.includes("PRIVATE_MARKER") && !e.message.includes("private-name"),
  );
});
test("Mammoth worker uses actual raw-text extraction on a rebuilt synthetic DOCX", async () => {
  const archiveNs = await import(
    "data:text/javascript;base64," +
      Buffer.from(
        ts
          .transpileModule(readFileSync(new URL("docx-archive.ts", import.meta.url), "utf8"), {
            compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
          })
          .outputText.replace(
            '"@zip.js/zip.js/lib/zip-core-native.js"',
            JSON.stringify(import.meta.resolve("@zip.js/zip.js/lib/zip-core-native.js")),
          )
          .replace(
            '"mammoth/lib/xml/xmldom.js"',
            JSON.stringify(import.meta.resolve("mammoth/lib/xml/xmldom.js")),
          ),
      ).toString("base64")
  );
  const m = await load("resume.worker.ts", {
    mammoth: {
      default: {
        extractRawText: ({ arrayBuffer }) =>
          mammoth.extractRawText({ buffer: Buffer.from(arrayBuffer) }),
      },
    },
    "./docx-archive": archiveNs,
  });
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  );
  zip.file(
    "_rels/.rels",
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  );
  zip.file(
    "word/document.xml",
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Synthetic DOCX resume</w:t></w:r></w:p></w:body></w:document>',
  );
  assert.equal(
    (
      await m.extractDocx(
        await zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE" }),
        () => {},
      )
    ).trim(),
    "Synthetic DOCX resume",
  );
  const original = await zip.file("word/document.xml").async("string");
  for (const [length, code] of [
    [49998, null],
    [49999, "TEXT_LIMIT"],
    [0, "NO_TEXT"],
  ]) {
    zip.file("word/document.xml", original.replace("Synthetic DOCX resume", "x".repeat(length)));
    const bytes = await zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE" });
    if (code)
      await assert.rejects(
        m.extractDocx(bytes, () => {}),
        (error) => error.message === code,
      );
    else assert.equal((await m.extractDocx(bytes, () => {})).length, 50000);
  }
});

async function uploadFixture() {
  const values = [],
    refs = [],
    effects = [],
    jobs = [],
    texts = [],
    busy = [];
  let stateIndex = 0,
    refIndex = 0;
  class FixedError extends Error {}
  const module = await load("../../components/resume/ResumeUpload.tsx", {
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "@tanstack/react-start": { createClientOnlyFn: (fn) => fn },
    react: {
      useImperativeHandle(ref, create) {
        if (ref) ref.current = create();
      },
      useEffect: (fn) => effects.push(fn),
      useState(init) {
        const i = stateIndex++;
        if (!(i in values)) values[i] = init;
        return [
          values[i],
          (value) => {
            values[i] = typeof value === "function" ? value(values[i]) : value;
          },
        ];
      },
      useRef(init) {
        const i = refIndex++;
        return refs[i] ?? (refs[i] = { current: init });
      },
    },
    "lucide-react": { FileText: "icon", Upload: "icon", X: "icon" },
    "@/components/ui/button": { Button: "button" },
    "@/lib/resume/extract.client": {
      ExtractionError: FixedError,
      startExtraction(file, progress) {
        let resolve, reject;
        const promise = new Promise((yes, no) => {
          resolve = yes;
          reject = no;
        });
        const job = {
          file,
          resolve,
          reject,
          progress,
          cancelled: false,
          promise,
          cancel() {
            this.cancelled = true;
          },
        };
        jobs.push(job);
        return job;
      },
    },
  });
  function visit(node, type) {
    if (!node) return [];
    if (Array.isArray(node)) return node.flatMap((n) => visit(n, type));
    if (typeof node !== "object") return [];
    return [...(node.type === type ? [node] : []), ...visit(node.props?.children, type)];
  }
  const render = () => {
    stateIndex = 0;
    refIndex = 0;
    return module.ResumeUpload({
      onText: (text) => texts.push(text),
      onBusy: (value) => busy.push(value),
    });
  };
  return {
    jobs,
    texts,
    busy,
    values,
    effects,
    render,
    visit,
    async select(file) {
      const input = visit(render(), "input")[0];
      input.props.onChange({ target: { files: [{ size: 2048, ...file }], value: "selected" } });
      await new Promise((resolve) => setImmediate(resolve));
    },
  };
}
test("live FileList survives input reset, immediately shows the filename and permits same-file reselection", async () => {
  const f = await uploadFixture();
  let files = [{ name: "Synthetic.pdf", size: 4096 }];
  let picked = 0;
  const native = {
    files,
    click() {
      picked++;
    },
    set value(value) {
      if (value === "") files.length = 0;
    },
  };
  let input = f.visit(f.render(), "input")[0];
  input.props.ref.current = native;
  input.props.onChange({ target: native });
  assert.equal(files.length, 0);
  assert.match(visibleText(f.render()), /Synthetic.pdf/);
  assert.equal(f.render().props["data-upload-state"], "processing");
  await new Promise((r) => setImmediate(r));
  assert.equal(f.jobs.length, 1);
  assert.equal(f.jobs[0].file.name, "Synthetic.pdf");
  f.jobs[0].resolve("Synthetic readable text");
  await new Promise((r) => setImmediate(r));
  assert.equal(f.render().props["data-upload-state"], "success");
  f.visit(f.render(), "button")
    .find((n) => n.props.children === "Change File")
    .props.onClick();
  assert.equal(picked, 1);
  files.push({ name: "Synthetic.pdf", size: 4096 });
  input.props.onChange({ target: native });
  await new Promise((r) => setImmediate(r));
  assert.equal(f.jobs.length, 2);
  f.jobs[1].resolve("Replacement readable text");
  await new Promise((r) => setImmediate(r));
  assert.match(visibleText(f.render()), /Resume uploaded successfully/);
});

test("cancel has an explicit cancelled state and a late extraction cannot show success", async () => {
  const f = await uploadFixture();
  await f.select({ name: "Synthetic.docx" });
  f.visit(f.render(), "button")
    .find((n) => n.props.children === "Cancel")
    .props.onClick();
  assert.equal(f.render().props["data-upload-state"], "cancelled");
  assert.match(visibleText(f.render()), /Browse Files/);
  f.jobs[0].resolve("Late synthetic text");
  await new Promise((r) => setImmediate(r));
  assert.doesNotMatch(visibleText(f.render()), /Resume ready/);
  assert.equal(f.texts.at(-1), "");
});

test("replacement cancels the previous task and old completion cannot overwrite new text", async () => {
  const f = await uploadFixture();
  await f.select({ name: "old.pdf" });
  await f.select({ name: "new.docx" });
  assert.ok(f.jobs[0].cancelled);
  f.jobs[0].resolve("OLD_PRIVATE_TEXT");
  await new Promise((r) => setImmediate(r));
  assert.ok(!f.texts.includes("OLD_PRIVATE_TEXT"));
  f.jobs[1].resolve("NEW_SYNTHETIC_TEXT");
  await new Promise((r) => setImmediate(r));
  assert.equal(f.texts.at(-1), "NEW_SYNTHETIC_TEXT");
  assert.equal(f.busy.at(-1), false);
});
test("remove/cancel and unmount invalidate pending completions and release the active task", async () => {
  const f = await uploadFixture();
  await f.select({ name: "synthetic.docx" });
  const remove = f.visit(f.render(), "button").find((node) => node.props.children === "Cancel");
  remove.props.onClick();
  assert.ok(f.jobs[0].cancelled);
  f.jobs[0].resolve("STALE_PRIVATE_TEXT");
  await new Promise((r) => setImmediate(r));
  assert.ok(!f.texts.includes("STALE_PRIVATE_TEXT"));
  assert.equal(f.texts.at(-1), "");
  assert.equal(f.busy.at(-1), false);
  await f.select({ name: "synthetic.pdf" });
  const cleanup = f.effects[0]();
  cleanup();
  assert.ok(f.jobs[1].cancelled);
  f.jobs[1].resolve("UNMOUNTED_PRIVATE_TEXT");
  await new Promise((r) => setImmediate(r));
  assert.ok(!f.texts.includes("UNMOUNTED_PRIVATE_TEXT"));
});

function visibleText(node) {
  if (Array.isArray(node)) return node.map(visibleText).join(" ");
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "object") return visibleText(node.props?.children);
  return String(node);
}

test("empty upload state has a prominent browse action and document limits", async () => {
  const f = await uploadFixture();
  const tree = f.render();
  const browse = f.visit(tree, "button").find((node) => node.props.children === "Browse Files");
  assert.ok(browse);
  assert.notEqual(browse.props.variant, "ghost");
  assert.match(visibleText(tree), /Drag and drop your file here/);
  assert.match(visibleText(tree), /PDF or DOCX/);
  assert.match(visibleText(tree), /5 MiB.*10 pages.*50,000/);
  assert.ok(!f.visit(tree, "button").some((node) => node.props.children === "Cancel"));
});

test("selected file card displays metadata, processing status, replacement and removal", async () => {
  const f = await uploadFixture();
  await f.select({ name: "Synthetic Resume.docx", size: 4096 });
  let tree = f.render();
  assert.match(visibleText(tree), /Synthetic Resume.docx/);
  assert.match(visibleText(tree), /DOCX document.*4.0 KiB/);
  assert.match(visibleText(tree), /Reading your resume/);
  const buttons = f.visit(tree, "button");
  assert.ok(buttons.some((node) => node.props.children === "Change File"));
  assert.ok(buttons.some((node) => visibleText(node) === " Remove"));
  assert.ok(buttons.some((node) => node.props.children === "Cancel"));
  assert.ok(!buttons.some((node) => node.props.children === "Browse Files"));
  f.jobs[0].resolve("Synthetic extracted resume");
  await new Promise((resolve) => setImmediate(resolve));
  tree = f.render();
  assert.match(visibleText(tree), /Synthetic Resume.docx/);
  assert.match(visibleText(tree), /Resume ready/);
  assert.ok(!f.visit(tree, "button").some((node) => node.props.children === "Cancel"));
});

test("removing a completed file clears text and metadata and restores the dropzone", async () => {
  const f = await uploadFixture();
  await f.select({ name: "Synthetic.pdf", size: 2 * 1024 * 1024 });
  f.jobs[0].resolve("Synthetic extracted resume");
  await new Promise((resolve) => setImmediate(resolve));
  assert.match(visibleText(f.render()), /PDF document.*2.0 MiB/);
  const remove = f.visit(f.render(), "button").find((node) => /Remove/.test(visibleText(node)));
  remove.props.onClick();
  assert.equal(f.texts.at(-1), "");
  assert.equal(f.values[0], null);
  assert.doesNotMatch(visibleText(f.render()), /Synthetic.pdf/);
  assert.match(visibleText(f.render()), /Browse Files/);
});

test("empty extracted text never displays a ready state", async () => {
  const f = await uploadFixture();
  await f.select({ name: "Empty.pdf" });
  f.jobs[0].resolve("   ");
  await new Promise((r) => setImmediate(r));
  assert.doesNotMatch(visibleText(f.render()), /Resume ready/);
  assert.match(visibleText(f.render()), /No usable text/);
});

test("failed extraction retains a replaceable file card without displaying raw failures", async () => {
  const f = await uploadFixture();
  await f.select({ name: "Unreadable.pdf" });
  f.jobs[0].reject(new Error("SYNTHETIC_PRIVATE_FAILURE"));
  await new Promise((resolve) => setImmediate(resolve));
  const tree = f.render();
  assert.match(visibleText(tree), /Unreadable.pdf/);
  assert.match(visibleText(tree), /Extraction unsuccessful/);
  assert.doesNotMatch(visibleText(tree), /SYNTHETIC_PRIVATE_FAILURE/);
  assert.ok(f.visit(tree, "button").some((node) => node.props.children === "Change File"));
  assert.ok(!f.visit(tree, "button").some((node) => node.props.children === "Cancel"));
});
test("upload progress is indeterminate until real worker progress arrives and controls are keyboard buttons", async () => {
  const f = await uploadFixture();
  assert.ok(f.visit(f.render(), "button").every((node) => node.props.type === "button"));
  await f.select({ name: "synthetic.pdf" });
  assert.equal(f.visit(f.render(), "progress")[0].props.value, undefined);
  f.jobs[0].progress({ phase: "extracting", percent: 50 });
  assert.equal(f.visit(f.render(), "progress")[0].props.value, 50);
  f.jobs[0].resolve("synthetic");
  await new Promise((r) => setImmediate(r));
});
test("worker failures expose only fixed controller diagnostics", async () => {
  const f = await controller({ late: true });
  const task = f.module.startExtraction(
    new File([new Uint8Array([80, 75, 3, 4, 0])], "private-name.docx"),
    () => {},
  );
  await new Promise((r) => setImmediate(r));
  f.workers[0].emit({ type: "error", code: "SENSITIVE_MARKER" });
  await assert.rejects(
    task.promise,
    (e) => e.code === "UNREADABLE" && !e.message.includes("SENSITIVE_MARKER"),
  );
  assert.ok(f.workers[0].dead);
});
test("ten-second timeout is configured exactly and cancellation before file read completion starts no worker", async () => {
  const f = await controller();
  assert.equal(f.module.EXTRACTION_TIMEOUT, 10000);
  let resolve;
  const task = f.module.startExtraction(
    {
      name: "a.docx",
      size: 5,
      arrayBuffer: () =>
        new Promise((r) => {
          resolve = r;
        }),
    },
    () => {},
  );
  task.cancel();
  await assert.rejects(task.promise, (e) => e.code === "CANCELLED");
  resolve(new Uint8Array([80, 75, 3, 4, 0]).buffer);
  await new Promise((r) => setImmediate(r));
  assert.equal(f.workers.length, 0);
});

test("cross-origin, credential-bearing and fragment worker URLs never create a worker", async () => {
  for (const asset of [
    "https://forbidden.invalid/worker.js",
    "https://user:password@local.invalid/worker.js",
    "/assets/worker.js#fragment",
  ]) {
    const f = await controller({ asset });
    await assert.rejects(
      f.module.startExtraction(
        new File([new Uint8Array([80, 75, 3, 4, 0])], "resume.docx"),
        () => {},
      ).promise,
      (error) => error.code === "WORKER",
    );
    assert.equal(f.workers.length, 0);
  }
});
test("a ten-page PDF is permitted and reports ten completed pages", async () => {
  const { module: m } = await controller();
  const port = await nativePdfPort();
  const cleanups = [];
  const progress = [];
  try {
    const text = await m.extractPdf(
      pdfFixture(10),
      port,
      (done, total) => progress.push([done, total]),
      (fn) => cleanups.push(fn),
    );
    assert.ok(text.includes("Synthetic"));
    assert.equal(progress.length, 10);
    assert.deepEqual(progress.at(-1), [10, 10]);
  } finally {
    for (const fn of cleanups.reverse()) fn();
    await port.terminate();
  }
});
