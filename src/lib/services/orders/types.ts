export interface OrderOffering {
  key: string;
  title: string;
  serviceSlug: string;
  variantId: string;
  catalogueVersion: string;
  policyVersion: string;
  basePaise: number;
  scope: string;
  deliverables: string[];
  deliveryDays: [number, number] | null;
  revisions: { rounds: number; kind: "revision" | "clarification" } | null;
  sessionMinutes: number | null;
  policySnapshot: string;
}
export interface OrderSubmission {
  requestKey: string;
  offering: string;
  catalogueVersion: string;
  policyVersion: string;
  name: string;
  email: string;
  requirements: string;
  acceptance: true;
  fictional: true;
}
export interface OrderSummary {
  id: string;
  reference: string;
  service: string;
  variant: string;
  basePaise: number;
  quoteState: string;
  paymentState: string;
  fulfilmentState: string;
  createdAt: string;
}
export class OrderError extends Error {
  constructor(
    public readonly code:
      | "invalid"
      | "auth"
      | "stale"
      | "conflict"
      | "unavailable"
      | "uncertain"
      | "rate",
  ) {
    super(code);
  }
}
export const ORDER_CONFIRMATION = "Service request received — quotation and payment pending";
export const ORDER_API = "/api/service-orders";
