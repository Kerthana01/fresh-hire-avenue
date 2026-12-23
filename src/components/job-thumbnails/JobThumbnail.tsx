import { suggestedTemplate, type ThumbnailFacts } from "@/lib/job-thumbnails/model";
import { useJobThumbnail } from "./useJobThumbnail";

export function JobThumbnail({
  facts,
  className = "",
}: {
  facts: ThumbnailFacts;
  className?: string;
}) {
  const { canvasRef, status } = useJobThumbnail(facts, suggestedTemplate(facts), "website", true);
  return (
    <div
      aria-hidden="true"
      className={`relative aspect-video overflow-hidden rounded-xl bg-[#edf2f8] ${className}`}
    >
      <div className="absolute inset-0 flex items-center p-[6%] text-[#132f43]">
        <p className="line-clamp-3 break-words text-xl font-semibold leading-snug">
          {facts.company_name}
        </p>
      </div>
      <canvas
        ref={canvasRef}
        width={1200}
        height={675}
        className={`relative block h-full w-full ${status === "ready" ? "opacity-100" : "opacity-0"}`}
      />
    </div>
  );
}
