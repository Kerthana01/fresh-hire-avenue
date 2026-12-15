// Deliberately not environment-controlled: live advertising needs a separate release.
export const LIVE_ADVERTISING_RELEASED = false;
export const ANALYTICS_RELEASED = false;
export const EXTERNAL_ERROR_REPORTING_RELEASED = false;

export type Placement = "home-content" | "job-results" | "job-description";
export type AdvertisingConfig = {
  serverActivated: boolean;
  emergencyDisabled: boolean;
  publisherVerified: boolean;
  publisherId: string;
  slots: Partial<Record<Placement, string>>;
};

// No client environment variable can activate advertising or supply verified consent.
export const advertisingConfig: Readonly<AdvertisingConfig> = Object.freeze({
  serverActivated: false,
  emergencyDisabled: true,
  publisherVerified: false,
  publisherId: "",
  slots: Object.freeze({}),
});

export type BuildEnvironment = { DEV?: boolean; PROD?: boolean; MODE?: string };
export function isLocalPreview(environment: BuildEnvironment, hostname: string) {
  return (
    environment.DEV === true &&
    environment.PROD !== true &&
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
