import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type RefObject,
} from "react";
import { FileText, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClientOnlyFn } from "@tanstack/react-start";
import type {
  ExtractionProgress,
  startExtraction,
  ExtractionError,
} from "@/lib/resume/extract.client";

const loadExtraction = createClientOnlyFn(() => import("@/lib/resume/extract.client"));

export function ResumeUpload({
  onText,
  onBusy,
  controlRef,
}: {
  onText: (text: string) => void;
  onBusy: (busy: boolean) => void;
  controlRef?: RefObject<{ clear: () => void } | null>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const current = useRef<ReturnType<typeof startExtraction> | null>(null);
  const generation = useRef(0);
  const pendingFile = useRef<File | null>(null);
  // Display metadata only; the File itself is released by the existing extraction lifecycle.
  const [selected, setSelected] = useState<{ name: string; size: number; type: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<ExtractionProgress | null>(null);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [status, setStatus] = useState<"idle" | "processing" | "success" | "failed" | "cancelled">(
    "idle",
  );
  const complete = status === "success";

  useEffect(
    () => () => {
      generation.current++;
      current.current?.cancel();
      current.current = null;
      pendingFile.current = null;
    },
    [],
  );

  function reset() {
    generation.current++;
    current.current?.cancel();
    current.current = null;
    pendingFile.current = null;
    setBusy(false);
    onBusy(false);
    setProgress(null);
    setSelected(null);
    setStatus("idle");
    setError("");
    onText("");
    if (input.current) input.current.value = "";
  }
  useImperativeHandle(controlRef, () => ({ clear: reset }));
  async function select(files: FileList | null) {
    // FileList is live: snapshot before reset clears the native file input.
    const count = files?.length ?? 0;
    let chosen: File | null = count === 1 ? files![0] : null;
    files = null;
    reset();
    if (!count) return;
    if (count !== 1 || !chosen) {
      setStatus("failed");
      setError("Choose one PDF or DOCX resume at a time.");
      return;
    }
    const id = generation.current;
    setSelected({
      name: chosen.name,
      size: chosen.size,
      type: /\.pdf$/i.test(chosen.name)
        ? "PDF document"
        : /\.docx$/i.test(chosen.name)
          ? "DOCX document"
          : "Unsupported file type",
    });
    setBusy(true);
    onBusy(true);
    pendingFile.current = chosen;
    chosen = null;
    setStatus("processing");
    let expectedError: typeof ExtractionError | null = null;
    try {
      const module = await loadExtraction();
      if (generation.current !== id) return;
      expectedError = module.ExtractionError;
      let file: File | null = pendingFile.current;
      pendingFile.current = null;
      if (!file) return;
      const task = module.startExtraction(file, (value) => {
        if (generation.current === id) setProgress(value);
      });
      file = null;
      current.current = task;
      const text = await task.promise;
      if (generation.current !== id) return;
      if (!text.trim()) {
        setStatus("failed");
        setError("No usable text was extracted. Choose a readable PDF or DOCX instead.");
      } else {
        onText(text);
        setStatus("success");
      }
    } catch (failure) {
      if (generation.current !== id) return;
      setStatus("failed");
      setError(
        expectedError && failure instanceof expectedError
          ? failure.message.replace(/Paste[^.]*\./gi, "Choose a readable PDF or DOCX instead.")
          : "The resume could not be read. Choose a readable PDF or DOCX instead.",
      );
    } finally {
      if (generation.current === id) {
        current.current = null;
        setBusy(false);
        onBusy(false);
        setProgress(null);
      }
    }
  }
  function changed(event: ChangeEvent<HTMLInputElement>) {
    void select(event.target.files);
    event.target.value = "";
  }
  function dropped(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    void select(event.dataTransfer.files);
  }

  return (
    <section aria-label="Resume file" data-upload-state={status}>
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={dropped}
        className={`mt-3 rounded-xl border-2 p-5 transition-colors sm:p-6 ${dragging ? "border-dashed border-primary bg-secondary" : selected ? "border-solid border-primary/25 bg-secondary/40" : "border-dashed border-border bg-secondary/40"}`}
      >
        {selected ? (
          <div>
            <div className="flex items-start gap-3">
              <div className="shrink-0 rounded-xl border border-primary/15 bg-background p-3 text-primary dark:text-foreground">
                <FileText className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="break-all text-sm font-semibold leading-relaxed">{selected.name}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {selected.type} ·{" "}
                  {selected.size >= 1024 * 1024
                    ? `${(selected.size / (1024 * 1024)).toFixed(1)} MiB`
                    : `${(selected.size / 1024).toFixed(1)} KiB`}
                </p>
                <p
                  role="status"
                  className={`mt-3 inline-flex rounded-md border px-2.5 py-1 text-xs font-medium ${error ? "border-destructive/25 text-destructive" : "border-primary/20 bg-background text-primary dark:text-foreground"}`}
                >
                  {busy && (
                    <span
                      aria-hidden="true"
                      className="mr-2 h-3 w-3 animate-spin rounded-full border-2 border-primary/25 border-t-primary motion-reduce:animate-none"
                    />
                  )}
                  <span aria-hidden="true" className="mr-1.5">
                    {complete ? "✓" : error ? "!" : ""}
                  </span>
                  {complete
                    ? "Resume ready"
                    : busy
                      ? "Reading your resume…"
                      : "Extraction unsuccessful"}
                </p>
              </div>
            </div>
            {complete && (
              <p className="mt-3 text-sm text-primary dark:text-foreground">
                Resume uploaded successfully. Resume text extracted locally.
              </p>
            )}
            <div className="mt-5 flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={() => input.current?.click()}>
                Change File
              </Button>
              <Button type="button" variant="ghost" onClick={reset}>
                <X className="h-4 w-4" aria-hidden="true" />
                Remove
              </Button>
              {status === "cancelled" && (
                <p role="status" className="mt-3 text-sm text-muted-foreground">
                  Extraction cancelled. Choose a file to start again.
                </p>
              )}
              {busy && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    reset();
                    setStatus("cancelled");
                  }}
                >
                  Cancel
                </Button>
              )}
            </div>
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
              Drop another file here to replace it. Removing or cancelling also clears extracted
              text.
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4 text-center">
            <div className="rounded-xl border border-border bg-background p-3 text-primary dark:text-foreground">
              <Upload className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <p className="font-semibold">Drag and drop your file here</p>
              <p className="mt-1 text-sm text-muted-foreground">PDF or DOCX · One file at a time</p>
            </div>
            <Button type="button" onClick={() => input.current?.click()}>
              Browse Files
            </Button>
          </div>
        )}
        <p id="upload-limits" className="mt-4 text-xs leading-relaxed text-muted-foreground">
          Up to 5 MiB · PDFs up to 10 pages · 50,000 extracted characters. Files stay in this tab.
        </p>
        <input
          ref={input}
          type="file"
          accept=".pdf,.docx"
          className="sr-only"
          tabIndex={-1}
          aria-label="Select a PDF or DOCX resume"
          aria-describedby="upload-limits"
          onChange={changed}
        />
        {busy && (
          <div className="mt-3" role="status" aria-live="polite">
            <p className="text-xs text-muted-foreground">
              {progress?.phase === "reading"
                ? "Reading file…"
                : progress?.phase === "extracting"
                  ? "Extracting resume text…"
                  : "Validating document…"}
              {progress?.percent != null ? ` ${progress.percent}%` : ""}
            </p>
            <progress
              className="mt-2 h-2 w-full accent-primary motion-reduce:animate-none"
              aria-label="Document processing"
              max={100}
              value={progress?.percent ?? undefined}
            />
          </div>
        )}
        {error && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        Scanned PDFs and complex layouts may not extract reliably. Use a readable, text-based PDF or
        DOCX with a simple layout. External links are not followed.
      </p>
    </section>
  );
}
