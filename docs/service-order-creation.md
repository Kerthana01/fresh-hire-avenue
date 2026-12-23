# Phase 2.9.2C — development-only service requests

## Temporarily deactivated

Professional Career Services are currently disabled in development and production. Homepage cards and navigation are hidden; all `/career-services` pages and service-order/payment API namespaces return 404 before authentication or database processing. This master gate overrides the retained setup and testing instructions below, including operator write flags. Do not arm a submission window or create orders while it is disabled.

The catalogue, checkout, order implementation and commercial policy drafts are retained for future development. All 15 migrations, service-order tables and existing records remain unchanged. Production payments remain disabled. Reactivation requires separate approval.

This implementation creates authenticated synthetic **unpaid drafts**, not bookings, accepted payable quotations or payments. Production access stays blocked. No hosted orders were created during implementation.

## Local review

- Checkout: `http://127.0.0.1:8080/career-services/checkout`
- My Orders: `http://127.0.0.1:8080/career-services/orders`
- Existing development login: `/auth?returnTo=%2Fcareer-services%2Fcheckout`

Use the existing Node-based Vite server and approved development configuration. The two existing verified development accounts are allowlisted in the server-only authentication module. Do not create accounts or enter real customer information.

### Current purchasing work

The browser transport now calls native `fetch` through `globalThis`, preserving the browser receiver. Submission shows the specific failing field/acknowledgement and focuses it; the controlled-test catalogue disables creation for Account B rather than inviting a rejected Account A fixture. Explicit fixture rejections stop the client and do not claim an uncertain payment or successful order. These changes do not bypass any server validation, owner checks, write gates or independent readback.

The owner approved a **synthetic sandbox quotation of ₹499 total with ₹0 additional tax**. This is a test assumption only, not production GST treatment, and does not itself accept a customer quotation or update any database row. Razorpay Test Mode has not been set up and no approved HTTPS test-webhook receiver exists. Real test payment, webhook delivery and paid-service progression remain unverified and disabled.

The existing fifteenth migration requires current administrator transaction attribution for top-level financial/fulfilment updates. The current REST draft API cannot establish that SQL transaction context. Payment/order-action endpoints must use a reviewed transaction boundary and a separate, verified customer-consent record rather than impersonating an administrator for customer acceptance. No existing migration or grants have been altered to bypass this requirement. Private file delivery also needs an approved owner-authorized storage/retention implementation; no public storage link or browser service secret is an acceptable substitute.

`SERVICE_ORDER_CREATION_ENABLED` is a server-only, exact-`true` write gate. It is **disabled by default**. No environment files were changed. Keep it disabled until a separate synthetic-fixture plan is approved. Missing server credentials/configuration produce a sanitized unavailable state, not a fallback to fictional persistence. Catalogue and My Orders requests may read the development project after sign-in; pressing the local Check preview details button does not submit the form.

Auth and owner-scoped reads require only the validated development public configuration and customer token; they do not require a service-role credential. Missing server-only public settings use the pinned browser public configuration, with explicit conflicting settings still rejected. Draft creation additionally requires the private server credential and explicit write flag. See `service-order-testing-plan.md` for the separately gated one-record plan and retained-audit requirements.

The booking server now reads a modern `SUPABASE_SECRET_KEY` (`sb_secret_…`), never a browser-prefixed setting. Privileged Data API requests send it only in `apikey`; customer Auth/RLS requests retain the publishable key and genuine customer JWT in `Authorization`. The old `SUPABASE_SERVICE_ROLE_KEY` is not a fallback. Missing, malformed or legacy credentials leave the creation gate closed. Moving the application to a modern key does not itself revoke a previously exposed key; retirement of that credential remains a separate required owner action.

For the approved hosted test, the private operator launcher loads the existing development secret directly from the pinned CLI into server process memory, without displaying or writing it. `SERVICE_ORDER_APPROVED_FIXTURE=fresher-s1` additionally restricts submission to Account A and the exact approved fictional name, contact, service and requirements. The local operator gate permits one POST attempt, then removes the secret and disables further creation. No environment file changes, final quotation consent, payment or production activation are involved.

