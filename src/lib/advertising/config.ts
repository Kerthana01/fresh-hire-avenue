// Deliberately not environment-controlled: live advertising needs a separate release.
export const LIVE_ADVERTISING_RELEASED = false;
export const ANALYTICS_RELEASED = false;
export const EXTERNAL_ERROR_REPORTING_RELEASED = false;

export type Placement =
  | "home-content"
  | "job-results"
  | "job-description"
  | "company-content"
  | "blog-article";
export type ManualPosition = 1 | 2 | 3;
export type ManualFormat = "display" | "in-feed" | "in-article";
export type SlotKey = Placement | `${Placement}:${2 | 3}`;
export const MAX_MANUAL_PLACEMENTS = 3;
export function manualSlotKey(placement: Placement, position: ManualPosition = 1): SlotKey {
  return position === 1 ? placement : `${placement}:${position}`;
}
export type AdvertisingConfig = {
  serverActivated: boolean;
  emergencyDisabled: boolean;
  publisherVerified: boolean;
  accountApproved: boolean;
  runtimePrivacyVerified: boolean;
  publisherId: string;
  slots: Partial<Record<SlotKey, string>>;
};

// No client environment variable can activate advertising or supply verified consent.
export const advertisingConfig: Readonly<AdvertisingConfig> = Object.freeze({
  serverActivated: false,
  emergencyDisabled: true,
  publisherVerified: false,
  accountApproved: false,
  runtimePrivacyVerified: false,
  publisherId: "",
  slots: Object.freeze({}),
});

// Planning controls only. Official overlays and their timing are configured in AdSense,
// not by custom popups, timers, browser storage or simulated provider impressions.
export const AUTO_ADVERTISING_RELEASED = false;
export const autoAdvertisingConfig = Object.freeze({
  enabled: false,
  accountSettingsVerified: false,
  pageExclusionsVerified: false,
  essentialActionsReviewed: false,
  vignette: Object.freeze({
    enabled: false,
    frequencyMinutes: 10,
    additionalTriggersEnabled: false,
  }),
  anchor: Object.freeze({ enabled: false }),
  sideRail: Object.freeze({ enabled: false }),
});
export type AutoFormat = "vignette" | "anchor" | "sideRail";
export type AutoAdvertisingConfig = {
  enabled: boolean;
  accountSettingsVerified: boolean;
  pageExclusionsVerified: boolean;
  essentialActionsReviewed: boolean;
  vignette: { enabled: boolean; frequencyMinutes: number; additionalTriggersEnabled: boolean };
  anchor: { enabled: boolean };
  sideRail: { enabled: boolean };
};

export type BuildEnvironment = { DEV?: boolean; PROD?: boolean; MODE?: string };
export function isLocalPreview(environment: BuildEnvironment, hostname: string) {
  return (
    environment.DEV === true &&
    environment.PROD === false &&
    environment.MODE === "development" &&
    hostname === "127.0.0.1"
  );
}

export type AdvertisingConsent =
  | { status: "unknown" | "rejected" | "expired" }
  | { status: "granted"; verified: boolean; expiresAt: number };

export function hasValidAdvertisingConsent(consent: AdvertisingConsent, now: number) {
  return (
    consent.status === "granted" &&
    consent.verified === true &&
    Number.isFinite(now) &&
    Number.isFinite(consent.expiresAt) &&
    consent.expiresAt > now
  );
}
