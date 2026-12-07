import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";
import ts from "typescript";
import { BlobReader, TextWriter, ZipReader } from "@zip.js/zip.js/lib/zip-core-native.js";
import mammoth from "mammoth";
const originalFetch = globalThis.fetch;
let requests = 0;
globalThis.fetch = () => {
  requests++;
  throw Error("Offline exports forbid network.");
};
after(() => {
  globalThis.fetch = originalFetch;
  assert.equal(requests, 0);
});
const compile = (name) =>
  ts.transpileModule(readFileSync(new URL(name, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
const data = (s) => "data:text/javascript;base64," + Buffer.from(s).toString("base64");
const generator = data(compile("generate.ts"));
const code = compile("export.client.ts")
  .replace('"./generate"', JSON.stringify(generator))
  .replace(
    '"@zip.js/zip.js/lib/zip-core-native.js"',
    JSON.stringify(import.meta.resolve("@zip.js/zip.js/lib/zip-core-native.js")),
  );
const e = await import(data(code));
async function entries(text) {
  const blob = await e.createDocx(text);
  const reader = new ZipReader(new BlobReader(blob), { useWebWorkers: false });
  const list = await reader.getEntries();
  const result = {};
  for (const entry of list) result[entry.filename] = await entry.getData(new TextWriter());
  await reader.close();
  return { blob, list, result };
}
test("DOCX has exactly the required fixed OOXML parts, without external relationships or metadata", async () => {
  const { blob, list, result } = await entries("Alex Example\n\nA fictional application.");
  assert.equal(
    blob.type,
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  );
  assert.deepEqual(
    list.map((e) => e.filename).sort(),
    ["[Content_Types].xml", "_rels/.rels", "word/document.xml"].sort(),
  );
  assert.match(result["[Content_Types].xml"], /PartName="\/word\/document.xml"/);
  assert.match(result["_rels/.rels"], /Target="word\/document.xml"/);
  for (const value of Object.values(result))
    assert.doesNotMatch(
      value,
      /TargetMode="External"|vbaProject|docProps|<script|https:\/\/example/,
    );
  assert.ok(list.every((e) => !e.encrypted));
});
test("XML escaping, paragraph breaks, Unicode and literal hostile text survive extraction", async () => {
  const text =
    "Zoë उदाहरण 李 🚀\n\nC++ C# .NET Node.js & <skills> \"quoted\" 'apostrophe'\n<script>literal text</script>";
  const { blob, result } = await entries(text);
  const document = result["word/document.xml"];
  assert.match(document, /&amp; &lt;skills&gt; &quot;quoted&quot; &apos;apostrophe&apos;/);
  assert.match(document, /&lt;script&gt;literal text&lt;\/script&gt;/);
  assert.equal((document.match(/<w:p>/g) || []).length, 4);
  const output = await mammoth.extractRawText({ buffer: Buffer.from(await blob.arrayBuffer()) });
  for (const line of text.split("\n").filter(Boolean)) assert.ok(output.value.includes(line));
});
test("clipboard success is awaited and failure is sanitized", async () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const copied = [];
  try {
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: {
        clipboard: {
          writeText: async (value) => {
            copied.push(value);
          },
        },
      },
    });
    await e.copyLetter("Edited fictional letter");
    assert.deepEqual(copied, ["Edited fictional letter"]);
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: {
        clipboard: {
          writeText: async () => {
            throw Error("SYNTHETIC_PRIVATE_CLIPBOARD", { cause: Error("PRIVATE_CAUSE") });
          },
        },
      },
    });
    await assert.rejects(
      e.copyLetter("Fictional letter"),
      (error) => !/SYNTHETIC|PRIVATE/.test(error.message) && error.cause === undefined,
    );
  } finally {
    if (previous) Object.defineProperty(globalThis, "navigator", previous);
    else delete globalThis.navigator;
  }
});
test("empty, oversized and invalid XML text cannot be exported", async () => {
  for (const value of ["", " ", "x".repeat(8001), "bad\u0000", "bad\uD800"]) {
    await assert.rejects(e.createDocx(value));
    await assert.rejects(e.copyLetter(value));
  }
});
test("ZIP writer failures cannot expose raw exceptions or nested causes", async () => {
  const failing = data(
    'export class ZipWriter { constructor(){throw Error("SYNTHETIC_PRIVATE",{cause:Error("PRIVATE_CAUSE")});} } export class BlobWriter{} export class TextReader{}',
  );
  const broken = await import(
    data(
      compile("export.client.ts")
        .replace('"./generate"', JSON.stringify(generator))
        .replace('"@zip.js/zip.js/lib/zip-core-native.js"', JSON.stringify(failing)),
    )
  );
  await assert.rejects(
    broken.createDocx("Fictional letter"),
    (error) => !/PRIVATE/.test(error.message) && error.cause === undefined,
  );
});
test("download uses a fixed safe filename and releases anchor and Blob URL", () => {
  const original = {
    document: globalThis.document,
    create: URL.createObjectURL,
    revoke: URL.revokeObjectURL,
    timer: globalThis.setTimeout,
  };
  const revoked = [],
    timers = [];
  let clicked = 0,
    removed = 0;
  const anchor = {
    click() {
      clicked++;
    },
    remove() {
      removed++;
    },
  };
  try {
    URL.createObjectURL = () => "blob:synthetic-local";
    URL.revokeObjectURL = (value) => revoked.push(value);
    globalThis.setTimeout = (fn) => {
      timers.push(fn);
      return 1;
    };
    globalThis.document = { createElement: () => anchor, body: { append() {} } };
    e.saveDocx(new Blob(["synthetic"]));
    assert.equal(anchor.download, "career-alerts-cover-letter.docx");
    assert.equal(anchor.href, "blob:synthetic-local");
    assert.equal(clicked, 1);
    assert.equal(removed, 1);
    timers.forEach((fn) => fn());
    assert.deepEqual(revoked, ["blob:synthetic-local"]);
  } finally {
    globalThis.document = original.document;
    URL.createObjectURL = original.create;
    URL.revokeObjectURL = original.revoke;
    globalThis.setTimeout = original.timer;
  }
});
test("download failure remains sanitized and still revokes its temporary URL", () => {
  const original = {
    document: globalThis.document,
    create: URL.createObjectURL,
    revoke: URL.revokeObjectURL,
    timer: globalThis.setTimeout,
  };
  const revoked = [];
  let removed = 0;
  try {
    URL.createObjectURL = () => "blob:synthetic";
    URL.revokeObjectURL = (value) => revoked.push(value);
    globalThis.setTimeout = (fn) => {
      fn();
      return 1;
    };
    globalThis.document = {
      createElement: () => ({
        click() {
          throw Error("SYNTHETIC_PRIVATE");
        },
        remove() {
          removed++;
        },
      }),
      body: { append() {} },
    };
    assert.throws(
      () => e.saveDocx(new Blob()),
      (error) => !/PRIVATE/.test(error.message) && error.cause === undefined,
    );
    assert.equal(removed, 1);
    assert.deepEqual(revoked, ["blob:synthetic"]);
  } finally {
    globalThis.document = original.document;
    URL.createObjectURL = original.create;
    URL.revokeObjectURL = original.revoke;
    globalThis.setTimeout = original.timer;
  }
});
