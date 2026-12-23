import { ChartNoAxesCombined, Code2, Headset, Route, TrendingUp } from "lucide-react";
import { suggestedTemplate, type ThumbnailFacts } from "@/lib/job-thumbnails/model";

const styles = {
  it: { background: "bg-[#edf2f8]", icon: Code2 },
  freshers: { background: "bg-[#e8f6ee]", icon: TrendingUp },
  finance: { background: "bg-[#f4f1e8]", icon: ChartNoAxesCombined },
  support: { background: "bg-[#e8f3f1]", icon: Headset },
  internships: { background: "bg-[#f1eef7]", icon: Route },
};

// Compact HTML/SVG presentation only. The high-resolution Canvas studio is unchanged.
export function CompanyThumbnail({ facts }: { facts: ThumbnailFacts }) {
  const { background, icon: Icon } = styles[suggestedTemplate(facts)];
  return (
    <div
      aria-hidden="true"
      className={`relative h-[76px] w-[100px] shrink-0 overflow-hidden rounded-lg border border-black/[0.04] p-2.5 text-[#132f43] ${background}`}
    >
      <p className="relative line-clamp-3 text-[12px] font-semibold leading-[13px] tracking-tight [overflow-wrap:anywhere]">
        {facts.company_name}
      </p>
      <Icon className="absolute bottom-1.5 right-2 h-4 w-4 text-[#07865d]" strokeWidth={1.7} />
    </div>
  );
}
