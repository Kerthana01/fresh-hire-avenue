import { useEffect, useRef, useState } from "react";
import {
  identityDiagnosticAllowed,
  identityDiagnosticFinding,
  openIdentityDiagnostic,
  checkCheckoutIdentity,
  type IdentityDiagnostic,
} from "@/lib/services/orders/identity-diagnostics.client";

export function CheckoutIdentityDiagnostics() {
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<IdentityDiagnostic | null>(null);
  const rerun = useRef<(() => void) | null>(null);
  useEffect(() => {
    const page = new URL(window.location.href);
    if (!identityDiagnosticAllowed(import.meta.env, page)) return;
    let live = true,
      generation = 0;
    let controller: AbortController | undefined;
    let unsubscribe: (() => void) | undefined;
    let lastOwner: string | null | undefined;
    const clear = () => {
      generation++;
      controller?.abort();
      if (live) {
        setResult(null);
        setBusy(false);
      }
    };
    const run = async () => {
      clear();
      const current = generation;
      controller = new AbortController();
      const signal = controller.signal;
      setBusy(true);
      try {
        const binding = await openIdentityDiagnostic(import.meta.env, page);
        if (!live || signal.aborted) return;
        if (!unsubscribe) {
          unsubscribe = binding.watchOwner((owner) => {
            if (lastOwner !== undefined && owner !== lastOwner) clear();
            lastOwner = owner;
          });
        }
        const checked = await checkCheckoutIdentity({
          mode: import.meta.env,
          page,
          client: binding.client,
          signal,
        });
        if (live && current === generation && !signal.aborted) setResult(checked);
      } catch {
        if (live && current === generation && !signal.aborted)
          setResult({ outcome: "STOP_DIAGNOSTIC", stage: "SDK_TARGET", mutationsAttempted: false });
      } finally {
        if (live && current === generation) setBusy(false);
      }
    };
    setVisible(true);
    rerun.current = () => {
      void run();
    };
    window.addEventListener("pagehide", clear);
    void run();
    return () => {
      live = false;
      clear();
      unsubscribe?.();
      rerun.current = null;
      window.removeEventListener("pagehide", clear);
    };
  }, []);

  // No diagnostic markup/data in SSR, or in production/non-loopback documents.
  if (
    !import.meta.env.DEV ||
    import.meta.env.PROD ||
    import.meta.env.MODE !== "development" ||
    !visible
  )
    return null;
  return (
    <section
      aria-label="Temporary checkout identity diagnostic"
      className="mt-5 rounded-xl border border-primary/25 bg-secondary/40 p-4"
    >
      <h3 className="font-semibold">Temporary identity check · Development only</h3>
      <p className="mt-2 text-sm text-muted-foreground">
        Checks this browser's existing session and the checkout server. No order is submitted.
        Credentials and personal details are excluded.
      </p>
      <p role="status" aria-live="polite" className="mt-3 text-sm">
        {busy
          ? "Checking cached, verified and server identities…"
          : result
            ? identityDiagnosticFinding(result)
            : "No current result. Run the check after signing in."}
      </p>
      {result && (
        <pre
          className="mt-3 max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded-lg border border-border bg-background p-3 text-xs"
          aria-label="Sanitized identity diagnostic result"
        >
          {JSON.stringify(result, null, 2)}
        </pre>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={() => rerun.current?.()}
        className="mt-3 min-h-11 rounded-lg border border-border bg-background px-4 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50"
      >
        Run identity check again
      </button>
    </section>
  );
}
