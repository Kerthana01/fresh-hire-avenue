// Isomorphic HTTP helpers: safe to import during SSR; invoked by browser event/effect handlers.
import {
  CONTACT_API,
  CONTACT_DELIVERY_MESSAGES,
  type ContactDraft,
  type ContactDeliveryReply,
} from "./contact";

const transport: typeof fetch = (input, init) => globalThis.fetch(input, init);

export async function contactDeliveryAvailable(
  signal: AbortSignal,
  fetcher = transport,
): Promise<boolean> {
  try {
    const response = await fetcher(CONTACT_API, {
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      signal,
    });
    if (!response.ok || response.redirected) return false;
    const data: unknown = await response.json();
    return !!data && typeof data === "object" && "enabled" in data && data.enabled === true;
  } catch {
    return false;
  }
}

export async function sendContactDraft(
  draft: ContactDraft,
  website: string,
  requestId: string,
  fetcher = transport,
): Promise<ContactDeliveryReply> {
  try {
    const response = await fetcher(CONTACT_API, {
      method: "POST",
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ ...draft, website, requestId }),
      signal: AbortSignal.timeout(20000),
    });
    const data: unknown = await response.json();
    if (
      !response.redirected &&
      data &&
      typeof data === "object" &&
      "outcome" in data &&
      typeof data.outcome === "string" &&
      Object.hasOwn(CONTACT_DELIVERY_MESSAGES, data.outcome)
    ) {
      const outcome = Object.keys(CONTACT_DELIVERY_MESSAGES).find(
        (key): key is keyof typeof CONTACT_DELIVERY_MESSAGES => key === data.outcome,
      );
      if (outcome && (outcome !== "received" || response.ok))
        return { outcome, message: CONTACT_DELIVERY_MESSAGES[outcome] };
    }
  } catch {
    /* The server may have accepted the enquiry: no blind automatic retry. */
  }
  return { outcome: "uncertain", message: CONTACT_DELIVERY_MESSAGES.uncertain };
}
