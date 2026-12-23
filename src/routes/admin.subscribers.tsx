import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Download, RefreshCw, Search } from "lucide-react";
import { format } from "date-fns";
import { useAuth } from "@/lib/auth";
import {
  ADMIN_EXPORT_LIMIT,
  adminSubscribersQuery,
  initialSubscriberFilters,
  subscribersCsv,
  type SubscriberFilters,
} from "@/lib/admin/queries";
import { AdminPageHeading, AdminState, AdminPagination } from "@/components/admin/AdminShared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/admin/subscribers")({ component: SubscribersPage });
function SubscribersPage() {
  const { user } = useAuth();
  const owner = user?.id ?? "";
  const [filters, setFilters] = useState(initialSubscriberFilters);
  const [search, setSearch] = useState("");
  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState("");
  const exportRequest = useRef<AbortController | null>(null);
  const ownerRef = useRef(owner);
  const mounted = useRef(true);
  ownerRef.current = owner;
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      exportRequest.current?.abort();
    };
  }, []);
  const subs = useQuery(adminSubscribersQuery(owner, filters));
  const update = (patch: Partial<SubscriberFilters>) => {
    setNotice("");
    exportRequest.current?.abort();
    setFilters((current) => ({ ...current, ...patch, page: 1 }));
  };
  const exportCsv = async () => {
    if (
      exportRequest.current ||
      exporting ||
      !subs.data?.count ||
      subs.isError ||
      subs.data.count > ADMIN_EXPORT_LIMIT
    )
      return;
    const controller = new AbortController();
    exportRequest.current = controller;
    setExporting(true);
    setNotice("");
    try {
      const { items } = await adminSubscribersQuery(owner, filters, true).queryFn({
        signal: controller.signal,
      });
      if (controller.signal.aborted || !mounted.current || ownerRef.current !== owner) return;
      const url = URL.createObjectURL(
        new Blob([subscribersCsv(items)], { type: "text/csv;charset=utf-8" }),
      );
      try {
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = "career-alerts-subscribers.csv";
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setNotice(`CSV prepared with ${items.length} matching subscribers.`);
      } finally {
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch {
      if (!controller.signal.aborted && mounted.current && ownerRef.current === owner)
        setNotice(
          "Export could not be completed. Refresh the list or narrow your filters before trying again.",
        );
    } finally {
      if (exportRequest.current === controller) {
        exportRequest.current = null;
        if (mounted.current && ownerRef.current === owner) setExporting(false);
      }
    }
  };
  return (
    <div>
      <AdminPageHeading
        title="Subscribers"
        description="Search your subscription records and export the filtered results when you need them."
        action={
          <Button
            type="button"
            variant="outline"
            onClick={() => void exportCsv()}
            disabled={
              exporting ||
              subs.isPending ||
              subs.isError ||
              !subs.data?.count ||
              subs.data.count > ADMIN_EXPORT_LIMIT
            }
          >
            <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
            {exporting ? "Preparing CSV…" : "Export filtered CSV"}
          </Button>
        }
      />
      <div className="mb-5 rounded-2xl border border-border bg-card p-4">
        <form
          aria-label="Search subscribers"
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            update({ q: search });
          }}
        >
          <div className="min-w-[180px] flex-1">
            <label
              htmlFor="admin-subscriber-search"
              className="mb-1.5 block text-xs text-muted-foreground"
            >
              Email address
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="admin-subscriber-search"
                maxLength={160}
                value={search}
                onChange={(event) => setSearch(event.target.value.replace(/\p{Cc}/gu, ""))}
                placeholder="Search email addresses…"
                className="pl-9"
              />
            </div>
          </div>
          <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
            Sort by
            <select
              aria-label="Sort subscribers"
              value={filters.sort}
              className="h-10 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-primary"
              onChange={(event) =>
                update({
                  sort:
                    event.target.value === "email"
                      ? "email"
                      : event.target.value === "oldest"
                        ? "oldest"
                        : "newest",
                })
              }
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="email">Email A–Z</option>
            </select>
          </label>
          <Button type="submit" variant="secondary">
            Search
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setSearch("");
              update(initialSubscriberFilters);
            }}
          >
            Reset
          </Button>
        </form>
      </div>
      <div className="mb-3 flex items-center justify-between">
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {subs.isError
            ? "Directory unavailable"
            : subs.isPending
              ? "Loading subscribers…"
              : `${subs.data.count} matching ${subs.data.count === 1 ? "subscriber" : "subscribers"}`}
        </p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label="Refresh subscribers"
          disabled={subs.isFetching}
          onClick={() => void subs.refetch()}
        >
          <RefreshCw
            className={`mr-1.5 h-3.5 w-3.5 ${subs.isFetching ? "animate-spin motion-reduce:animate-none" : ""}`}
          />
          Refresh
        </Button>
      </div>
      {subs.isPending ? (
        <AdminState kind="loading" title="Loading subscribers…" />
      ) : subs.isError ? (
        <AdminState
          kind="error"
          title="Subscribers could not be loaded"
          description="Your records have not been changed. Check your connection and try again."
          retry={() => void subs.refetch()}
        />
      ) : subs.data.items.length === 0 ? (
        <AdminState
          kind="empty"
          title={filters.q ? "No matching subscribers" : "No subscribers yet"}
          description={
            filters.q
              ? "Try another email search or reset the filters."
              : "Subscription records will appear here as readers sign up."
          }
        />
      ) : (
        <div
          role="region"
          aria-label="Subscriber table. Scroll horizontally to view all columns."
          tabIndex={0}
          className="overflow-x-auto rounded-2xl border border-border bg-card focus-visible:outline-2 focus-visible:outline-primary"
        >
          <table className="w-full min-w-[430px] text-left text-sm">
            <caption className="sr-only">Subscriber directory</caption>
            <thead className="border-b border-border bg-muted/40 text-[11px] uppercase tracking-wide text-muted-foreground">
              <tr>
                <th scope="col" className="px-5 py-3.5 font-medium">
                  Email address
                </th>
                <th scope="col" className="px-5 py-3.5 font-medium">
                  Subscribed
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {subs.data.items.map((subscriber) => (
                <tr key={subscriber.id} className="transition-colors hover:bg-secondary/25">
                  <td className="max-w-[450px] px-5 py-4 font-medium [overflow-wrap:anywhere]">
                    {subscriber.email}
                  </td>
                  <td className="whitespace-nowrap px-5 py-4 text-xs text-muted-foreground">
                    {format(new Date(subscriber.created_at), "dd MMM yyyy, HH:mm")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!subs.isError && subs.data && (
        <AdminPagination
          page={filters.page}
          count={subs.data.count}
          pending={subs.isFetching}
          onPage={(page) => {
            exportRequest.current?.abort();
            setFilters((current) => ({ ...current, page }));
          }}
        />
      )}
      <p role="status" aria-live="polite" className="mt-4 text-xs leading-5 text-muted-foreground">
        {notice ||
          (subs.data && subs.data.count > ADMIN_EXPORT_LIMIT
            ? `Narrow your search to ${ADMIN_EXPORT_LIMIT} subscribers or fewer to export a complete CSV.`
            : "CSV exports contain the matching email addresses and subscription dates. Searches and results are not saved in browser storage.")}
      </p>
    </div>
  );
}
