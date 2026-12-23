import { serviceOfferings } from "../catalogue";
import { policyRules, servicePolicies } from "../policies";
import type { OrderOffering } from "./types";
import { OrderError } from "./types";

export function serverCatalogue(): OrderOffering[] {
  if (!import.meta.env.DEV || import.meta.env.PROD || import.meta.env.MODE !== "development")
    throw new OrderError("unavailable");
  // Values originate in the approved catalogue, never in submitted JSON.
  return serviceOfferings().map(({ key, service, variant }) => {
    const amount = variant.pricing.amountPaise;
    if (!Number.isSafeInteger(amount) || amount === null || amount < 1)
      throw new OrderError("unavailable");
    const policies = servicePolicies
      .filter((p) =>
        [
          "enquiries-and-scope",
          "commencement-and-delivery",
          "revisions",
          "cancellation-and-refunds",
          "rescheduling",
        ].includes(p.id),
      )
      .map((p) => ({
        id: p.id,
        title: p.title,
        paragraphs: p.paragraphs.filter(
          (text) =>
            !text.includes("This local preview") && !text.includes("no scheduling platform"),
        ),
      }));
    return {
      key,
      title: variant.title,
      serviceSlug: service.slug,
      variantId: variant.id,
      catalogueVersion: "services-2026-12-19-v1",
      policyVersion: "policies-initial-delivery-v1",
      basePaise: amount,
      scope: variant.description,
      deliverables: [...variant.deliverables],
      deliveryDays: variant.deliveryWorkingDays ? [...variant.deliveryWorkingDays] : null,
      revisions: variant.revisions ? { ...variant.revisions } : null,
      sessionMinutes: variant.sessionMinutes,
      policySnapshot: JSON.stringify({
        policies,
        revisionWindow: {
          days: policyRules.revisionRequestCalendarDays,
          starts: policyRules.revisionWindowStart,
          restartsOnRedelivery: false,
        },
      }),
    };
  });
}
