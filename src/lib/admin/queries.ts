import { supabase } from "@/integrations/supabase/client";
import { literalJobTextFilter } from "@/lib/job-search";

export const ADMIN_PAGE_SIZE = 20;
export const ADMIN_EXPORT_LIMIT = 1000;
export type JobFilters = {
  q: string;
  page: number;
  status: "all" | "published" | "draft";
  category: string;
  featured: boolean;
  sort: "newest" | "oldest" | "title" | "company";
};
export type SubscriberFilters = { q: string; page: number; sort: "newest" | "oldest" | "email" };
export const initialJobFilters: JobFilters = {
  q: "",
  page: 1,
  status: "all",
  category: "",
  featured: false,
  sort: "newest",
};
export const initialSubscriberFilters: SubscriberFilters = { q: "", page: 1, sort: "newest" };

function validated(q: string, page: number) {
  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    page > 1_000_000 ||
    typeof q !== "string" ||
    q.length > 160 ||
    /\p{Cc}/u.test(q)
  )
    throw new Error("Invalid management filters.");
  return q.trim();
}
function ownerScope(owner: string) {
  if (!owner) throw new Error("Administrator session required.");
  return ["admin", owner] as const;
}
function exactCount(count: number | null) {
  if (!Number.isSafeInteger(count) || count === null || count < 0)
    throw new Error("Record total unavailable.");
  return count;
}
const privateQuery = { gcTime: 0, staleTime: 10_000, retry: 1 };
export type AdminMetric = "jobs" | "published" | "drafts" | "subscribers" | "categories";
export function adminMetricQuery(owner: string, metric: AdminMetric) {
  return {
    ...privateQuery,
    queryKey: [...ownerScope(owner), "metric", metric],
    queryFn: async ({ signal }: { signal: AbortSignal }) => {
      const table =
        metric === "subscribers" ? "subscribers" : metric === "categories" ? "categories" : "jobs";
      const query =
        metric === "published" || metric === "drafts"
          ? supabase
              .from("jobs")
              .select("id", { count: "exact", head: true })
              .eq("is_published", metric === "published")
          : supabase.from(table).select("id", { count: "exact", head: true });
      const { count, error } = await query.abortSignal(signal);
      if (error) throw new Error("Record total unavailable.");
      return exactCount(count);
    },
  };
}
export function adminJobsQuery(owner: string, filters: JobFilters, size: 5 | 20 = ADMIN_PAGE_SIZE) {
  const q = validated(filters.q, filters.page);
  if (
    !["all", "published", "draft"].includes(filters.status) ||
    !["newest", "oldest", "title", "company"].includes(filters.sort)
  )
    throw new Error("Invalid job filters.");
  return {
    ...privateQuery,
    queryKey: [...ownerScope(owner), "jobs", { ...filters, q }, size],
    queryFn: async ({ signal }: { signal: AbortSignal }) => {
      let query = supabase
        .from("jobs")
        .select(
          "id,slug,company_name,job_title,is_published,is_featured,category_id,created_at,last_date",
          { count: "exact" },
        )
        .abortSignal(signal);
      if (q) {
        const literal = literalJobTextFilter(q);
        query = query.or(`job_title.imatch.${literal},company_name.imatch.${literal}`);
      }
      if (filters.status !== "all")
        query = query.eq("is_published", filters.status === "published");
      if (filters.category) query = query.eq("category_id", filters.category);
      if (filters.featured) query = query.eq("is_featured", true);
      const column =
        filters.sort === "title"
          ? "job_title"
          : filters.sort === "company"
            ? "company_name"
            : "created_at";
      const ascending = filters.sort !== "newest";
      const { data, count, error } = await query
        .order(column, { ascending })
        .order("id", { ascending })
        .range((filters.page - 1) * size, filters.page * size - 1);
      if (error || !Array.isArray(data)) throw new Error("Jobs could not be loaded.");
      return { items: data, count: exactCount(count) };
    },
  };
}
export function adminCategoriesQuery(owner: string) {
  return {
    ...privateQuery,
    queryKey: [...ownerScope(owner), "categories"],
    queryFn: async ({ signal }: { signal: AbortSignal }) => {
      const { data, error } = await supabase
        .from("categories")
        .select("id,name")
        .order("sort_order")
        .order("id")
        .abortSignal(signal);
      if (error || !Array.isArray(data)) throw new Error("Categories could not be loaded.");
      return data;
    },
  };
}
export function adminSubscribersQuery(
  owner: string,
  filters: SubscriberFilters,
  exporting = false,
) {
  const q = validated(filters.q, filters.page);
  if (!["newest", "oldest", "email"].includes(filters.sort))
    throw new Error("Invalid subscriber filters.");
  return {
    ...privateQuery,
    queryKey: [...ownerScope(owner), "subscribers", { ...filters, q }, exporting],
    queryFn: async ({ signal }: { signal: AbortSignal }) => {
      let query = supabase
        .from("subscribers")
        .select("id,email,created_at", { count: "exact" })
        .abortSignal(signal);
      if (q) query = query.filter("email", "imatch", literalJobTextFilter(q));
      const ascending = filters.sort !== "newest";
      const start = exporting ? 0 : (filters.page - 1) * ADMIN_PAGE_SIZE;
      const end = exporting ? ADMIN_EXPORT_LIMIT - 1 : filters.page * ADMIN_PAGE_SIZE - 1;
      const { data, count, error } = await query
        .order(filters.sort === "email" ? "email" : "created_at", { ascending })
        .order("id", { ascending })
        .range(start, end);
      if (error || !Array.isArray(data)) throw new Error("Subscribers could not be loaded.");
      const total = exactCount(count);
      if (exporting && (total > ADMIN_EXPORT_LIMIT || data.length !== total))
        throw new Error("Export could not be completed. Refresh or narrow your filters.");
      return { items: data, count: total };
    },
  };
}
export function subscribersCsv(rows: readonly { email: string; created_at: string }[]) {
  const cell = (value: string) => {
    const guarded =
      /^[=+\-@]/.test(value.trimStart()) || /^[\t\r\n]/.test(value) ? "'" + value : value;
    return '"' + guarded.replace(/"/g, '""') + '"';
  };
  return (
    "\ufeffemail,subscribed_at\r\n" +
    rows.map((row) => `${cell(row.email)},${cell(row.created_at)}`).join("\r\n")
  );
}
