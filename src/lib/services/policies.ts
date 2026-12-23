export const policyRules = Object.freeze({
  enquiryFree: true,
  writtenAcceptanceBeforePayment: true,
  paymentAndInformationBeforeWork: true,
  revisionRequestCalendarDays: 7,
  revisionWindowStart: "initial_delivery",
  redeliveryRestartsRevisionWindow: false,
  refundInitiationWorkingDays: { minimum: 5, maximum: 7 },
  freeSessionReschedules: 1,
  rescheduleNoticeHours: 24,
  proposedWorkingDocumentRetentionDays: 30,
  automatedRetentionEnforced: false,
});
export const servicePolicies = [
  {
    id: "enquiries-and-scope",
    title: "Free enquiries and agreed scope",
    paragraphs: [
      "Enquiries are free. The written service scope and quotation must be accepted before payment. Additional work requires a separately approved quotation.",
      "Job applications, job alerts and existing free career tools remain free. Optional professional services are separate from recruitment fees and do not buy preferential access to jobs.",
    ],
  },
  {
    id: "commencement-and-delivery",
    title: "When work and delivery timelines begin",
    paragraphs: [
      "Payment confirmation and receipt of the necessary information precede commencement of work and delivery timelines. The accepted written scope defines the service to be delivered.",
      "The catalogue's working-day delivery estimates apply after those prerequisites. This local preview does not accept payments or confirm work, appointments or orders.",
    ],
  },
  {
    id: "revisions",
    title: "Revisions and clarifications",
    paragraphs: [
      "Revision limits follow the approved service catalogue. Revision requests must be made within seven calendar days of initial delivery. Re-delivery does not restart this window; customers may request their remaining included revisions or clarifications within the original window. Resume Review & Optimization includes one clarification round and excludes complete resume rewriting.",
      "Additional work requires a separately approved quotation. These revision limits do not remove rights concerning deficient or incomplete services.",
    ],
  },
  {
    id: "cancellation-and-refunds",
    title: "Cancellation, correction and refunds",
    paragraphs: [
      "Customer cancellation before work begins qualifies for a full refund. After work begins, cancellation requires a fair assessment of completed work and applicable refund rights.",
      "Undelivered services cancelled by Career Alerts qualify for a full refund. Deficient or incomplete services qualify for correction or an appropriate refund.",
      "Approved refunds are initiated within 5–7 working days, or sooner where legally required. Applicable statutory consumer rights are preserved; no penalty or blanket non-refundable charge is introduced here.",
    ],
  },
  {
    id: "rescheduling",
    title: "Career guidance rescheduling",
    paragraphs: [
      "One free session rescheduling is available with at least 24 hours' notice. The career guidance service is a 30-minute scheduled online session.",
      "No calendar availability or appointment is confirmed by an enquiry. The website has no scheduling platform or booking checkout.",
    ],
  },
  {
    id: "customer-information",
    title: "Necessary information and confidentiality",
    paragraphs: [
      "Only information necessary to deliver the agreed service should be collected. Never provide passwords, OTPs, banking credentials or LinkedIn account credentials.",
      "Customer documents and portfolio information must not be published without authorization. Customer information is not sold or used for unrelated marketing without appropriate consent.",
      "Website-based document uploads remain disabled. Email is handled by external email providers when you choose to send a message; the information you include is outside this page's browser state.",
    ],
  },
  {
    id: "retention",
    title: "Proposed working-document retention",
    paragraphs: [
      "The approved proposed retention target for working documents is 30 days after completion, subject to legal retention requirements and disclosed backup practices.",
      "This is a proposed operational policy, not an automated deletion feature. Automated deletion or retention enforcement has not been implemented. Backup practices and secure information-handling arrangements must be disclosed and ready before commercial launch.",
    ],
  },
  {
    id: "support-and-launch",
    title: "Support and launch readiness",
    paragraphs: [
      "Customer support: kerthana.careers@gmail.com. Send only a general service enquiry in this preview; do not attach documents or include sensitive information.",
      "Legal, tax, business identity, operational capacity and secure document-handling readiness remain pre-launch requirements. Tax treatment has not been finalized; no tax rate, registration detail or legal certification is claimed.",
      "Commercial activation requires separate approval. Production prices, service navigation, enquiries, bookings, payment processing and uploads remain disabled. Combo packages, subscriptions and discounts are disabled.",
    ],
  },
] as const;
