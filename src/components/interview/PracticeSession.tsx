import {
  createContext,
  useContext,
  useReducer,
  useState,
  type Dispatch,
  type ReactNode,
} from "react";
import { RotateCcw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { allQuestions } from "@/lib/interview/questions";
import { mockPrompts, quizQuestions } from "@/lib/interview/learning";
import {
  createPracticeReducer,
  emptyPractice,
  quizSummary,
  type PracticeAction,
  type PracticeState,
} from "@/lib/interview/model";

const reducer = createPracticeReducer(allQuestions, quizQuestions, mockPrompts);
const PracticeContext = createContext<{
  state: PracticeState;
  dispatch: Dispatch<PracticeAction>;
  clear: () => void;
} | null>(null);

export function PracticeProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, emptyPractice);
  const [revision, setRevision] = useState(0);
  function clear() {
    dispatch({ type: "reset" });
    setRevision((value) => value + 1);
  }
  // Deliberately component-owned state: never a loader, query cache or module singleton.
  return (
    <PracticeContext.Provider value={{ state, dispatch, clear }}>
      <div key={revision}>{children}</div>
    </PracticeContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function usePractice() {
  const context = useContext(PracticeContext);
  if (!context) throw new Error("Practice session is unavailable.");
  return context;
}

export function SessionProgress() {
  const { state, clear } = usePractice();
  const quiz = quizSummary(quizQuestions, state.answers);
  return (
    <aside
      aria-label="Temporary practice progress"
      className="rounded-xl border border-primary/15 bg-secondary/50 p-4 sm:p-5"
    >
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold">
            <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
            This visit, at your pace
          </p>
          <p className="mt-2 text-sm text-muted-foreground" role="status">
            {state.reviewed.length}/{allQuestions.length} questions marked reviewed ·{" "}
            {quiz.attempted}/{quiz.total} quiz answers checked · {Object.keys(state.ratings).length}{" "}
            mock prompts self-rated
          </p>
        </div>
        <Button variant="outline" onClick={clear} className="shrink-0">
          <RotateCcw className="mr-2 h-4 w-4" aria-hidden="true" />
          Reset all practice
        </Button>
      </div>
      <p className="mt-3 text-xs leading-5 text-muted-foreground">
        Progress lives only in this page session. Refreshing, closing the page or leaving this
        section clears it. No account, saved answers or recordings.
      </p>
    </aside>
  );
}
