import type { OrderTransport } from "./database.server";
import { OrderError, type OrderOffering, type OrderSubmission } from "./types";
import { object, summary } from "./validation";

const safeColumns =
  "id,public_reference,service_slug,variant_id,base_amount_paise,currency,quote_state,payment_state,fulfilment_state,created_at";
const creationColumns =
  safeColumns +
  ",request_key,customer_user_id,customer_verified_at,contact_name,contact_email,requirements,catalogue_version,policy_version,policy_snapshot,scope_summary,deliverables,delivery_min_days,delivery_max_days,revision_kind,revision_rounds,session_minutes,environment,synthetic_only,quote_version,tax_treatment,quoted_total_paise,accepted_at";
type Owner = { id: string; token: string; verifiedAt: string };
function rows(data: unknown) {
  if (!Array.isArray(data)) throw new OrderError("uncertain");
  return data.map(object);
}
export async function listOrders(transport: OrderTransport, owner: Owner) {
  // User credential + invoker-security owner projection; never a privileged unscoped list.
  const response = await transport.request(
    "customer_service_orders?select=" + safeColumns + "&order=created_at.desc,id.desc&limit=21",
    {},
    owner.token,
  );
  if (response.status !== 200) throw new OrderError("unavailable");
  const data = rows(response.data);
  return { orders: data.slice(0, 20).map(summary), hasMore: data.length > 20 };
}
export async function createDraft(
  transport: OrderTransport,
  owner: Owner,
  input: OrderSubmission,
  catalogue: OrderOffering[],
) {
  const offering = catalogue.find((o) => o.key === input.offering);
  if (!offering) throw new OrderError("invalid");
  const lookupPath =
    "service_orders?select=" +
    creationColumns +
    "&request_key=eq." +
    input.requestKey +
    "&customer_user_id=eq." +
    owner.id;
  const lookup = async () => {
    const result = await transport.request(lookupPath);
    if (result.status !== 200) throw new OrderError("uncertain");
    const resultRows = rows(result.data);
    if (resultRows.length > 1) throw new OrderError("uncertain");
    return resultRows[0];
  };
  const confirm = (row: Record<string, unknown>) => {
    if (
      row.customer_user_id !== owner.id ||
      row.request_key !== input.requestKey ||
      row.contact_name !== input.name ||
      row.contact_email !== input.email ||
      row.requirements !== (input.requirements || null) ||
      row.service_slug !== offering.serviceSlug ||
      row.variant_id !== offering.variantId ||
      row.catalogue_version !== input.catalogueVersion ||
      row.policy_version !== input.policyVersion ||
      row.quote_version !== 1 ||
      row.quote_state !== "draft" ||
      row.payment_state !== "unpaid" ||
      row.fulfilment_state !== "awaiting_scope" ||
      row.tax_treatment !== "pending" ||
      row.accepted_at !== null ||
      row.quoted_total_paise !== null ||
      row.environment !== "sandbox" ||
      row.synthetic_only !== true ||
      row.base_amount_paise !== offering.basePaise ||
      typeof row.customer_verified_at !== "string" ||
      Date.parse(row.customer_verified_at) !== Date.parse(owner.verifiedAt) ||
      row.scope_summary !== offering.scope ||
      JSON.stringify(row.deliverables) !== JSON.stringify(offering.deliverables) ||
      row.policy_snapshot !== snapshot(offering) ||
      row.delivery_min_days !== (offering.deliveryDays?.[0] ?? null) ||
      row.delivery_max_days !== (offering.deliveryDays?.[1] ?? null) ||
      row.revision_kind !== (offering.revisions?.kind ?? null) ||
      row.revision_rounds !== (offering.revisions?.rounds ?? null) ||
      row.session_minutes !== offering.sessionMinutes
    )
      throw new OrderError("conflict");
    return summary(row);
  };
  const previous = await lookup();
  if (previous) return confirm(previous);
  if (
    offering.catalogueVersion !== input.catalogueVersion ||
    offering.policyVersion !== input.policyVersion
  )
    throw new OrderError("stale");
  const payload = {
    request_key: input.requestKey,
    customer_user_id: owner.id,
    customer_verified_at: owner.verifiedAt,
    contact_name: input.name,
    contact_email: input.email,
    requirements: input.requirements || null,
    service_slug: offering.serviceSlug,
    variant_id: offering.variantId,
    catalogue_version: offering.catalogueVersion,
    policy_version: offering.policyVersion,
    scope_summary: offering.scope,
    deliverables: offering.deliverables,
    delivery_min_days: offering.deliveryDays?.[0] ?? null,
    delivery_max_days: offering.deliveryDays?.[1] ?? null,
    revision_kind: offering.revisions?.kind ?? null,
    revision_rounds: offering.revisions?.rounds ?? null,
    session_minutes: offering.sessionMinutes,
    policy_snapshot: snapshot(offering),
    base_amount_paise: offering.basePaise,
  };
  const result = await transport.request("service_orders?select=" + safeColumns, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  if (result.status !== 201) {
    // A concurrent insert may win. Never retry the INSERT automatically.
    if (result.status !== 409 || object(result.data).code !== "23505")
      throw new OrderError("uncertain");
  } else {
    const returned = rows(result.data);
    if (returned.length !== 1 || !summary(returned[0]).id) throw new OrderError("uncertain");
    const readback = await lookup();
    if (!readback || readback.id !== returned[0].id) throw new OrderError("uncertain");
    return confirm(readback);
  }
  const winner = await lookup();
  if (!winner) throw new OrderError("conflict");
  return confirm(winner);
}
function snapshot(offering: OrderOffering) {
  // Initial authenticated submission acknowledgement, not final quotation consent.
  return JSON.stringify({
    policies: JSON.parse(offering.policySnapshot),
    submissionAcknowledgement: {
      catalogueVersion: offering.catalogueVersion,
      policyVersion: offering.policyVersion,
      scopeAcknowledged: true,
      fictionalOnly: true,
      finalQuotationAccepted: false,
    },
  });
}
