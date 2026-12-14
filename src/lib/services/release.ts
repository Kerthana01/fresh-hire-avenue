export interface ServiceMode {
  DEV: boolean;
  PROD: boolean;
  MODE: string;
}
export const SERVICES_RELEASE = Object.freeze({
  publicNavigationEnabled: false,
  commercialEnabled: false,
  localEnquiryPreview: true,
  localPricingPreview: true,
  localNavigationPreview: true,
  bookingEnabled: false,
  paymentsEnabled: false,
  uploadsEnabled: false,
  comboPackagesEnabled: false,
  subscriptionsEnabled: false,
  discountsEnabled: false,
});
function developmentPreview(mode: ServiceMode) {
  return mode.DEV === true && mode.PROD === false && mode.MODE === "development";
}
export function localServiceNavigationAllowed(mode: ServiceMode) {
  return SERVICES_RELEASE.localNavigationPreview && developmentPreview(mode);
}
export function localServicePricingAllowed(mode: ServiceMode) {
  return SERVICES_RELEASE.localPricingPreview && developmentPreview(mode);
}
export function localEnquiryPreviewAllowed(mode: ServiceMode) {
  return SERVICES_RELEASE.localEnquiryPreview && developmentPreview(mode);
}
