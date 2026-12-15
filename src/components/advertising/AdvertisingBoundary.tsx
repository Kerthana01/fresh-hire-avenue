import { useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { discardLegacyAdvertisingEnvironment } from "@/lib/advertising/documents";

export function AdvertisingBoundary() {
  const { user, loading } = useAuth();
  useEffect(() => {
    const discard = () => discardLegacyAdvertisingEnvironment(window, document);
    discard();
    // Invalidate any old execution environment on withdrawal or session restoration/change.
    window.addEventListener("career-alerts:advertising-consent-changed", discard);
    return () => window.removeEventListener("career-alerts:advertising-consent-changed", discard);
  }, [user, loading]);
  return null;
}
