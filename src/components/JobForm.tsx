import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { slugify, uniqueSlug } from "@/lib/slug";
import { SectionsBuilder, type CustomSection } from "@/components/SectionsBuilder";
import { toast } from "sonner";
import { JobThumbnailStudio } from "@/components/job-thumbnails/JobThumbnailStudio";
import { JobArticleSections } from "@/components/JobArticleSections";
import {
  JOB_ARTICLE_HEADINGS,
  JOB_BODY_SECTIONS,
  customJobSections,
  jobArticleSections,
  jobHeading,
  withCustomJobSections,
  withJobHeading,
} from "@/lib/job-article";

export interface JobFormValues {
  id?: string;
  slug?: string;
  company_name: string;
  company_logo: string;
  job_title: string;
  job_description: string;
  responsibilities: string;
  eligibility: string;
  qualification: string;
  skills: string;
  experience: string;
  salary: string;
  location: string;
  selection_process: string;
  apply_link: string;
  category_id: string | null;
  last_date: string;
  is_featured: boolean;
  is_trending: boolean;
  is_published: boolean;
  meta_title: string;
  meta_description: string;
  custom_sections: CustomSection[];
}

export const emptyJob: JobFormValues = {
  company_name: "",
  company_logo: "",
  job_title: "",
  job_description: "",
  responsibilities: "",
  eligibility: "",
  qualification: "",
  skills: "",
  experience: "",
  salary: "",
  location: "",
  selection_process: "",
  apply_link: "",
  category_id: null,
  last_date: "",
  is_featured: false,
  is_trending: false,
  is_published: true,
  meta_title: "",
  meta_description: "",
  custom_sections: [],
};

interface Props {
  initial?: JobFormValues;
  onSubmit: (values: JobFormValues) => Promise<void>;
  submitting: boolean;
}

