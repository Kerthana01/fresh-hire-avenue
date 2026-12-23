import { useEffect, useRef, useState } from "react";
import { Download, Image as ImageIcon, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  suggestedTemplate,
  thumbnailFilename,
  thumbnailFacts,
  THUMBNAIL_SIZES,
  THUMBNAIL_TEMPLATES,
  type ThumbnailFacts,
  type ThumbnailFormat,
  type ThumbnailTemplate,
} from "@/lib/job-thumbnails/model";
import { loadThumbnailRenderer, useJobThumbnail } from "./useJobThumbnail";

export function JobThumbnailStudio({ facts }: { facts: ThumbnailFacts }) {
  const [choice, setChoice] = useState<ThumbnailTemplate | "auto">("auto");
  const [format, setFormat] = useState<ThumbnailFormat>("website");
  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState("");
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const template = choice === "auto" ? suggestedTemplate(facts) : choice;
  const { canvasRef, currentKey, key, status, abbreviated } = useJobThumbnail(
    facts,
    template,
    format,
  );
  const clean = thumbnailFacts(facts).facts;
  const complete = Boolean(clean.company_name && clean.job_title);
  const exportImage = async (mime: "image/png" | "image/webp") => {
    if (status !== "ready" || !canvasRef.current || exporting || !complete) return;
    const exportKey = key;
    setExporting(true);
    setNotice("");
    try {
      const { encodeThumbnail } = await loadThumbnailRenderer();
      if (!mounted.current || currentKey.current !== exportKey || !canvasRef.current) return;
      const blob = await encodeThumbnail(canvasRef.current, mime);
      if (!mounted.current || currentKey.current !== exportKey) return;
      const url = URL.createObjectURL(blob);
      try {
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = thumbnailFilename(facts, template, format, mime);
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setNotice(
          `${mime === "image/png" ? "PNG" : "WebP"} download prepared. Nothing was uploaded.`,
        );
      } finally {
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch {
      if (mounted.current)
        setNotice("Export unavailable. Try another format or a current browser.");
    } finally {
      if (mounted.current) setExporting(false);
    }
  };
  return (
    <section
      aria-label="Job thumbnail studio"
      className="overflow-hidden rounded-2xl border border-border bg-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-emerald-50/70 p-5 dark:bg-emerald-950/20">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Sparkles className="h-5 w-5 text-primary" aria-hidden="true" />
            Job thumbnail studio
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Your job details, in a polished Career Alerts design.
          </p>
        </div>
        <span className="rounded-full border border-primary/20 px-3 py-1 text-xs text-primary">
          Local generation · no uploads
        </span>
      </div>
      <div className="grid gap-6 p-5 xl:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0">
          <div
            className={`relative overflow-hidden rounded-xl border border-border ${format === "website" ? "aspect-video" : "mx-auto aspect-square max-w-[560px]"}`}
          >
            <canvas
              ref={canvasRef}
              width={THUMBNAIL_SIZES[format].width}
              height={THUMBNAIL_SIZES[format].height}
              role="img"
              aria-label={`Thumbnail preview for ${facts.job_title || "a job"} at ${facts.company_name || "a company"}`}
              className={`block h-full w-full ${status === "ready" && complete ? "opacity-100" : "opacity-0"}`}
            />
            {(status !== "ready" || !complete) && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-muted/40 p-6 text-center text-sm text-muted-foreground">
                <ImageIcon className="h-8 w-8" aria-hidden="true" />
                <p>
                  {!complete
                    ? "Enter a company name and job title to create your thumbnail."
                    : status === "error"
                      ? "Preview unavailable. Your job can still be saved normally."
                      : "Preparing your thumbnail…"}
                </p>
              </div>
            )}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={() => void exportImage("image/png")}
              disabled={!complete || status !== "ready" || exporting}
            >
              <Download className="mr-2 h-4 w-4" aria-hidden="true" />
              Download PNG
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => void exportImage("image/webp")}
              disabled={!complete || status !== "ready" || exporting}
            >
              Export WebP
            </Button>
          </div>
          <p
            role="status"
            aria-live="polite"
            className="mt-3 text-xs leading-5 text-muted-foreground"
          >
            {exporting ? "Preparing download…" : notice}
          </p>
          {abbreviated && (
            <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
              Some long text is shortened in this image. Full job details remain unchanged on the
              page.
            </p>
          )}
        </div>
        <div className="space-y-5">
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Design template</legend>
            <label className="mb-2 flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="radio"
                name="thumbnail-template"
                checked={choice === "auto"}
                onChange={() => {
                  setChoice("auto");
                  setNotice("");
                }}
                className="accent-emerald-700"
              />
              Auto from job details
            </label>
            <div className="space-y-2">
              {THUMBNAIL_TEMPLATES.map((t) => (
                <label
                  key={t.id}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-colors ${template === t.id ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50"}`}
                >
                  <input
                    type="radio"
                    name="thumbnail-template"
                    checked={choice === t.id}
                    onChange={() => {
                      setChoice(t.id);
                      setNotice("");
                    }}
                    className="accent-emerald-700"
                  />
                  <span
                    aria-hidden="true"
                    className="h-9 w-9 shrink-0 rounded-lg border border-white/10"
                    style={{
                      background: `linear-gradient(135deg, ${format === "social" && t.tone === "dark" ? "#09283f" : "#e7f6ed"} 45%, ${t.accent})`,
                    }}
                  />
                  <span>
                    <span className="block text-sm font-medium">{t.name}</span>
                    <span className="mt-0.5 block text-xs leading-4 text-muted-foreground">
                      {t.description}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Image size</legend>
            <div className="space-y-2">
              {(["website", "social"] as const).map((f) => (
                <label key={f} className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="thumbnail-format"
                    checked={format === f}
                    onChange={() => {
                      setFormat(f);
                      setNotice("");
                    }}
                    className="accent-emerald-700"
                  />
                  {THUMBNAIL_SIZES[f].label}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </div>
      <p className="border-t border-border bg-muted/30 px-5 py-4 text-xs leading-5 text-muted-foreground">
        Website thumbnails show the company name with a small illustration. Social posters retain
        Career Alerts branding and the job details you enter; missing facts are omitted. Template
        choices and downloads stay local; public job images use an automatic template. Saving a job
        does not upload an image or save your template selection.
      </p>
    </section>
  );
}
