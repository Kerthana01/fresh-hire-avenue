import { createFileRoute, Outlet } from "@tanstack/react-router";
import { PracticeProvider } from "@/components/interview/PracticeSession";
import {
  LearningError,
  LearningLayout,
  LearningNotFound,
} from "@/components/interview/LearningLayout";
import { interviewHeaders } from "@/lib/interview/seo";

export const Route = createFileRoute("/interview-preparation")({
  headers: interviewHeaders,
  head: () => ({ meta: [{ name: "robots", content: "noindex, nofollow" }] }),
  component: InterviewLayout,
  errorComponent: LearningError,
  notFoundComponent: LearningNotFound,
  pendingComponent: () => (
    <p role="status" className="p-8">
      Opening interview preparation…
    </p>
  ),
});
function InterviewLayout() {
  return (
    <PracticeProvider>
      <LearningLayout>
        <Outlet />
      </LearningLayout>
    </PracticeProvider>
  );
}
