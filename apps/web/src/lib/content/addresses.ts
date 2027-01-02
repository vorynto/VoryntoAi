import { MODULES } from "../nav";
import { industries } from "./industries";
import { services } from "./services";
/** The design's addresses. The older ones were live for a few days, so they lead here for good. */
export const LEGAL: Record<string, string> = { privacy: "privacy-policy", terms: "terms-and-conditions", refunds: "refund-and-cancellation-policy", cookies: "cookie-policy", "acceptable-use": "acceptable-use-policy", security: "data-security" };
export const legalPath = (key: string) => `/${LEGAL[key]}`;
export const industryPath = (slug: string) => `/industry/${slug.replace("-and-", "-")}`;
/** Names the design uses for pages that live elsewhere. Temporary, because these may get pages of their own. */
export const shortAddresses: [string, string][] = [["/onboarding", "/app/onboarding"], ["/payment-success", "/checkout/last"], ["/payment-failure", "/checkout/last"], ["/admin/overview", "/admin"], ["/admin/models", "/admin/ai"], ["/admin/cms", "/admin/website"], ["/admin/provisioning", "/admin/operations"]];
const serviceId = (feature: string) => MODULES[feature.replace("module.", "")]!.id;
export const oldAddresses = (): [string, string][] => [
  ...services.map((s): [string, string] => [`/services/${s.slug}`, `/service/${serviceId(s.feature)}`]), ...industries.map((i): [string, string] => [`/industries/${i.slug}`, industryPath(i.slug)]), ...Object.keys(LEGAL).map((k): [string, string] => [`/legal/${k}`, legalPath(k)]),
  ["/services", "/features"], ["/industries", "/industry-solutions"], ["/agents", "/ai-agents"], ["/faq", "/frequently-asked-questions"], ["/status", "/system-status"], ["/help", "/help-center"], ["/help/:slug", "/help-center/:slug"],
];
