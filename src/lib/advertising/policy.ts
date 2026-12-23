import {
  LIVE_ADVERTISING_RELEASED,
  AUTO_ADVERTISING_RELEASED,
  isLocalPreview,
  manualSlotKey,
} from "./config";
import type { ManualPosition, AutoFormat, AutoAdvertisingConfig } from "./config";
import { feedPlacementBudget, validContentCount } from "./placements";
import type { AdvertisingConfig, BuildEnvironment, Placement } from "./config";
import { hasValidAdvertisingConsent } from "./config";
import type { AdvertisingConsent } from "./config";
import { normalizedPath } from "./documents";

export type ContentEvidence = {
  status: "ready" | "loading" | "empty" | "error";
  substantive: boolean;
  published?: boolean;
  reviewed?: boolean;
  itemCount?: number;
  articleBreakCount?: number;
  previewPlacementCount?: number;
  editorialPreview?: boolean;
};
export type AdvertisingContext = {
  environment: BuildEnvironment;
  hostname: string;
  pathname: string;
  hasSearch: boolean;
  responseStatus: number;
  placement: Placement;
  position?: ManualPosition;
  content: ContentEvidence;
  session: "unknown" | "anonymous" | "authenticated";
  administrator?: boolean;
  previewPagination?: boolean;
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
  if (/^\/company\/[a-z0-9][a-z0-9-]{0,199}$/.test(p)) return "company-content";
  if (/^\/blog\/[a-z0-9][a-z0-9-]{0,159}$/.test(p)) return "blog-article";
  return null;
}

function contentEligible(context: AdvertisingContext) {
  const position = context.position ?? 1;
  const article = context.placement === "job-description" || context.placement === "blog-article";
  const budget = article
    ? validContentCount(context.content.articleBreakCount)
      ? Math.min(3, context.content.articleBreakCount)
      : 0
    : feedPlacementBudget(context.content.itemCount, context.placement === "home-content");
  return (
    Number.isInteger(position) &&
    position >= 1 &&
    position <= 3 &&
    position <= budget &&
    context.responseStatus === 200 &&
    !context.hasSearch &&
    placementForPath(context.pathname) === context.placement &&
    context.content.status === "ready" &&
    context.content.substantive === true &&
    (!article || context.content.published === true) &&
    (context.placement !== "blog-article" || context.content.reviewed === true)
  );
}

export function canPreviewAdvertisement(context: AdvertisingContext) {
  const administrator = context.session === "authenticated" && context.administrator === true;
  const position = context.position ?? 1;
  const count = context.content.previewPlacementCount;
  const localContent =
    validContentCount(count) &&
    count <= 3 &&
    Number.isInteger(position) &&
    position >= 1 &&
    position <= count &&
    context.responseStatus === 200 &&
    (!context.hasSearch ||
      (context.previewPagination === true && context.placement === "job-results")) &&
    placementForPath(context.pathname) === context.placement &&
    context.content.status === "ready" &&
    context.content.substantive === true &&
    (context.placement !== "job-description" || context.content.published === true) &&
    (context.placement !== "blog-article" ||
      (context.content.published === true && context.content.reviewed === true) ||
      (administrator && context.content.editorialPreview === true));
  return (
    isLocalPreview(context.environment, context.hostname) &&
    (context.session === "anonymous" || administrator) &&
    (count === undefined ? contentEligible(context) : localContent)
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
  if (config.accountApproved !== true) return "account-approval";
  if (config.runtimePrivacyVerified !== true) return "privacy-review";
  if (
    config.publisherVerified !== true ||
    !/^ca-pub-\d{16}$/.test(config.publisherId) ||
    !/^\d{10}$/.test(config.slots[manualSlotKey(context.placement, context.position)] ?? "")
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

export function autoAdvertisingBlockReason(
  context: AdvertisingContext,
  config: AdvertisingConfig,
  auto: AutoAdvertisingConfig,
  format: AutoFormat,
  navigation?: {
    destinationPath: string;
    reviewedPublicContent: boolean;
    essentialAction: boolean;
  },
) {
  // A future account review must disable additional interaction triggers and verify exclusions.
  // No approved automatic overlay may intercept an application, tool, account or contact journey.
  const blocked = advertisingBlockReason(context, config);
  if (blocked) return blocked;
  if (auto.enabled !== true || auto[format]?.enabled !== true) return "auto-disabled";
  if (
    auto.accountSettingsVerified !== true ||
    auto.pageExclusionsVerified !== true ||
    auto.essentialActionsReviewed !== true
  )
    return "auto-review";
  if (
    format === "vignette" &&
    (!Number.isSafeInteger(auto.vignette.frequencyMinutes) ||
      auto.vignette.frequencyMinutes < 10 ||
      auto.vignette.frequencyMinutes > 60 ||
      auto.vignette.additionalTriggersEnabled !== false)
  )
    return "vignette-settings";
  if (
    format === "vignette" &&
    (!navigation ||
      navigation.essentialAction !== false ||
      navigation.reviewedPublicContent !== true ||
      placementForPath(navigation.destinationPath) === null)
  )
    return "essential-navigation";
  return null;
}

export function canRequestAutoAdvertising(...args: Parameters<typeof autoAdvertisingBlockReason>) {
  return (
    autoAdvertisingBlockReason(...args) === null &&
    AUTO_ADVERTISING_RELEASED &&
    LIVE_ADVERTISING_RELEASED
  );
}
