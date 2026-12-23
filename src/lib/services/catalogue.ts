import { CONTACT_EMAIL } from "@/lib/seo-schema";
import { localServicePricingAllowed, type ServiceMode } from "./release";
export { SERVICES_RELEASE, localEnquiryPreviewAllowed } from "./release";

export type ServiceSlug =
  | "resume-creation"
  | "resume-review"
  | "linkedin-optimization"
  | "portfolio-development"
  | "career-guidance";
export type VariantId = "fresher" | "experienced" | "standard";
export type ServiceIconName = "resume" | "review" | "linkedin" | "portfolio" | "guidance";
export interface ServicePricing {
  currency: "INR";
  amountPaise: number | null;
  ownerApproved: boolean;
  taxDisclosure: string | null;
}
export interface ServiceVariant {
  id: VariantId;
  title: string;
  description: string;
  deliverables: readonly string[];
  deliveryWorkingDays: readonly [number, number] | null;
  revisions: { rounds: number; kind: "revision" | "clarification" } | null;
  sessionMinutes: number | null;
  pricing: Readonly<ServicePricing>;
}
export interface ServiceDefinition {
  slug: ServiceSlug;
  title: string;
  shortTitle: string;
  icon: ServiceIconName;
  summary: string;
  introduction: string;
  audience: readonly string[];
  benefits: readonly string[];
  variants: readonly ServiceVariant[];
  exclusions: readonly string[];
  faqs: readonly { question: string; answer: string }[];
  deliverablesApproval: "draft" | "approved";
  policiesApproval: "draft" | "approved";
}
export const ENQUIRE_PRICE_LABEL = "Enquire about scope and pricing";
// Production builds discard this development-only map and return null price data.
const approvedPreviewPrices: Partial<Record<string, number>> =
  import.meta.env.DEV === true &&
  import.meta.env.PROD === false &&
  import.meta.env.MODE === "development"
    ? {
        "resume-creation:fresher": 49900,
        "resume-creation:experienced": 99900,
        "resume-review:standard": 29900,
        "linkedin-optimization:standard": 49900,
        "portfolio-development:standard": 199900,
        "career-guidance:standard": 39900,
      }
    : {};
