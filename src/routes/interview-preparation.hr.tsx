import { createFileRoute } from "@tanstack/react-router";
import { PageHeading } from "@/components/interview/LearningLayout";
import { QuestionCollection } from "@/components/interview/QuestionCollection";
import { hrQuestions } from "@/lib/interview/questions";
import { interviewHead } from "@/lib/interview/seo";
export const Route = createFileRoute("/interview-preparation/hr")({
  head: () =>
    interviewHead(
      "HR Interview Questions & Example Answers",
      "Build truthful, clear interview answers with original HR practice questions and explicitly fictional examples.",
      "/interview-preparation/hr",
    ),
  component: HRPage,
});
function HRPage() {
  return (
    <div className="space-y-8">
      <PageHeading
        title="HR questions & example answers"
        description="Understand what makes an answer useful, then adapt the structure to your own experience."
      />
      <p className="rounded-xl border border-primary/15 bg-secondary/40 p-5 text-sm leading-7">
        Sample answers are fictional learning examples. Do not copy their qualifications or
        experiences as your own. There is no single correct script.
      </p>
      <QuestionCollection questions={hrQuestions} label="HR question collection" />
    </div>
  );
}
