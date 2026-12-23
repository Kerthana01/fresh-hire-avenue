import { draft, p, list, example, note, link, ref } from "../draft";

export default draft({
  id: "blog-resume-freshers",
  slug: "ats-friendly-resume-for-freshers",
  title: "How to Create an ATS-Friendly Resume for Freshers: Practical Examples",
  summary:
    "Turn coursework, projects and genuine experience into a clear resume that people can read and software can extract.",
  category: "resume-writing",
  tags: ["resume", "ATS", "freshers", "projects", "applications"],
  featured: true,
  relatedIds: ["blog-weekly-search", "blog-linkedin", "blog-fake-offers"],
  sections: [
    {
      id: "start-with-evidence",
      heading: "Start with evidence, not an ATS score",
      blocks: [
        p(
          "An ATS-friendly resume makes relevant information easy to locate and extract. It does not guarantee an interview, and there is no single formatting rule that reproduces every employer’s software. For a fresher, the main task is showing what you actually studied, built or contributed, without making a classroom exercise sound like paid employment.",
        ),
        p(
          "Read the job description once for eligibility and again for responsibilities. Separate a requirement you meet from a subject you have only heard of. MIT’s career guidance recognises projects and other activities as possible evidence; the important part is explaining their relevance. Do not add a technology just because it appears repeatedly in the vacancy.",
        ),
        list(
          "Write down your qualification, expected or actual graduation date, and relevant coursework.",
          "Choose two or three real projects you can explain, including your own contribution and limitations.",
          "Check the employer’s stated document format and application instructions before exporting.",
        ),
      ],
    },
    {
      id: "readable-structure",
      heading: "Use a structure that survives plain-text extraction",
      blocks: [
        p(
          "Begin with your name and professional contact details, then use familiar headings such as Education, Projects, Experience and Skills. Include employment or internships only when they happened. If projects are your strongest evidence, give them space rather than padding an empty Experience section. Keep dates and qualification names consistent with your actual records.",
        ),
        p(
          "A simple single-column layout is a useful starting point. Keep important information in the document body, rather than only inside decorative images or icons. This is a readability recommendation, not a claim that every multi-column resume is rejected. Avoid skill-rating stars that say little about what you can do.",
        ),
        note(
          "File checks",
          "Follow the requested PDF or DOCX format. Open the exported file, select its text and check the reading order. A scanned image may look correct while providing no usable text. Adobe explains how optical character recognition (OCR) can make scanned text searchable and selectable. Career Alerts extracts existing document text; its checker does not perform OCR. Do not hide extra keywords in tiny or invisible text.",
        ),
      ],
    },
    {
      id: "project-bullets",
      heading: "Replace vague project claims with explainable details",
      blocks: [
        example(
          "a college SQL project",
          "Vague: ‘Expert in SQL and database optimisation.’ More specific: ‘Built a course-project library database with member, book and loan tables; wrote joins to identify overdue loans and checked the queries with six sample records.’ These details are invented for illustration. Use your own project, tests and level of responsibility.",
        ),
        p(
          "A useful bullet answers three questions: what was the problem, what did you personally do, and what did you observe? You do not need a dramatic percentage. If you did not measure a performance improvement, describe a verified feature or test instead. For group work, distinguish your contribution from the team’s result.",
        ),
        example(
          "honest skill wording",
          "‘Used Python and pandas to clean missing values in a coursework dataset’ describes a specific activity. It does not turn the student into an experienced data scientist. ‘Learning Docker through a personal exercise’ should stay separate from tools used confidently in completed work.",
        ),
      ],
    },
    {
      id: "final-review",
      heading: "Review the exact file you will send",
      blocks: [
        list(
          "Compare the resume with the actual vacancy; remove unrelated filler before shrinking the font.",
          "Check spelling, dates, working portfolio links and whether any link exposes private material.",
          "Use a recognisable filename and preview the document on another screen if possible.",
          "Keep a copy of the version used for each application so you can discuss it accurately.",
        ),
        p(
          "Treat automated feedback as a prompt to inspect your writing. Keyword presence is not proof of proficiency, and a lower compatibility estimate is not a reason to invent qualifications. A clear resume with limited but genuine evidence is more useful than a heavily decorated document full of claims you cannot support.",
        ),
        link(
          "Try the free ATS Resume Checker",
          "/tools/ats-resume-checker",
          "Compare your resume with a job description and review estimated keyword alignment, skills matching and resume structure directly in your browser. The score is an estimate, not an employer’s decision.",
        ),
      ],
    },
  ],
  references: [
    ref(
      "mit-resumes",
      "Resumes",
      "MIT Career Advising & Professional Development",
      "https://capd.mit.edu/resources/resumes/",
      "Primary university guidance consulted for role-relevant evidence and readable resume organisation. Examples and checklists here are original draft material, not MIT endorsements.",
    ),
    ref(
      "adobe-scan-ocr",
      "Scan documents",
      "Adobe Acrobat Help",
      "https://helpx.adobe.com/in/acrobat/desktop/create-documents/scan-documents-to-pdfs/scan.html",
      "Checked Adobe’s explanation that OCR converts scanned text images into searchable, selectable text. This describes Acrobat functionality, not an OCR capability of the Career Alerts checker.",
    ),
  ],
});
