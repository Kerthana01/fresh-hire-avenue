import { RESUME_LIMIT } from "./analysis";

export const FILE_LIMIT = 5 * 1024 * 1024;
export const PAGE_LIMIT = 10;
export const EXTRACTION_TIMEOUT = 10_000;
export const EXTRACTION_ERRORS = {
  UNSUPPORTED:
    "Choose a PDF or DOCX resume. This document contains unsupported features; paste its text instead.",
  FILE_LIMIT: "The file exceeds 5 MiB. Choose a smaller resume or paste its text.",
  PAGE_LIMIT: "The PDF exceeds 10 pages. Choose a shorter resume or paste its text.",
  TEXT_LIMIT:
    "Extracted text exceeds 50,000 characters. Choose a shorter resume or paste an edited version.",
  ARCHIVE_LIMIT: "The DOCX exceeds the safe archive limits. Paste its text instead.",
  ENCRYPTED:
    "Encrypted or password-protected documents are not supported. Use an unencrypted copy or paste text.",
  NO_TEXT:
    "No readable text was detected. Scanned PDFs need OCR outside this tool; you can paste text instead.",
  UNREADABLE: "The document could not be read safely. Try another file or paste its text.",
  WORKER: "Private background processing is unavailable. Paste resume text instead.",
  CANCELLED: "Extraction cancelled. You can choose a file or paste text.",
  TIMEOUT: "Extraction exceeded 10 seconds and was stopped. Try a simpler document or paste text.",
} as const;
export type ExtractionCode = keyof typeof EXTRACTION_ERRORS;
export class ExtractionError extends Error {
  constructor(public readonly code: ExtractionCode) {
    super(EXTRACTION_ERRORS[code]);
    this.name = "ExtractionError";
  }
}
export interface ExtractionProgress {
  phase: "reading" | "validating" | "extracting";
  percent: number | null;
}

export function identifyDocument(name: string, bytes: Uint8Array): "pdf" | "docx" {
  const extension = name.toLowerCase().split(".").pop();
  if (
    extension === "docx" &&
    bytes[0] === 208 &&
    bytes[1] === 207 &&
    bytes[2] === 17 &&
    bytes[3] === 224
  )
    throw new ExtractionError("ENCRYPTED");
  if (extension === "pdf" && /^%PDF-[12]\.\d/.test(new TextDecoder().decode(bytes.slice(0, 8))))
    return "pdf";
  if (
    extension === "docx" &&
    bytes[0] === 80 &&
    bytes[1] === 75 &&
    bytes[2] === 3 &&
    bytes[3] === 4
  )
    return "docx";
  throw new ExtractionError("UNSUPPORTED");
}

// The bootstrap contains fixed policy/code and a build-generated asset URL only,
// NEVER document bytes or filenames. Blob workers inherit connect-src 'none'.
async function privateWorker(asset: string, track: (cleanup: () => void) => void): Promise<Worker> {
  const url = new URL(asset, window.location.href);
  if (
    url.origin !== window.location.origin ||
    !/^https?:$/.test(url.protocol) ||
    url.username ||
    url.password ||
    url.hash
  )
    throw new ExtractionError("WORKER");
  const bootstrap = `for(const k of ['log','info','warn','error','debug'])console[k]=()=>{};import(${JSON.stringify(url.href)}).then(()=>postMessage({type:'bootstrap-ready'})).catch(()=>postMessage({type:'bootstrap-error'}));`;
  const blobUrl = URL.createObjectURL(new Blob([bootstrap], { type: "text/javascript" }));
  let worker: Worker;
  try {
    worker = new Worker(blobUrl, { type: "module" });
  } catch {
    URL.revokeObjectURL(blobUrl);
    throw new ExtractionError("WORKER");
  }
  track(() => {
    worker.terminate();
    URL.revokeObjectURL(blobUrl);
  });
  return new Promise((resolve, reject) => {
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === "bootstrap-ready") {
        worker.removeEventListener("message", onMessage);
        URL.revokeObjectURL(blobUrl);
        resolve(worker);
      }
      if (event.data?.type === "bootstrap-error") reject(new ExtractionError("WORKER"));
    };
    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", (event) => {
      event.preventDefault();
      reject(new ExtractionError("WORKER"));
    });
  });
}

