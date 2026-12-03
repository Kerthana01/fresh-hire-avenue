import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Briefcase, Calendar, IndianRupee, MapPin } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatDistanceToNow } from "date-fns";
import { CompanyLogo } from "@/components/CompanyLogo";

export interface JobCardData {
  slug: string;
  company_name: string;
  company_logo: string | null;
  job_title: string;
  location: string | null;
  experience: string | null;
  salary: string | null;
  created_at: string;
  is_featured?: boolean;
}

export function JobCard({ job }: { job: JobCardData }) {
  return (
    <Link
      to="/jobs/$slug"
      params={{ slug: job.slug }}
      className="group flex h-full min-w-0 flex-col rounded-xl border border-border bg-card p-5 transition-colors hover:border-primary/40 hover:shadow-[var(--shadow-soft)] sm:p-6"
    >
      <div className="flex items-start gap-4">
        <CompanyLogo name={job.company_name} logo={job.company_logo} size="md" />
        <div className="min-w-0 flex-1">
          <p className="break-words text-sm leading-6 text-muted-foreground">{job.company_name}</p>
          {job.is_featured && (
            <Badge variant="secondary" className="mt-1 font-medium">
              Featured
            </Badge>
          )}
        </div>
      </div>
      <h3 className="mt-4 break-words text-lg font-semibold leading-7 tracking-tight text-foreground group-hover:text-primary">
        {job.job_title}
      </h3>
      <div className="mt-4 flex-1">
        <div className="flex flex-col gap-2.5 text-sm text-muted-foreground">
          {job.location && (
            <span className="flex items-start gap-2">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-words">{job.location}</span>
            </span>
          )}
          {job.experience && (
            <span className="flex items-start gap-2">
              <Briefcase className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-words">{job.experience}</span>
            </span>
          )}
          {job.salary && (
            <span className="flex items-start gap-2">
              <IndianRupee className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-words">{job.salary}</span>
            </span>
          )}
        </div>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
          {formatDistanceToNow(new Date(job.created_at), { addSuffix: true })}
        </span>
        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
          View Job <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </span>
      </div>
    </Link>
  );
}
