/** Conservative isomorphic HTML serialization: original markup never passes through. */
const ALLOWED_TAGS = new Set([
  "p",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "ul",
  "ol",
  "li",
  "h2",
  "h3",
  "h4",
  "blockquote",
  "code",
  "pre",
  "a",
  "span",
  "div",
  "hr",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
]);

const BLOCKED_CONTENT = new Set([
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "noscript",
  "template",
  "svg",
  "math",
  "textarea",
  "title",
  "xmp",
  "plaintext",
]);
const escapeAttribute = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escapeText = (value: string) =>
  value
    .replace(/&(?!(?:#[0-9]+|#x[0-9a-f]+|[a-z][a-z0-9]+);)/gi, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

function decodeAttribute(value: string): string {
  const named: Record<string, string> = {
    amp: "&",
    quot: '"',
    apos: "'",
    lt: "<",
    gt: ">",
    colon: ":",
    Tab: "\t",
    NewLine: "\n",
    nbsp: "\u00a0",
  };
  return value.replace(
    /&(#(?:x[0-9a-f]+|[0-9]+));?|&(amp|quot|apos|lt|gt|colon|Tab|NewLine|nbsp);/gi,
    (entity, numeric: string | undefined, name: string | undefined) => {
      if (!numeric) return name && Object.hasOwn(named, name) ? named[name] : entity;
      const code =
        numeric[1].toLowerCase() === "x"
          ? parseInt(numeric.slice(2), 16)
          : parseInt(numeric.slice(1), 10);
      return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
        ? String.fromCodePoint(code)
        : "\ufffd";
    },
  );
}
function safeHref(raw: string): string | null {
  const href = decodeAttribute(raw).trim();
  if (
    !href ||
    Array.from(href).some(
      (char) =>
        char.charCodeAt(0) <= 32 || (char.charCodeAt(0) >= 127 && char.charCodeAt(0) <= 159),
    ) ||
    /[<>"'\\\ufffd]/u.test(href)
  )
    return null;
  if (href.startsWith("#")) return /^#[\p{L}\p{N}_:.-]*$/u.test(href) ? href : null;
  if (href.startsWith("/") && !href.startsWith("//")) return href;
  if (/^mailto:[^?\s@]+@[^?\s@]+$/i.test(href)) return href;
  if (!/^https?:\/\//i.test(href)) return null;
  try {
    const url = new URL(href);
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password
      ? href
      : null;
  } catch {
    return null;
  }
}
function attributes(raw: string): string {
  const found = new Map<string, string>();
  const pattern = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'`=<>]+))/g;
  for (const match of raw.matchAll(pattern)) {
    const name = match[1].toLowerCase();
    if (!found.has(name)) found.set(name, match[2] ?? match[3] ?? match[4] ?? "");
  }
  const href = safeHref(found.get("href") ?? "");
  const title = decodeAttribute(found.get("title") ?? "");
  const target = decodeAttribute(found.get("target") ?? "");
  return (
    (href ? ` href="${escapeAttribute(href)}"` : "") +
    (title ? ` title="${escapeAttribute(title)}"` : "") +
    (target === "_blank" ? ' target="_blank" rel="noopener noreferrer"' : "")
  );
}

export function sanitizeHtml(input: string | null | undefined): string {
  if (!input) return "";
  const text = String(input);
  const token = /<!--[\s\S]*?(?:-->|$)|<\/?([a-z][a-z0-9]*)\b((?:"[^"]*"|'[^']*'|[^'">])*)>/gi;
  let result = "",
    cursor = 0;
  let blocked: string | undefined;
  for (const match of text.matchAll(token)) {
    if (!blocked) result += escapeText(text.slice(cursor, match.index));
    cursor = match.index + match[0].length;
    if (!match[1]) continue;
    const tag = match[1].toLowerCase();
    const closing = match[0].startsWith("</");
    if (blocked) {
      if (closing && tag === blocked) blocked = undefined;
      continue;
    }
    if (BLOCKED_CONTENT.has(tag)) {
      if (!closing && tag !== "embed" && !match[0].endsWith("/>")) blocked = tag;
      continue;
    }
    if (!ALLOWED_TAGS.has(tag)) continue;
    if (closing) {
      if (tag !== "br" && tag !== "hr") result += `</${tag}>`;
    } else
      result += `<${tag}${tag === "a" ? attributes(match[2]) : ""}${tag === "br" || tag === "hr" ? " /" : ""}>`;
  }
  return result + (blocked ? "" : escapeText(text.slice(cursor)));
}