const pricing = (key: string): ServicePricing => ({
  currency: "INR",
  amountPaise: approvedPreviewPrices[key] ?? null,
  ownerApproved: true,
  taxDisclosure: null,
});
export const services: readonly ServiceDefinition[] = [
  {
    slug: "resume-creation",
    title: "ATS-friendly professional resume creation",
    shortTitle: "Professional resume creation",
    icon: "resume",
    summary:
      "Present genuine experience clearly with owner-approved Fresher and Experienced resume options.",
    introduction:
      "Choose the resume option that fits your stage. Both focus on truthful information, readable structure and professional presentation; no employer screening score or hiring outcome is guaranteed.",
    audience: [
      "Freshers preparing their first professional resume",
      "Professionals organising experience and achievements",
      "Career switchers explaining transferable skills",
    ],
    benefits: [
      "A resume grounded in your genuine qualifications and work",
      "Clear structure and relevant wording",
      "PDF and editable Word formats",
    ],
    variants: [
      {
        id: "fresher",
        title: "Fresher Resume Creation",
        description:
          "A personalized 1–2 page ATS-friendly resume for your first professional steps.",
        deliverables: [
          "Personalized 1–2 page ATS-friendly resume",
          "Professional summary, education, skills and projects",
          "PDF and editable Word formats",
        ],
        deliveryWorkingDays: [2, 3],
        revisions: { rounds: 2, kind: "revision" },
        sessionMinutes: null,
        pricing: pricing("resume-creation:fresher"),
      },
      {
        id: "experienced",
        title: "Experienced Resume Creation",
        description:
          "A targeted professional resume built around genuine experience and achievements.",
        deliverables: [
          "Targeted professional resume",
          "Experience and achievement-focused content",
          "Relevant industry keywords, supported by your actual experience",
          "PDF and editable Word formats",
        ],
        deliveryWorkingDays: [3, 4],
        revisions: { rounds: 2, kind: "revision" },
        sessionMinutes: null,
        pricing: pricing("resume-creation:experienced"),
      },
    ],
    exclusions: [
      "No guaranteed ATS score, interview, selection or employment",
      "No invented experience, qualifications or achievements",
      "Website-based document uploads remain disabled",
    ],
    faqs: [
      {
        question: "Which resume option should I choose?",
        answer:
          "The Fresher option covers a personalized 1–2 page resume with education, skills and projects. The Experienced option focuses on relevant work and achievements. Your written scope and quotation must be accepted before payment.",
      },
      {
        question: "What formats and revisions are included?",
        answer:
          "Both options include PDF and editable Word formats and two revision rounds. Revision requests must be made within seven calendar days of initial delivery. Re-delivery does not restart the window; remaining included revisions may be requested within the original window. Additional work requires a separately approved quotation.",
      },
      {
        question: "Does ATS-friendly guarantee a score or job?",
        answer:
          "No. The focus is readable structure and relevant, truthful content. Employer systems and hiring requirements vary, and no ATS score, interview or employment outcome is guaranteed.",
      },
    ],
    deliverablesApproval: "approved",
    policiesApproval: "approved",
  },
  {
    slug: "resume-review",
    title: "Resume review and optimization",
    shortTitle: "Resume review & optimization",
    icon: "review",
    summary:
      "Get a structured resume assessment with practical formatting and keyword recommendations.",
    introduction:
      "This owner-approved service reviews an existing resume and provides written recommendations. It remains distinct from complete resume creation or rewriting, and from the existing free browser-side ATS checker.",
    audience: [
      "Applicants improving an existing resume",
      "Professionals reviewing relevance and presentation",
      "People seeking an explained second perspective",
    ],
    benefits: [
      "A detailed assessment you can work through",
      "ATS compatibility, formatting and keyword recommendations",
      "Written feedback with one clarification round",
    ],
    variants: [
      {
        id: "standard",
        title: "Resume Review & Optimization",
        description: "A detailed assessment and written feedback report for your existing resume.",
        deliverables: [
          "Detailed resume assessment",
          "ATS compatibility, formatting and keyword recommendations",
          "Written feedback report",
        ],
        deliveryWorkingDays: [1, 2],
        revisions: { rounds: 1, kind: "clarification" },
        sessionMinutes: null,
        pricing: pricing("resume-review:standard"),
      },
    ],
    exclusions: [
      "Complete resume rewriting is excluded",
      "No guaranteed employer ATS result",
      "Never add qualifications solely to match a job description",
    ],
    faqs: [
      {
        question: "Is a full rewrite included?",
        answer:
          "No. This service includes assessment, recommendations and a written feedback report with one clarification round. Complete resume rewriting is excluded and any additional work needs a separately approved quotation.",
      },
      {
        question: "How is this different from the free ATS checker?",
        answer:
          "The existing checker offers free, browser-side rule-based feedback. This is optional human-delivered review. Using job applications or free career tools never requires buying a professional service.",
      },
      {
        question: "When does the delivery timeline start?",
        answer:
          "The 1–2 working-day timeline starts after payment confirmation and receipt of necessary information. The written service scope and quotation must be accepted before payment; this preview accepts no payment or order.",
      },
    ],
    deliverablesApproval: "approved",
    policiesApproval: "approved",
  },
  {
    slug: "linkedin-optimization",
    title: "LinkedIn profile optimization",
    shortTitle: "LinkedIn profile optimization",
    icon: "linkedin",
    summary:
      "Strengthen your professional profile with approved wording and recommendations you apply yourself.",
    introduction:
      "The service provides profile content and a practical improvement checklist. You remain in control of your account: passwords, OTPs, session tokens and LinkedIn account credentials are never requested.",
    audience: [
      "Professionals refreshing their profile narrative",
      "Freshers explaining their interests and projects",
      "Career switchers presenting transferable experience",
    ],
    benefits: [
      "A professional headline and optimized About section",
      "Experience and skills recommendations",
      "A checklist you can apply without sharing account access",
    ],
    variants: [
      {
        id: "standard",
        title: "LinkedIn Profile Optimization",
        description:
          "Headline, About section and profile recommendations, without sharing account credentials.",
        deliverables: [
          "Professional headline",
          "Optimized About section",
          "Experience and skills recommendations",
          "Profile improvement checklist",
        ],
        deliveryWorkingDays: [2, 3],
        revisions: { rounds: 2, kind: "revision" },
        sessionMinutes: null,
        pricing: pricing("linkedin-optimization:standard"),
      },
    ],
    exclusions: [
      "Never share your password, OTP, session token or account credentials",
      "No account login, automated outreach or direct profile editing",
      "No guaranteed profile views, recruiter contact or employment",
    ],
    faqs: [
      {
        question: "Will you need my LinkedIn password?",
        answer:
          "Never. The service supplies wording, recommendations and a checklist for you to apply. It does not request passwords, OTPs, session tokens or LinkedIn account credentials.",
      },
      {
        question: "What is included?",
        answer:
          "A professional headline, optimized About section, experience and skills recommendations, and a profile improvement checklist. Two revision rounds are included, with requests within seven calendar days of initial delivery. Re-delivery does not restart the window; remaining included revisions may be requested within the original window.",
      },
      {
        question: "Will this guarantee recruiter contact?",
        answer:
          "No. Recruiter decisions and profile discovery depend on factors beyond wording. The service does not guarantee profile views, recruiter messages, interviews or employment.",
      },
    ],
    deliverablesApproval: "approved",
    policiesApproval: "approved",
  },
  {
    slug: "portfolio-development",
    title: "Portfolio development",
    shortTitle: "Portfolio development",
    icon: "portfolio",
    summary:
      "Present genuine projects through a single-page responsive portfolio with source code handover.",
    introduction:
      "The approved scope is a single-page professional portfolio that explains your work and contribution. Domain registration, hosting and advanced custom features are excluded and quoted separately.",
    audience: [
      "Developers presenting genuine projects",
      "Analysts explaining case studies and findings",
      "Career switchers demonstrating relevant learning work",
    ],
    benefits: [
      "About, skills, projects and contact sections",
      "A responsive single-page presentation",
      "Source code handover with an agreed scope",
    ],
    variants: [
      {
        id: "standard",
        title: "Portfolio Development",
        description: "A single-page responsive professional portfolio with source code handover.",
        deliverables: [
          "Single-page responsive professional portfolio",
          "About, skills, projects and contact sections",
          "Source code handover",
        ],
        deliveryWorkingDays: [5, 7],
        revisions: { rounds: 2, kind: "revision" },
        sessionMinutes: null,
        pricing: pricing("portfolio-development:standard"),
      },
    ],
    exclusions: [
      "Domain registration, hosting and advanced custom features are excluded and quoted separately",
      "No invented projects, client logos or performance claims",
      "Customer portfolio information must not be published without authorization",
    ],
    faqs: [
      {
        question: "Are domain registration and hosting included?",
        answer:
          "No. Domain registration, hosting and advanced custom features are excluded and quoted separately. The approved scope covers a single-page responsive portfolio and source code handover.",
      },
      {
        question: "Can customer information be published automatically?",
        answer:
          "No. Customer documents and portfolio information must not be published without authorization. Any agreed public content must be reviewed before publication; this preview performs no deployment.",
      },
      {
        question: "What are the delivery and revision limits?",
        answer:
          "Delivery is 5–7 working days after payment confirmation and receipt of necessary information. Two revision rounds are included, with requests within seven calendar days of initial delivery. Re-delivery does not restart the window; remaining included revisions may be requested within the original window.",
      },
    ],
    deliverablesApproval: "approved",
    policiesApproval: "approved",
  },
  {
    slug: "career-guidance",
    title: "1:1 career guidance and job search strategy",
    shortTitle: "1:1 career guidance",
    icon: "guidance",
    summary:
      "A scheduled 30-minute online conversation about career planning, job search and practical next steps.",
    introduction:
      "The approved service combines career planning, job search strategy, resume and LinkedIn guidance, and a personalized action plan. An enquiry does not reserve a session or guarantee an employment outcome.",
    audience: [
      "Freshers organising a job search",
      "Career switchers identifying practical next steps",
      "Professionals seeking a clearer application strategy",
    ],
    benefits: [
      "A 30-minute scheduled online session",
      "Career planning, job search strategy, resume and LinkedIn guidance",
      "A personalized action plan",
    ],
    variants: [
      {
        id: "standard",
        title: "1:1 Career Guidance",
        description:
          "A 30-minute online session with career planning and a personalized action plan.",
        deliverables: [
          "30-minute scheduled online session",
          "Career planning and job search strategy",
          "Resume and LinkedIn guidance",
          "Personalized action plan",
        ],
        deliveryWorkingDays: null,
        revisions: null,
        sessionMinutes: 30,
        pricing: pricing("career-guidance:standard"),
      },
    ],
    exclusions: [
      "No employment, interview or referral guarantees",
      "An enquiry does not reserve a session or confirm availability",
      "No recording, personal history or sensitive information is requested by this preview",
    ],
    faqs: [
      {
        question: "What does the session include?",
        answer:
          "The approved service is a 30-minute scheduled online session covering career planning and job search strategy, resume and LinkedIn guidance, and a personalized action plan. No appointment is confirmed by the preview.",
      },
      {
        question: "Can I reschedule?",
        answer:
          "One free session rescheduling is available with at least 24 hours' notice. The applicable cancellation and consumer-rights policies are preserved; no additional penalty is invented here.",
      },
      {
        question: "Will this guarantee a job or referral?",
        answer:
          "No. The service supports planning and guidance, not job placement. It does not guarantee employment, interviews or referrals, and employers make their own hiring decisions.",
      },
    ],
    deliverablesApproval: "approved",
    policiesApproval: "approved",
  },
];
export const proposedProcess = [
  {
    title: "Explore the approved catalogue",
    text: "Choose a service and, for Resume Creation, the Fresher or Experienced option. Enquiries are free.",
  },
  {
    title: "Accept the written scope and quotation",
    text: "Written service scope and quotation must be accepted before payment. Additional work requires a separately approved quotation.",
  },
  {
    title: "Confirm prerequisites before work",
    text: "Payment confirmation and receipt of necessary information precede work and delivery timelines. This preview accepts no orders or payments.",
  },
  {
    title: "Review the agreed deliverables",
    text: "Revision limits follow the catalogue; requests must be made within seven calendar days of initial delivery. Re-delivery does not restart the window; remaining included revisions may be requested within the original window. Correction and applicable refund rights are preserved.",
  },
] as const;
export const launchReadiness = [
  "Legal readiness",
  "Tax treatment",
  "Business identity",
  "Operational capacity",
  "Secure document handling",
  "Disclosed backup and retention practices",
] as const;

