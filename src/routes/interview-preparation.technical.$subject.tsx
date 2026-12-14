import { createFileRoute, notFound } from "@tanstack/react-router";
import { PageHeading } from "@/components/interview/LearningLayout";
import { QuestionCollection } from "@/components/interview/QuestionCollection";
import { subjects, technicalQuestions } from "@/lib/interview/questions";
import { interviewHead } from "@/lib/interview/seo";
export const Route = createFileRoute("/interview-preparation/technical/$subject")({
  loader: ({ params }) => {
    const subject = subjects.find((item) => item.slug === params.subject);
    if (!subject) throw notFound();
    return subject;
  },
  head: ({ loaderData }) =>
    loaderData
      ? interviewHead(
          `${loaderData.name} Interview Preparation`,
          loaderData.description,
          `/interview-preparation/technical/${loaderData.slug}`,
        )
      : {},
  component: TechnicalPage,
});
function TechnicalPage() {
  const subject = Route.useLoaderData();
  return (
    <div className="space-y-8">
      <PageHeading
        title={`${subject.name} interview preparation`}
        description={subject.description}
      />
      <p className="text-sm leading-7 text-muted-foreground">
        {subject.context} Code samples are for reading; this site does not execute them.
      </p>
      <QuestionCollection
        key={subject.slug}
        questions={technicalQuestions.filter((q) => q.topic === subject.slug)}
        label={`${subject.name} question collection`}
      />
    </div>
  );
}
