import { useEffect, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { canPreviewAdvertisement } from "@/lib/advertising/policy";
import type { ContentEvidence } from "@/lib/advertising/policy";
import type { Placement } from "@/lib/advertising/config";
import { AdPlaceholder } from "./AdPlaceholder";

export function AdSlot({ placement, content }: { placement: Placement; content: ContentEvidence }) {
  const [mounted, setMounted] = useState(false);
  const { loading, user } = useAuth();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const search = useRouterState({ select: (state) => state.location.searchStr });
  useEffect(() => setMounted(true), []);
  if (
    !mounted ||
    !canPreviewAdvertisement({
      environment: import.meta.env,
      hostname: window.location.hostname,
      pathname,
      hasSearch: Boolean(search),
      responseStatus: 200,
      placement,
      content,
      session: loading ? "unknown" : user ? "authenticated" : "anonymous",
      consent: { status: "unknown" },
      now: Date.now(),
    })
  )
    return null;
  return <AdPlaceholder />;
}
