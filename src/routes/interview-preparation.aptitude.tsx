import { createFileRoute } from "@tanstack/react-router";
import { PageHeading } from "@/components/interview/LearningLayout";
import { QuizPractice } from "@/components/interview/QuizPractice";
import { interviewHead } from "@/lib/interview/seo";
export const Route = createFileRoute("/interview-preparation/aptitude")({
  head: () =>
    interviewHead(
      "Aptitude & Logical Reasoning Practice",
      "Try free numerical and logical reasoning questions with transparent scoring and worked explanations.",
      "/interview-preparation/aptitude",
    ),
  component: AptitudePage,
});
function AptitudePage() {
  return (
    <div className="space-y-8">
      <PageHeading
        title="Aptitude & logical reasoning"
        description="Work through the problem, check your answer and understand the reasoning. No time pressure or negative marking."
      />
      <QuizPractice />
    </div>
  );
}
