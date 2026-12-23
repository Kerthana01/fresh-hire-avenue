import { useEffect, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { canPreviewAdvertisement } from "@/lib/advertising/policy";
import type { ContentEvidence } from "@/lib/advertising/policy";
import type { Placement, ManualPosition } from "@/lib/advertising/config";
import { isPreviewPagination, manualFormat } from "@/lib/advertising/placements";
import { AdPlaceholder } from "./AdPlaceholder";

export function AdSlot({
  placement,
  content,
  position = 1,
  className = "",
}: {
  placement: Placement;
  content: ContentEvidence;
  position?: ManualPosition;
  className?: string;
}) {
  const [mounted, setMounted] = useState(false);
  const { loading, user, isAdmin } = useAuth();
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
      previewPagination: isPreviewPagination(search, placement),
      responseStatus: 200,
      placement,
      position,
      content,
      session: loading ? "unknown" : user ? "authenticated" : "anonymous",
      administrator: !loading && Boolean(user) && isAdmin === true,
      consent: { status: "unknown" },
      now: Date.now(),
    })
  )
    return null;
  return (
    <AdPlaceholder
      format={manualFormat(placement, position)}
      position={position}
      className={className}
    />
  );
}
