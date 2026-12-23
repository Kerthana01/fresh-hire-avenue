export function normalizedPath(path: string): string | null {
  if (!path.startsWith("/") || path.startsWith("//") || /[?#\\]/.test(path)) return null;
  try {
    const decoded = decodeURIComponent(path);
    if (/[?#\\]/.test(decoded) || Array.from(decoded).some((char) => char.charCodeAt(0) <= 32))
      return null;
    return decoded.replace(/\/+/g, "/").replace(/\/+$/, "").toLowerCase() || "/";
  } catch {
    return null;
  }
}

export function documentClass(path: string): string {
  const p = normalizedPath(path);
  if (!p) return "ad-free";
  if (p === "/career-services/checkout" || p === "/career-services/orders")
    return "service-checkout";
  for (const name of ["auth", "admin", "dashboard"]) {
    if (p === `/${name}` || p.startsWith(`/${name}/`)) return name;
  }
  if (p === "/tools/ats-resume-checker") return "checker";
  if (p === "/tools/in-hand-salary-calculator") return "salary";
  if (p === "/tools/cover-letter-generator") return "cover";
  // New content families remain separate documents from the original public advertising shell.
  if (/^\/company\/[a-z0-9][a-z0-9-]{0,199}$/.test(p)) return "company-content";
  if (/^\/blog\/[a-z0-9][a-z0-9-]{0,159}$/.test(p)) return "blog-content";
  if (p === "/" || p === "/jobs" || /^\/jobs\/[a-z0-9][a-z0-9-]{0,199}$/.test(p))
    return "public-content";
  return "ad-free";
}

export function needsFreshDocument(initialClass: string, targetPath: string) {
  return initialClass !== documentClass(targetPath);
}

// Add a restrictive policy to ordinary documents, without replacing upstream CSP.
// Private tools/dashboard keep their existing, stricter policies byte-for-byte.
export function protectAdvertisingResponse(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.append(
    "Content-Security-Policy",
    "script-src 'self' 'unsafe-inline'; frame-src 'none'; object-src 'none'; base-uri 'self'",
  );
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export function installDocumentBoundary(win: Window, doc: Document, initialClass: string) {
  const target = () => win.location.pathname + win.location.search + win.location.hash;
  const restore = (event: PageTransitionEvent | PopStateEvent) => {
    if (
      needsFreshDocument(initialClass, win.location.pathname) ||
      (event.type === "pageshow" && "persisted" in event && event.persisted)
    )
      win.location.replace(target());
  };
  const click = (event: MouseEvent) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
    if (
      !(anchor instanceof HTMLAnchorElement) ||
      anchor.hasAttribute("download") ||
      (anchor.target && anchor.target !== "_self")
    )
      return;
    const url = new URL(anchor.href, win.location.href);
    if (url.origin !== win.location.origin || !needsFreshDocument(initialClass, url.pathname))
      return;
    event.preventDefault();
    event.stopPropagation();
    win.location.assign(url.pathname + url.search + url.hash);
  };
  doc.addEventListener("click", click, true);
  win.addEventListener("popstate", restore);
  win.addEventListener("pageshow", restore);
  return () => {
    doc.removeEventListener("click", click, true);
    win.removeEventListener("popstate", restore);
    win.removeEventListener("pageshow", restore);
  };
}

// Handles an already contaminated document conservatively. Removing tags is not unloading.
export function discardLegacyAdvertisingEnvironment(win: Window, doc: Document) {
  if (
    "__gaLoaded" in win ||
    "gtag" in win ||
    "adsbygoogle" in win ||
    doc.querySelector('script[src*="googlesyndication.com"], script[src*="googletagmanager.com"]')
  ) {
    win.location.replace(win.location.pathname + win.location.search + win.location.hash);
    return true;
  }
  return false;
}