// Supplying a real worker port prevents PDF.js from choosing its fake-worker
// fallback. All document data is passed as bytes; auxiliary network I/O is denied.
export async function extractPdf(
  bytes: ArrayBuffer,
  port: Worker,
  progress: (page: number, total: number) => void,
  track: (cleanup: () => void) => void,
): Promise<string> {
  const data = new Uint8Array(bytes);
  const end = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(
    new TextDecoder("latin1").decode(data.slice(-1024)),
  );
  const offset = end ? Number(end[1]) : -1;
  if (
    !end ||
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    offset >= data.byteLength ||
    !/^(?:xref\b|\d+\s+\d+\s+obj\b)/.test(
      new TextDecoder("latin1").decode(data.slice(offset, offset + 50)),
    )
  )
    throw new ExtractionError("UNREADABLE");
  const pdf = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const worker = pdf.PDFWorker.create({ port, verbosity: 0 });
  track(() => worker.destroy());
  if (worker.port !== port) throw new ExtractionError("WORKER");
  const task = pdf.getDocument({
    data: new Uint8Array(bytes),
    worker,
    verbosity: 0,
    stopAtErrors: true,
    enableXfa: false,
    useWasm: false,
    useWorkerFetch: false,
    useSystemFonts: false,
    disableFontFace: true,
    disableWorkerRendering: true,
    BinaryDataFactory: class {
      fetch() {
        return Promise.reject(new ExtractionError("UNSUPPORTED"));
      }
    },
  });
  track(() => {
    void task.destroy().catch(() => {});
  });
  let passwordRequired = false;
  task.onPassword = () => {
    passwordRequired = true;
    void task.destroy().catch(() => {});
  };
  let doc;
  try {
    doc = await task.promise;
  } catch (error) {
    if (passwordRequired || (error instanceof Error && /password/i.test(error.name)))
      throw new ExtractionError("ENCRYPTED");
    throw error;
  }
  if (doc.numPages > PAGE_LIMIT) throw new ExtractionError("PAGE_LIMIT");
  if ((await doc.getPermissions()) !== null) throw new ExtractionError("ENCRYPTED");
  if (await doc.hasJSActions()) throw new ExtractionError("UNSUPPORTED");
  let text = "";
  for (let number = 1; number <= doc.numPages; number++) {
    const page = await doc.getPage(number);
    const reader = page.streamTextContent().getReader();
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        for (const item of value.items)
          if ("str" in item) {
            const part = item.str + (item.hasEOL ? "\n" : " ");
            if (text.length + part.length > RESUME_LIMIT) throw new ExtractionError("TEXT_LIMIT");
            text += part;
          }
      }
    } finally {
      await reader.cancel().catch(() => {});
      page.cleanup();
    }
    if (text.length + 1 > RESUME_LIMIT) throw new ExtractionError("TEXT_LIMIT");
    text += "\n";
    progress(number, doc.numPages);
  }
  if (!/[\p{L}\p{N}]/u.test(text)) throw new ExtractionError("NO_TEXT");
  return text.trim();
}

export function startExtraction(file: File | null, progress: (value: ExtractionProgress) => void) {
  let settled = false;
  const cleanups: (() => void)[] = [];
  const track = (cleanup: () => void) => {
    if (settled) cleanup();
    else cleanups.push(cleanup);
  };
  let stop: (code: ExtractionCode) => void = () => {};
  const promise = new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => finish(undefined, "TIMEOUT"), EXTRACTION_TIMEOUT);
    function finish(text?: string, code?: ExtractionCode) {
      if (settled) return;
      settled = true;
      file = null;
      clearTimeout(timer);
      for (const cleanup of cleanups.splice(0).reverse()) {
        try {
          cleanup();
        } catch {
          /* No raw diagnostics. */
        }
      }
      if (code) reject(new ExtractionError(code));
      else resolve(text!);
    }
    stop = (code) => finish(undefined, code);
    void (async () => {
      if (!file) throw new ExtractionError("UNSUPPORTED");
      if (file.size > FILE_LIMIT) throw new ExtractionError("FILE_LIMIT");
      if (!file.size || !/\.(pdf|docx)$/i.test(file.name)) throw new ExtractionError("UNSUPPORTED");
      const size = file.size;
      const extension = file.name.toLowerCase().split(".").pop();
      progress({ phase: "reading", percent: null });
      const reading = file.arrayBuffer();
      file = null;
      const bytes = await reading;
      if (settled) return;
      if (bytes.byteLength !== size || bytes.byteLength > FILE_LIMIT)
        throw new ExtractionError("FILE_LIMIT");
      const format = identifyDocument("resume." + extension, new Uint8Array(bytes));
      progress({ phase: "validating", percent: null });
      if (format === "pdf") {
        const asset = await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker&url");
        if (settled) return;
        const worker = await privateWorker(asset.default, track);
        if (settled) return;
        worker.addEventListener("error", (event) => {
          event.preventDefault();
          stop("UNREADABLE");
        });
        const text = await extractPdf(
          bytes,
          worker,
          (done, total) => {
            if (!settled)
              progress({ phase: "extracting", percent: Math.round((100 * done) / total) });
          },
          track,
        );
        finish(text);
      } else {
        const asset = await import("./resume.worker.ts?worker&url");
        if (settled) return;
        const worker = await privateWorker(asset.default, track);
        if (settled) return;
        worker.onmessage = (event: MessageEvent) => {
          if (settled) return;
          const value = event.data;
          if (
            value?.type === "progress" &&
            Number.isInteger(value.done) &&
            Number.isInteger(value.total) &&
            value.total > 0 &&
            value.done >= 0 &&
            value.done <= value.total
          )
            progress({
              phase: "validating",
              percent: Math.round((100 * value.done) / value.total),
            });
          else if (value?.type === "extracting") progress({ phase: "extracting", percent: null });
          else if (
            value?.type === "result" &&
            typeof value.text === "string" &&
            value.text.length <= RESUME_LIMIT &&
            /[\p{L}\p{N}]/u.test(value.text)
          )
            finish(value.text);
          else if (value?.type === "error")
            stop(
              Object.hasOwn(EXTRACTION_ERRORS, value.code)
                ? (value.code as ExtractionCode)
                : "UNREADABLE",
            );
          else stop("UNREADABLE");
        };
        worker.onerror = (event) => {
          event.preventDefault();
          stop("UNREADABLE");
        };
        worker.postMessage({ bytes }, [bytes]);
      }
    })().catch((error) =>
      finish(undefined, error instanceof ExtractionError ? error.code : "UNREADABLE"),
    );
  });
  return { promise, cancel: () => stop("CANCELLED") };
}
