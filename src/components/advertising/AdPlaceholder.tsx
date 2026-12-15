export function AdPlaceholder() {
  return (
    <aside
      aria-label="Local advertisement layout preview"
      className="advertisement-preview my-10 flex w-full min-w-0 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-muted/30 px-5 py-6 text-center"
    >
      <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
        Advertisement · Local preview
      </p>
      <p className="text-sm text-muted-foreground">
        Reserved layout space. Live advertising is disabled.
      </p>
      <p className="text-xs text-muted-foreground">No advertising requests or tracking.</p>
    </aside>
  );
}
