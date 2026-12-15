import { LIVE_ADVERTISING_RELEASED, isLocalPreview } from "./config";
import type { AdvertisingConfig, BuildEnvironment, Placement } from "./config";
import { hasValidAdvertisingConsent } from "./config";
import type { AdvertisingConsent } from "./config";
import { normalizedPath } from "./documents";

export type ContentEvidence = {
  status: "ready" | "loading" | "empty" | "error";
  substantive: boolean;
  published?: boolean;
  reviewed?: boolean;
};
export type AdvertisingContext = {
  environment: BuildEnvironment;
  hostname: string;
  pathname: string;
  hasSearch: boolean;
  responseStatus: number;
  placement: Placement;
  content: ContentEvidence;
  session: "unknown" | "anonymous" | "authenticated";
  consent: AdvertisingConsent;
  now: number;
};

export function placementForPath(pathname: string): Placement | null {
  const p = normalizedPath(pathname);
  // Noncanonical/encoded paths are never eligible even if the router accepts them.
  if (!p || pathname !== p) return null;
  if (p === "/") return "home-content";
  if (p === "/jobs") return "job-results";
  if (/^\/jobs\/[a-z0-9][a-z0-9-]{0,199}$/.test(p)) return "job-description";
  return null;
}

function contentEligible(context: AdvertisingContext) {
  return (
    context.responseStatus === 200 &&
    !context.hasSearch &&
    placementForPath(context.pathname) === context.placement &&
    context.content.status === "ready" &&
    context.content.substantive === true &&
    (context.placement !== "job-description" || context.content.published === true)
  );
}

export function canPreviewAdvertisement(context: AdvertisingContext) {
  return (
    isLocalPreview(context.environment, context.hostname) &&
    context.session === "anonymous" &&
    contentEligible(context)
  );
}

// Prerequisites are independently testable, but satisfying them NEVER releases the SDK.
export function advertisingBlockReason(
  context: AdvertisingContext,
  config: AdvertisingConfig,
): string | null {
  if (
    context.environment.PROD !== true ||
    context.environment.MODE !== "production" ||
    context.environment.DEV === true ||
    context.hostname !== "careeralerts.co.in"
  )
    return "environment";
  if (config.serverActivated !== true) return "server-disabled";
  if (config.emergencyDisabled !== false) return "emergency-disabled";
  if (
    config.publisherVerified !== true ||
    !/^ca-pub-\d{16}$/.test(config.publisherId) ||
    !/^\d{10}$/.test(config.slots[context.placement] ?? "")
  )
    return "configuration";
  if (!contentEligible(context) || context.content.reviewed !== true) return "content";
  // Newsletter inputs and shared interview practice state are not isolated yet.
  if (context.placement === "home-content") return "newsletter-isolation";
  if (context.session !== "anonymous") return "session";
  if (!hasValidAdvertisingConsent(context.consent, context.now)) return "consent";
  return null;
}

export function canRequestLiveAdvertising(context: AdvertisingContext, config: AdvertisingConfig) {
  return advertisingBlockReason(context, config) === null && LIVE_ADVERTISING_RELEASED;
}
