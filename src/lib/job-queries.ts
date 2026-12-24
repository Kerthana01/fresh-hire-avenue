import { activeVacancyFilter, vacancyOpen } from "./vacancy";
import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { JobCardData } from "@/components/JobCard";
import { slugify } from "@/lib/slug";
import {
  jobSortOrder,
  literalJobTextFilter,
  normalizeJobSearch,
  type JobSort,
} from "@/lib/job-search";

const CARD_FIELDS =
  "slug,company_name,company_logo,job_title,location,experience,qualification,salary,created_at,is_featured,last_date";

export const PAGE_SIZE = 12;

export const categoriesQuery = queryOptions({
  queryKey: ["categories"],
  queryFn: async () => {
    const { data, error } = await supabase.from("categories").select("*").order("sort_order");
    if (error) throw error;
    return data ?? [];
  },
});

export const latestJobsQuery = queryOptions({
  queryKey: ["jobs", "latest"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("jobs")
      .select(CARD_FIELDS)
      .eq("is_published", true)
      .or(activeVacancyFilter())
      .order("created_at", { ascending: false })
      .limit(8);
    if (error) throw error;
    return (data ?? []) as JobCardData[];
  },
});

export const trendingJobsQuery = queryOptions({
  queryKey: ["jobs", "trending"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("jobs")
      .select("slug,company_name,job_title")
      .eq("is_published", true)
      .or(activeVacancyFilter())
      .eq("is_trending", true)
      .order("created_at", { ascending: false })
      .limit(6);
    if (error) throw error;
    return data ?? [];
  },
});

export const featuredCompaniesQuery = queryOptions({
  queryKey: ["companies", "featured"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("jobs")
      .select("company_name,company_logo")
      .eq("is_published", true)
      .or(activeVacancyFilter());
    if (error) throw error;
    const map = new Map<string, { name: string; logo: string | null; count: number }>();
    for (const row of data ?? []) {
      const key = slugify(row.company_name);
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
        if (!existing.logo && row.company_logo) existing.logo = row.company_logo;
      } else {
        map.set(key, { name: row.company_name, logo: row.company_logo, count: 1 });
      }
    }
    return Array.from(map.entries())
      .map(([slug, v]) => ({ slug, ...v }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);
  },
});

export type JobsListParams = {
  q?: string;
  category?: string;
  location?: string;
  experience?: string;
  page: number;
  sort?: JobSort;
};

export interface JobsListResult {
  items: JobCardData[];
  count: number;
  invalidCategory?: boolean;
}

export const jobsListQuery = (params: JobsListParams) => {
  const { q, category, location, experience, sort, page } = normalizeJobSearch(params);
  return queryOptions({
    queryKey: [
      "jobs",
      "list",
      q ?? "",
      category ?? "",
      page,
      location ?? "",
      experience ?? "",
      sort,
    ],
    queryFn: async (): Promise<JobsListResult> => {
      let categoryId: string | null = null;
      if (category) {
        const { data: cat, error } = await supabase
          .from("categories")
          .select("id")
          .eq("slug", category)
          .maybeSingle();
        if (error) throw error;
        if (!cat) return { items: [], count: 0, invalidCategory: true };
        categoryId = cat.id;
      }

      const order = jobSortOrder(sort);
      let builder = supabase
        .from("jobs")
        .select(`${CARD_FIELDS},category_id`, { count: "exact" })
        .eq("is_published", true)
        .order(order.column, { ascending: order.ascending })
        .order("id", { ascending: true })
        .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

      const literal = q ? literalJobTextFilter(q) : undefined;
      builder = builder.or(
        activeVacancyFilter(
          literal
            ? `job_title.imatch.${literal},company_name.imatch.${literal},location.imatch.${literal}`
            : undefined,
        ),
      );
      if (categoryId) builder = builder.eq("category_id", categoryId);
      if (location) builder = builder.filter("location", "imatch", literalJobTextFilter(location));
      if (experience)
        builder = builder.filter("experience", "imatch", literalJobTextFilter(experience));

      const { data, count, error } = await builder;
      if (error) throw error;
      if (count === null) throw new Error("The job result count could not be confirmed.");
      return { items: (data ?? []) as JobCardData[], count };
    },
  });
};

