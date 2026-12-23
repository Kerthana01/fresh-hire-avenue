import {
  ORDER_API,
  ORDER_CONFIRMATION,
  type OrderOffering,
  type OrderSubmission,
  type OrderSummary,
} from "./types";
import { isUuid } from "./validation";

export interface OrderSessionState {
  phase: "signed-out" | "loading" | "ready" | "busy" | "uncertain" | "error";
  offerings: OrderOffering[];
  orders: OrderSummary[];
  hasMore: boolean;
  enabled: boolean;
  receipt: OrderSummary | null;
  message: string;
}
export interface OrderAuth {
  getSession(): Promise<{
    data: { session: { access_token: string; user: { id: string } } | null };
  }>;
  onAuthStateChange(
    callback: (
      event: string,
      session: { access_token: string; user: { id: string } } | null,
    ) => void,
  ): { data: { subscription: { unsubscribe(): void } } };
}
const empty = (): OrderSessionState => ({
  phase: "signed-out",
  offerings: [],
  orders: [],
  hasMore: false,
  enabled: false,
  receipt: null,
  message: "Sign in with an existing verified development account.",
});
class FixtureRejected extends Error {}
export class OrderSession {
  state = empty();
  private token: string | null = null;
  private owner: string | null = null;
  private generation = 0;
  private pending = new Set<AbortController>();
  private listeners = new Set<() => void>();
  private intent: OrderSubmission | null = null;
  private unsubscribe: (() => void) | null = null;
  constructor(
    // Keep the browser's native receiver; calling stored window.fetch as a
    // session method throws Illegal invocation before any HTTP request.
    private fetcher: typeof fetch = (input, init) => globalThis.fetch(input, init),
    private uuid: () => string = () => crypto.randomUUID(),
  ) {}
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private publish(next: OrderSessionState) {
    this.state = next;
    this.listeners.forEach((fn) => fn());
  }
  clear = () => {
    this.generation++;
    this.pending.forEach((c) => c.abort());
    this.pending.clear();
    this.intent = null;
    this.token = null;
    this.owner = null;
    this.publish(empty());
  };
  dispose = () => {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.clear();
  };
  clearLocalDraft = () => {
    const uncertain = this.state.phase === "busy" || this.state.phase === "uncertain";
    this.generation++;
    this.pending.forEach((c) => c.abort());
    this.pending.clear();
    this.intent = null;
    this.publish({
      ...this.state,
      receipt: null,
      ...(uncertain
        ? {
            phase: "error",
            enabled: false,
            orders: [],
            message:
              "Local details cleared. A request may already exist: reload My Orders before submitting again.",
          }
        : { message: "Local draft cleared. Stored service requests are unchanged." }),
    });
  };
  async connect(auth: OrderAuth) {
    const start = ++this.generation;
    this.unsubscribe?.();
    this.unsubscribe = auth.onAuthStateChange((_event, session) => {
      if (session?.user.id === this.owner) {
        this.token = session.access_token;
        return;
      }
      this.clear();
      if (session) void this.load(session.access_token, session.user.id);
    }).data.subscription.unsubscribe;
    try {
      const { data } = await auth.getSession();
      if (start !== this.generation) return;
      if (data.session) await this.load(data.session.access_token, data.session.user.id);
    } catch {
      if (start === this.generation)
        this.publish({
          ...empty(),
          phase: "error",
          message: "Sign-in status could not be restored. Sign in again.",
        });
    }
  }
  private async request(path: string, signal: AbortSignal, body?: unknown): Promise<unknown> {
    const requestGeneration = this.generation;
    const requestToken = this.token;
    const response = await this.fetcher(ORDER_API + path, {
      method: body ? "POST" : "GET",
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      signal,
      headers: {
        Authorization: "Bearer " + requestToken,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const data: unknown = await response.json();
    if (response.status === 401) {
      if (requestGeneration === this.generation && requestToken === this.token) this.clear();
      throw Error("auth");
    }
    if (
      response.status === 400 &&
      record(data) &&
      data.code === "fixture" &&
      data.submissionAttempted === false
    )
      throw new FixtureRejected();
    if (!response.ok) throw Error("request");
    return data;
  }
  private async load(token: string, owner: string) {
    this.token = token;
    this.owner = owner;
    const generation = this.generation;
    const controller = new AbortController();
    this.pending.add(controller);
    this.publish({ ...empty(), phase: "loading", message: "Loading private service requests…" });
    try {
      const catalogue = await this.request("/catalogue", controller.signal);
      const records = await this.request("", controller.signal);
      if (generation !== this.generation || controller.signal.aborted) return;
      if (!validCatalogue(catalogue) || !validOrders(records)) throw Error("response");
      this.publish({
        ...empty(),
        phase: "ready",
        offerings: catalogue.offerings,
        enabled: catalogue.creationEnabled && !catalogue.testAccountRequired,
        orders: records.orders,
        hasMore: records.hasMore,
        message: catalogue.testAccountRequired
          ? "This controlled development test requires Account A. Sign in with that account to submit; your own existing orders remain private."
          : catalogue.creationEnabled
            ? "Your scope acknowledgement is separate from final quotation acceptance."
            : "Service request submission is currently disabled on the local server. Your existing orders remain available.",
      });
    } catch {
      if (generation === this.generation)
        this.publish({
          ...empty(),
          phase: "error",
          message: "Private service requests could not be loaded. Reload before submitting.",
        });
    } finally {
      this.pending.delete(controller);
    }
  }
  async submit(values: Omit<OrderSubmission, "requestKey">) {
    if (!["ready", "uncertain"].includes(this.state.phase) || !this.token || !this.state.enabled)
      return;
    // An ambiguous request retains exactly the original values/key, even if the form is edited.
    this.intent ??= { ...values, requestKey: this.uuid() };
    const generation = this.generation;
    const controller = new AbortController();
    this.pending.add(controller);
    this.publish({
      ...this.state,
      phase: "busy",
      receipt: null,
      message: "Confirming your service request…",
    });
    try {
      const data = await this.request("", controller.signal, this.intent);
      if (generation !== this.generation || controller.signal.aborted) return;
      if (!isReceipt(data)) throw Error("response");
      this.intent = null;
      this.publish({
        ...this.state,
        phase: "ready",
        receipt: data.order,
        orders: [data.order, ...this.state.orders.filter((o) => o.id !== data.order.id)].slice(
          0,
          20,
        ),
        message: ORDER_CONFIRMATION,
      });
    } catch (error) {
      if (generation === this.generation && error instanceof FixtureRejected) {
        this.intent = null;
        this.publish({
          ...this.state,
          phase: "error",
          enabled: false,
          receipt: null,
          message:
            "This test requires Account A and the exact approved ₹499 fictional details. No order was created by this rejected request. Check My Orders before another attempt.",
        });
      } else if (generation === this.generation)
        this.publish({
          ...this.state,
          phase: "uncertain",
          message:
            "Outcome unconfirmed. Retry confirmation with the original request, or check My Orders before starting another.",
        });
    } finally {
      this.pending.delete(controller);
    }
  }
}
const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
function validCatalogue(
  v: unknown,
): v is { offerings: OrderOffering[]; creationEnabled: boolean; testAccountRequired?: boolean } {
  return (
    record(v) &&
    Array.isArray(v.offerings) &&
    v.offerings.length === 6 &&
    v.offerings.every(
      (o) =>
        record(o) &&
        typeof o.key === "string" &&
        typeof o.title === "string" &&
        typeof o.catalogueVersion === "string" &&
        typeof o.policyVersion === "string" &&
        typeof o.basePaise === "number" &&
        Number.isSafeInteger(o.basePaise) &&
        o.basePaise > 0 &&
        Array.isArray(o.deliverables) &&
        o.deliverables.every((d) => typeof d === "string"),
    ) &&
    typeof v.creationEnabled === "boolean" &&
    (v.testAccountRequired === undefined || typeof v.testAccountRequired === "boolean")
  );
}
function validOrders(v: unknown): v is { orders: OrderSummary[]; hasMore: boolean } {
  return (
    record(v) &&
    Array.isArray(v.orders) &&
    v.orders.length <= 20 &&
    v.orders.every(validSummary) &&
    typeof v.hasMore === "boolean"
  );
}
function isReceipt(v: unknown): v is { confirmed: true; order: OrderSummary } {
  return (
    record(v) &&
    v.confirmed === true &&
    validSummary(v.order) &&
    v.order.quoteState === "draft" &&
    v.order.paymentState === "unpaid" &&
    v.order.fulfilmentState === "awaiting_scope"
  );
}
function validSummary(v: unknown): v is OrderSummary {
  return (
    record(v) &&
    isUuid(v.id) &&
    typeof v.reference === "string" &&
    /^CA-[a-f0-9]{32}$/.test(v.reference) &&
    typeof v.service === "string" &&
    typeof v.variant === "string" &&
    typeof v.basePaise === "number" &&
    Number.isSafeInteger(v.basePaise) &&
    v.basePaise > 0 &&
    typeof v.quoteState === "string" &&
    typeof v.paymentState === "string" &&
    typeof v.fulfilmentState === "string" &&
    typeof v.createdAt === "string" &&
    Number.isFinite(Date.parse(v.createdAt))
  );
}
