import { advertisingConfig } from "./config";
import { canRequestLiveAdvertising } from "./policy";
import type { AdvertisingContext } from "./policy";

// No script injection, vendor URL, queue, SDK, network transport or impression logic.
export function requestAdvertising(context: AdvertisingContext): false {
  if (!canRequestLiveAdvertising(context, advertisingConfig)) return false;
  return false;
}

export { discardLegacyAdvertisingEnvironment } from "./documents";
