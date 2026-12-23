# Phase 2.9.2C — proposed single-record development test

Status: **single-record test approved by the owner**. Execution awaits private local credential setup and verified browser sessions. Payment integration, final quotation acceptance, commercial and production activation remain disabled.

## Loading diagnosis and correction

The order transport originally required `SUPABASE_SERVICE_ROLE_KEY` before Auth verification or customer-safe RLS reads. The effective local development configuration has the approved URL/reference and publishable key, but no service-role key. This deterministically made the read path unavailable. Standard Vite injects public `VITE_*` configuration; it does not automatically populate the server-only `process.env.SUPABASE_*` settings used by the original module.

The narrow correction permits Auth and owner-scoped reads using the validated public configuration and customer token. Missing server-only public settings use the same development public settings as the browser; explicitly conflicting settings still fail closed. Privileged creation/readback still requires a private server credential. The creation capability requires both the explicit server flag and that credential. No secret or configuration file was changed.

A credential-free local API GET returned the expected sanitized 401, rather than a transport-initialization error. Offline integration tests exercise successful verified-user empty My Orders through the real guarded transport without a service secret. An authenticated browser refresh is still a separate verification; this document does not claim it passed.

## Preconditions before any hosted write

1. Owner approval has been received for the exact fixture and retention of its protected history. Do not broaden it or create another record.
2. Confirm career-alerts-dev / `vaaotbjrtndrtijfsfqs`, migration SHA-256 `f9e3318dc7acbd9eb8a3cd78937da878f0027ac92fc9f48c702170d2603d27ec`, 15 applied migrations, unchanged existing baseline and all five service tables empty. Capture account/profile/category/role fingerprints without printing personal records.
3. Confirm My Orders loads for both existing verified accounts while creation remains disabled. Account A is the only submitting account; Account B is read-only throughout this test.
4. Use the existing **development-only modern secret key** (`SUPABASE_SECRET_KEY`) through the private operator launcher. It loads the key directly into process memory from the pinned CLI; no manual key entry, file, chat message or key output is needed. Never use `VITE_*`, command history, browser storage, screenshots or Git for secret values. Do not reuse an exposed legacy key or the migration CLI's temporary postgres login. Validate the pinned project/configuration and an `apikey`-only development HEAD read before enabling writes. Switching keys does not prove the exposed key has been revoked.
5. Start/restart only the approved Node-based Vite process bound to `127.0.0.1:8080`. The operator-only `SERVICE_ORDER_APPROVED_FIXTURE=fresher-s1` setting restricts requests to the exact Account A fixture. Arm `SERVICE_ORDER_CREATION_ENABLED=true` once, for at most five minutes; the middleware closes it after the first POST response or disconnect, including failures. Do not edit environment files, change permissions or create accounts/keys as part of this plan. Production mode and other origins must remain blocked.

## Proposed single fixture

| Field | Exact proposed value |
|---|---|
| Submitting account | Existing Account A, verified development administrator, acting only as the customer |
| Offering | `resume-creation:fresher` — Fresher Resume Creation |
| Catalogue base | INR 49,900 paise — **₹499** |
| Fictional name | `CA2 Test Customer` |
| Fictional contact | `ca2.fresher.s1@example.invalid` |
| Requirements | `Fictional resume creation test for a software fresher.` |
| Catalogue / policy versions | `services-2026-12-19-v1` / `policies-initial-delivery-v1` |
| Included deliverables | Personalized 1–2 page ATS-friendly resume; professional summary, education, skills and projects; PDF and editable Word formats |
| Delivery / revisions | Existing 2–3 working-day estimate after payment/information prerequisites; two revision rounds within seven calendar days of initial delivery; no delivery clock starts during this test |
| Idempotency | One browser-generated request UUID, captured privately at the first attempt and reused unchanged if reconciliation/retry is approved |

The database generates the actual order UUID/reference. Do not invent them. No real resume, payment details, attachments or calendar booking are involved.

## One controlled submission and independent readback

1. Account A reviews the server-provided ₹499 scope and separately acknowledges scope and fictional data. This is not final quotation consent. Click Submit exactly once. Do not refresh, change accounts or start another intent while confirmation is pending.
2. Capture only sanitized HTTP status, `confirmed`, order UUID, request UUID and generated reference. Success must display **“Service request received — quotation and payment pending”** only after the implementation's independent database readback.
3. Immediately turn off the creation flag by restarting the same local process without it; remove the process-only private credential when no longer needed. Owner-scoped My Orders reads must continue to work. No further POSTs are authorized automatically.
4. In Account A's My Orders, confirm one matching reference, ₹499 catalogue base, draft/unpaid/awaiting-scope states and persistence after refresh. A null payable total must not be shown as a finalized ₹499 charge.
5. Independently inspect the exact record in the approved development SQL Editor/read-only CLI using the captured UUID/request UUID, Account A ownership, and all three fixture markers (offering, fictional contact and requirements). Stop if zero/multiple/mismatched records appear; do not delete, repair or submit another request to make results fit.

