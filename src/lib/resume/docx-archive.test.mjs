import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { after, test } from "node:test";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";
import ts from "typescript";
import * as zip from "@zip.js/zip.js/lib/zip-core-native.js";
import xml from "mammoth/lib/xml/xmldom.js";
import mammoth from "mammoth";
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
const context = createContext({
  Uint8Array,
  ArrayBuffer,
  TextDecoder,
  TextEncoder,
  WritableStream,
  AbortController,
  URL,
  Error,
});
const module = new SourceTextModule(
  ts.transpileModule(readFileSync(new URL("docx-archive.ts", import.meta.url), "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText,
  { context },
);
await module.link(async (name) => {
  const values = name === "@zip.js/zip.js/lib/zip-core-native.js" ? zip : xml;
  assert.ok(["@zip.js/zip.js/lib/zip-core-native.js", "mammoth/lib/xml/xmldom.js"].includes(name));
  return new SyntheticModule(
    Object.keys(values),
    function () {
      for (const [key, value] of Object.entries(values)) this.setExport(key, value);
    },
    { context },
  );
});
await module.evaluate();
const { rebuildDocx, archiveSink, readSafeXml, safeArchivePath, ARCHIVE_LIMITS } = module.namespace;
const text = "Synthetic resume text with Python and SQL projects.";
const types =
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>';
const rels =
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="main" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
const document = `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`;
async function fixture(extra = {}, compression = "STORE") {
  const archive = new JSZip();
  for (const [name, data] of Object.entries({
    "[Content_Types].xml": types,
    "_rels/.rels": rels,
    "word/document.xml": document,
    ...extra,
  }))
    archive.file(name, data);
  return archive.generateAsync({ type: "arraybuffer", compression });
}
const rebuild = (input, signal = new AbortController().signal) =>
  rebuildDocx(input, signal, () => {});
test("valid stored and deflated DOCX archives rebuild and extract actual raw text", async () => {
  for (const compression of ["STORE", "DEFLATE"]) {
    const rebuilt = await rebuild(await fixture({}, compression));
    const reader = new zip.ZipReader(new zip.Uint8ArrayReader(new Uint8Array(rebuilt)));
    for (const entry of await reader.getEntries()) assert.equal(entry.compressionMethod, 0);
    await reader.close();
    assert.equal(
      (await mammoth.extractRawText({ buffer: Buffer.from(rebuilt) })).value.trim(),
      text,
    );
  }
});
test("unsafe archive paths are rejected including normalized and case aliases", async () => {
  for (const path of ["../evil.xml", "/evil.xml", "a\\b", "a/./b", "a//b", "a:%2f", "a\0b"])
    assert.equal(safeArchivePath(path), false);
  assert.equal(safeArchivePath("word/_rels/document.xml.rels"), true);
  await assert.rejects(rebuild(await fixture({ "WORD/document.xml": document })));
  await assert.rejects(rebuild(await fixture({ "../evil.xml": "x" })));
});
test("missing or wrong DOCX structure is rejected", async () => {
  for (const extra of [
    { "word/document.xml": "<wrong/>" },
    { "[Content_Types].xml": "<wrong/>" },
    { "_rels/.rels": "<wrong/>" },
  ])
    await assert.rejects(rebuild(await fixture(extra)));
  await assert.rejects(rebuild(new ArrayBuffer(30)));
});
test("malformed XML and DTD/entity declarations fail before Mammoth", async () => {
  for (const value of [
    "<a><b></a>",
    '<!DOCTYPE a [<!ENTITY x "sensitive">]><a>&x;</a>',
    '<a><!ENTITY x "bad"></a>',
  ])
    assert.throws(() => readSafeXml(new TextEncoder().encode(value)));
  await assert.rejects(rebuild(await fixture({ "word/document.xml": "<w:document>" })));
});
test("external relationships including entity-obfuscated attributes are stripped", async () => {
  const external =
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://example.invalid/private" TargetMode="Exter&#110;al"/></Relationships>';
  const rebuilt = await rebuild(await fixture({ "word/_rels/document.xml.rels": external }));
  const archive = await JSZip.loadAsync(rebuilt);
  const rewritten = await archive.file("word/_rels/document.xml.rels").async("string");
  assert.ok(!rewritten.includes("example.invalid"));
  assert.ok(!rewritten.includes("External"));
  assert.equal((await mammoth.extractRawText({ buffer: Buffer.from(rebuilt) })).value.trim(), text);
});
test("internal relationships cannot escape the package or point to absent files", async () => {
  for (const target of ["https://example.invalid/a", "file:///a", "../../missing", "missing.xml"])
    await assert.rejects(
      rebuild(
        await fixture({
          "_rels/.rels": rels.replace('Target="word/document.xml"', `Target="${target}"`),
        }),
      ),
    );
});
test("macro and embedded executable/object parts are rejected", async () => {
  for (const name of [
    "word/vbaProject.bin",
    "word/activeX/a.xml",
    "word/embeddings/object.bin",
    "evil.exe",
  ])
    await assert.rejects(rebuild(await fixture({ [name]: "synthetic" })), /UNSUPPORTED/);
  await assert.rejects(
    rebuild(
      await fixture({
        "[Content_Types].xml": types.replace(
          "wordprocessingml.document.main",
          "ms-word.document.macroEnabled.main",
        ),
      }),
    ),
  );
});
test("entry-count and declared expanded-size limits are enforced", async () => {
  const entries = Object.fromEntries(Array.from({ length: 198 }, (_, i) => [`extra${i}.txt`, "x"]));
  await assert.rejects(rebuild(await fixture(entries)), /ARCHIVE_LIMIT/);
  await assert.rejects(
    rebuild(await fixture({ "large.txt": "x".repeat(ARCHIVE_LIMITS.entry + 1) }, "DEFLATE")),
    /ARCHIVE_LIMIT/,
  );
  const large = Object.fromEntries(
    Array.from({ length: 11 }, (_, i) => [`part${i}.txt`, "x".repeat(ARCHIVE_LIMITS.entry)]),
  );
  await assert.rejects(rebuild(await fixture(large, "DEFLATE")), /ARCHIVE_LIMIT/);
});
test("stream counters enforce actual per-entry bytes BEFORE retaining an overflowing chunk", async () => {
  const state = { total: 0 },
    chunks = [];
  const writer = archiveSink(state, chunks, new AbortController().signal).getWriter();
  await writer.write(new Uint8Array(ARCHIVE_LIMITS.entry));
  await assert.rejects(writer.write(new Uint8Array(1)), /ARCHIVE_LIMIT/);
  assert.equal(state.total, ARCHIVE_LIMITS.entry);
  assert.equal(chunks.length, 1);
});
test("stream counters enforce actual total bytes even when header claims are small", async () => {
  const state = { total: ARCHIVE_LIMITS.total - 1 },
    chunks = [];
  const writer = archiveSink(state, chunks, new AbortController().signal).getWriter();
  await assert.rejects(writer.write(new Uint8Array(2)), /ARCHIVE_LIMIT/);
  assert.equal(chunks.length, 0);
});
test("forged ZIP sizes, encryption flags and unsupported compression fail closed", async () => {
  const data = new Uint8Array(await fixture());
  const central = data.findIndex(
    (_, i) => data[i] === 80 && data[i + 1] === 75 && data[i + 2] === 1 && data[i + 3] === 2,
  );
  for (const [offset, value] of [
    [8, 1],
    [10, 99],
    [24, 255],
  ]) {
    const copy = data.slice();
    copy[central + offset] = value;
    await assert.rejects(rebuild(copy.buffer));
  }
});
test("cancelled validation never proceeds; progress reports completed entries", async () => {
  const abort = new AbortController();
  abort.abort();
  await assert.rejects(rebuild(await fixture(), abort.signal));
  const progress = [];
  await rebuildDocx(await fixture(), new AbortController().signal, (done, total) =>
    progress.push([done, total]),
  );
  assert.deepEqual(progress, [
    [1, 5],
    [2, 5],
    [3, 5],
    [4, 5],
    [5, 5],
  ]);
});

test("exactly 200 archive entries are allowed and corrupted stored payloads fail CRC checks", async () => {
  const extra = Object.fromEntries(Array.from({ length: 195 }, (_, i) => [`extra${i}.txt`, "x"]));
  await rebuild(await fixture(extra));
  const bytes = new Uint8Array(await fixture());
  const view = new DataView(bytes.buffer);
  const firstData = 30 + view.getUint16(26, true) + view.getUint16(28, true);
  bytes[firstData] ^= 1;
  await assert.rejects(rebuild(bytes.buffer));
});
test("UTF-16 XML is canonicalized safely and malformed Unicode paths are refused", () => {
  const xml = "<root>Résumé</root>";
  const bytes = new Uint8Array(2 + xml.length * 2);
  bytes.set([255, 254]);
  for (let i = 0; i < xml.length; i++) {
    bytes[2 + i * 2] = xml.charCodeAt(i) & 255;
    bytes[3 + i * 2] = xml.charCodeAt(i) >> 8;
  }
  assert.equal(readSafeXml(bytes).documentElement.textContent, "Résumé");
  assert.equal(safeArchivePath("e\u0301.xml"), false);
});