export const categoryBySlugQuery = (slug: string) =>
  queryOptions({
    queryKey: ["category", slug],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("categories")
        .select("*")
        .eq("slug", slug)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

export const categoryJobsQuery = (categoryId: string | undefined) =>
  queryOptions({
    queryKey: ["category-jobs", categoryId ?? ""],
    queryFn: async () => {
      if (!categoryId) return [] as JobCardData[];
      const { data, error } = await supabase
        .from("jobs")
        .select(CARD_FIELDS)
        .eq("is_published", true)
        .or(activeVacancyFilter())
        .eq("category_id", categoryId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as JobCardData[];
    },
  });

export const allPublishedJobsQuery = queryOptions({
  queryKey: ["jobs", "all-published"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("jobs")
      .select(CARD_FIELDS)
      .eq("is_published", true)
      .or(activeVacancyFilter())
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as JobCardData[];
  },
});
/**
 * Published job count per category slug. Drives the "empty category" rule:
 * a category with zero active jobs is noindexed and hidden from nav until
 * it gets its first job — no hardcoded slugs, it self-corrects.
 */
export const categoryCountsQuery = queryOptions({
  queryKey: ["categories", "counts"],
  queryFn: async () => {
    const [cats, jobs] = await Promise.all([
      supabase.from("categories").select("id,slug,name,description,sort_order").order("sort_order"),
      supabase
        .from("jobs")
        .select("category_id")
        .eq("is_published", true)
        .or(activeVacancyFilter()),
    ]);
    if (cats.error) throw cats.error;
    if (jobs.error) throw jobs.error;
    const counts = new Map<string, number>();
    for (const j of jobs.data ?? []) {
      if (j.category_id) counts.set(j.category_id, (counts.get(j.category_id) ?? 0) + 1);
    }
    return (cats.data ?? []).map((c) => ({ ...c, jobCount: counts.get(c.id) ?? 0 }));
  },
});

// Independent of search/page filters: this total also controls category indexing.
export const categoryPublishedCountQuery = (categoryId: string) =>
  queryOptions({
    queryKey: ["category-jobs", "published-count", categoryId],
    queryFn: async () => {
      const { count, error } = await supabase
        .from("jobs")
        .select("id", { count: "exact", head: true })
        .eq("is_published", true)
        .or(activeVacancyFilter())
        .eq("category_id", categoryId);
      if (error) throw error;
      if (count === null) throw new Error("The category total could not be confirmed.");
      return count;
    },
  });

export interface CompanyJobRow extends JobCardData {
  id: string;
  category_id: string | null;
}

// Legacy company identity is slugify(company_name), not a database column.
// Only a complete single-response snapshot supports reliable local grouping.
// Fail closed on API row limits; scalable server-side company pagination needs
// a separately approved company model, not a guessed reverse mapping of slugs.
export const companyDirectoryQuery = queryOptions({
  queryKey: ["companies", "complete-published-directory"],
  queryFn: async () => {
    const { data, count, error } = await supabase
      .from("jobs")
      .select(`id,${CARD_FIELDS},category_id`, { count: "exact" })
      .eq("is_published", true)
      .order("id", { ascending: true });
    if (error) throw error;
    if (!Array.isArray(data) || count === null || data.length !== count) {
      throw new Error("A complete company directory could not be confirmed.");
    }
    return data as CompanyJobRow[];
  },
});

export function companyJobsPage(
  directory: CompanyJobRow[],
  slug: string,
  params: JobsListParams,
  categories: Array<{ id: string; slug: string }>,
) {
  const { q, category, location, experience, sort, page } = normalizeJobSearch(params);
  const activeDirectory = directory.filter((job) => vacancyOpen(job.last_date));
  const historical = directory.filter((job) => slugify(job.company_name) === slug);
  const matches = activeDirectory.filter((job) => slugify(job.company_name) === slug);
  const company = historical[0]
    ? {
        name: historical[0].company_name,
        logo: historical.find((job) => job.company_logo)?.company_logo ?? null,
      }
    : null;
  const selectedCategory = category ? categories.find((item) => item.slug === category) : undefined;
  const invalidCategory = !!category && !selectedCategory;
  const includes = (text: string | null, term: string | undefined) =>
    !term || (text ?? "").toLowerCase().includes(term.toLowerCase());
  const filtered = invalidCategory
    ? []
    : matches.filter(
        (job) =>
          (!selectedCategory || job.category_id === selectedCategory.id) &&
          (!q ||
            [job.job_title, job.company_name, job.location, job.experience].some((text) =>
              includes(text, q),
            )) &&
          includes(job.location, location) &&
          includes(job.experience, experience),
      );
  filtered.sort((a, b) => {
    const primary =
      sort === "company"
        ? a.company_name.localeCompare(b.company_name, "en", { sensitivity: "base" })
        : Date.parse(a.created_at) - Date.parse(b.created_at);
    return (sort === "newest" ? -primary : primary) || a.id.localeCompare(b.id);
  });
  const related = new Map<
    string,
    { slug: string; name: string; logo: string | null; count: number }
  >();
  for (const job of activeDirectory) {
    const key = slugify(job.company_name);
    if (!key || key === slug) continue;
    const entry = related.get(key);
    if (entry) {
      entry.count++;
      if (!entry.logo && job.company_logo) entry.logo = job.company_logo;
    } else
      related.set(key, { slug: key, name: job.company_name, logo: job.company_logo, count: 1 });
  }
  return {
    company,
    total: matches.length,
    count: filtered.length,
    items: filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    invalidCategory,
    related: [...related.values()]
      .sort((a, b) => b.count - a.count || a.slug.localeCompare(b.slug))
      .slice(0, 6),
  };
}
