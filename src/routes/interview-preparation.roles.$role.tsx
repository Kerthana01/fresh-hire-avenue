import { createFileRoute, notFound, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { PageHeading } from "@/components/interview/LearningLayout";
import { QuestionCollection } from "@/components/interview/QuestionCollection";
import { roles } from "@/lib/interview/learning";
import { allQuestions } from "@/lib/interview/questions";
import { interviewHead } from "@/lib/interview/seo";
export const Route = createFileRoute("/interview-preparation/roles/$role")({
  loader: ({ params }) => {
    const role = roles.find((item) => item.slug === params.role);
    if (!role) throw notFound();
    return role;
  },
  head: ({ loaderData }) =>
    loaderData
      ? interviewHead(
          `${loaderData.name} Interview Preparation`,
          loaderData.description,
          `/interview-preparation/roles/${loaderData.slug}`,
        )
      : {},
  component: RolePage,
});
function RolePage() {
  const role = Route.useLoaderData();
  const questions = role.questionIds.flatMap((id) => allQuestions.filter((q) => q.id === id));
  return (
    <div className="space-y-8">
      <PageHeading title={`${role.name} preparation`} description={role.description} />
      <section className="rounded-xl border border-primary/15 bg-secondary/40 p-5 sm:p-6">
        <h2 className="font-semibold">Your starting path</h2>
        <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-7">
          {role.focus.map((focus) => (
            <li key={focus}>{focus}</li>
          ))}
        </ol>
        <p className="mt-4 text-sm leading-7 text-muted-foreground">
          Use these {questions.length} questions as a starting point, not a complete syllabus.
          Adjust your preparation to the actual position. Open the mock session and select{" "}
          {role.name} when you are ready to rehearse.
        </p>
        <Button asChild variant="outline" className="mt-5">
          <Link to="/interview-preparation/mock-interview">Open self-guided mock sessions</Link>
        </Button>
      </section>
      <QuestionCollection
        key={role.slug}
        questions={questions}
        label={`${role.name} question collection`}
      />
    </div>
  );
}
