import { draft, p, list, table, example, warning, ref } from "../draft";

export default draft({
  id: "blog-first-role",
  slug: "internship-trainee-or-full-time-job",
  title: "Internship vs Trainee vs Full-Time Job: What Should Freshers Choose?",
  summary:
    "Compare the actual work, learning, written terms and costs of an opportunity instead of deciding from its title alone.",
  category: "fresher-career-guidance",
  tags: ["freshers", "internship", "trainee", "first job", "offers"],
  featured: false,
  relatedIds: ["blog-salary", "blog-take-home", "blog-fake-offers"],
  sections: [
    {
      id: "look-beyond-label",
      heading: "Read the offer, not only the label",
      blocks: [
        p(
          "Intern, trainee and full-time employee can describe very different arrangements across organisations. A title alone does not tell you the quality of supervision, the work you will do, the payment schedule or your contractual status. Start with the actual written offer and the role description. Ask questions before comparing opportunities that use different terms.",
        ),
        p(
          "This is a decision guide, not legal advice or a statement of automatic entitlements. Duration, pay, benefits, probation, notice and any conversion process must be checked for the specific arrangement and applicable rules. A verbal assurance that everyone becomes permanent is not the same as a written commitment.",
        ),
        table(
          "Questions to ask for each opportunity",
          ["Label used", "What to clarify", "What not to assume"],
          [
            [
              "Internship",
              "Learning goals, supervisor, tasks, duration and payment",
              "A certificate or eventual full-time offer is guaranteed",
            ],
            [
              "Trainee",
              "Whether this is employment, a training programme or a formal apprenticeship",
              "Every trainee title has the same legal or financial terms",
            ],
            [
              "Full-time role",
              "Work schedule, responsibilities, probation and complete pay breakup",
              "The role is permanent or free of conditions because it says full-time",
            ],
          ],
        ),
      ],
    },
    {
      id: "learning-and-work",
      heading: "Compare the work you will actually do",
      blocks: [
        p(
          "Ask what a typical week looks like and who reviews your work. A role with a modest title but clear mentoring may fit your immediate goals better than an impressive title with no defined responsibilities. Equally, an internship is not automatically better for learning than a well-supported entry-level job.",
        ),
        list(
          "What will I produce or support in the first month?",
          "Who can answer questions and give feedback?",
          "Which tools will I use, and what preparation is expected?",
          "How will progress be assessed, and can I discuss non-confidential work later?",
        ),
        p(
          "An ordinary trainee position may simply use the employer’s job title; that label does not establish a formal apprenticeship. If the employer describes a formal apprenticeship, ask which scheme or framework applies and request the relevant written agreement or registration details. Verify the claimed arrangement through the applicable official source. NATS provides separate student and establishment information, but do not assume every trainee role falls under NATS or has the same terms.",
        ),
      ],
    },
    {
      id: "practical-comparison",
      heading: "Make a practical comparison you can afford",
      blocks: [
        p(
          "Compare reliable monthly cash income with travel, accommodation, food and equipment costs. Keep a target bonus or possible conversion out of your guaranteed-income column. Consider the time left for study or other commitments. Ask whether required equipment is supplied and whether any relocation or reimbursement terms are written down.",
        ),
        example(
          "two fictional choices",
          "Role A offers a defined short learning project with a named supervisor near home. Role B offers a higher stated CTC in another city, but its fixed-pay breakup and duties are unclear. Before ranking B higher, ask for those missing details and compare actual costs. The example deliberately has no universal winning option.",
        ),
        p(
          "Decide which criteria are essential and which are preferences. A personal decision sheet might contain work relevance, supervision, predictable cash income, location, schedule and contract clarity. A high score on one criterion should not cancel a serious safety concern on another.",
        ),
      ],
    },
    {
      id: "before-accepting",
      heading: "Resolve unanswered questions before accepting",
      blocks: [
        list(
          "Confirm the legal employer or contracting entity and verify the person sending the offer.",
          "Request complete written pay, schedule, location and start-date information.",
          "Read notice, repayment, confidentiality and ownership terms; seek qualified advice when necessary.",
          "Ask how an extension or conversion decision is made without treating it as guaranteed.",
          "Keep copies securely and avoid sharing unnecessary identity information before verification.",
        ),
        warning(
          "Do not purchase an appointment",
          "An offer requiring payment to secure selection, release an appointment letter or receive a refund later needs independent verification. Career Alerts does not guarantee employment through training, a paid service or any article.",
        ),
        p(
          "It is reasonable to request time to read an offer. If important terms remain unavailable or explanations keep changing, acknowledge that uncertainty rather than inventing favourable assumptions. The best choice depends on your circumstances and verified information, not a generic rule that every fresher must take the same path.",
        ),
      ],
    },
  ],
  references: [
    ref(
      "nats",
      "National Apprenticeship Training Scheme portal",
      "Ministry of Education / NATS",
      "https://nats.education.gov.in/",
      "Checked the official scheme portal and separate student/establishment guidance. No universal eligibility, stipend, benefit or duration rule is asserted for internships or trainee roles.",
    ),
  ],
});
