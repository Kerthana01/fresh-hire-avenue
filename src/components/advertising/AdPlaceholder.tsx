import type { ManualFormat, ManualPosition } from "@/lib/advertising/config";

export function AdPlaceholder({
  format = "display",
  position = 1,
  className = "",
}: {
  format?: ManualFormat;
  position?: ManualPosition;
  className?: string;
}) {
  return (
    <aside
      aria-label="Local advertisement layout preview"
      data-ad-format={format}
      data-ad-position={position}
      className={
        "advertisement-preview my-6 flex w-full min-w-0 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-primary/20 bg-muted/30 px-4 py-4 text-center " +
        className
      }
    >
      <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
        Advertisement · Local preview
      </p>
      <p className="text-xs font-medium text-muted-foreground">
        {format === "in-feed"
          ? "In-feed"
          : format === "in-article"
            ? "In-article"
            : "Responsive display"}{" "}
        · Placement {position}
      </p>
      <p className="text-xs text-muted-foreground">
        Live advertising is disabled. No requests or tracking.
      </p>
    </aside>
  );
}
