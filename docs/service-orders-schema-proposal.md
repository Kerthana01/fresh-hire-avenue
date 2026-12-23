# Phase 2.9.2 — future order-management schema and RLS proposal

Status: architecture proposal for separate approval. No migration, table, policy, gateway request or order is created by Phase 2.9.2A.

## Boundaries and prerequisites

- One hosted-link gateway initially: Razorpay is a sandbox candidate, subject to final approval and merchant eligibility.
- Guest purchase; verified-email private tracking requires a separately approved authentication and transactional-email workflow. Entering an email address or knowing an order reference never establishes ownership.
- Existing six approved offerings, prices and service policies remain authoritative business inputs. A future server-only, versioned catalogue supplies payable quotes; the current development-only browser catalogue is not payment authority.
- Tax treatment, invoicing, legal/business identity, gateway onboarding, operational capacity and secure document handling remain release blockers. Do not create a payable quote while tax treatment or required scope/availability is unresolved.
- No resume/document columns, upload endpoints, storage buckets, payment credentials, OTPs or gateway secrets in these tables. Do not collect LinkedIn passwords. No existing dashboard schema or policies need changing.
- Sandbox records and credentials must be explicitly separated from live processing. Production stays disabled. Only a separately approved development migration may introduce these objects.

## Proposed tables

All tables use UUID primary keys, real event timestamps and bounded fields. Monetary values are integer paise in INR, with positive expected totals and non-negative refunded amounts. Server adapters handle provider-specific units. Reject overflow, unsupported currencies and inconsistent price/tax totals.

| Table                      | Proposed fields and constraints                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `service_orders`           | Unique random public reference; nullable `customer_user_id`; minimal bounded name/email and non-sensitive requirements; service slug/variant; immutable catalogue/version, scope/deliverable/policy snapshots; quote version/expiry; actual acceptance time; base, approved tax treatment/amount and final total; sandbox environment; separate payment and fulfilment status; created/updated timestamps. Do not invent a zero-tax treatment when undecided. Any changed payable quote requires renewed acceptance and expires previous payable links. |
| `service_payment_attempts` | Order FK; gateway/environment; server request idempotency key; expected amount/currency; unique provider link/order/payment identifiers; link expiry; verified status and timestamps. Allow retries as separate attempts, but only one active payable link per order. Keep ambiguous API timeouts unresolved until reconciled, rather than generating another charge path.                                                                                                                                                                              |
| `service_payment_events`   | Gateway/environment plus unique provider event identifier; attempt/order association; payload digest; received/processed timestamps and fixed processing outcome. No raw webhook bodies, secrets or personal information in logs. A separate payment-ID uniqueness rule prevents duplicate fulfilment across differently identified events.                                                                                                                                                                                                             |
| `service_refunds`          | Order/payment FK; unique request/provider refund identifiers; bounded amount/reason code; requested/approved/initiated/confirmed status and timestamps; trusted approving actor. Lock the payment while checking cumulative refunds against the captured amount. A request or API acknowledgement does not establish a completed refund.                                                                                                                                                                                                                |
| `service_order_actions`    | Append-only order audit: action type, actor, actual event time, customer/internal visibility and bounded, validated content. Record scope confirmation, availability confirmation, work commencement, delivery, revision/clarification and cancellation decisions. Keep internal notes and provider details unavailable through customer projections.                                                                                                                                                                                                   |

Foreign keys should restrict accidental financial-record deletion. Proposed account-deletion handling is to retain necessary order history with `customer_user_id` set to NULL, subject to separately approved privacy/legal retention rules. Do not cascade-delete financial history from an auth-account deletion. No account-deletion testing is authorized by this proposal. Existing accounts, roles, categories and all 14 migrations remain untouched.

## RLS and effective privileges