export function getService(slug: unknown): ServiceDefinition | undefined {
  return typeof slug === "string" ? services.find((service) => service.slug === slug) : undefined;
}
export function getVariant(service: ServiceDefinition, id?: unknown) {
  return id === undefined
    ? service.variants[0]
    : service.variants.find((variant) => variant.id === id);
}
export function serviceOfferings() {
  return services.flatMap((service) =>
    service.variants.map((variant) => ({ service, variant, key: service.slug + ":" + variant.id })),
  );
}
export function getOffering(key: unknown) {
  return typeof key === "string"
    ? serviceOfferings().find((offering) => offering.key === key)
    : undefined;
}
export function validateVariantSearch(search: Record<string, unknown>): { variant?: VariantId } {
  const variant = search.variant;
  return variant === "fresher" || variant === "experienced" || variant === "standard"
    ? { variant }
    : {};
}
export function validateServiceSearch(search: Record<string, unknown>): {
  service?: ServiceSlug;
  variant?: VariantId;
} {
  const service = getService(search.service);
  if (!service) return {};
  const variant = getVariant(service, search.variant);
  return variant
    ? { service: service.slug, ...(search.variant === undefined ? {} : { variant: variant.id }) }
    : { service: service.slug };
}
export function servicePriceLabel(
  service: ServiceDefinition,
  variant: ServiceVariant = service.variants[0],
  mode: ServiceMode = import.meta.env,
) {
  const price = variant.pricing;
  if (
    !localServicePricingAllowed(mode) ||
    !price.ownerApproved ||
    service.deliverablesApproval !== "approved" ||
    service.policiesApproval !== "approved" ||
    price.currency !== "INR" ||
    price.amountPaise === null ||
    !Number.isSafeInteger(price.amountPaise) ||
    price.amountPaise <= 0
  )
    return ENQUIRE_PRICE_LABEL;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(price.amountPaise / 100);
}
export function deliveryLabel(variant: ServiceVariant) {
  return variant.deliveryWorkingDays
    ? variant.deliveryWorkingDays[0] + "–" + variant.deliveryWorkingDays[1] + " working days"
    : variant.sessionMinutes + "-minute scheduled online session";
}
export function revisionLabel(variant: ServiceVariant) {
  if (!variant.revisions) return "Session rescheduling policy applies";
  return (
    (variant.revisions.rounds === 1 ? "One" : "Two") +
    (variant.revisions.kind === "clarification" ? " clarification round" : " revision rounds")
  );
}
export function serviceEnquiryHref(slug: unknown, variantId?: unknown) {
  const service = getService(slug);
  const variant = service && getVariant(service, variantId);
  return variant
    ? "mailto:" + CONTACT_EMAIL + "?subject=" + encodeURIComponent(variant.title)
    : undefined;
}
