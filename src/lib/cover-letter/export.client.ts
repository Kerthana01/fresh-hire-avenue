import { validateLetter } from "./generate";

export const DOCX_FILENAME = "career-alerts-cover-letter.docx";
const MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export class ExportError extends Error {}
function checked(text: string) {
  try {
    return validateLetter(text);
  } catch {
    throw new ExportError("Use a nonempty letter within 8,000 characters before exporting.");
  }
}
export async function copyLetter(text: string) {
  checked(text);
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    throw new ExportError(
      "Copy did not complete. Use Edit letter, select the text and copy it manually.",
    );
  }
}
const xml = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
export async function createDocx(text: string): Promise<Blob> {
  checked(text);
  try {
    const { BlobWriter, TextReader, ZipWriter } =
      await import("@zip.js/zip.js/lib/zip-core-native.js");
    // Generated, bounded text only. No input documents, macros, global ZIP configuration or workers.
    const writer = new ZipWriter(new BlobWriter(MIME), { level: 0, useWebWorkers: false });
    const paragraphs = text
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .map(
        (line) =>
          `<w:p><w:pPr><w:spacing w:after="0" w:line="276" w:lineRule="auto"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/></w:rPr>${line
            .split("\t")
            .map((part) => `<w:t xml:space="preserve">${xml(part)}</w:t>`)
            .join("<w:tab/>")}</w:r></w:p>`,
      )
      .join("");
    const entries = {
      "[Content_Types].xml":
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
      "_rels/.rels":
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
      "word/document.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraphs}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr></w:body></w:document>`,
    };
    for (const [name, content] of Object.entries(entries))
      await writer.add(name, new TextReader(content), {
        lastModDate: new Date("2000-01-01T00:00:00Z"),
      });
    const blob = await writer.close();
    if (blob.size > 4 * 1024 * 1024) throw new Error();
    return blob;
  } catch {
    throw new ExportError(
      "The Word document could not be created. Copy your letter or try Print / Save PDF.",
    );
  }
}
export function saveDocx(blob: Blob) {
  let href: string | undefined;
  let anchor: HTMLAnchorElement | undefined;
  try {
    href = URL.createObjectURL(blob);
    anchor = document.createElement("a");
    anchor.href = href;
    anchor.download = DOCX_FILENAME;
    anchor.hidden = true;
    document.body.append(anchor);
    anchor.click();
  } catch {
    throw new ExportError(
      "The download could not be started. Copy your letter or try Print / Save PDF.",
    );
  } finally {
    try {
      anchor?.remove();
    } catch {
      /* Cleanup must not reveal document or browser diagnostics. */
    }
    if (href) {
      const released = href;
      setTimeout(() => {
        try {
          URL.revokeObjectURL(released);
        } catch {
          /* No personal diagnostics. */
        }
      }, 1_000);
    }
  }
}
