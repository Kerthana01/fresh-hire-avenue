import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  analyzeResume,
  DESCRIPTION_LIMIT,
  SKILL_ALIASES,
  type Analysis,
} from "@/lib/resume/analysis";
import { ResumeResults } from "./ResumeResults";
import { ResumeUpload } from "./ResumeUpload";
import { ResumeScan } from "./ResumeScan";

// MANDATORY PRE-PRODUCTION GATES: remediate TanStack Start
// GHSA-qx66-fv34-fjm8 and Seroval GHSA-p6vx-979v-rg4c (plus the
// outstanding dependency audit), then verify browser privacy/CSP behavior.
// Keep this tool out of public navigation and noindex until those gates pass.

// No raw error messages, causes, props or component stacks leave this boundary.
class AnalysisBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    /* Intentionally no reporting or logging. */
  }
  render() {
    return this.state.failed ? (
      <p role="alert" className="rounded-xl border border-border p-5">
        Analysis could not be displayed. Clear the analysis and try again.
      </p>
    ) : (
      this.props.children
    );
  }
}

export function ResumeChecker() {
  const [resume, setResume] = useState("");
  const [description, setDescription] = useState("");
  const [result, setResult] = useState<Analysis | null>(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [uploadRevision, setUploadRevision] = useState(0);
  const [extracting, setExtracting] = useState(false);
  const uploadHeading = useRef<HTMLHeadingElement>(null);
  const uploadControl = useRef<{ clear: () => void } | null>(null);
  const operation = useRef(0);
  const calculation = useRef<ReturnType<typeof setTimeout> | null>(null);
  const presentation = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [running, setRunning] = useState(false);
  const resultsPanel = useRef<HTMLDivElement>(null);
  const analyzing = useRef(false);
  // Reuse the existing engine for readiness; no separate or divergent validation rules.
  const prepared = useMemo(() => {
    if (!resume.trim() || !description.trim() || extracting) return null;
    try {
      return analyzeResume(resume, description);
    } catch {
      return null;
    }
  }, [resume, description, extracting]);
  useEffect(() => {
    if (result) {
      const heading = resultsPanel.current?.querySelector<HTMLElement>("h2");
      if (heading) {
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
      resultsPanel.current?.scrollIntoView?.({ behavior: "auto", block: "start" });
    }
  }, [result, revision]);
  useEffect(
    () => () => {
      operation.current++;
      if (calculation.current !== null) clearTimeout(calculation.current);
      if (presentation.current !== null) clearTimeout(presentation.current);
    },
    [],
  );
  function invalidate() {
    operation.current++;
    if (calculation.current !== null) clearTimeout(calculation.current);
    if (presentation.current !== null) clearTimeout(presentation.current);
    calculation.current = null;
    presentation.current = null;
    analyzing.current = false;
    setRunning(false);
    setResult(null);
  }
  function clear() {
    invalidate();
    uploadControl.current?.clear?.();
    setResume("");
    setDescription("");
    setResult(null);
    setError("");
    setRevision((value) => value + 1);
    setUploadRevision((value) => value + 1);
    setExtracting(false);
    uploadHeading.current?.focus();
  }
  function analyze() {
    if (analyzing.current || extracting) return;
    if (!prepared || prepared.status !== "ready") {
      setError(
        prepared?.message ??
          "Upload a readable resume and add a sufficiently detailed job description.",
      );
      return;
    }
    analyzing.current = true;
    setError("");
    setResult(null);
    setRunning(true);
    const id = ++operation.current;
    const started = Date.now();
    // Yield so the local presentation can paint. No fictitious processing percentages.
    calculation.current = setTimeout(() => {
      if (operation.current !== id) return;
      calculation.current = null;
      try {
        const actual = analyzeResume(resume, description);
        presentation.current = setTimeout(
          () => {
            if (operation.current !== id) return;
            presentation.current = null;
            analyzing.current = false;
            setRunning(false);
            setResult(actual);
            setRevision((value) => value + 1);
          },
          Math.max(0, 1200 - (Date.now() - started)),
        );
      } catch {
        if (operation.current !== id) return;
        analyzing.current = false;
        setRunning(false);
        setError("Analysis could not be completed. Try a readable resume and job description.");
      }
    }, 0);
  }
  return (
    <div className="space-y-7">
      <div className="rounded-2xl border border-border bg-secondary p-5 text-sm leading-relaxed">
        <strong>Private, local text analysis.</strong> Your text is processed in this browser tab,
        without sign-in, uploads, storage, advertising or analytics. Clear removes inputs and
        results from application state. Your browser or extensions may retain information outside
        this tool's control. PDF and DOCX text extraction also happens locally. No cloud OCR is
        used.
      </div>
      <section
        aria-labelledby="resume-input-heading"
        className="rounded-2xl border border-border bg-card p-5 sm:p-7"
      >
        <h2 id="resume-input-heading" className="text-lg font-semibold">
          Compare your resume with a job description
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Choose a readable PDF or DOCX, then add the job description you want to compare.
        </p>
        <div className="mt-6 space-y-8">
          <div className="min-w-0 space-y-4">
            <h3
              ref={uploadHeading}
              tabIndex={-1}
              className="text-lg font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span
                className="mr-3 inline-grid h-8 w-8 place-content-center rounded-full bg-secondary text-sm text-primary dark:text-foreground"
                aria-hidden="true"
              >
                1
              </span>
              Step 1 — Upload your resume
            </h3>
            <ResumeUpload
              controlRef={uploadControl}
              key={uploadRevision}
              onBusy={setExtracting}
              onText={(text) => {
                invalidate();
                setResume(text);
                setResult(null);
                setError("");
              }}
            />
          </div>
          <div className="min-w-0 border-t border-border pt-8">
            <h3 className="mb-4 text-lg font-semibold">
              <span
                className="mr-3 inline-grid h-8 w-8 place-content-center rounded-full bg-secondary text-sm text-primary dark:text-foreground"
                aria-hidden="true"
              >
                2
              </span>
              Step 2 — Add your target job description
            </h3>
            <label htmlFor="job-description" className="text-sm font-semibold">
              Job description
            </label>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Paste the job responsibilities, required skills and qualifications from the position
              you are applying for.
            </p>
            <Textarea
              id="job-description"
              name="job-description"
              value={description}
              maxLength={DESCRIPTION_LIMIT}
              rows={14}
              autoComplete="off"
              spellCheck={false}
              autoCapitalize="off"
              aria-describedby="description-length"
              placeholder="Paste the job description here…"
              className="mt-3 min-h-72 resize-y leading-relaxed"
              onChange={(event) => {
                invalidate();
                setDescription(event.target.value);
                setResult(null);
                setError("");
              }}
            />
            <p id="description-length" className="mt-2 text-xs text-muted-foreground">
              {description.length.toLocaleString()} / 30,000 characters · At least 20 words and five
              relevant terms
            </p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="mt-2"
              disabled={!description}
              onClick={() => {
                invalidate();
                setDescription("");
                setResult(null);
                setError("");
              }}
            >
              Clear job description
            </Button>
          </div>
        </div>
        <div className="mt-8 border-t border-border pt-6">
          <h3 className="mb-4 text-lg font-semibold">
            <span
              className="mr-3 inline-grid h-8 w-8 place-content-center rounded-full bg-secondary text-sm text-primary dark:text-foreground"
              aria-hidden="true"
            >
              3
            </span>
            Step 3 — Analyze your resume
          </h3>
          <p id="analysis-readiness" className="mb-4 text-sm text-muted-foreground" role="status">
            {extracting
              ? "Wait for local extraction to finish."
              : prepared?.status === "insufficient"
                ? prepared.message
                : !prepared
                  ? "Upload a readable resume and add a detailed job description to enable analysis."
                  : "Ready to compare. The score estimates text alignment, not hiring success."}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button
              type="button"
              size="lg"
              onClick={analyze}
              aria-label="Analyze My Resume"
              aria-describedby="analysis-readiness"
              disabled={running || extracting || prepared?.status !== "ready"}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M4 12h16" />
              </svg>
              Analyze My Resume
            </Button>
            <Button type="button" variant="outline" size="lg" onClick={clear}>
              Clear analysis
            </Button>
          </div>
        </div>
        {error && (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {error}
          </p>
        )}
      </section>
      {running && <ResumeScan />}
      <div
        ref={resultsPanel}
        tabIndex={-1}
        aria-label="Resume analysis results"
        className="scroll-mt-6 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-live="polite"
        aria-atomic="false"
      >
        <AnalysisBoundary key={revision}>
          {result && <ResumeResults result={result} />}
        </AnalysisBoundary>
        {result && (
          <div className="mt-5 flex flex-wrap gap-3">
            <Button
              type="button"
              onClick={analyze}
              disabled={extracting || prepared?.status !== "ready"}
            >
              Analyze again
            </Button>
            <Button type="button" variant="ghost" onClick={clear}>
              Start new analysis
            </Button>
          </div>
        )}
      </div>
      <details className="rounded-2xl border border-border bg-card p-5 text-sm">
        <summary className="cursor-pointer font-semibold">
          Scoring rules, supported aliases and limitations
        </summary>
        <div className="mt-4 space-y-3 leading-relaxed text-muted-foreground">
          <p>
            Skills alignment contributes 50%, other relevant keywords 30%, and observable
            structure/content 20%. Categories without applicable evidence are excluded and weights
            redistributed. Insufficient job-description evidence produces no score. Other keywords
            use up to the first 80 distinct meaningful terms.
          </p>
          <p>
            This is an English-language heuristic with a limited skills dictionary. It cannot verify
            qualifications, understand every synonym, assess PDF layout, or replicate an employer's
            ATS. It does not predict interviews or employment. Missing text matches may reflect
            different wording. Sensitive demographic attributes are excluded from the matching
            rules.
          </p>
          <p>
            Recognizable contact markers, Skills, Education, and Experience or Projects headings
            contribute equally to the structure component. Contact details are optional; their
            presence does not establish identity. No qualification or proficiency is inferred.
          </p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {Object.entries(SKILL_ALIASES).map(([skill, aliases]) => (
              <li key={skill}>
                <strong>{skill}:</strong> {aliases.join(", ")}
              </li>
            ))}
          </ul>
        </div>
      </details>
    </div>
  );
}
