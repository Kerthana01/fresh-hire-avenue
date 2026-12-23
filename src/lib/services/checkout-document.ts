import { localCheckoutPreviewAllowed, type ServiceMode } from "./release";

export const SERVICE_CHECKOUT_PATH = "/career-services/checkout";
export const SERVICE_CHECKOUT_CSP =
  "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://vaaotbjrtndrtijfsfqs.supabase.co; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; worker-src 'none'";

export function checkoutDocumentAllowed(mode: ServiceMode, url: URL) {
  return (
    localCheckoutPreviewAllowed(mode) &&
    url.protocol === "http:" &&
    url.hostname === "127.0.0.1" &&
    url.port === "8080"
  );
}

export function checkoutPreviewHeaders() {
  return {
    "Content-Security-Policy": SERVICE_CHECKOUT_CSP + "; frame-ancestors 'none'",
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
  };
}

export function protectCheckoutResponse(response: Response) {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(checkoutPreviewHeaders())) headers.set(name, value);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
