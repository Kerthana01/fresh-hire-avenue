export type Difficulty = "Foundation" | "Intermediate";
export type Subject = "javascript" | "sql" | "python";
export type Role = "software-developer" | "data-analyst" | "data-engineer" | "business-analyst";
export interface Question {
  id: string;
  topic: "hr" | Subject | "roles";
  difficulty: Difficulty;
  prompt: string;
  answer: string[];
  takeaway: string;
  reviewed: string;
  sourceIds: string[];
  code?: string;
}
export interface QuizQuestion {
  id: string;
  topic: "Numerical" | "Logical";
  prompt: string;
  options: string[];
  correct: number;
  explanation: string;
  reviewed: string;
}
export interface Guide {
  slug: string;
  title: string;
  description: string;
  reviewed: string;
  sections: { title: string; paragraphs: string[] }[];
}
export interface RolePath {
  slug: Role;
  name: string;
  description: string;
  focus: string[];
  questionIds: string[];
  mockIds: string[];
}
export interface MockPrompt {
  id: string;
  prompt: string;
  checklist: string[];
}
export type SelfRating = "revisit" | "developing" | "comfortable";
export interface PracticeState {
  reviewed: string[];
  answers: Record<string, number>;
  ratings: Record<string, SelfRating>;
}
export type PracticeAction =
  | { type: "review"; id: string; checked: boolean }
  | { type: "answer"; id: string; option: number }
  | { type: "rate"; id: string; rating: SelfRating }
  | { type: "reset-quiz" }
  | { type: "reset" };

export const emptyPractice = (): PracticeState => ({ reviewed: [], answers: {}, ratings: {} });

export function filterQuestions(questions: readonly Question[], query: string, difficulty: string) {
  const terms = query.slice(0, 120).trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return questions.filter(
    (question) =>
      (difficulty === "all" || question.difficulty === difficulty) &&
      terms.every((term) =>
        [question.prompt, question.topic, ...question.answer, question.takeaway]
          .join(" ")
          .toLocaleLowerCase()
          .includes(term),
      ),
  );
}

// Score only submitted, valid choices. Repeated/unknown IDs cannot inflate the total.
export function quizSummary(questions: readonly QuizQuestion[], answers: Record<string, number>) {
  const unique = [...new Map(questions.map((question) => [question.id, question])).values()];
  const attempted = unique.filter(
    (q) =>
      Object.hasOwn(answers, q.id) &&
      Number.isInteger(answers[q.id]) &&
      answers[q.id] >= 0 &&
      answers[q.id] < q.options.length,
  );
  const correct = attempted.filter((q) => answers[q.id] === q.correct).length;
  return {
    total: unique.length,
    attempted: attempted.length,
    correct,
    percentage: attempted.length ? Math.round((correct / attempted.length) * 100) : null,
    complete: unique.length > 0 && attempted.length === unique.length,
  };
}

export function createPracticeReducer(
  questions: readonly Question[],
  quiz: readonly QuizQuestion[],
  prompts: readonly MockPrompt[],
) {
  const questionIds = new Set(questions.map((q) => q.id));
  const quizzes = new Map(quiz.map((q) => [q.id, q]));
  const promptIds = new Set(prompts.map((p) => p.id));
  return (state: PracticeState, action: PracticeAction): PracticeState => {
    switch (action.type) {
      case "review":
        if (!questionIds.has(action.id)) return state;
        return {
          ...state,
          reviewed: action.checked
            ? [...new Set([...state.reviewed, action.id])]
            : state.reviewed.filter((id) => id !== action.id),
        };
      case "answer": {
        const q = quizzes.get(action.id);
        if (
          !q ||
          Object.hasOwn(state.answers, q.id) ||
          !Number.isInteger(action.option) ||
          action.option < 0 ||
          action.option >= q.options.length
        )
          return state;
        return { ...state, answers: { ...state.answers, [q.id]: action.option } };
      }
      case "rate":
        if (
          !promptIds.has(action.id) ||
          !["revisit", "developing", "comfortable"].includes(action.rating)
        )
          return state;
        return { ...state, ratings: { ...state.ratings, [action.id]: action.rating } };
      case "reset-quiz":
        return { ...state, answers: {} };
      case "reset":
        return emptyPractice();
    }
  };
}
