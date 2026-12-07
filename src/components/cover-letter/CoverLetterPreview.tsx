import { FileText, Check, Copy, Download, Printer, RefreshCw, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LIMITS, wordCount, type GeneratedLetter } from "@/lib/cover-letter/generate";

// Applies only to the isolated builder document. Print the current plain-text draft, including edits.
export const PRINT_STYLES = `@media print {
  @page { size: A4; margin: 20mm; }
  html[data-cover-letter-builder="true"], html[data-cover-letter-builder="true"] body { background: white !important; color: black !important; height: auto !important; min-height: 0 !important; }
  html[data-cover-letter-builder="true"] body header, html[data-cover-letter-builder="true"] body footer,
  html[data-cover-letter-builder="true"] [data-cover-letter-ui], html[data-cover-letter-builder="true"] [role="status"] { display: none !important; }
  html[data-cover-letter-builder="true"] body > div, html[data-cover-letter-builder="true"] main,
  html[data-cover-letter-builder="true"] [data-cover-letter-layout], html[data-cover-letter-builder="true"] [data-cover-letter-page] { display: block !important; margin: 0 !important; padding: 0 !important; min-height: 0 !important; max-width: none !important; }
  html[data-cover-letter-builder="true"] [data-cover-letter-preview] { margin: 0 !important; padding: 0 !important; border: 0 !important; box-shadow: none !important; background: white !important; }
  html[data-cover-letter-builder="true"] #cover-letter-print { display: block !important; color: black !important; background: white !important; margin: 0 !important; padding: 0 !important; border: 0 !important; border-radius: 0 !important; min-height: 0 !important; overflow: visible !important; white-space: pre-wrap !important; overflow-wrap: anywhere; font: 11pt/1.5 Arial, sans-serif; }
}`;
type Props = {
  generated: GeneratedLetter | null;
  letter: string;
  edited: boolean;
  editing: boolean;
  stale: boolean;
  busy: boolean;
  status: string;
  error?: string;
  onEdit: (text: string) => void;
  onToggleEditing: () => void;
  onRegenerate: () => void;
  onCopy: () => void;
  onDownload: () => void;
  onPrint: () => void;
};
export function CoverLetterPreview(p: Props) {
  const ready = !!p.letter.trim() && p.letter.length <= LIMITS.letter && !p.stale && !p.busy;
  return (
    <section
      data-cover-letter-preview
      aria-labelledby="cover-preview-title"
      className="min-w-0 rounded-2xl border border-border bg-card shadow-sm"
    >
      <style>{PRINT_STYLES}</style>
      <div
        data-cover-letter-ui
        className="flex flex-wrap items-start justify-between gap-3 border-b border-border p-5 sm:p-6"
      >
        <div>
          <h2 id="cover-preview-title" className="text-xl font-semibold">
            Your cover letter
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            A starting point built from your own information.
          </p>
        </div>
        {p.generated && (
          <span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">
            {p.edited ? "Manually edited" : "Generated draft"}
          </span>
        )}
      </div>
      {!p.generated ? (
        <div
          data-cover-letter-ui
          className="flex min-h-96 flex-col items-center justify-center px-6 py-12 text-center"
        >
          <span className="rounded-2xl bg-secondary p-4 text-primary dark:text-foreground">
            <FileText size={32} aria-hidden="true" />
          </span>
          <h3 className="mt-5 text-lg font-semibold">Your next application starts here</h3>
          <p className="mt-3 max-w-sm text-sm leading-7 text-muted-foreground">
            Add the role and a few true details about yourself, then generate a draft. You can edit
            every word before copying or downloading.
          </p>
        </div>
      ) : (
        <>
          <div data-cover-letter-ui className="px-5 pt-5 sm:px-6">
            {p.stale && (
              <p
                role="status"
                className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100"
              >
                Inputs changed. Your draft and edits are preserved. Generate a new letter to use the
                changes; export is paused until then.
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <p className="text-muted-foreground">
                {wordCount(p.letter)} words · {p.letter.length.toLocaleString("en-IN")} / 8,000
                characters
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={p.busy}
                onClick={p.onToggleEditing}
              >
                <Pencil size={14} aria-hidden="true" />
                {p.editing ? "Preview letter" : "Edit letter"}
              </Button>
            </div>
          </div>
          {p.editing && (
            <div data-cover-letter-ui className="p-5 sm:p-6">
              <label htmlFor="cover-letter-editor" className="sr-only">
                Edit cover letter
              </label>
              <textarea
                id="cover-letter-editor"
                value={p.letter}
                onChange={(e) => p.onEdit(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                disabled={p.busy}
                className="min-h-[32rem] w-full resize-y rounded-xl border border-input bg-background p-5 text-base leading-8 focus-visible:outline-2 focus-visible:outline-primary"
                aria-invalid={!!p.error || undefined}
                aria-describedby={`cover-editor-help${p.error ? " cover-error" : ""}`}
              />
              <p id="cover-editor-help" className="mt-2 text-xs text-muted-foreground">
                Your edits are kept until you confirm replacing them. Copy and downloads use this
                edited text.
              </p>
            </div>
          )}
          <article
            id="cover-letter-print"
            aria-label="Cover letter document"
            className={`${p.editing ? "hidden" : "block"} m-5 min-h-96 whitespace-pre-wrap break-words rounded-xl border border-border bg-background p-5 text-base leading-8 sm:m-6 sm:p-7`}
          >
            {p.letter}
          </article>
          <div data-cover-letter-ui className="space-y-4 border-t border-border p-5 sm:p-6">
            <div className="flex flex-wrap gap-2">
              <Button type="button" disabled={!ready} onClick={p.onCopy}>
                <Copy size={16} aria-hidden="true" />
                Copy Letter
              </Button>
              <Button type="button" variant="outline" disabled={!ready} onClick={p.onPrint}>
                <Printer size={16} aria-hidden="true" />
                Print / Save PDF
              </Button>
              <Button type="button" variant="outline" disabled={!ready} onClick={p.onDownload}>
                <Download size={16} aria-hidden="true" />
                Download DOCX
              </Button>
              <Button type="button" variant="ghost" disabled={!ready} onClick={p.onRegenerate}>
                <RefreshCw size={16} aria-hidden="true" />
                Regenerate Wording
              </Button>
            </div>
            <p
              role="status"
              aria-live="polite"
              className="min-h-5 text-sm text-primary dark:text-foreground"
            >
              {p.status && (
                <>
                  <Check size={14} aria-hidden="true" className="mr-1 inline" />
                  {p.status}
                </>
              )}
            </p>
            <details className="text-sm">
              <summary className="cursor-pointer font-medium focus-visible:outline-2 focus-visible:outline-primary">
                Draft notes and limitations
              </summary>
              <p className="mt-3 text-muted-foreground">
                Included {p.generated.usedFacts.length} of {p.generated.totalFacts} supplied
                details. Editing the letter does not update this generation-time count. The word
                count uses whitespace-separated words.
              </p>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-xs leading-6 text-muted-foreground">
                {p.generated.notices.map((notice) => (
                  <li key={notice}>{notice}</li>
                ))}
              </ul>
            </details>
          </div>
        </>
      )}
    </section>
  );
}
