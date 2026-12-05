import {
  ZipReader,
  ZipWriter,
  Uint8ArrayReader,
  Uint8ArrayWriter,
  configure,
} from "@zip.js/zip.js/lib/zip-core-native.js";
// Pinned Mammoth adapter: uses its scoped, patched XML parser and throws on
// parser warnings as well as errors. No HTML conversion or browser DOM needed.
// @ts-expect-error Mammoth's internal XML adapter has no TypeScript declaration.
import { parseFromString } from "mammoth/lib/xml/xmldom.js";

export const ARCHIVE_LIMITS = {
  entries: 200,
  total: 20 * 1024 * 1024,
  entry: 2 * 1024 * 1024,
} as const;
const TYPES = "http://schemas.openxmlformats.org/package/2006/content-types";
const RELS = "http://schemas.openxmlformats.org/package/2006/relationships";
const WORD = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const fail = () => {
  throw new Error("UNREADABLE");
};

export function safeArchivePath(name: string): boolean {
  return (
    !!name &&
    name.length <= 240 &&
    name === name.normalize("NFC") &&
    !/[\\:%?#]/.test(name) &&
    !Array.from(name).some(
      (character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
    ) &&
    !name.startsWith("/") &&
    name
      .split("/")
      .every(
        (part, index, all) =>
          (part !== "" || index === all.length - 1) && part !== "." && part !== "..",
      )
  );
}

export function readSafeXml(bytes: Uint8Array): Document {
  let encoding = "utf-8";
  if ((bytes[0] === 255 && bytes[1] === 254) || (bytes[0] === 60 && bytes[1] === 0))
    encoding = "utf-16le";
  if ((bytes[0] === 254 && bytes[1] === 255) || (bytes[0] === 0 && bytes[1] === 60))
    encoding = "utf-16be";
  const text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
  if (/<!\s*(?:DOCTYPE|ENTITY)/i.test(text) || text.includes("\0")) fail();
  const declared = text.match(/^\s*<\?xml[^>]*encoding\s*=\s*["']([^"']+)/i)?.[1];
  if (declared && !/^utf-(?:8|16|16le|16be)$/i.test(declared)) fail();
  const doc = parseFromString(text) as Document;
  if (!doc?.documentElement || doc.documentElement.localName === "parsererror") fail();
  return doc;
}

// Counters check actual decompressed bytes BEFORE retaining each chunk. Header
// sizes are only an early rejection, never the decompression safety boundary.
export function archiveSink(state: { total: number }, chunks: Uint8Array[], signal: AbortSignal) {
  let size = 0;
  return new WritableStream<Uint8Array>({
    write(chunk) {
      signal.throwIfAborted();
      if (
        !(chunk instanceof Uint8Array) ||
        size + chunk.byteLength > ARCHIVE_LIMITS.entry ||
        state.total + chunk.byteLength > ARCHIVE_LIMITS.total
      )
        throw new Error("ARCHIVE_LIMIT");
      size += chunk.byteLength;
      state.total += chunk.byteLength;
      chunks.push(chunk.slice());
    },
  });
}

export async function rebuildDocx(
  input: ArrayBuffer,
  signal: AbortSignal,
  progress: (done: number, total: number) => void,
): Promise<ArrayBuffer> {
  // Native streaming codecs only; no Wasm, nested library workers or fetches.
  configure({ useWebWorkers: false, useCompressionStream: true, chunkSize: 64 * 1024 });
  const reader = new ZipReader(new Uint8ArrayReader(new Uint8Array(input)), {
    strictness: "strict",
    checkOverlappingEntry: true,
  });
  const files = new Map<string, Uint8Array>();
  const names = new Set<string>();
  const state = { total: 0 };
  try {
    const entries = [];
    let declaredTotal = 0;
    for await (const entry of reader.getEntriesGenerator()) {
      signal.throwIfAborted();
      if (entries.length >= ARCHIVE_LIMITS.entries) throw new Error("ARCHIVE_LIMIT");
      if (!safeArchivePath(entry.filename) || names.has(entry.filename.toLowerCase())) fail();
      names.add(entry.filename.toLowerCase());
      if (entry.encrypted) throw new Error("ENCRYPTED");
      if (
        ![0, 8].includes(entry.compressionMethod) ||
        /(?:vbaproject|activex|embeddings|\.docm$|\.exe$|\.dll$)/i.test(entry.filename)
      )
        throw new Error("UNSUPPORTED");
      if (
        !Number.isSafeInteger(entry.uncompressedSize) ||
        entry.uncompressedSize < 0 ||
        entry.uncompressedSize > ARCHIVE_LIMITS.entry
      )
        throw new Error("ARCHIVE_LIMIT");
      declaredTotal += entry.uncompressedSize;
      if (declaredTotal > ARCHIVE_LIMITS.total) throw new Error("ARCHIVE_LIMIT");
      entries.push(entry);
    }
    for (let index = 0; index < entries.length; index++) {
      const entry = entries[index];
      signal.throwIfAborted();
      if (!entry.directory) {
        const chunks: Uint8Array[] = [];
        await entry.getData(archiveSink(state, chunks, signal), {
          signal,
          checkCrc32: true,
          strictness: "strict",
          checkOverlappingEntry: true,
          useWebWorkers: false,
        });
        const bytes = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0));
        let offset = 0;
        for (const chunk of chunks) {
          bytes.set(chunk, offset);
          offset += chunk.byteLength;
        }
        files.set(entry.filename, bytes);
      }
      progress(index + 1, entries.length);
    }
    const types = files.get("[Content_Types].xml");
    const document = files.get("word/document.xml");
    if (!types || !document || !files.has("_rels/.rels")) fail();
    const contentTypes = readSafeXml(types!);
    if (
      contentTypes.documentElement.namespaceURI !== TYPES ||
      !Array.from(contentTypes.getElementsByTagNameNS(TYPES, "Override")).some(
        (item) =>
          item.getAttribute("PartName") === "/word/document.xml" &&
          item.getAttribute("ContentType") ===
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml",
      )
    )
      fail();
    const main = readSafeXml(document!);
    if (
      main.documentElement.namespaceURI !== WORD ||
      main.documentElement.localName !== "document" ||
      !main.getElementsByTagNameNS(WORD, "body").length
    )
      fail();
    for (const [name, bytes] of files) {
      if (!/\.(?:xml|rels)$/i.test(name)) continue;
      const doc = readSafeXml(bytes);
      if (
        name === "[Content_Types].xml" &&
        /macroenabled|vba|activex|oleobject/i.test(doc.toString())
      )
        throw new Error("UNSUPPORTED");
      if (/\.rels$/i.test(name)) {
        if (
          doc.documentElement.namespaceURI !== RELS ||
          doc.documentElement.localName !== "Relationships"
        )
          fail();
        const ids = new Set<string>();
        let mainRelationships = 0;
        for (const rel of Array.from(doc.getElementsByTagNameNS(RELS, "Relationship"))) {
          const id = rel.getAttribute("Id"),
            target = rel.getAttribute("Target"),
            mode = rel.getAttribute("TargetMode");
          if (!id || ids.has(id) || !target) fail();
          ids.add(id!);
          // Strip external hyperlinks/images structurally, including XML-escaped
          // attribute values. Preserve their visible text, never follow targets.
          if (mode === "External") {
            rel.parentNode?.removeChild(rel);
            continue;
          }
          if (mode && mode !== "Internal") fail();
          const owner = name === "_rels/.rels" ? "" : name.replace(/_rels\/([^/]+)\.rels$/, "$1");
          const resolved = new URL(target!, "https://docx.invalid/" + owner);
          if (
            resolved.origin !== "https://docx.invalid" ||
            resolved.search ||
            resolved.username ||
            resolved.password
          )
            fail();
          const part = decodeURIComponent(resolved.pathname.slice(1));
          if (!safeArchivePath(part) || !files.has(part)) fail();
          if (name === "_rels/.rels" && /\/officeDocument$/.test(rel.getAttribute("Type") || "")) {
            mainRelationships++;
            if (part !== "word/document.xml") fail();
          }
        }
        if (name === "_rels/.rels" && mainRelationships !== 1) fail();
      }
      // Canonical UTF-8 XML prevents a second parser from disagreeing about DTD,
      // relationships or encoding. Rebuilt ZIP uses only stored entries.
      const canonical = new TextEncoder().encode(doc.toString().replace(/^\s*<\?xml[^>]*\?>/i, ""));
      if (canonical.byteLength > ARCHIVE_LIMITS.entry) throw new Error("ARCHIVE_LIMIT");
      files.set(name, canonical);
    }
    if (
      [...files.values()].reduce((sum, bytes) => sum + bytes.byteLength, 0) > ARCHIVE_LIMITS.total
    )
      throw new Error("ARCHIVE_LIMIT");
    const output = new Uint8ArrayWriter();
    const writer = new ZipWriter(output, { level: 0, useWebWorkers: false });
    try {
      for (const [name, bytes] of files) {
        signal.throwIfAborted();
        await writer.add(name, new Uint8ArrayReader(bytes), { level: 0, signal });
      }
      return (await writer.close()).buffer as ArrayBuffer;
    } finally {
      files.clear();
    }
  } finally {
    await reader.close();
    files.clear();
  }
}
