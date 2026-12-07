import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import { createClientOnlyFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CoverLetterPreview } from "./CoverLetterPreview";
import {
  emptyInput,
  generateLetter,
  LetterError,
  LIMITS,
  validateLetter,
  type CoverLetterInput,
  type GeneratedLetter,
  type InputField,
} from "@/lib/cover-letter/generate";

const loadExport = createClientOnlyFn(() => import("@/lib/cover-letter/export.client"));
type Issue = { field: InputField | "letter"; message: string };
const selectClass =
  "mt-2 min-h-11 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-primary";
class CoverBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    /* Personal data and exceptions are deliberately not reported. */
  }
  render() {
    return this.state.failed ? (
      <p role="alert" className="rounded-xl border border-border p-6">
        The builder could not display this draft. Reload to start again. Nothing has been saved by
        this tool.
      </p>
    ) : (
      this.props.children
    );
  }
}
export function CoverLetterGenerator() {
  return (
    <CoverBoundary>
      <BuilderForm />
    </CoverBoundary>
  );
}
function BuilderForm() {
  const [input, setInput] = useState(emptyInput);
  const [generated, setGenerated] = useState<GeneratedLetter | null>(null);
  const [letter, setLetter] = useState("");
  const [edited, setEdited] = useState(false);
  const [editing, setEditing] = useState(false);
  const [stale, setStale] = useState(false);
  const [custom, setCustom] = useState(false);
  const [issue, setIssue] = useState<Issue | null>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const operation = useRef(0);
  useEffect(
    () => () => {
      operation.current++;
    },
    [],
  );
  useEffect(() => {
    if (!issue) return;
    document
      .getElementById(
        issue.field === "letter"
          ? generated
            ? "cover-letter-editor"
            : "cover-facts"
          : `cover-${issue.field}`,
      )
      ?.focus();
  }, [issue, generated]);
  function showIssue(next: Issue) {
    if (["recipient", "subject", "motivation", "contact"].includes(next.field)) setCustom(true);
    if (next.field === "letter") setEditing(true);
    setIssue(next);
    setStatus("");
  }
  function update<K extends InputField>(field: K, value: CoverLetterInput[K]) {
    operation.current++;
    setInput((current) => ({ ...current, [field]: value }));
    if (generated) setStale(true);
    setIssue(null);
    setStatus("");
    setBusy(false);
  }
  function textChange(
    field:
      | "fullName"
      | "jobTitle"
      | "company"
      | "facts"
      | "jobDescription"
      | "recipient"
      | "subject"
      | "motivation"
      | "contact",
    value: string,
  ) {
    const limit = field in LIMITS ? LIMITS[field as keyof typeof LIMITS] : LIMITS.customization;
    if (value.length > limit) {
      showIssue({
        field,
        message: `Change not applied: this field allows ${limit.toLocaleString("en-IN")} characters. Shorten the text and try again.`,
      });
      return;
    }
    update(field, value);
  }
  function generate(alternate = false) {
    if (busy || (alternate && stale)) return;
    try {
      const next = generateLetter(input, alternate && generated ? generated.variation + 1 : 0);
      if (
        edited &&
        !window.confirm("Replace your manually edited draft? Choose Cancel to keep your edits.")
      )
        return;
      operation.current++;
      setGenerated(next);
      setLetter(next.text);
      setEdited(false);
      setEditing(false);
      setStale(false);
      setIssue(null);
      setStatus(
        alternate
          ? "Alternate wording generated. Your supplied facts were preserved."
          : "Cover letter generated. Review it before applying.",
      );
    } catch (error) {
      showIssue(
        error instanceof LetterError
          ? { field: error.field, message: error.message }
          : {
              field: "facts",
              message: "The letter could not be generated. Review your details and try again.",
            },
      );
    }
  }
  function edit(text: string) {
    if (text.length > LIMITS.letter) {
      showIssue({
        field: "letter",
        message:
          "Edit not applied: the letter allows 8,000 characters. Shorten your edit and try again.",
      });
      return;
    }
    setLetter(text);
    setEdited(true);
    setIssue(null);
    setStatus("");
    operation.current++;
  }
  async function exportLetter(action: "copy" | "docx") {
    if (busy || stale || !generated) return;
    try {
      validateLetter(letter);
    } catch {
      showIssue({
        field: "letter",
        message: "Enter a nonempty letter within 8,000 characters before exporting.",
      });
      return;
    }
    const id = ++operation.current;
    setBusy(true);
    setIssue(null);
    setStatus("");
    try {
      const exporter = await loadExport();
      if (operation.current !== id) return;
      if (action === "copy") {
        await exporter.copyLetter(letter);
        if (operation.current === id) setStatus("Letter copied to clipboard.");
      } else {
        const blob = await exporter.createDocx(letter);
        if (operation.current !== id) return;
        exporter.saveDocx(blob);
        setStatus("DOCX download requested. Check your browser downloads.");
      }
    } catch {
      if (operation.current === id)
        showIssue({
          field: "letter",
          message:
            action === "copy"
              ? "Copy did not complete. Select the text in Edit letter and copy it manually."
              : "Download did not complete. Copy your letter or try Print / Save PDF.",
        });
    } finally {
      if (operation.current === id) setBusy(false);
    }
  }
  function print() {
    if (busy || stale || !generated) return;
    try {
      validateLetter(letter);
      window.print();
      setStatus("Print dialog requested. Choose Save as PDF if available.");
    } catch {
      showIssue({
        field: "letter",
        message: "The print dialog could not be opened. Copy your letter or download DOCX instead.",
      });
    }
  }
  function startNew() {
    if (
      busy ||
      (edited &&
        !window.confirm(
          "Discard your manual edits and start a new letter? Downloaded files and clipboard contents will not be erased.",
        ))
    )
      return;
    operation.current++;
    setInput(emptyInput());
    setGenerated(null);
    setLetter("");
    setEdited(false);
    setEditing(false);
    setStale(false);
    setCustom(false);
    setIssue(null);
    setStatus("");
    setBusy(false);
  }
  function textField(
    field: "fullName" | "jobTitle" | "company" | "recipient" | "subject" | "contact",
    label: string,
    placeholder: string,
  ) {
    return (
      <label className="block text-sm font-medium" htmlFor={`cover-${field}`}>
        {label}
        <Input
          id={`cover-${field}`}
          autoComplete="off"
          spellCheck={false}
          className="mt-2 min-h-11"
          placeholder={placeholder}
          value={input[field]}
          disabled={busy}
          onChange={(e) => textChange(field, e.target.value)}
          aria-invalid={issue?.field === field || undefined}
          aria-describedby={issue?.field === field ? "cover-error" : undefined}
        />
      </label>
    );
  }
  function textArea(
    field: "facts" | "jobDescription" | "motivation",
    label: string,
    placeholder: string,
    hint: string,
    rows = 5,
  ) {
    const limit =
      field === "facts"
        ? LIMITS.facts
        : field === "jobDescription"
          ? LIMITS.jobDescription
          : LIMITS.customization;
    return (
      <label className="block text-sm font-medium" htmlFor={`cover-${field}`}>
        {label}
        <textarea
          id={`cover-${field}`}
          className="mt-2 w-full resize-y rounded-lg border border-input bg-background p-3 text-sm leading-6 focus-visible:outline-2 focus-visible:outline-primary"
          rows={rows}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          value={input[field]}
          disabled={busy}
          onChange={(e) => textChange(field, e.target.value)}
          aria-invalid={issue?.field === field || undefined}
          aria-describedby={`cover-hint-${field}${issue?.field === field ? " cover-error" : ""}`}
        />
        <span
          id={`cover-hint-${field}`}
          className="mt-1 block text-xs font-normal leading-5 text-muted-foreground"
        >
          {hint} {input[field].length.toLocaleString("en-IN")} / {limit.toLocaleString("en-IN")}{" "}
          characters.
        </span>
      </label>
    );
  }
  return (
    <div
      data-cover-letter-layout
      className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
    >
      <form
        data-cover-letter-ui
        autoComplete="off"
        noValidate
        className="min-w-0 space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          generate();
        }}
      >
        <section
          className="space-y-5 rounded-2xl border border-border bg-card p-5 sm:p-6"
          aria-labelledby="cover-input-title"
        >
          <div>
            <h2 id="cover-input-title" className="text-xl font-semibold">
              Tell your story
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Use details you can stand behind. No qualifications or experience are filled in for
              you.
            </p>
          </div>
          {textField("fullName", "Full name", "e.g. Alex Example")}
          <div className="grid gap-5 sm:grid-cols-2">
            {textField("jobTitle", "Target job title", "e.g. Software Developer")}
            {textField("company", "Company name", "e.g. Example Company")}
          </div>
          <label className="block text-sm font-medium">
            Experience level
            <select
              id="cover-experience"
              className={selectClass}
              value={input.experience}
              disabled={busy}
              onChange={(e) => {
                const value = e.target.value;
                if (
                  value === "fresher" ||
                  value === "internship" ||
                  value === "experienced" ||
                  value === "switcher"
                )
                  update("experience", value);
              }}
            >
              <option value="fresher">Fresher</option>
              <option value="internship">Internship</option>
              <option value="experienced">Experienced professional</option>
              <option value="switcher">Career switcher</option>
            </select>
          </label>
          {textArea(
            "facts",
            "Relevant skills, experience and achievements",
            "e.g. Built a task tracker using React and TypeScript.\nUsed Git to collaborate on a student project.",
            "Use one verified detail per line. Only your supplied details can become candidate claims.",
          )}
          {textArea(
            "jobDescription",
            "Target job description",
            "Paste the role description here…",
            "Optional, but recommended. Used only for exact keyword matching to your supplied facts.",
            5,
          )}
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="text-sm font-medium">
              Writing tone
              <select
                id="cover-tone"
                className={selectClass}
                value={input.tone}
                disabled={busy}
                onChange={(e) => {
                  const value = e.target.value;
                  if (
                    value === "professional" ||
                    value === "confident" ||
                    value === "friendly" ||
                    value === "formal"
                  )
                    update("tone", value);
                }}
              >
                <option value="professional">Professional</option>
                <option value="confident">Confident</option>
                <option value="friendly">Friendly and professional</option>
                <option value="formal">Formal</option>
              </select>
            </label>
            <label className="text-sm font-medium">
              Letter length
              <select
                id="cover-length"
                className={selectClass}
                value={input.length}
                disabled={busy}
                onChange={(e) => {
                  const value = e.target.value;
                  if (value === "short" || value === "standard" || value === "detailed")
                    update("length", value);
                }}
              >
                <option value="short">Short</option>
                <option value="standard">Standard</option>
                <option value="detailed">Detailed</option>
              </select>
            </label>
          </div>
        </section>
        <details
          open={custom}
          onToggle={(e) => setCustom(e.currentTarget.open)}
          className="rounded-2xl border border-border bg-card p-5 sm:p-6"
        >
          <summary className="cursor-pointer font-semibold focus-visible:outline-2 focus-visible:outline-primary">
            Additional Customization
          </summary>
          <div className="mt-5 space-y-5">
            {textField(
              "recipient",
              "Hiring manager or recipient name",
              "Leave blank for Dear Hiring Team",
            )}
            {textField("subject", "Subject line", "e.g. Application for Software Developer")}
            {textArea(
              "motivation",
              "Company motivation",
              "In your own words, why are you applying?",
              "Included as written. Avoid unsupported statements about the company.",
              3,
            )}
            {textField(
              "contact",
              "Optional contact details",
              "Email, phone or profile — only if you want them in the letter",
            )}
            <p className="text-xs text-muted-foreground">
              These four optional fields share a combined limit of 2,000 characters.
            </p>
          </div>
        </details>
        {issue && (
          <p
            id="cover-error"
            role="alert"
            className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-950 dark:border-red-900 dark:bg-red-950/30 dark:text-red-100"
          >
            {issue.message}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" size="lg" disabled={busy}>
            Generate Cover Letter
          </Button>
          <Button type="button" size="lg" variant="outline" disabled={busy} onClick={startNew}>
            Start New
          </Button>
        </div>
        <p className="text-xs leading-6 text-muted-foreground">
          Nothing is sent to an API, stored by the application or added to the URL. Start New clears
          this form and draft; it cannot erase downloaded documents or operating-system clipboard
          contents. Browser extensions and device security remain outside our control.
        </p>
      </form>
      <CoverLetterPreview
        generated={generated}
        letter={letter}
        edited={edited}
        editing={editing}
        stale={stale}
        busy={busy}
        status={status}
        error={issue?.field === "letter" ? issue.message : undefined}
        onEdit={edit}
        onToggleEditing={() => setEditing((value) => !value)}
        onRegenerate={() => generate(true)}
        onCopy={() => void exportLetter("copy")}
        onDownload={() => void exportLetter("docx")}
        onPrint={print}
      />
    </div>
  );
}
