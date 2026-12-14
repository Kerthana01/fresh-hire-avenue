import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { localServiceNavigationAllowed } from "@/lib/services/release";
import { serviceOfferings } from "@/lib/services/catalogue";
import { ServiceCard } from "./ServiceCard";

export function ProfessionalServicesSection() {
  if (!localServiceNavigationAllowed(import.meta.env)) return null;
  return (
    <section id="professional-services" className="border-y border-primary/15 bg-secondary/25">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">
              Optional paid support · Development preview
            </p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">
              Professional Career Services
            </h2>
            <p className="mt-4 text-sm leading-7 text-muted-foreground">
              Human-delivered support for your resume, profile, portfolio and next career step.
              These six owner-approved offerings are separate from free job applications and free
              career tools.
            </p>
          </div>
          <Button asChild variant="outline" className="min-h-11 shrink-0">
            <Link to="/career-services">
              Explore Services <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>
        <div className="mt-7 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {serviceOfferings().map(({ service, variant, key }) => (
            <ServiceCard key={key} service={service} variant={variant} />
          ))}
        </div>
        <p className="mt-5 text-xs leading-6 text-muted-foreground">
          Enquiries are free. Prices and navigation are development-only previews. Written scope and
          quotation must be accepted before payment; commercial activation, bookings, payments and
          uploads remain disabled.
        </p>
      </div>
    </section>
  );
}
