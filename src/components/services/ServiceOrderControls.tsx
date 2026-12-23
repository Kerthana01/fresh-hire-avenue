import { useEffect, useRef, useState, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import type { CheckoutDraft, CheckoutErrors, CheckoutField } from "@/lib/services/checkout";
import { validateCheckoutDraft } from "@/lib/services/checkout";
import { useServiceOrders } from "./useServiceOrders";
import { CheckoutIdentityDiagnostics } from "./CheckoutIdentityDiagnostics";

export function ServiceOrderControls({
  readDraft,
  onErrors,
  formRef,
}: {
  readDraft: () => CheckoutDraft;
  onErrors: (errors: CheckoutErrors) => void;
  formRef: RefObject<HTMLFormElement | null>;
}) {
  const { state, session } = useServiceOrders();
  const [error, setError] = useState("");
  const [reviewed, setReviewed] = useState(false);
  const callbacks = useRef({ readDraft, onErrors });
  callbacks.current = { readDraft, onErrors };
  const offering = state.offerings.find((o) => o.key === readDraft().offering);
  // Clear uncontrolled fields on logout/account-switch/loading; never render another owner's data.
  useEffect(() => {
    if (state.phase === "loading" || state.phase === "signed-out" || state.phase === "error") {
      formRef.current?.reset();
      callbacks.current.onErrors({});
      setError("");
      setReviewed(false);
    }
  }, [state.phase, formRef]);
  useEffect(() => {
    const form = formRef.current;
    const changed = () => {
      setReviewed(false);
      setError("");
    };
    const cleared = () => session?.clearLocalDraft();
    form?.addEventListener("change", changed);
    form?.addEventListener("reset", changed);
    form?.addEventListener("service-draft-clear", cleared);
    return () => {
      form?.removeEventListener("change", changed);
      form?.removeEventListener("reset", changed);
      form?.removeEventListener("service-draft-clear", cleared);
    };
  }, [formRef, session]);
  async function submit() {
    setError("");
    const draft = callbacks.current.readDraft();
    if (state.phase !== "uncertain") {
      const errors = validateCheckoutDraft(draft);
      if (!errors.email && !/^[^@\s]+@[^@\s]+\.invalid$/i.test(draft.email.trim()))
        errors.email = "For this development test, use ca2.fresher.s1@example.invalid.";
      callbacks.current.onErrors(errors);
      const fields: CheckoutField[] = [
        "offering",
        "name",
        "email",
        "requirements",
        "acceptance",
        "fictional",
      ];
      const first = fields.find((field) => errors[field]);
      if (first) {
        setError(errors[first] ?? "Check the highlighted field above.");
        const names: Record<CheckoutField, string> = {
          offering: "offering",
          name: "preview-name",
          email: "preview-email",
          requirements: "preview-requirements",
          acceptance: "preview-acceptance",
          fictional: "preview-fictional",
        };
        formRef.current?.querySelector<HTMLElement>(`[name="${names[first]}"]`)?.focus();
        return;
      }
      if (!offering || !reviewed) {
        setError("Review and acknowledge the server-provided scope below.");
        return;
      }
    }
    if (!offering) return;
    await session?.submit({
      offering: draft.offering,
      catalogueVersion: offering.catalogueVersion,
      policyVersion: offering.policyVersion,
      name: draft.name,
      email: draft.email,
      requirements: draft.requirements,
      acceptance: true,
      fictional: true,
    });
    if (session?.state.receipt) formRef.current?.reset();
  }
  return (
    <section
      className="rounded-2xl border border-primary/25 bg-card p-5 sm:p-7"
      aria-label="Private service request"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">Send a synthetic service request</h2>
        <a
          href="/career-services/orders"
          className="inline-flex min-h-11 items-center font-medium text-primary underline"
        >
          My Orders
        </a>
      </div>
      <p className="mt-3 text-sm leading-7 text-muted-foreground">
        Existing verified development accounts only. This stores a synthetic unpaid draft, not a
        booking or final quotation acceptance. Do not enter real customer information.
      </p>
      {import.meta.env.DEV && !import.meta.env.PROD && import.meta.env.MODE === "development" && (
        <CheckoutIdentityDiagnostics />
      )}
      {state.phase === "signed-out" && (
        <a
          href="/auth?returnTo=%2Fcareer-services%2Fcheckout"
          className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-primary px-5 font-semibold text-primary-foreground"
        >
          Sign in to send a request
        </a>
      )}
      {state.phase === "ready" && !state.receipt && (
        <div className="mt-5 rounded-xl border border-border p-4 text-sm leading-7">
          {offering ? (
            <>
              <h3 className="font-semibold">Server scope · {offering.title}</h3>
              <p>
                ₹{(offering.basePaise / 100).toLocaleString("en-IN")} catalogue base · Tax and final
                quotation pending
              </p>
              <ul className="mt-2 list-disc pl-5">
                {offering.deliverables.map((text) => (
                  <li key={text}>{text}</li>
                ))}
              </ul>
              <p className="mt-2">
                Version {offering.catalogueVersion}. Revision requests remain within seven calendar
                days of initial delivery; re-delivery does not restart the window.
              </p>
              <label className="mt-3 flex items-start gap-3">
                <input
                  type="checkbox"
                  className="mt-2 accent-primary"
                  checked={reviewed}
                  onChange={(e) => setReviewed(e.target.checked)}
                />
                <span>
                  I acknowledge this server-provided scope for my synthetic request. This does not
                  accept a final payable quotation.
                </span>
              </label>
            </>
          ) : (
            <p>Select a service in the form, then review its server-provided scope here.</p>
          )}
        </div>
      )}
      <p role="status" aria-live="polite" className="mt-4 text-sm leading-7">
        {state.message}
      </p>
      {state.receipt && (
        <div className="mt-4 rounded-xl border border-primary/25 bg-secondary p-4">
          <p className="font-semibold">Request reference</p>
          <p className="mt-2 break-all font-mono text-sm">{state.receipt.reference}</p>
          <p className="mt-2 text-sm">
            Unpaid draft · Required scope, availability, tax and final quotation decisions remain
            pending.
          </p>
          <p className="mt-2 text-sm">Review this request in My Orders before creating another.</p>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      )}
      <Button
        type="button"
        className="mt-5 min-h-12"
        onClick={() => {
          void submit().catch(() =>
            setError(
              "The request details could not be checked. Reload My Orders before trying again.",
            ),
          );
        }}
        disabled={
          !state.enabled ||
          !session ||
          !["ready", "uncertain"].includes(state.phase) ||
          !!state.receipt ||
          (state.phase === "ready" && (!offering || !reviewed))
        }
      >
        {state.phase === "busy"
          ? "Confirming request…"
          : state.phase === "uncertain"
            ? "Retry original request confirmation"
            : "Submit synthetic service request"}
      </Button>
      {state.phase === "uncertain" && (
        <p className="mt-3 text-sm text-muted-foreground">
          Retry uses the original request and key, regardless of later edits. Refreshing loses this
          in-memory key: inspect My Orders before starting over.
        </p>
      )}
    </section>
  );
}