Required database evidence:

- Exactly one `service_orders` row; owned by Account A with verified ownership, correct catalogue/policy versions, exact scope/deliverables and 49,900 base paise in INR.
- `environment=sandbox`, `synthetic_only=true`, `quote_version=1`, `quote_state=draft`, `payment_state=unpaid`, `fulfilment_state=awaiting_scope`.
- `tax_treatment=pending`; tax amount, final payable total, accepted timestamp/digest, scope/availability approvals, delivery timestamps and canonical payment association remain NULL; captured/refunded/reserved amounts remain zero and no financial hold is introduced.
- The authenticated initial submission acknowledgement is present, with `finalQuotationAccepted=false`; accepted-quotation history remains empty. Administrator identity/approval must not replace verified customer consent.
- Payment attempts, provider events and refunds remain **zero**.
- Exactly five trigger-created audit rows for this order: initial `quote_state`, `quote_version`, `payment_state`, `fulfilment_state`, `revision_requests`. No contact details or requirements copied to audit rows; no false administrator action attribution.
- All pre-existing categories, accounts, roles and Account B's profile retain their original counts and record fingerprints; all 15 migrations and 12 dashboard policies remain unchanged.

Account switching intentionally uses normal login/logout. Auth activity fields such as `last_sign_in_at` and `updated_at` may therefore advance: record these separately and compare the remaining account identity/configuration fields, rather than incorrectly declaring ordinary session activity to be an account mutation. No email, password, verification, ownership, role or profile change is authorized. Categories, roles and profile contents must still match their full fingerprints exactly.

If an HTTP outcome is uncertain, stop and independently read the database before any retry. An authorized retry may use only the original owner, original fields and original request UUID. Never generate a fresh intent blindly. Memory-only keys do not promise semantic deduplication after refresh.

## Account isolation and privacy

- Account B loads My Orders using its genuine session and sees **zero** Account A requests/references. Knowing the reference is not authorization; there is no public-reference lookup or email-based claim endpoint.
- In one browser, switch A → logout → B → logout → A: expected summaries are 1 → cleared → 0 → cleared → 1. Inspect for old-account flashes or stale results; stop if any cross-account data appears.
- Signed-out access returns a sign-in state/401; no private content may be present in SSR or public page markup.
- Inspect scoped Network/Storage/Console manually where permitted: order fields go only to the same-origin development API; browser Auth requests go only to the approved development project; no ads, analytics, reporting, private URL parameters, persistent form/result storage or personal logs. Existing authentication credential storage is distinct and is not claimed empty.
- Do not bypass browser safety restrictions or request/share credentials. These are future checks, not completed results.

## Retention and closure

The single synthetic unpaid draft and its five audit rows are protected history. **This plan does not authorize deletion, cancellation, trigger bypass, permission changes, account deletion or migration edits.** Retain the clearly labelled record in career-alerts-dev until an explicit financial-record retention/disposition policy and any required cleanup procedure are approved. No arbitrary legal retention period is invented; the working-document 30-day proposal does not apply automatically to order/audit history.

After acceptance, creation stays disabled and a read-only fingerprint of the fixture/audit rows becomes the retained baseline. Before a later test, recheck it rather than modifying or reusing it for another purpose. Both existing authentication accounts, roles and Account B's profile must remain intact; order foreign keys intentionally restrict account deletion.

Expected post-test counts, conditional on an independently verified zero-service-record starting baseline:

| Object | Count |
|---|---:|
| categories / jobs / subscribers / user_roles / auth.users | 10 / 0 / 0 / 3 / 2 |
| user_profiles / saved_jobs / job_applications | 1 / 0 / 0 |
| service_orders | 1 |
| service_payment_attempts / service_payment_events / service_refunds | 0 / 0 / 0 |
| service_order_actions | 5 |
| applied migrations / dashboard policies | 15 / 12 |

The owner has explicitly approved the single fixture, temporary development write gate and protected-history retention. No real payments, final quotation acceptance, service commencement or production activation follow from passing this test.

## Prepared independent read-only query — do not execute a submission

Run this SELECT-only query in the explicitly verified development SQL Editor or pinned CLI read-only mode before and after the separately approved single submission. It does not create, update or delete anything. Before submission expect zero matching fixtures and zero service rows; afterward expect exactly one matching fixture, one total service order and five matching audit rows. Match the returned identifiers/reference to the actual browser receipt. Stop for any other result.

