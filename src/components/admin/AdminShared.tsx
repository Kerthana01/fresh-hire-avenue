import type { ReactNode } from "react";
import { AlertCircle, ChevronLeft, ChevronRight, Inbox, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ADMIN_PAGE_SIZE } from "@/lib/admin/queries";

export function AdminPageHeading({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          {title}
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">{description}</p>
      </div>
      {action}
    </div>
  );
}
export function AdminState({
  kind,
  title,
  description,
  retry,
}: {
  kind: "loading" | "empty" | "error";
  title: string;
  description?: string;
  retry?: () => void;
}) {
  const Icon = kind === "loading" ? LoaderCircle : kind === "error" ? AlertCircle : Inbox;
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      className="flex flex-col items-center rounded-xl border border-dashed border-border bg-card px-5 py-12 text-center"
    >
      <span className="mb-4 rounded-xl bg-secondary p-3 text-primary">
        <Icon
          className={`h-6 w-6 ${kind === "loading" ? "animate-spin motion-reduce:animate-none" : ""}`}
          aria-hidden="true"
        />
      </span>
      <p className="font-semibold">{title}</p>
      {description && (
        <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">{description}</p>
      )}
      {retry && (
        <Button type="button" variant="outline" className="mt-4" onClick={retry}>
          Try again
        </Button>
      )}
    </div>
  );
}
export function AdminPagination({
  page,
  count,
  pending,
  onPage,
}: {
  page: number;
  count: number;
  pending: boolean;
  onPage: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(count / ADMIN_PAGE_SIZE));
  return (
    <nav
      aria-label="Management pagination"
      className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground"
    >
      <p aria-live="polite">
        {count === 0
          ? "0 results"
          : page > pages
            ? `${count} results · This page is no longer available`
            : `${(page - 1) * ADMIN_PAGE_SIZE + 1}–${Math.min(page * ADMIN_PAGE_SIZE, count)} of ${count} results`}
      </p>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-label="Previous page"
          disabled={pending || page <= 1}
          onClick={() => onPage(page > pages ? pages : page - 1)}
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Previous
        </Button>
        <span>
          Page {page} of {pages}
        </span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-label="Next page"
          disabled={pending || page >= pages}
          onClick={() => onPage(page + 1)}
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      </div>
    </nav>
  );
}
