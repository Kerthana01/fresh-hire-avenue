import { createFileRoute } from "@tanstack/react-router";
import { PageHeading } from "@/components/interview/LearningLayout";
import { MockInterview } from "@/components/interview/MockInterview";
import { interviewHead } from "@/lib/interview/seo";
export const Route = createFileRoute("/interview-preparation/mock-interview")({
  head: () =>
    interviewHead(
      "Self-Guided Mock Interview",
      "Rehearse role-based interview prompts privately and reflect using practical checklists. No recordings or automated evaluation.",
      "/interview-preparation/mock-interview",
    ),
  component: MockPage,
});
function MockPage() {
  return (
    <div className="space-y-8">
      <PageHeading
        title="Your next interview, rehearsed"
        description="Choose a role, think through each prompt and reflect on what you would explain differently next time."
      />
      <MockInterview />
    </div>
  );
}
