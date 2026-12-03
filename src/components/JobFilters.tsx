import { useEffect, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { MAX_JOB_SEARCH_LENGTH, type JobFilterValues } from "@/lib/job-search";

interface FilterProps {
  values: JobFilterValues;
  categories: Array<{ slug: string; name: string }>;
  onApply: (values: JobFilterValues) => void;
  onClear: () => void;
}

function FilterForm({
  values,
  categories,
  onApply,
  onClear,
  idPrefix,
}: FilterProps & { idPrefix: string }) {
  const [draft, setDraft] = useState(values);
  useEffect(() => {
    setDraft({
      category: values.category,
      location: values.location,
      experience: values.experience,
    });
  }, [values.category, values.location, values.experience]);

  const unknownCategory =
    draft.category && !categories.some((category) => category.slug === draft.category);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onApply(draft);
      }}
      className="space-y-6"
    >
      <div>
        <label htmlFor={idPrefix + "-category"} className="mb-2 block text-sm font-medium">
          Category
        </label>
        <select
          id={idPrefix + "-category"}
          value={draft.category ?? ""}
          onChange={(event) => setDraft({ ...draft, category: event.target.value || undefined })}
          className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="">All categories</option>
          {unknownCategory && <option value={draft.category}>Unknown category</option>}
          {categories.map((category) => (
            <option key={category.slug} value={category.slug}>
              {category.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={idPrefix + "-location"} className="mb-2 block text-sm font-medium">
          Location text
        </label>
        <Input
          id={idPrefix + "-location"}
          value={draft.location ?? ""}
          maxLength={MAX_JOB_SEARCH_LENGTH}
          onChange={(event) => setDraft({ ...draft, location: event.target.value || undefined })}
          placeholder="For example, Bengaluru"
          className="h-11"
          aria-describedby={idPrefix + "-location-hint"}
        />
        <p
          id={idPrefix + "-location-hint"}
          className="mt-2 text-xs leading-5 text-muted-foreground"
        >
          Matches the location wording in a listing.
        </p>
      </div>
      <div>
        <label htmlFor={idPrefix + "-experience"} className="mb-2 block text-sm font-medium">
          Experience text
        </label>
        <Input
          id={idPrefix + "-experience"}
          value={draft.experience ?? ""}
          maxLength={MAX_JOB_SEARCH_LENGTH}
          onChange={(event) => setDraft({ ...draft, experience: event.target.value || undefined })}
          placeholder="For example, fresher"
          className="h-11"
          aria-describedby={idPrefix + "-experience-hint"}
        />
        <p
          id={idPrefix + "-experience-hint"}
          className="mt-2 text-xs leading-5 text-muted-foreground"
        >
          Matches the stated text, not a numeric years-of-experience range.
        </p>
      </div>
      <div className="space-y-2 border-t border-border pt-5">
        <Button type="submit" className="h-11 w-full">
          Apply filters
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="h-11 w-full"
          onClick={() => {
            setDraft({});
            onClear();
          }}
        >
          Clear filters
        </Button>
      </div>
    </form>
  );
}

export function JobFilters(props: FilterProps) {
  const [open, setOpen] = useState(false);
  const count = [props.values.category, props.values.location, props.values.experience].filter(
    Boolean,
  ).length;
  return (
    <>
      <aside
        aria-label="Job filters"
        className="hidden self-start rounded-xl border border-border bg-card p-5 lg:sticky lg:top-36 lg:block"
      >
        <div className="mb-6 flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-primary" aria-hidden="true" />
          <h2 className="text-base font-semibold">Filters</h2>
        </div>
        <FilterForm {...props} idPrefix="desktop-jobs" />
      </aside>
      <div className="lg:hidden">
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button variant="outline" className="h-11 w-full sm:w-auto">
              <SlidersHorizontal aria-hidden="true" />
              Filters{count > 0 ? " (" + count + ")" : ""}
            </Button>
          </SheetTrigger>
          <SheetContent side="right" className="w-[min(24rem,92vw)] overflow-y-auto">
            <SheetTitle className="mt-6">Filter jobs</SheetTitle>
            <SheetDescription className="mb-6 mt-2">
              Narrow your search using the information supplied in job listings.
            </SheetDescription>
            <FilterForm
              {...props}
              idPrefix="mobile-jobs"
              onApply={(values) => {
                props.onApply(values);
                setOpen(false);
              }}
              onClear={() => {
                props.onClear();
                setOpen(false);
              }}
            />
          </SheetContent>
        </Sheet>
      </div>
    </>
  );
}
