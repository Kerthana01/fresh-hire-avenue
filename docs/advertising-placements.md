# Manual advertising and optional Auto Ads preparation

Live AdSense, analytics and external reporting remain disabled. No provider script, iframe, preconnect, queue, impression, ad request, overlay or account change is introduced. `ads.txt` is unchanged. This is not AdSense approval or a production launch.

## Manual layouts

### Actual-page local visual review

On the strict loopback development host, restored anonymous sessions and verified administrators
may see compact, non-interactive placeholders on allowlisted public pages. Other authenticated
sessions remain excluded. This exception never permits live advertising in authenticated sessions.
Unknown/loading sessions, query-string pages, errors, empty feeds and protected documents remain excluded.
Only validated job-list `sort` and positive `page` navigation values may be retained for inert
previews; free-text searches, filters, duplicate keys and arbitrary query parameters remain excluded.
The live query-string exclusion is unchanged.

Local feed previews show one space for 1–7 actual cards, two for 8–15, and three for 16 or more.
The homepage uses two separated content boundaries, plus one after a nonempty company section.
Local article previews insert up to three spaces only between complete sections: normally 180 words
apart with at least 60 words remaining; articles shorter than 360 words need at least 60 words on
each side, or 20 on each side for a brief article under 120 words. Articles under 360 words are
limited to one compact space. A single-section or shorter
article has no placement. These are visual-review heuristics,
not live-unit sizing, policy approval or guarantees of future advertising eligibility.

Administrators may review inert placements in unpublished blog previews. Article approval,
attribution, publication dates, production availability, indexing and sitemap gates are unchanged.
Anonymous visitors cannot see placements in unpublished blog drafts. SSR emits no placeholder
before browser and session restoration. Shared spaces reserve approximately 104–128px with
theme-aware borders and no controls, provider requests or tracking.

### Retained live-content prerequisites

At most three distinct numbered placements are planned per content page. The first retains its existing configuration key; second and third use `:2` / `:3` suffixes. Every slot requires its own verified manual unit ID before any future release. No publisher or slot ID is invented.

| Page | Format and position | Conservative live-content density rule |
| --- | --- | --- |
| Homepage | In-feed-style space after job sections; display spaces after companies and career resources | One per six distinct published job cards rendered across the two job sections, capped at three; duplicates count once |
| Job/company listings | In-feed, after groups of six cards, spanning the grid | At least two actual cards remain after the final placement; 8 / 14 / 20 cards permit 1 / 2 / 3 spaces |
| Published job description | In-article between complete body sections | At least 450 words and two nonempty sections between spaces, plus at least 200 remaining words; no ad after the last section or at Apply controls |
| Reviewed published blog article | In-article between complete sections | Same article rule, plus explicit publication/review approval; current seven unpublished drafts remain ad-free |

These are Career Alerts layout heuristics, not Google article-count, word-count or approval requirements. Counts use current rendered content, not total database matches. Query-string, loading, empty, error, unknown-session and authenticated contexts remain ineligible for live advertising. No blank grid row is retained when a placement is hidden. Live advertising remains hard-disabled even when prerequisites are satisfied.

The local-only `/advertising-preview` page demonstrates all three inert formats with fictional explanatory content. It is unlisted, noindex, unavailable in production and not an advertising-eligible route. Responsive reserved dimensions use theme tokens for light and dark modes. Placeholders have no click targets or focus stops.

## Optional official Auto Ads

Vignette, Anchor and Side Rail each have separate off-by-default configuration. Their global release lock is false; the runtime contains no provider loader. Account settings, page exclusions and essential-action review must each be independently verified before any future release. Auto Ads and manual placement caps are separate; overlay traffic and density still need a separate launch decision.

Recommend an initial **10-minute vignette frequency** through the official AdSense account setting, not a custom JavaScript interval. Additional vignette triggers should be disabled and verified at launch because tab return, inactivity and article-end triggers can interrupt users. No account settings were changed here. Do not infer provider behavior from local flags: account controls are the source of truth once separately approved.

The future vignette prerequisite check rejects essential actions, unreviewed destinations and non-allowlisted paths. Apply links and sensitive navigation entries carry Google's `data-google-vignette="false"` attribute. These preparations do not establish live-provider correctness: all protected journeys, account state, consent withdrawal, back/forward restoration, overlay spacing and account exclusions require authenticated/anonymous runtime review before release.

## Privacy and release gates

Live advertising remains excluded from resume tools, salary, dashboard, auth/admin, contact/API, services/enquiries, legal, quizzes, mock interviews, unreviewed content and unknown routes. Inert administrator draft previews are the narrowly scoped local exception described above. Company and article documents retain distinct classes so transitions to/from the original public-content shell create fresh documents. Protected CSP constants are unchanged. No personal fields are sent into eligibility/configuration or provider payloads.

The homepage remains live-ineligible until newsletter inputs are isolated. Search/company input handling and transitions need a production privacy review; their query-string variants are denied already. Interview practice remains excluded. Blog production access/publication/navigation/indexing gates remain false. Current public third-party-script/frame restrictions continue to block advertising even if someone changes a configuration flag.

Server configuration additionally requires explicit AdSense account approval and completed runtime privacy verification; both flags remain false. Pending: low-value-content resolution, publisher ownership, manual units, Google-certified CMP and applicable regional consent, approved production configuration, responsive filled/unfilled-unit measurements, original-content review and runtime privacy verification. The existing floating WhatsApp control must also be checked against filled ad units so it cannot obscure or overlap a clickable advertisement. Contact sending, service commercial shutdown, salary/dashboard release limitations and existing records/migrations are untouched.

## Official references checked 23 December 2026

- [Manual ad/content balance](https://support.google.com/publisherpolicies/answer/11169917)
- [In-feed formats](https://support.google.com/adsense/answer/9189557?hl=en)
- [In-article spacing](https://support.google.com/adsense/answer/9190051)
- [Vignette frequency](https://support.google.com/adsense/answer/13956167?hl=en)
- [Vignette triggers](https://support.google.com/adsense/answer/16531962?hl=en)
- [Protecting individual links](https://support.google.com/adsense/answer/17016693?hl=en)
- [Side rail behavior](https://support.google.com/adsense/answer/16531757?hl=en)
