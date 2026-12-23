import { useServiceOrders } from "./useServiceOrders";
export function ServiceOrders() {
  const { state } = useServiceOrders();
  return (
    <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap gap-4 text-sm">
        <a
          href="/career-services"
          className="inline-flex min-h-11 items-center text-primary underline"
        >
          Career services
        </a>
        <a
          href="/career-services/checkout"
          className="inline-flex min-h-11 items-center text-primary underline"
        >
          Checkout
        </a>
      </nav>
      <p className="text-xs font-semibold uppercase tracking-widest text-primary">
        Development only · Private workspace
      </p>
      <h1 className="mt-3 text-3xl font-bold">My Orders</h1>
      <p className="mt-4 text-sm leading-7 text-muted-foreground">
        Synthetic service requests for your verified account. No payment or appointment is
        confirmed. Contact details and internal records are excluded from these summaries.
      </p>
      <p role="status" aria-live="polite" className="mt-6 text-sm">
        {state.message}
      </p>
      {state.phase === "signed-out" && (
        <a
          href="/auth?returnTo=%2Fcareer-services%2Forders"
          className="mt-5 inline-flex min-h-12 items-center rounded-xl bg-primary px-5 font-semibold text-primary-foreground"
        >
          Sign in to My Orders
        </a>
      )}
      {state.phase === "error" && (
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-5 min-h-11 rounded-xl border border-border px-5"
        >
          Reload private requests
        </button>
      )}
      {state.phase === "ready" &&
        (state.orders.length ? (
          <div className="mt-7 grid gap-5 sm:grid-cols-2">
            {state.orders.map((order) => (
              <article
                key={order.id}
                className="min-w-0 rounded-2xl border border-border bg-card p-5 sm:p-6"
              >
                <h2 className="text-lg font-semibold capitalize">
                  {order.service.replaceAll("-", " ")} · {order.variant}
                </h2>
                <p className="mt-3 break-all font-mono text-xs text-muted-foreground">
                  {order.reference}
                </p>
                <dl className="mt-5 space-y-3 text-sm">
                  <div>
                    <dt className="text-muted-foreground">Catalogue base</dt>
                    <dd>
                      ₹{(order.basePaise / 100).toLocaleString("en-IN")} · Final payable total
                      pending
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Quotation / Payment / Service</dt>
                    <dd className="capitalize">
                      {order.quoteState.replaceAll("_", " ")} /{" "}
                      {order.paymentState.replaceAll("_", " ")} /{" "}
                      {order.fulfilmentState.replaceAll("_", " ")}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Requested</dt>
                    <dd>{new Date(order.createdAt).toLocaleDateString("en-IN")}</dd>
                  </div>
                </dl>
              </article>
            ))}
          </div>
        ) : (
          <div className="mt-7 rounded-2xl border border-border bg-secondary/40 p-8">
            <h2 className="text-xl font-semibold">No service requests yet</h2>
            <p className="mt-3 text-sm leading-7 text-muted-foreground">
              Your confirmed synthetic drafts will appear here. Creating a request does not start
              work or take payment.
            </p>
            <a
              href="/career-services/checkout"
              className="mt-5 inline-flex min-h-11 items-center font-semibold text-primary underline"
            >
              Review a service
            </a>
          </div>
        ))}
      {state.hasMore && (
        <p className="mt-5 text-sm text-muted-foreground">
          Showing your 20 most recent requests. Complete history browsing is not enabled in this
          milestone.
        </p>
      )}
    </section>
  );
}
