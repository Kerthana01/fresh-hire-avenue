import { validateCheckoutDraft } from "../checkout";
import { OrderError, type OrderSubmission, type OrderSummary } from "./types";

export const isUuid = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new OrderError("invalid");
  return Object.fromEntries(Object.entries(value));
}
export function validateSubmission(value: unknown): OrderSubmission {
  const input = object(value);
  const keys = [
    "requestKey",
    "offering",
    "catalogueVersion",
    "policyVersion",
    "name",
    "email",
    "requirements",
    "acceptance",
    "fictional",
  ];
  if (
    Object.keys(input).length !== keys.length ||
    Object.keys(input).some((k) => !keys.includes(k)) ||
    !isUuid(input.requestKey)
  )
    throw new OrderError("invalid");
  for (const key of [
    "offering",
    "catalogueVersion",
    "policyVersion",
    "name",
    "email",
    "requirements",
  ]) {
    if (typeof input[key] !== "string") throw new OrderError("invalid");
  }
  const { name, email, requirements, offering, catalogueVersion, policyVersion } = input;
  if (
    typeof name !== "string" ||
    typeof email !== "string" ||
    typeof requirements !== "string" ||
    typeof offering !== "string" ||
    typeof catalogueVersion !== "string" ||
    typeof policyVersion !== "string"
  )
    throw new OrderError("invalid");
  if (
    catalogueVersion.length > 80 ||
    policyVersion.length > 80 ||
    !catalogueVersion ||
    !policyVersion ||
    input.acceptance !== true ||
    input.fictional !== true
  )
    throw new OrderError("invalid");
  if (
    Object.keys(
      validateCheckoutDraft({
        offering,
        name,
        email,
        requirements,
        acceptance: true,
        fictional: true,
      }),
    ).length ||
    !/^[^@\s]+@[^@\s]+\.invalid$/i.test(email.trim())
  )
    throw new OrderError("invalid");
  return {
    requestKey: input.requestKey.toLowerCase(),
    offering,
    catalogueVersion,
    policyVersion,
    name: name.trim(),
    email: email.trim().toLowerCase(),
    requirements: requirements.trim(),
    acceptance: true,
    fictional: true,
  };
}
export function summary(value: unknown): OrderSummary {
  const row = object(value);
  if (
    !isUuid(row.id) ||
    typeof row.public_reference !== "string" ||
    !/^CA-[0-9a-f]{32}$/.test(row.public_reference) ||
    typeof row.service_slug !== "string" ||
    typeof row.variant_id !== "string" ||
    !Number.isSafeInteger(row.base_amount_paise) ||
    typeof row.base_amount_paise !== "number" ||
    row.base_amount_paise < 1 ||
    row.base_amount_paise > 100000000 ||
    row.currency !== "INR" ||
    typeof row.quote_state !== "string" ||
    typeof row.payment_state !== "string" ||
    typeof row.fulfilment_state !== "string" ||
    typeof row.created_at !== "string" ||
    !Number.isFinite(Date.parse(row.created_at))
  )
    throw new OrderError("uncertain");
  return {
    id: row.id,
    reference: row.public_reference,
    service: row.service_slug,
    variant: row.variant_id,
    basePaise: row.base_amount_paise,
    quoteState: row.quote_state,
    paymentState: row.payment_state,
    fulfilmentState: row.fulfilment_state,
    createdAt: row.created_at,
  };
}
