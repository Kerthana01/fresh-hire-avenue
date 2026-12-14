import { createFileRoute } from "@tanstack/react-router";
import { InterviewHub } from "@/components/interview/InterviewHub";
import { interviewHead } from "@/lib/interview/seo";
export const Route = createFileRoute("/interview-preparation/")({
  head: () =>
    interviewHead(
      "Free Interview Preparation",
      "Practise HR questions, JavaScript, SQL, Python, role-based interviews and aptitude with free self-guided learning.",
      "/interview-preparation",
    ),
  component: InterviewHub,
});
