import { getOffering } from "./catalogue";
import { SERVICE_CHECKOUT_PATH } from "./checkout-document";

export const CHECKOUT_LIMITS = Object.freeze({ name: 100, email: 254, requirements: 1000 });
export type CheckoutField =
  | "offering"
  | "name"
  | "email"
  | "requirements"
  | "acceptance"
  | "fictional";
export type CheckoutErrors = Partial<Record<CheckoutField, string>>;
export interface CheckoutDraft {
  offering: string;
  name: string;
  email: string;
  requirements: string;
  acceptance: boolean;
  fictional: boolean;
}

export function validateCheckoutSearch(search: Record<string, unknown>): { offering?: string } {
  const offering = getOffering(search.offering);
  return offering ? { offering: offering.key } : {};
}

export function checkoutHref(offering?: string) {
  const selected = getOffering(offering);
  return SERVICE_CHECKOUT_PATH + (selected ? "?offering=" + encodeURIComponent(selected.key) : "");
}

// Only a public catalogue identifier survives a request; no form data enters routing or SSR.
export function canonicalCheckoutLocation(url: URL) {
  return checkoutHref(
    url.searchParams.getAll("offering").length === 1
      ? (url.searchParams.get("offering") ?? undefined)
      : undefined,
  );
}

export function ownerConfirmationNote(serviceSlug: string) {
  if (serviceSlug === "portfolio-development")
    return "The owner must confirm your portfolio scope before any future payment link is issued. Domain, hosting and additional features require a separate quotation.";
  if (serviceSlug === "career-guidance")
    return "The owner must confirm session availability before any future payment link is issued. This preview does not reserve an appointment.";
  return "A final written scope and quotation must be accepted before any future payment link is issued.";
}

// Errors are fixed copy: never reflect names, email addresses or service requirements.
function hasUnsupportedControls(value: string, multiline = false) {
  return Array.from(value).some((character) => {
    const code = character.charCodeAt(0);
    return (code < 32 || code === 127) && !(multiline && [9, 10, 13].includes(code));
  });
}

export function validateCheckoutDraft(draft: CheckoutDraft): CheckoutErrors {
  const errors: CheckoutErrors = {};
  if (!getOffering(draft.offering)) errors.offering = "Choose one of the six catalogue offerings.";
  if (
    !draft.name.trim() ||
    draft.name.length > CHECKOUT_LIMITS.name ||
    hasUnsupportedControls(draft.name)
  )
    errors.name = "Enter a fictional name of 1–100 characters.";
  if (
    draft.email.length > CHECKOUT_LIMITS.email ||
    hasUnsupportedControls(draft.email) ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())
  )
    errors.email =
      "Enter a valid fictional email, such as candidate@example.invalid (maximum 254 characters).";
  if (
    draft.requirements.length > CHECKOUT_LIMITS.requirements ||
    hasUnsupportedControls(draft.requirements, true)
  )
    errors.requirements =
      "Keep fictional requirements within 1,000 characters and remove unsupported control characters.";
  if (!draft.acceptance)
    errors.acceptance = "Review and accept the scope and policy acknowledgement for this preview.";
  if (!draft.fictional) errors.fictional = "Confirm that you are using fictional details only.";
  return errors;
}
