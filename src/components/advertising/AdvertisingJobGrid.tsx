import { Fragment, type ComponentProps } from "react";
import { JobCard } from "@/components/JobCard";
import { AdSlot } from "./AdSlot";
import { previewFeedBreaks } from "@/lib/advertising/placements";

export function AdvertisingJobGrid({
  jobs,
  placement,
}: {
  jobs: ComponentProps<typeof JobCard>["job"][];
  placement: "job-results" | "company-content";
}) {
  const breaks = previewFeedBreaks(jobs.length);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {jobs.map((job, index) => (
        <Fragment key={job.slug}>
          <JobCard job={job} />
          {breaks
            .filter((entry) => entry.afterItem === index)
            .map((entry) => (
              <AdSlot
                key={entry.position}
                className="md:col-span-2"
                placement={placement}
                position={entry.position}
                content={{
                  status: "ready",
                  substantive: true,
                  itemCount: jobs.length,
                  previewPlacementCount: breaks.length,
                }}
              />
            ))}
        </Fragment>
      ))}
    </div>
  );
}