| Actor                            | Access                                                                                                                                                                                                                                          |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Anonymous browser                | No direct table SELECT/INSERT/UPDATE/DELETE. Any future guest checkout operation goes through a bounded, rate-limited server endpoint and a short-lived, server-issued checkout session.                                                        |
| Authenticated customer           | SELECT only their own customer-safe order projection (`customer_user_id = auth.uid()`). Never infer ownership from a browser-supplied email or reference. No direct writes to ownership, quotes, payment state, refunds or audit records.       |
| Verified guest claiming an order | Server binds the order only after proving control of the relevant email and verifying the claim/session. Claim is atomic and cannot overwrite another owner. Details of passwordless Auth account creation and email delivery require approval. |
| Administrator                    | Validated server-side admin role, with audited, narrowly scoped actions. Client `isAdmin`, metadata and hidden buttons are not authorization. Internal notes and provider identifiers stay behind this boundary.                                |
| Payment processor / webhook      | Verified server handler only. No browser key or public database RPC may mark an order paid. Service-role credentials remain server-only.                                                                                                        |

Enable RLS on every table and revoke default PUBLIC/anon mutations. Financial tables and event/refund records have no customer-facing direct access; serve only required status summaries through an authorized projection. For customer-visible actions, require both ownership and customer visibility. RLS filters rows, not columns: use explicit grants and safe projections rather than returning entire rows. Do not rely on a security-definer view that bypasses ownership checks. Every service-role query must independently check authorization because that role bypasses RLS.

Customer cancellation/revision requests and admin changes use server handlers with allowlisted state transitions, field limits, origin/CSRF protection where applicable and transaction/row locking. Requests cannot directly set outcomes. Policies and effective privileges need independent review and two-customer tests before activation.

## Separate state machines

- Payment: pending → authorised → paid/captured; attempts may fail or expire. Refund pending, partial/full refund and dispute states are distinct. Provider authorisation, callback success and bank settlement are not interchangeable with captured payment.
- Fulfilment: scope confirmation → awaiting payment → awaiting information → ready → in progress → delivered → revision/clarification → completed; cancellation follows an approved decision path.
- Required scope confirmation (portfolio) or availability confirmation (guidance), accepted final quote, verified payment and necessary information gate the relevant next steps.
- Late failure events cannot regress a paid order. Duplicate events cannot fulfil twice. Refund requests cannot refund twice. Provider reconciliation resolves missed or ambiguous events.
- Preserve cancellation before work/full-refund policy, fair assessment after commencement, seven-calendar-day revision window from initial delivery (re-delivery neither restarts the window nor blocks remaining included revisions within it), one clarification for resume review, guidance's 24-hour rescheduling notice and 5–7-working-day approved refund initiation. Bank credit timing is not guaranteed.

## Payment and operational controls

Verify signatures against the raw request body using the chosen provider's exact scheme. Check amount, currency, environment and stored order/payment associations before committing a success transition. Persist event deduplication and the business transition atomically before acknowledging processing. Enforce unique constraints and reconcile retries/out-of-order delivery. Never trust redirect parameters, screenshots, UTR text or browser totals.

Use restricted server adapters with test credentials only, origin validation, bounded request bodies and rate limits. Razorpay test/live traffic shares an API hostname, so hostname checks alone cannot establish sandbox mode. No public tracking endpoint may accept reference plus email as authorization. No personal order content in URLs, SSR hydration, browser persistence, analytics, ads, exception reports or general logs. Checkout and private order documents use fresh navigation, noindex and private/no-store caching.

Real sandbox webhooks require a separately approved reachable HTTPS development receiver; localhost alone is insufficient. No tunnel, deployment, transactional-email provider or payment account is introduced now.

## Approval and verification sequence

1. Approve schema, guest identity/claim design, tax/quote rules, retention and effective grants.
2. Separately create/review a development migration; preserve all existing migrations.
3. Test RLS, protected-column writes, cross-owner reads, guest claims and admin authorization.
4. Implement one sandbox gateway adapter with signed synthetic events first; then approved real sandbox callbacks and reconciliation.
5. Test incorrect amount/currency/environment, forged/replayed/out-of-order events, concurrent submits, ambiguous timeouts, refund races and illegal transitions.
6. Approve secure document intake and operational processes before accepting commercial service orders. No live processing follows automatically from passing sandbox tests.
