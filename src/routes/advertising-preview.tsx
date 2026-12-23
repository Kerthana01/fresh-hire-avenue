import { createFileRoute, notFound } from "@tanstack/react-router";
import { AdPlaceholder } from "@/components/advertising/AdPlaceholder";
import { isLocalPreview, autoAdvertisingConfig } from "@/lib/advertising/config";

export const Route = createFileRoute("/advertising-preview")({
  beforeLoad: ({ location }) => {
    const url = new URL(location.href, "http://127.0.0.1:8080");
    if (
      !isLocalPreview(import.meta.env, url.hostname) ||
      url.protocol !== "http:" ||
      url.port !== "8080"
    )
      throw notFound();
  },
  head: () => ({
    meta: [
      { title: "Local advertising layout review | Career Alerts" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdvertisingPreview,
});

function AdvertisingPreview() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <p className="text-xs font-semibold uppercase tracking-widest text-primary">
        Development review only
      </p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
        Advertising layout preview
      </h1>
      <p className="mt-4 max-w-3xl text-sm leading-7 text-muted-foreground">
        These three inert spaces demonstrate manual ad formats. This page contains fictional layout
        examples, sends no advertising requests and creates no impressions or clicks. It is excluded
        from production and public navigation.
      </p>
      {(["display", "in-feed", "in-article"] as const).map((format, index) => (
        <section key={format} className="mt-12 border-t border-border pt-8">
          <h2 className="text-xl font-semibold">
            {format === "display"
              ? "Between public content sections"
              : format === "in-feed"
                ? "Between groups of published listings"
                : "Between substantial article sections"}
          </h2>
          <p className="mt-3 text-sm leading-7 text-muted-foreground">
            Eligible local pages show up to three compact placeholders based on existing content.
            Administrators can also review them in unpublished editorial previews. Empty, error,
            sensitive and free-text search pages remain excluded. Articles keep complete sections
            between spaces. These visual previews do not change the stricter live advertising
            requirements or approve a draft for publication.
          </p>
          <AdPlaceholder format={format} position={index === 0 ? 1 : index === 1 ? 2 : 3} />
        </section>
      ))}
      <aside className="rounded-2xl border border-primary/15 bg-secondary/40 p-6">
        <h2 className="text-lg font-semibold">Optional official Auto Ads — disabled</h2>
        <p className="mt-3 text-sm leading-7 text-muted-foreground">
          Vignette, Anchor and Side Rail formats have independent disabled settings. The recommended
          vignette frequency is {autoAdvertisingConfig.vignette.frequencyMinutes} minutes, to be
          configured and verified in the AdSense account after separate release approval. No overlay
          is simulated here.
        </p>
      </aside>
    </div>
  );
}
