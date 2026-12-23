export interface ServiceMode {
  DEV: boolean;
  PROD: boolean;
  MODE: string;
}
export const SERVICES_RELEASE = Object.freeze({
  temporarilyDisabled: true,
  publicNavigationEnabled: false,
  commercialEnabled: false,
  localEnquiryPreview: true,
  localPricingPreview: true,
  localNavigationPreview: true,
  localCheckoutPreview: true,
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
// Master entry-point gate. Retained catalogue/preview renderers are not public access.
export function careerServicesAvailable() {
  return !SERVICES_RELEASE.temporarilyDisabled;
}
export function careerServicesPath(path: string) {
  return [
    "/career-services",
    "/api/service-orders",
    "/api/service-payments",
    "/api/career-services",
    "/api/razorpay",
    "/api/webhooks/razorpay",
  ].some((prefix) => path === prefix || path.startsWith(prefix + "/"));
}
export function localServiceNavigationAllowed(mode: ServiceMode) {
  return (
    careerServicesAvailable() && SERVICES_RELEASE.localNavigationPreview && developmentPreview(mode)
  );
}
export function localServicePricingAllowed(mode: ServiceMode) {
  return SERVICES_RELEASE.localPricingPreview && developmentPreview(mode);
}
export function localEnquiryPreviewAllowed(mode: ServiceMode) {
  return SERVICES_RELEASE.localEnquiryPreview && developmentPreview(mode);
}
export function localCheckoutPreviewAllowed(mode: ServiceMode) {
  return SERVICES_RELEASE.localCheckoutPreview && developmentPreview(mode);
}