## Server contract

- GET `/api/service-orders/catalogue`: authenticated server catalogue, versioned scope/policies and independent write-gate status.
- GET `/api/service-orders`: the signed-in owner's 20 most recent safe summaries, plus an honest `hasMore` indicator. No arbitrary owner selector.
- POST `/api/service-orders`: exact validated fields, synthetic `.invalid` contact, acknowledgement and request UUID. No client-controlled ownership, price, tax, approval, quote status or payment state.

All endpoints require development mode and the exact loopback origin. Requests use verified Auth user lookup, the existing-account allowlist, verified email, strict origin/content-type validation, actual streamed byte limits and bounded execution. Errors never reflect submitted fields, database details or credentials. The bounded in-process rate limiter is a development safeguard, not a production distributed limiter.

The server supplies all six approved prices, deliverables, timelines, revision allowances and policy versions. Database constraints remain a second independent boundary. Customer ownership and verification timestamp come from verified authentication. No authentication-account or profile changes are made.

Only one INSERT is attempted per handler invocation. A confirmed receipt requires an independent owner-scoped readback matching the requested identity, complete draft scope, catalogue price, policy snapshot and pending financial states. Duplicate UUIDs use the existing database uniqueness rule; another owner's collision gives a generic conflict. A duplicate insert race converges on the same owner record. An uncertain transport response never triggers an automatic second INSERT.

## Customer acknowledgement versus final acceptance

An authenticated customer must explicitly acknowledge the server-provided scope and confirm fictional data. This initial submission acknowledgement is stored in the draft's versioned `policy_snapshot`, with `finalQuotationAccepted: false`. It is not the final quotation consent record, does not make the quote payable and is not a legally claimed customer signature.

New rows remain `quote_state=draft`, `payment_state=unpaid`, `fulfilment_state=awaiting_scope`, `tax_treatment=pending`, with no accepted timestamp or payable total. Portfolio scope and guidance availability are not approved by creation. Every final quotation still needs verified customer consent bound to the actual version, amounts and policies; administrator approval must never substitute for that consent. No final-acceptance endpoint or privileged administrator transaction transport is implemented here.

## Privacy and lifecycle

Checkout and My Orders use the isolated service document shell. Native entry/return anchors preserve fresh documents. All responses and APIs are private/no-store, noindex and no-referrer. The checkout CSP allows only same-origin APIs and the exact approved development Supabase authentication origin; embedding, forms, workers, advertising and reporting remain blocked. Other career-tool CSPs are unchanged.

Private fields/results stay outside SSR, URLs, persistent query caches, Local Storage, Session Storage, IndexedDB and logs. Existing authentication credential storage is reused separately; this does not promise an entirely empty browser storage inspection. Logout, account switching and page exit cancel pending client work and clear local state. Late responses, including old-session 401s, cannot overwrite or sign out the new account.

Clear removes local draft references; it cannot undo a server write. Clearing an uncertain request blocks another local submission until reload. Ambiguous retries retain the original payload and UUID. Refresh loses that memory-only UUID: inspect My Orders before creating another intent. A fresh UUID is a separate request; semantic duplicate detection across reloads is not claimed.

Stored financial history is protected from deletion. Hosted fixture creation and any cleanup/retention approach require separate approval. No automatic cleanup, account deletion or retention enforcement has been introduced.

## Verification and remaining release work

Offline tests exercise all six offers, validation, pricing/ownership forgery, verified-account restrictions, idempotency races, confirmed readback, stale/unknown outcomes, owner RLS credential use, sanitized errors, account switching and private documents. Builds and static checks do not establish actual browser privacy or hosted API correctness.

Remaining work: approved synthetic hosted fixtures, authenticated browser review, runtime network/storage inspection, complete history browsing, final customer-consent design, trusted administrator transactions, tax/invoicing, gateway onboarding, secure document handling, retention/account-deletion policies and production activation. No migrations, payment integrations or commercial activation are included. All previous dashboard, Salary Calculator, blog/editorial, advertising/CMP and production SEO release restrictions remain in effect.