```sql
WITH fixture AS (
  SELECT o.* FROM public.service_orders AS o
  WHERE o.customer_user_id = '88546175-0109-481f-b04e-b3da1a296152'::uuid
    AND o.service_slug = 'resume-creation' AND o.variant_id = 'fresher'
    AND o.contact_name = 'CA2 Test Customer'
    AND o.contact_email = 'ca2.fresher.s1@example.invalid'
    AND o.requirements = 'Fictional resume creation test for a software fresher.'
), audit AS (
  SELECT a.* FROM public.service_order_actions AS a
  JOIN fixture AS o ON a.order_id = o.id
)
SELECT jsonb_build_object(
  'matching_fixtures', (SELECT count(*) FROM fixture),
  'fixture', (SELECT jsonb_agg(jsonb_build_object(
    'id', o.id, 'request_key', o.request_key, 'reference', o.public_reference,
    'catalogue_version', o.catalogue_version, 'policy_version', o.policy_version,
    'scope', o.scope_summary, 'deliverables', o.deliverables,
    'base_paise', o.base_amount_paise, 'currency', o.currency,
    'quote_state', o.quote_state, 'payment_state', o.payment_state,
    'fulfilment_state', o.fulfilment_state,
    'correct_base', o.base_amount_paise = 49900 AND o.currency = 'INR',
    'verified_owner', o.customer_verified_at IS NOT NULL AND EXISTS (
      SELECT 1 FROM auth.users AS u WHERE u.id = o.customer_user_id
        AND u.email_confirmed_at = o.customer_verified_at),
    'pending_draft_only', o.environment = 'sandbox' AND o.synthetic_only
      AND o.quote_version = 1 AND o.quote_state = 'draft'
      AND o.payment_state = 'unpaid' AND o.fulfilment_state = 'awaiting_scope'
      AND o.tax_treatment = 'pending' AND o.tax_amount_paise IS NULL
      AND o.quoted_total_paise IS NULL AND o.accepted_at IS NULL
      AND o.acceptance_digest IS NULL AND o.accepted_quote_history = '[]'::jsonb
      AND o.scope_confirmed_at IS NULL AND o.scope_confirmed_by IS NULL
      AND o.availability_confirmed_at IS NULL AND o.availability_confirmed_by IS NULL
      AND o.canonical_payment_attempt_id IS NULL AND o.captured_paise = 0
      AND o.refund_reserved_paise = 0 AND o.refunded_paise = 0 AND NOT o.financial_hold
      AND o.delivered_at IS NULL AND o.first_delivered_at IS NULL
      AND o.revision_requests = 0,
    'submission_acknowledged', o.policy_snapshot::jsonb #>>
      '{submissionAcknowledgement,scopeAcknowledged}' = 'true',
    'final_quotation_not_accepted', o.policy_snapshot::jsonb #>>
      '{submissionAcknowledgement,finalQuotationAccepted}' = 'false',
    'record_fingerprint', encode(sha256(convert_to(to_jsonb(o)::text, 'UTF8')), 'hex')
  )) FROM fixture AS o),
  'matching_audit_rows', (SELECT count(*) FROM audit),
  'audit_state_fields', (SELECT array_agg(state_field ORDER BY state_field) FROM audit),
  'audit_system_creation_only', (SELECT bool_and(
    action_code = 'created' AND source_table = 'service_orders'
      AND actor_kind = 'system' AND admin_actor_id IS NULL) FROM audit),
  'counts', jsonb_build_object(
    'service_orders', (SELECT count(*) FROM public.service_orders),
    'service_payment_attempts', (SELECT count(*) FROM public.service_payment_attempts),
    'service_payment_events', (SELECT count(*) FROM public.service_payment_events),
    'service_refunds', (SELECT count(*) FROM public.service_refunds),
    'service_order_actions', (SELECT count(*) FROM public.service_order_actions),
    'categories', (SELECT count(*) FROM public.categories),
    'jobs', (SELECT count(*) FROM public.jobs),
    'subscribers', (SELECT count(*) FROM public.subscribers),
    'user_roles', (SELECT count(*) FROM public.user_roles),
    'auth_users', (SELECT count(*) FROM auth.users),
    'user_profiles', (SELECT count(*) FROM public.user_profiles),
    'saved_jobs', (SELECT count(*) FROM public.saved_jobs),
    'job_applications', (SELECT count(*) FROM public.job_applications),
    'applied_migrations', (SELECT count(*) FROM supabase_migrations.schema_migrations),
    'dashboard_policies', (SELECT count(*) FROM pg_catalog.pg_policies
      WHERE schemaname = 'public' AND tablename IN
        ('user_profiles', 'saved_jobs', 'job_applications'))
  )
) AS synthetic_request_readback;
```

The fixture hash covers only the identified order. Take separate aggregate fingerprints for categories, roles and the preserved profile; compare stable account fields as described above. The readback query's counts alone are not a substitute for those integrity comparisons or genuine-session isolation checks.
