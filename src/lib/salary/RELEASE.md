# Salary Calculator release gates

Development-only homepage and navigation access is approved. The card shows
Calculate Your Salary only when DEV is true, PROD is false and MODE is
development. Available-tool status badges are omitted. All entry links use native anchors for fresh documents.
Unknown or conflicting modes do not enable these entries.

Production direct requests return HTTP 404; only the exact loopback development origin is allowed.
Production homepage/navigation activation remains disabled. The calculator stays
noindex and excluded from the sitemap. Existing restrictive CSP, browser-only
calculations and isolated document handling remain unchanged.

## Pending before production release

- Official government calculator comparison using Income-tax Act 2025 and Tax
  Year 2026–27, with identical documented assumptions for both regimes. Official
  outputs have not been captured or verified; independent arithmetic and engine
  tests do not replace this comparison.
- Completion of outstanding runtime privacy checks: Network, Storage, Console,
  URL contents, third-party exclusions and fresh-document transitions. Earlier
  scoped observations do not establish that the remaining checks passed.
- Actual browser verification of Reset, including cleared salary inputs, results,
  errors, confirmations and advanced-section state.
- Actual browser verification of dark mode, chart readability, contrast and
  switching back to light mode.
- Separate approval for production activation, indexing and sitemap inclusion.

These checks are deferred, not passed. Browser automation must not be retried in
violation of the existing safety stop. Offline activation tests verify rendering
and release gates only; they are not runtime browser privacy verification.
