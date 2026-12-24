import { Link } from "@tanstack/react-router";
import {
  ArrowUpRight,
  Briefcase,
  Calendar,
  GraduationCap,
  IndianRupee,
  MapPin,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatDistanceToNow } from "date-fns";
import { CompanyThumbnail } from "@/components/job-thumbnails/CompanyThumbnail";

export interface JobCardData {
  slug: string;
  company_name: string;
  company_logo: string | null;
  job_title: string;
  location: string | null;
  experience: string | null;
  salary: string | null;
  qualification?: string | null;
  created_at: string;
  is_featured?: boolean;
  last_date?: string | null;
}

export function JobCard({ job }: { job: JobCardData }) {
  return (
    <Link
      to="/jobs/$slug"
      params={{ slug: job.slug }}
      className="group flex h-full min-h-[144px] min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4 transition-[border-color,box-shadow] hover:border-primary/35 hover:shadow-[var(--shadow-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
    >
      <div className="flex min-w-0 items-start gap-3">
        <CompanyThumbnail facts={job} />
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold leading-5 tracking-tight text-foreground group-hover:text-primary [overflow-wrap:anywhere]">
            {job.job_title}
          </h3>
          <p className="mt-0.5 text-[13px] leading-[18px] text-muted-foreground [overflow-wrap:anywhere]">
            {job.company_name}
          </p>
          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs leading-4 text-muted-foreground">
            {job.location && (
              <span className="flex min-w-0 items-start gap-1" title="Location">
                <MapPin className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-words">{job.location}</span>
              </span>
            )}
            {job.experience && (
              <span className="flex min-w-0 items-start gap-1" title="Experience">
                <Briefcase className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-words">{job.experience}</span>
              </span>
            )}
            {job.qualification && (
              <span className="flex min-w-0 items-start gap-1" title="Qualification">
                <GraduationCap className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-words">{job.qualification}</span>
              </span>
            )}
            {job.salary && (
              <span className="flex min-w-0 items-start gap-1" title="Salary">
                <IndianRupee className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-words">{job.salary}</span>
              </span>
            )}
          </div>
        </div>
      </div>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-xs leading-4 text-muted-foreground">
            <Calendar className="h-3 w-3" aria-hidden="true" />
            {formatDistanceToNow(new Date(job.created_at), { addSuffix: true })}
          </span>
          {job.is_featured && (
            <Badge variant="secondary" className="px-1.5 py-0 text-[10px] font-medium leading-4">
              Featured
            </Badge>
          )}
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-semibold leading-4 text-primary">
          View Job <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      </div>
    </Link>
  );
}
