import { blogEditorialProfile } from "@/content/blog/editorial";

export function EditorialAttribution({ compact = false }: { compact?: boolean }) {
  const { name, designation, biography } = blogEditorialProfile;
  if (compact)
    return (
      <p className="text-xs leading-6 text-muted-foreground">
        Editorial responsibility: {name} · {designation}. Content approval pending.
      </p>
    );

  return (
    <aside
      aria-label="Editorial responsibility"
      className="mb-8 max-w-4xl rounded-xl border border-border bg-card p-5 text-sm leading-7"
    >
      <h2 className="font-semibold text-foreground">Editorial responsibility</h2>
      <p className="mt-2 font-semibold text-foreground">{name}</p>
      <p className="text-primary">{designation}</p>
      <p className="mt-3 text-muted-foreground">{biography}</p>
      <p className="mt-3 border-t border-border pt-3 text-muted-foreground">
        Editorial responsibility is distinct from sole authorship. Approval of this attribution
        format does not confirm personal review or content approval of this article.
      </p>
    </aside>
  );
}
