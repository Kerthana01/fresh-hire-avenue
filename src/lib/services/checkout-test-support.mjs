// Real pure checkout exports for existing isolated VM loaders. No network or gateway mocks.
import { loadAdvertising } from "../advertising/test-support.mjs";

const document = await loadAdvertising("lib/services/checkout-document.ts");
const checkout = await loadAdvertising("lib/services/checkout.ts");
const release = await loadAdvertising("lib/services/release.ts");
// Use the actual pure render helpers with the same shallow JSX convention as these loaders.
const jsx = (type, props) => ({ type, props: props ?? {} });
const toolNavigation = await loadAdvertising("components/ToolNavigation.tsx", {
  definitions: { "react/jsx-runtime": { jsx, jsxs: jsx, Fragment: "fragment" } },
});
export const checkoutTestModules = {
  "@/lib/vacancy": await loadAdvertising("lib/vacancy.ts"),
  "@/lib/social-profiles": await loadAdvertising("lib/social-profiles.ts"),
  "@/components/ToolNavigation": toolNavigation,
  "./lib/services/release": release,
  "@/lib/services/checkout-document": document,
  "./lib/services/checkout-document": document,
  "./lib/services/checkout": checkout,
};
