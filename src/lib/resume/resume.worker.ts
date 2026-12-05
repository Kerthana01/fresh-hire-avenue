import mammoth from "mammoth";
import { rebuildDocx } from "./docx-archive";

// This module runs only inside a dedicated, CSP-inheriting Blob worker.
// Mammoth's browser Files adapter cannot open external files. extractRawText
// leaves externalFileAccess false and never invokes the HTML converter.
export async function extractDocx(
  bytes: ArrayBuffer,
  progress: (done: number, total: number) => void,
  extracting: () => void = () => {},
): Promise<string> {
  const rebuilt = await rebuildDocx(bytes, new AbortController().signal, progress);
  extracting();
  const result = await mammoth.extractRawText({ arrayBuffer: rebuilt });
  if (result.messages.some((message) => message.type === "error")) throw new Error("UNREADABLE");
  if (result.value.length > 50_000) throw new Error("TEXT_LIMIT");
  if (!/[\p{L}\p{N}]/u.test(result.value)) throw new Error("NO_TEXT");
  return result.value;
}

// Cancellation/timeout terminates this worker from the controller, interrupting
// synchronous XML parsing too. Do not send exceptions, causes or filenames.
if (typeof self !== "undefined" && typeof document === "undefined") {
  let working = false;
  self.onmessage = async (event: MessageEvent) => {
    if (working) return;
    working = true;
    const bytes = event.data?.bytes;
    if (!(bytes instanceof ArrayBuffer) || bytes.byteLength > 5 * 1024 * 1024) {
      self.postMessage({ type: "error", code: "UNREADABLE" });
      return;
    }
    try {
      const text = await extractDocx(
        bytes,
        (done, total) => self.postMessage({ type: "progress", done, total }),
        () => self.postMessage({ type: "extracting" }),
      );
      self.postMessage({ type: "result", text });
    } catch (error) {
      const code =
        error instanceof Error &&
        ["ARCHIVE_LIMIT", "ENCRYPTED", "UNSUPPORTED", "TEXT_LIMIT", "NO_TEXT"].includes(
          error.message,
        )
          ? error.message
          : "UNREADABLE";
      self.postMessage({ type: "error", code });
    } finally {
      self.close();
    }
  };
}
