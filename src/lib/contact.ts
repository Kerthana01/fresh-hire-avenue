export const CONTACT_INTRODUCTION =
  "Career Alerts is an independent career platform founded and managed by Kerthana. Reach out for general enquiries, job listing requests, partnerships, collaborations or content corrections.";

export const CONTACT_TOPICS = [
  {
    id: "general",
    title: "General Enquiries",
    description: "Questions about Career Alerts, our resources or how the platform works.",
    prompt: "Tell us what you would like to know and include any relevant page link.",
  },
  {
    id: "listing",
    title: "Job Listing Requests",
    description: "Share an opening with its official source and clear employer information.",
    prompt:
      "Include the company, role and official vacancy URL. Please do not include applicant data.",
  },
  {
    id: "partnership",
    title: "Brand Partnerships & Collaborations",
    description: "Discuss a relevant brand partnership, collaboration or professional project.",
    prompt: "Introduce the organisation, proposed collaboration and how it could help job seekers.",
  },
  {
    id: "correction",
    title: "Job Listing Corrections",
    description: "Help us review an inaccurate detail, expired opening or suspicious listing.",
    prompt:
      "Include the Career Alerts job URL, the detail to review and an official supporting source.",
  },
] as const;

export type ContactTopic = (typeof CONTACT_TOPICS)[number]["id"];
export interface ContactDraft {
  topic: ContactTopic;
  name: string;
  email: string;
  subject: string;
  message: string;
}
export type ContactErrors = Partial<Record<keyof ContactDraft, string>>;

export const CONTACT_API = "/api/contact";
export const CONTACT_DELIVERY_MESSAGES = {
  received:
    "Your enquiry was accepted by our contact service. An email notification has been requested; Gmail inbox delivery is not confirmed by this page.",
  unavailable:
    "Direct sending is not available yet. You can copy your message or email us directly.",
  invalid: "Review the required fields before sending your message.",
  blocked: "The request could not be verified. Reload the contact page before trying again.",
  rate: "Too many requests. Please wait a minute before trying again.",
  spam: "Spam verification is required. Your message has not been confirmed; please use the email address while verification is completed.",
  uncertain:
    "We could not confirm the outcome. Do not send the same message again yet; contact us by email if you need to check receipt.",
} as const;
export type ContactDeliveryOutcome = keyof typeof CONTACT_DELIVERY_MESSAGES;
export interface ContactDeliveryReply {
  outcome: ContactDeliveryOutcome;
  message: string;
}

// Owner-approved public address. This enables copying/mailto only, not website delivery.
// Formspree account setup and recipient verification are separate from public-email approval.
export const CONTACT_CHANNEL: Readonly<{ email: string | null; verified: boolean }> = Object.freeze(
  {
    email: "kerthana.careers@gmail.com",
    verified: true,
  },
);

const emailPattern = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
function hasControls(value: string, multiline = false): boolean {
  return [...value].some((character) => {
    const code = character.charCodeAt(0);
    const allowedWhitespace = multiline && (code === 9 || code === 10 || code === 13);
    return (code < 32 || code === 127) && !allowedWhitespace;
  });
}

export function verifiedContactEmail(channel = CONTACT_CHANNEL): string | null {
  const email = channel.email?.trim();
  return channel.verified === true &&
    email &&
    email.length <= 254 &&
    !hasControls(email) &&
    emailPattern.test(email)
    ? email
    : null;
}

export function contactEmailHref(channel = CONTACT_CHANNEL): string | null {
  const email = verifiedContactEmail(channel);
  // This link never contains names, messages, addresses entered in the form or query strings.
  return email ? `mailto:${encodeURIComponent(email).replace(/%40/g, "@")}` : null;
}

export function validateContactDraft(draft: ContactDraft): ContactErrors {
  const errors: ContactErrors = {};
  if (!CONTACT_TOPICS.some((topic) => topic.id === draft.topic))
    errors.topic = "Choose one of the four enquiry types.";
  if (!draft.name.trim() || draft.name.length > 100 || hasControls(draft.name))
    errors.name = "Enter your name using 1–100 characters on one line.";
  if (
    draft.email.length > 254 ||
    hasControls(draft.email) ||
    !emailPattern.test(draft.email.trim())
  )
    errors.email = "Enter a valid email address, up to 254 characters.";
  if (draft.subject.length > 150 || hasControls(draft.subject))
    errors.subject = "Keep the subject to 150 characters on one line.";
  if (!draft.message.trim() || draft.message.length > 2000 || hasControls(draft.message, true))
    errors.message = "Write a message using 1–2,000 characters.";
  return errors;
}

export function contactDraftText(draft: ContactDraft): string {
  if (Object.keys(validateContactDraft(draft)).length) throw new Error("Review the draft fields.");
  const topic = CONTACT_TOPICS.find((item) => item.id === draft.topic);
  if (!topic) throw new Error("Review the draft fields.");
  return [
    `Enquiry: ${topic.title}`,
    `Name: ${draft.name.trim()}`,
    `Email: ${draft.email.trim()}`,
    `Subject: ${draft.subject.trim() || topic.title}`,
    "",
    draft.message.trim(),
  ].join("\n");
}