export function JobForm({ initial, onSubmit, submitting }: Props) {
  const [v, setV] = useState<JobFormValues>(initial ?? emptyJob);

  useEffect(() => {
    if (initial) setV(initial);
  }, [initial]);

  const cats = useQuery({
    queryKey: ["categories"],
    queryFn: async () => {
      const { data } = await supabase.from("categories").select("*").order("sort_order");
      return data ?? [];
    },
  });

  const set = <K extends keyof JobFormValues>(k: K, val: JobFormValues[K]) =>
    setV((p) => ({ ...p, [k]: val }));

  const articleSections = jobArticleSections(v);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const job_title = v.job_title.replace(/\s+/g, " ").trim();
    const company_name = v.company_name.replace(/\s+/g, " ").trim();
    if (!job_title) {
      toast.error("Job title is required — a job cannot be published without it.");
      return;
    }
    if (job_title.toLowerCase() === company_name.toLowerCase()) {
      toast.error("Job title must be different from the company name.");
      return;
    }
    const finalValues = {
      ...v,
      job_title,
      company_name,
      slug: v.slug || uniqueSlug(`${company_name}-${job_title}`),
    };
    await onSubmit(finalValues);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Company name *">
          <Input
            required
            value={v.company_name}
            onChange={(e) => set("company_name", e.target.value)}
          />
        </Field>
        <Field label="Job title *">
          <Input required value={v.job_title} onChange={(e) => set("job_title", e.target.value)} />
        </Field>
        <Field label="Company logo URL">
          <Input
            value={v.company_logo}
            onChange={(e) => set("company_logo", e.target.value)}
            placeholder="https://…"
          />
        </Field>
        <Field label="Apply link *">
          <Input
            required
            type="url"
            value={v.apply_link}
            onChange={(e) => set("apply_link", e.target.value)}
            placeholder="https://…"
          />
        </Field>
        <Field label="Location">
          <Input value={v.location} onChange={(e) => set("location", e.target.value)} />
        </Field>
        <Field label="Experience">
          <Input
            value={v.experience}
            onChange={(e) => set("experience", e.target.value)}
            placeholder="0-2 years"
          />
        </Field>
        <Field label={jobHeading(v.custom_sections, "salary")}>
          <Input
            value={v.salary}
            onChange={(e) => set("salary", e.target.value)}
            placeholder="₹6 LPA"
          />
        </Field>
        <Field label={jobHeading(v.custom_sections, "qualification")}>
          <Input
            value={v.qualification}
            onChange={(e) => set("qualification", e.target.value)}
            placeholder="B.E./B.Tech"
          />
        </Field>
        <Field label="Last date">
          <Input
            type="date"
            value={v.last_date}
            onChange={(e) => set("last_date", e.target.value)}
          />
        </Field>
        <Field label="Category">
          <Select
            value={v.category_id ?? "none"}
            onValueChange={(val) => set("category_id", val === "none" ? null : val)}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select…" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">None</SelectItem>
              {(cats.data ?? []).map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>

      <JobThumbnailStudio facts={v} />

      <details className="rounded-xl border border-border/70 bg-card p-4">
        <summary className="cursor-pointer rounded text-sm font-semibold focus-visible:outline-2 focus-visible:outline-ring">
          Customize article headings
        </summary>
        <p className="mt-3 text-sm text-muted-foreground">
          Change headings for this article without changing its content. Leave a heading blank to
          use the Career Alerts default. Empty content sections stay hidden.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {[...JOB_BODY_SECTIONS.map(({ key }) => key), "application_process" as const].map(
            (key) => (
              <Field key={key} label={JOB_ARTICLE_HEADINGS[key]}>
                <Input
                  value={jobHeading(v.custom_sections, key)}
                  maxLength={160}
                  onChange={(e) =>
                    setV((previous) => ({
                      ...previous,
                      custom_sections: withJobHeading(
                        previous.custom_sections,
                        key,
                        e.target.value,
                      ),
                    }))
                  }
                />
              </Field>
            ),
          )}
        </div>
      </details>

      <Field label={jobHeading(v.custom_sections, "job_description") + " *"}>
        <Textarea
          required
          rows={5}
          value={v.job_description}
          onChange={(e) => set("job_description", e.target.value)}
        />
      </Field>
      <Field label={jobHeading(v.custom_sections, "responsibilities")}>
        <Textarea
          rows={3}
          value={v.responsibilities}
          onChange={(e) => set("responsibilities", e.target.value)}
        />
      </Field>
      <Field label={jobHeading(v.custom_sections, "eligibility")}>
        <Textarea
          rows={3}
          value={v.eligibility}
          onChange={(e) => set("eligibility", e.target.value)}
        />
      </Field>
      <Field label={jobHeading(v.custom_sections, "skills")}>
        <Textarea
          rows={2}
          value={v.skills}
          onChange={(e) => set("skills", e.target.value)}
          placeholder="React, Node.js, SQL"
        />
      </Field>
      <Field label={jobHeading(v.custom_sections, "selection_process")}>
        <Textarea
          rows={3}
          value={v.selection_process}
          onChange={(e) => set("selection_process", e.target.value)}
        />
      </Field>

      <SectionsBuilder
        value={customJobSections(v.custom_sections)}
        onChange={(next) =>
          setV((previous) => ({
            ...previous,
            custom_sections: withCustomJobSections(previous.custom_sections, next),
          }))
        }
      />

      <details className="rounded-xl border border-border/70 bg-muted/20 p-4">
        <summary className="cursor-pointer rounded text-sm font-semibold focus-visible:outline-2 focus-visible:outline-ring">
          Preview article sections
        </summary>
        <p className="mt-3 text-sm text-muted-foreground">
          Unsaved preview of the headings and content below the job overview. Your official job
          title, application link and structured data are unchanged.
        </p>
        {articleSections.length ? (
          <div className="mt-4 space-y-6">
            <nav aria-label="Article preview contents">
              <ul className="grid gap-2 text-sm sm:grid-cols-2">
                {articleSections.map((section) => (
                  <li key={section.id}>
                    <a
                      href={"#preview-" + section.id}
                      className="text-primary underline underline-offset-2"
                    >
                      {section.title}
                    </a>
                  </li>
                ))}
                {v.apply_link.trim() && (
                  <li>
                    <a href="#preview-apply" className="text-primary underline underline-offset-2">
                      {jobHeading(v.custom_sections, "application_process")}
                    </a>
                  </li>
                )}
              </ul>
            </nav>
            <JobArticleSections sections={articleSections} idPrefix="preview-" />
            {v.apply_link.trim() && (
              <section
                id="preview-apply"
                className="scroll-mt-36 rounded-xl border border-border bg-card p-5 sm:p-6"
              >
                <h2 className="mb-4 break-words text-xl font-semibold tracking-tight">
                  {jobHeading(v.custom_sections, "application_process")}
                </h2>
                <p className="break-words text-sm leading-7">Application link: {v.apply_link}</p>
              </section>
            )}
          </div>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">
            Add article content to see its preview.
          </p>
        )}
      </details>

      <div className="rounded-xl border border-border/70 p-4">
        <h2 className="mb-3 text-sm font-semibold">Visibility & SEO</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Slug (optional)">
            <Input
              value={v.slug ?? ""}
              onChange={(e) => set("slug", slugify(e.target.value))}
              placeholder="auto-generated"
            />
          </Field>
          <Field label="Meta title">
            <Input value={v.meta_title} onChange={(e) => set("meta_title", e.target.value)} />
          </Field>
          <Field label="Meta description">
            <Input
              value={v.meta_description}
              onChange={(e) => set("meta_description", e.target.value)}
            />
          </Field>
        </div>
        <div className="mt-4 flex flex-wrap gap-6">
          <SwitchRow
            label="Published"
            value={v.is_published}
            onChange={(b) => set("is_published", b)}
          />
          <SwitchRow
            label="Featured"
            value={v.is_featured}
            onChange={(b) => set("is_featured", b)}
          />
          <SwitchRow
            label="Trending"
            value={v.is_trending}
            onChange={(b) => set("is_trending", b)}
          />
        </div>
      </div>

      <Button type="submit" size="lg" disabled={submitting}>
        {submitting ? "Saving…" : "Save job"}
      </Button>
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5 text-xs font-medium">
      <span>{label}</span>
      {children}
    </label>
  );
}

function SwitchRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <Switch checked={value} onCheckedChange={onChange} /> {label}
    </label>
  );
}
