import { useEffect, useState } from "react";
import { checkoutDocumentAllowed } from "@/lib/services/checkout-document";
import { OrderSession, type OrderSessionState } from "@/lib/services/orders/session";

const initial: OrderSessionState = {
  phase: "signed-out",
  offerings: [],
  orders: [],
  hasMore: false,
  enabled: false,
  receipt: null,
  message: "Sign in with an existing verified development account.",
};
export function useServiceOrders() {
  const [state, setState] = useState(initial);
  const [session, setSession] = useState<OrderSession | null>(null);
  useEffect(() => {
    if (!checkoutDocumentAllowed(import.meta.env, new URL(window.location.href))) return;
    const controller = new OrderSession();
    let live = true;
    const unsubscribe = controller.subscribe(() => {
      if (live) setState(controller.state);
    });
    const clear = () => controller.clear();
    setSession(controller);
    window.addEventListener("pagehide", clear);
    // Existing authentication credential storage is reused; order fields/results are never stored.
    void import("@/integrations/supabase/client")
      .then(({ supabase }) => {
        if (live) return controller.connect(supabase.auth);
      })
      .catch(() => {
        if (live)
          setState({
            ...initial,
            phase: "error",
            message: "Sign-in could not be restored. Reload or sign in again.",
          });
      });
    return () => {
      live = false;
      window.removeEventListener("pagehide", clear);
      unsubscribe();
      controller.dispose();
    };
  }, []);
  return { state, session };
}
