# Job thumbnails: local generation and optional persistence

## Implemented without database or storage changes

The existing `jobs` schema contains `company_logo` but no thumbnail URL or template field. Repository migrations contain no job-image bucket or upload policies, and the current job form has no image upload workflow. Hosted storage configuration has not been inspected or changed.

The studio draws original geometric backgrounds from existing job facts. Compact website thumbnails show only the company name and a small category illustration, with no Career Alerts branding or extra text. Social posters retain the approved local Career Alerts logo and the supplied company, title, location and experience. Five templates and two export sizes are available. PNG and WebP downloads are generated in browser memory; no image upload, external image source, new API, persistent browser storage or third-party service is used.

Public job cards, details and related cards draw the same images using an automatically suggested template. Templates describe visual styles, not verified job categories. Missing facts are omitted. The normal accessible job text, application links, existing company logos and SEO remain intact. SSR and Canvas failures show a reserved-size text fallback. The renderer is lazy-loaded and offscreen cards wait until near the viewport.

Admin template choices are temporary and affect local previews/downloads only. They are **not persisted** when saving or editing a job. The default public image is reconstructed from the saved facts. No company-logo field, JSON section or unrelated column is repurposed. Existing records are not backfilled.

## Separate approval required for persistent choices and public raster URLs

1. Add a nullable, constrained `thumbnail_template` field to `jobs` if custom choices must survive save/refresh. Continue deriving automatic choices for existing rows. Review whether image-version metadata is needed.
2. For reusable public WebP/PNG and social share previews, review an image-only Supabase Storage bucket, admin-only object writes, bounded size/dimensions, MIME and byte-level validation, server-controlled object paths and safe replacement/deletion. Public assets must contain only already-published job facts. Draft-job images require private storage and controlled access.
3. Review a nullable public thumbnail object reference, trusted URL derivation, object ownership, publish/unpublish lifecycle and orphan cleanup. Never accept arbitrary remote image URLs or overwrite company logos. Decide retention and cache invalidation before implementation.
4. Add image upload/readback, authorization, unpublished-image exclusion and cleanup tests. Only then change the admin save payload, generated database types, social metadata or sitemap image data.

No migration, bucket, permission, dependency or record change is part of the local studio implementation. These proposals require separate approval.
