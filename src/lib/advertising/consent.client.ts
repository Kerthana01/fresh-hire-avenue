import type { AdvertisingConsent } from "./config";
export { hasValidAdvertisingConsent } from "./config";
export type { AdvertisingConsent } from "./config";

// Adapter only. No CMP, storage, geolocation, consent simulation or vendor requests.
export function getAdvertisingConsent(): AdvertisingConsent {
  return { status: "unknown" };
}
