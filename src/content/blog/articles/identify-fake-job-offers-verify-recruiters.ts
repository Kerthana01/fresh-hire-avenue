import { draft, p, list, example, warning, link, ref } from "../draft";

export default draft({
  id: "blog-fake-offers",
  slug: "identify-fake-job-offers-verify-recruiters",
  title: "How to Identify Fake Job Offers and Verify Recruiters",
  summary:
    "Use independent checks, reduce unnecessary document sharing and know where to report a suspicious recruitment approach.",
  category: "job-scam-awareness",
  tags: ["job scams", "recruiters", "fake offers", "verification", "safety"],
  featured: false,
  relatedIds: ["blog-weekly-search", "blog-first-role", "blog-take-home"],
  sections: [
    {
      id: "pause-before-replying",
      heading: "Pause when a message asks for money or urgency",
      blocks: [
        p(
          "A polished offer letter, familiar logo or impressive salary does not establish that a vacancy is genuine. Scammers can imitate companies and recruiter identities. Instead of trying to decide from appearance alone, separate the claims in the message from facts you can verify through a channel you find independently.",
        ),
        warning(
          "Stop and verify",
          "Do not pay a registration charge, refundable deposit or payment to release an offer. Do not share passwords, OTPs, banking login details or remote access to your device. A threat that the opportunity will disappear in minutes is a reason to slow down, not skip checks.",
        ),
        p(
          "National Career Service warns about entities claiming association with it and states that its own employment-related services are free. This is a useful warning about impersonation, not a certificate that any particular offer is safe. A portal listing and an email signature both require further checks.",
        ),
      ],
    },
    {
      id: "independent-verification",
      heading: "Verify the employer and the specific vacancy",
      blocks: [
        list(
          "Find the employer’s official website independently; avoid relying on a message’s shortened link.",
          "Locate the vacancy or ask through a verified company contact about the role reference and recruiter.",
          "Check the actual destination of links and the spelling of domains. A lookalike name is not the same organisation.",
          "If an agency is involved, ask which legal entity employs or represents it and how the company confirms that relationship.",
          "Compare duties, location and interview process across the original vacancy and the offer.",
        ),
        p(
          "A non-company email address or an unlisted vacancy is not, by itself, conclusive proof of fraud. Small employers and agencies may use different processes. The safe response is to verify independently and leave the claim unresolved until you have reliable information. Likewise, a company email domain alone does not make every request appropriate.",
        ),
        example(
          "a verification request",
          "‘I received an approach for role reference EX-204 from someone claiming to recruit for your organisation. Could you confirm the approved application channel?’ The reference and situation are fictional. Send such a question only to contact details you found independently, without attaching identity documents.",
        ),
      ],
    },
    {
      id: "limit-document-sharing",
      heading: "Share less until the process is established",
      blocks: [
        p(
          "An initial resume normally does not need your bank credentials, OTPs or an unredacted collection of identity documents. If documents are requested later, ask why each item is needed, who will receive it and how it should be transferred. Do not publish someone else’s personal details when warning friends about a suspicious message.",
        ),
        p(
          "Avoid sending sensitive files to a public group or installing an unfamiliar assessment app that requests unnecessary device access. Do not use a personal account to receive and forward money as part of recruitment. If a request cannot be explained through verified channels, do not fill the gap with trust based on a logo or a persuasive phone call.",
        ),
      ],
    },
    {
      id: "if-something-happened",
      heading: "Preserve evidence and use official reporting channels",
      blocks: [
        list(
          "Keep the message, sender details, vacancy URL, payment reference if relevant, and a factual timeline in a secure place.",
          "If money was transferred, contact the relevant bank or payment provider promptly through its official channel.",
          "Report online financial fraud promptly through 1930. The Ministry of Home Affairs identifies this helpline for assistance with online complaints and the National Cyber Crime Reporting Portal as an official reporting channel.",
          "Report impersonation to the platform or the genuine organisation without circulating sensitive evidence publicly.",
        ),
        p(
          "Reporting does not guarantee recovery or an immediate response. Do not pay a second person claiming they can recover the money for a fee. If a credential was exposed, use the genuine service’s recovery and security process rather than a link supplied by the suspected sender.",
        ),
        link(
          "National Cyber Crime Reporting Portal",
          "https://cybercrime.gov.in/",
          "Use the official government reporting portal rather than a reporting or recovery link supplied by the suspected sender.",
        ),
        link(
          "Career Alerts editorial and corrections policy",
          "/editorial-policy",
          "Report a suspicious Career Alerts listing using the published contact process. Do not send passwords or bank credentials.",
        ),
      ],
    },
  ],
  references: [
    ref(
      "ncs-fraud",
      "National Career Service fraud warning",
      "Ministry of Labour & Employment, Government of India",
      "https://ncs.gov.in/",
      "Checked the official impersonation and no-fee notice. Independent verification remains necessary for every offer.",
    ),
    ref(
      "mha-reporting",
      "National Cybercrime Response Mechanism",
      "Ministry of Home Affairs / Press Information Bureau",
      "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2287674&lang=1&reg=1",
      "Ministry release published on 22 July 2026. Checked its confirmation of the National Cyber Crime Reporting Portal, immediate reporting of financial fraud and 1930 assistance with online complaints. No recovery guarantee is implied.",
    ),
    ref(
      "ncrp",
      "National Cyber Crime Reporting Portal",
      "Ministry of Home Affairs / I4C",
      "https://cybercrime.gov.in/",
      "Official reporting address corroborated by the Ministry’s release. This reference does not claim that a complaint was submitted or that recovery is guaranteed.",
    ),
  ],
});
