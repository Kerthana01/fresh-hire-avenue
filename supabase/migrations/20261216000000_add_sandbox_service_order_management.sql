-- PHASE 2.9.2B: LOCAL REVIEW CANDIDATE ONLY. DO NOT APPLY WITHOUT SEPARATE APPROVAL.
-- PostgreSQL 17+. Verify career-alerts-dev / vaaotbjrtndrtijfsfqs independently
-- before any future execution. A database named postgres is NOT project identity.
-- Five new sandbox/synthetic-only tables; no seed data, gateway adapter, public
-- mutation RPC, guest claim endpoint, passwordless auth, bucket or live payment.
-- Existing tables, policies, roles, defaults and functions are not replaced.
-- All creation and postconditions are one atomic DO statement, like the existing
-- dashboard migration. No COMMIT inside a CLI-managed migration transaction.
--
-- REVIEW NOTES:
-- * Money: integer paise, INR, 1..100000000 technical ceiling; current approved
--   catalogue bases are enforced. No GST rate is invented. Pending tax => no total.
-- * Accepted quote history contains only bounded scope/policy/price snapshots,
--   never contact details. A revision increments quote_version, clears acceptance
--   and decisions, and requires all links/outcomes/refunds to be reconciled first.
-- * Financial child writes increment the parent financial_revision under a row
--   lock. This serializes READ COMMITTED work and forces stale REPEATABLE READ /
--   SERIALIZABLE writers to abort rather than accepting stale aggregate sums.
-- * A captured attempt is immutable. Additional captures are separate rows linked
--   to the original link attempt; they quarantine the order until fully refunded.
-- * Reserved/submitted/unknown/succeeded refunds ALL consume refund capacity.
-- * Future workers must atomically claim creating -> dispatching (links) or
--   reserved -> submitted (refunds), with an expected-state WHERE and RETURNING,
--   BEFORE external calls. A crash is reconciled, never blindly dispatched again.
--   request_key is stable per operation; order request_key prevents double-submit
--   order creation. Provider API idempotency support must be verified separately.
-- * Retention and account deletion are NOT approved. RESTRICT deliberately blocks
--   auth-user deletion where these new records refer to it; there is no cascade,
--   anonymisation, retention timer or cleanup job. Resolve policy before release.
-- * verified customer ownership may be assigned only at initial server creation
--   after genuine session verification; never from email/reference. It cannot be
--   changed later. Guest claiming remains disabled (no token or claim function).
-- * service_role is a trusted server capability, not administrator authentication.
--   Future handlers MUST verify actual admin sessions before passing actor UUIDs,
--   and verify gateway signatures/API results before recording financial evidence.
--   SQL evidence digests/markers do not themselves verify a gateway signature.
--   A future server transaction must also record event completion in the same
--   transaction as financial effects; separate REST requests are not atomic.
--   That transaction transport/dispatcher is not implemented by this migration.
-- * No real customer data is authorised. synthetic_only is a release constraint,
--   not an automatic detector of personal information. No raw payloads/free-form
--   provider metadata are stored. Future logging/retention controls need approval.
--   Contact email is restricted to .invalid for sandbox fixtures. This must not
--   be relaxed without separate approval for real customer processing.
-- SECURITY CORRECTION / TRUSTED SERVER TRANSACTION BOUNDARY:
-- The future server must verify the actual administrator session, derive its
-- actor UUID (never from submitted JSON), and use ONE explicit database transaction:
--   BEGIN;
--   SELECT set_config('career_alerts.service_admin_actor', <verified UUID>, true),
--          set_config('career_alerts.service_admin_action', <fresh random UUID>, true),
--          set_config('career_alerts.service_admin_xid', pg_current_xact_id()::text, true);
--   -- guarded administrative DML, then COMMIT / ROLLBACK
-- These are transaction-local settings, bound to the current xid. They attest a
-- trusted server action, not client authentication. A service key alone, an old
-- last_admin_actor, or a previous connection's settings are NOT an admin action.
-- Separate PostgREST requests cannot establish this boundary. No setter RPC or
-- guest-claim endpoint is introduced here. All helpers remain non-executable by
-- browser/service API roles; triggers are their only application entry point.
-- Persist each verified provider observation first, without raw payloads. Apply
-- its financial effect in a transaction: its immutable binding is consumed by
-- the row trigger exactly once. Digest/timestamp fields alone authorise nothing.
-- Delayed/contradictory refund observations are retained; observed successes are
-- never subtracted. Overcommit is recorded as an exception and blocks dispatch.
-- OWNER-APPROVED REVISION POLICY: seven calendar days from initial delivery.
-- Re-delivery does not restart the window or block remaining included revisions
-- within that original window. Clarification/revision allowances remain unchanged.
-- The initial delivery clock is trigger-managed and is never reset by re-delivery
-- or quotation edits. Calendar arithmetic uses Asia/Kolkata, independent of a
-- caller's session time zone. No new end-of-day or working-day policy is invented.
-- * Proposed runtime tests: two genuine customer sessions + anon/admin; protected
--   columns/views; quote revision/acceptance; concurrent link creation; ambiguous
--   creation/reconciliation; replay/out-of-order events; wrong/late/extra captures;
--   concurrent pending refunds; failed-unknown refund reconciliation; immutable
--   audit/history; REPEATABLE READ serialization; no cross-order associations.
--   Use rollback-only tests where possible. Committed concurrency fixtures need
--   separately approved cleanup/retention handling; this file provides no purge.
--   Static inspection is NOT PostgreSQL execution, RLS or concurrency proof.
-- RECONCILIATION / LOCK CONTRACT:
-- A BEFORE STATEMENT gate serialises writes to these five sandbox objects before
-- tuple locks, including nested trigger writes. This intentionally trades write
-- throughput for a simple consistent lock order. Future server transactions MUST
-- take the same advisory transaction lock before any explicit SELECT FOR UPDATE:
--   SELECT pg_advisory_xact_lock(hashtextextended('career_alerts.service_orders.sandbox.v1', 0));
-- Do not acquire other application locks first. No network call while holding it.
-- Unmatched verified receipts retain a NULL order association and an event-only
-- audit entry. Their immutable receipt may be resolved only by a separately stored,
-- freshly verified API observation, exact economic identity and current admin
-- transaction. No rebinding/deleting the original evidence or manual hold clearing.
-- Every consumed provider refund identity has one unique immutable ledger anchor,
-- including failures, extra objects and contradictory outcomes. A losing claim
-- rolls back its effect, leaving the separately committed receipt for review.

DO $service_order_migration$
BEGIN

DO $preflight$
BEGIN
  IF current_user <> 'postgres' OR current_setting('server_version_num')::integer < 170000 THEN
    RAISE EXCEPTION 'Expected postgres migration execution on PostgreSQL 17+';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'service_role')
    OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'anon')
    OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'authenticated') THEN
    RAISE EXCEPTION 'Required existing API roles are missing';
  END IF;
  IF pg_catalog.to_regclass('auth.users') IS NULL
    OR pg_catalog.to_regclass('public.user_roles') IS NULL THEN
    RAISE EXCEPTION 'Required identity and administrator-role sources are missing';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_namespace WHERE nspname = 'service_order_private')
    OR EXISTS (SELECT 1 FROM pg_catalog.pg_class c
      JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname IN (
        'service_orders', 'service_payment_attempts', 'service_payment_events',
        'service_refunds', 'service_order_actions', 'customer_service_orders')) THEN
    RAISE EXCEPTION 'Order-management object already exists; independent review required';
  END IF;
END;
$preflight$;

CREATE SCHEMA service_order_private AUTHORIZATION postgres;
REVOKE ALL ON SCHEMA service_order_private FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE public.service_orders (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  public_reference text NOT NULL DEFAULT
    ('CA-' || pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', '')),
  request_key uuid NOT NULL,
  environment text NOT NULL DEFAULT 'sandbox' CHECK (environment = 'sandbox'),
  synthetic_only boolean NOT NULL DEFAULT true CHECK (synthetic_only),
  customer_user_id uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
  customer_verified_at timestamptz,
  contact_name text CHECK (contact_name IS NULL OR
    (char_length(contact_name) BETWEEN 1 AND 100 AND btrim(contact_name) <> '')),
  contact_email text CHECK (contact_email IS NULL OR
    (char_length(contact_email) BETWEEN 3 AND 254 AND contact_email !~ '[[:cntrl:][:space:]]'
      AND contact_email ~ '^[^@]+@[^@]+\.invalid$')),
  requirements text CHECK (requirements IS NULL OR char_length(requirements) <= 1000),
  service_slug text NOT NULL,
  variant_id text NOT NULL,
  catalogue_version text NOT NULL CHECK (char_length(catalogue_version) BETWEEN 1 AND 80),
  quote_version integer NOT NULL DEFAULT 1 CHECK (quote_version BETWEEN 1 AND 32),
  quote_state text NOT NULL DEFAULT 'draft'
    CHECK (quote_state IN ('draft', 'accepted', 'expired', 'withdrawn')),
  scope_summary text NOT NULL CHECK (char_length(scope_summary) BETWEEN 1 AND 1000),
  deliverables text[] NOT NULL CHECK (
    pg_catalog.array_ndims(deliverables) = 1 AND pg_catalog.cardinality(deliverables) BETWEEN 1 AND 20
    AND pg_catalog.array_position(deliverables, NULL) IS NULL),
  delivery_min_days smallint,
  delivery_max_days smallint,
  revision_kind text,
  revision_rounds smallint,
  revision_window_days smallint NOT NULL DEFAULT 7 CHECK (revision_window_days = 7),
  session_minutes smallint,
  policy_version text NOT NULL CHECK (char_length(policy_version) BETWEEN 1 AND 80),
  policy_snapshot text NOT NULL CHECK (char_length(policy_snapshot) BETWEEN 1 AND 8000),
  base_amount_paise integer NOT NULL CHECK (base_amount_paise BETWEEN 1 AND 100000000),
  currency text NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  tax_treatment text NOT NULL DEFAULT 'pending' CHECK (tax_treatment IN
    ('pending', 'approved_no_additional_tax', 'approved_exclusive', 'approved_inclusive')),
  tax_amount_paise integer CHECK (tax_amount_paise BETWEEN 0 AND 100000000),
  quoted_total_paise integer CHECK (quoted_total_paise BETWEEN 1 AND 100000000),
  tax_approved_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
  tax_approved_at timestamptz,
  scope_confirmed_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
  scope_confirmed_at timestamptz,
  availability_confirmed_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
  availability_confirmed_at timestamptz,
  accepted_at timestamptz,
  acceptance_digest text CHECK (acceptance_digest ~ '^[0-9a-f]{64}$'),
  quote_expires_at timestamptz,
  accepted_quote_history jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (
    pg_catalog.jsonb_typeof(accepted_quote_history) = 'array'
    AND pg_catalog.jsonb_array_length(accepted_quote_history) <= 32
    AND pg_catalog.pg_column_size(accepted_quote_history) <= 1048576),
  payment_state text NOT NULL DEFAULT 'unpaid' CHECK (payment_state IN
    ('unpaid', 'paid', 'refund_pending', 'partially_refunded', 'refunded', 'review_required')),
  fulfilment_state text NOT NULL DEFAULT 'awaiting_scope' CHECK (fulfilment_state IN
    ('awaiting_scope', 'awaiting_payment', 'awaiting_information', 'ready',
      'in_progress', 'delivered', 'revision_requested', 'completed', 'cancelled')),
  necessary_information_at timestamptz,
  delivered_at timestamptz,
  first_delivered_at timestamptz,
  revision_requests smallint NOT NULL DEFAULT 0 CHECK (revision_requests BETWEEN 0 AND 2),
  canonical_payment_attempt_id uuid,
  captured_paise bigint NOT NULL DEFAULT 0 CHECK (captured_paise >= 0),
  refund_reserved_paise bigint NOT NULL DEFAULT 0 CHECK (refund_reserved_paise >= 0),
  refunded_paise bigint NOT NULL DEFAULT 0 CHECK (refunded_paise >= 0),
  financial_hold boolean NOT NULL DEFAULT false,
  financial_revision bigint NOT NULL DEFAULT 0 CHECK (financial_revision >= 0),
  refund_reconciliation_required boolean NOT NULL DEFAULT false,
  refund_overcommit_paise bigint NOT NULL DEFAULT 0 CHECK (refund_overcommit_paise >= 0),
  last_admin_actor uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
  last_admin_action uuid,
  last_admin_xid text,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  CONSTRAINT service_orders_reference UNIQUE (public_reference),
  CONSTRAINT service_orders_request UNIQUE (request_key),
  CONSTRAINT service_orders_reference_format CHECK (public_reference ~ '^CA-[0-9a-f]{32}$'),
  CONSTRAINT service_orders_owner_verification CHECK (
    (customer_user_id IS NULL) = (customer_verified_at IS NULL)),
  CONSTRAINT service_orders_catalogue CHECK (
    CASE
      WHEN service_slug = 'resume-creation' AND variant_id = 'fresher' THEN
        base_amount_paise = 49900 AND delivery_min_days = 2 AND delivery_max_days = 3
        AND revision_kind = 'revision' AND revision_rounds = 2 AND session_minutes IS NULL
      WHEN service_slug = 'resume-creation' AND variant_id = 'experienced' THEN
        base_amount_paise = 99900 AND delivery_min_days = 3 AND delivery_max_days = 4
        AND revision_kind = 'revision' AND revision_rounds = 2 AND session_minutes IS NULL
      WHEN service_slug = 'resume-review' AND variant_id = 'standard' THEN
        base_amount_paise = 29900 AND delivery_min_days = 1 AND delivery_max_days = 2
        AND revision_kind = 'clarification' AND revision_rounds = 1 AND session_minutes IS NULL
      WHEN service_slug = 'linkedin-optimization' AND variant_id = 'standard' THEN
        base_amount_paise = 49900 AND delivery_min_days = 2 AND delivery_max_days = 3
        AND revision_kind = 'revision' AND revision_rounds = 2 AND session_minutes IS NULL
      WHEN service_slug = 'portfolio-development' AND variant_id = 'standard' THEN
        base_amount_paise = 199900 AND delivery_min_days = 5 AND delivery_max_days = 7
        AND revision_kind = 'revision' AND revision_rounds = 2 AND session_minutes IS NULL
      WHEN service_slug = 'career-guidance' AND variant_id = 'standard' THEN
        base_amount_paise = 39900 AND delivery_min_days IS NULL AND delivery_max_days IS NULL
        AND revision_kind IS NULL AND revision_rounds IS NULL AND session_minutes = 30
      ELSE false
    END IS TRUE),
  CONSTRAINT service_orders_tax_arithmetic CHECK (
    CASE WHEN tax_treatment = 'pending' THEN
      tax_amount_paise IS NULL AND quoted_total_paise IS NULL
      AND tax_approved_by IS NULL AND tax_approved_at IS NULL
    ELSE tax_amount_paise IS NOT NULL AND quoted_total_paise IS NOT NULL
      AND tax_approved_by IS NOT NULL AND tax_approved_at IS NOT NULL AND
      CASE tax_treatment
        WHEN 'approved_no_additional_tax' THEN tax_amount_paise = 0 AND quoted_total_paise = base_amount_paise
        WHEN 'approved_exclusive' THEN quoted_total_paise::bigint = base_amount_paise::bigint + tax_amount_paise::bigint
        WHEN 'approved_inclusive' THEN quoted_total_paise = base_amount_paise AND tax_amount_paise <= base_amount_paise
        ELSE false END
    END),
  CONSTRAINT service_orders_acceptance CHECK (quote_state <> 'accepted' OR
    (contact_name IS NOT NULL AND contact_email IS NOT NULL
      AND accepted_at IS NOT NULL AND acceptance_digest IS NOT NULL AND quote_expires_at IS NOT NULL
      AND quote_expires_at > accepted_at AND tax_treatment <> 'pending'
      AND scope_confirmed_by IS NOT NULL AND scope_confirmed_at IS NOT NULL
      AND (service_slug <> 'career-guidance' OR
        (availability_confirmed_by IS NOT NULL AND availability_confirmed_at IS NOT NULL)))),
  CONSTRAINT service_orders_draft_acceptance CHECK (quote_state <> 'draft' OR
    (accepted_at IS NULL AND acceptance_digest IS NULL)),
  CONSTRAINT service_orders_refund_totals CHECK (refunded_paise <= refund_reserved_paise
    AND refund_overcommit_paise >= greatest(0::bigint, refund_reserved_paise - captured_paise)
    AND ((refund_reserved_paise <= captured_paise AND refund_overcommit_paise = 0) OR
      (financial_hold AND refund_reconciliation_required)))
);

CREATE TABLE public.service_payment_attempts (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.service_orders(id) ON DELETE RESTRICT,
  quote_version integer NOT NULL CHECK (quote_version BETWEEN 1 AND 32),
  gateway text NOT NULL DEFAULT 'razorpay' CHECK (gateway = 'razorpay'),
  environment text NOT NULL DEFAULT 'sandbox' CHECK (environment = 'sandbox'),
  attempt_kind text NOT NULL DEFAULT 'link' CHECK (attempt_kind IN ('link', 'additional_capture')),
  origin_attempt_id uuid,
  request_key uuid NOT NULL,
  status text NOT NULL DEFAULT 'creating' CHECK (status IN
    ('creating', 'dispatching', 'active', 'authorised', 'unknown', 'failed', 'expired', 'cancelled', 'captured')),
  dispatch_started_at timestamptz,
  state_revision bigint NOT NULL DEFAULT 0 CHECK (state_revision >= 0),
  transition_evidence_id uuid,
  expected_amount_paise integer NOT NULL CHECK (expected_amount_paise BETWEEN 1 AND 100000000),
  currency text NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  provider_link_id text CHECK (char_length(provider_link_id) BETWEEN 1 AND 160),
  link_expires_at timestamptz,
  provider_payment_id text CHECK (char_length(provider_payment_id) BETWEEN 1 AND 160),
  captured_amount_paise integer CHECK (captured_amount_paise BETWEEN 1 AND 100000000),
  captured_at timestamptz,
  capture_verified_at timestamptz,
  verification_source text CHECK (verification_source IN ('verified_webhook', 'verified_gateway_api')),
  verification_digest text CHECK (verification_digest ~ '^[0-9a-f]{64}$'),
  capture_disposition text NOT NULL DEFAULT 'none' CHECK (capture_disposition IN ('none', 'primary', 'unexpected')),
  terminal_verified_at timestamptz,
  terminal_verification_digest text CHECK (terminal_verification_digest ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  CONSTRAINT service_attempts_id_order UNIQUE (id, order_id),
  CONSTRAINT service_attempts_request UNIQUE (gateway, environment, request_key),
  CONSTRAINT service_attempts_payment UNIQUE (gateway, environment, provider_payment_id),
  CONSTRAINT service_attempts_origin FOREIGN KEY (origin_attempt_id, order_id)
    REFERENCES public.service_payment_attempts(id, order_id) ON DELETE RESTRICT,
  CONSTRAINT service_attempts_kind CHECK (
    (attempt_kind = 'link' AND origin_attempt_id IS NULL)
    OR (attempt_kind = 'additional_capture' AND origin_attempt_id IS NOT NULL
      AND provider_link_id IS NULL AND status = 'captured' AND capture_disposition = 'unexpected')),
  CONSTRAINT service_attempts_capture CHECK (
    CASE WHEN status = 'captured' THEN provider_payment_id IS NOT NULL
      AND captured_amount_paise IS NOT NULL AND captured_at IS NOT NULL
      AND capture_verified_at IS NOT NULL AND verification_source IS NOT NULL
      AND verification_digest IS NOT NULL AND capture_disposition <> 'none'
    ELSE provider_payment_id IS NULL AND captured_amount_paise IS NULL AND captured_at IS NULL
      AND capture_verified_at IS NULL AND capture_disposition = 'none' END)
);

CREATE UNIQUE INDEX service_attempts_one_active_link ON public.service_payment_attempts(order_id)
  WHERE attempt_kind = 'link' AND status IN ('creating', 'dispatching', 'active', 'authorised', 'unknown');
CREATE UNIQUE INDEX service_attempts_unique_link ON public.service_payment_attempts(gateway, environment, provider_link_id)
  WHERE provider_link_id IS NOT NULL;
CREATE UNIQUE INDEX service_attempts_one_primary_capture ON public.service_payment_attempts(order_id, quote_version)
  WHERE capture_disposition = 'primary';
CREATE INDEX service_attempts_order_history ON public.service_payment_attempts(order_id, created_at, id);

ALTER TABLE public.service_orders ADD CONSTRAINT service_orders_canonical_attempt
  FOREIGN KEY (canonical_payment_attempt_id, id)
  REFERENCES public.service_payment_attempts(id, order_id) ON DELETE RESTRICT;

CREATE TABLE public.service_payment_events (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  gateway text NOT NULL DEFAULT 'razorpay' CHECK (gateway = 'razorpay'),
  environment text NOT NULL DEFAULT 'sandbox' CHECK (environment = 'sandbox'),
  provider_event_id text NOT NULL CHECK (char_length(provider_event_id) BETWEEN 1 AND 160),
  event_type text NOT NULL CHECK (event_type IN
    ('link_updated', 'payment_authorised', 'payment_captured', 'payment_failed',
      'refund_updated', 'dispute_reported', 'unrecognised')),
  payload_sha256 text NOT NULL CHECK (payload_sha256 ~ '^[0-9a-f]{64}$'),
  signature_verified_at timestamptz NOT NULL,
  observed_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  observed_expires_at timestamptz,
  verification_source text NOT NULL DEFAULT 'verified_webhook'
    CHECK (verification_source IN ('verified_webhook', 'verified_gateway_api')),
  evidence_purpose text NOT NULL DEFAULT 'observation' CHECK (evidence_purpose IN ('observation', 'reconciliation')),
  target_kind text CHECK (target_kind IN ('attempt', 'refund')),
  target_id uuid,
  target_revision bigint CHECK (target_revision >= 0),
  expected_state text CHECK (char_length(expected_state) BETWEEN 1 AND 50),
  result_state text CHECK (char_length(result_state) BETWEEN 1 AND 50),
  request_key uuid,
  amount_paise integer CHECK (amount_paise BETWEEN 1 AND 100000000),
  currency text NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  provider_object_id text CHECK (char_length(provider_object_id) BETWEEN 1 AND 160),
  related_provider_id text CHECK (char_length(related_provider_id) BETWEEN 1 AND 160),
  observed_outcome text CHECK (observed_outcome IN ('succeeded', 'failed', 'not_created', 'confirmed')),
  consumed_at timestamptz,
  consumed_xid text,
  applied_target_revision bigint CHECK (applied_target_revision >= 0),
  refund_identity_anchor boolean NOT NULL DEFAULT false,
  reconciles_event_id uuid REFERENCES public.service_payment_events(id) ON DELETE RESTRICT,
  reconciliation_root_id uuid REFERENCES public.service_payment_events(id) ON DELETE RESTRICT,
  superseded_by uuid REFERENCES public.service_payment_events(id) ON DELETE RESTRICT,
  reconciled_at timestamptz,
  reconciled_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
  reconciled_action uuid,
  reconciled_xid text,
  order_id uuid REFERENCES public.service_orders(id) ON DELETE RESTRICT,
  payment_attempt_id uuid,
  status text NOT NULL DEFAULT 'received' CHECK (status IN
    ('received', 'processing', 'processed', 'ignored', 'quarantined')),
  outcome_code text CHECK (outcome_code IN
    ('applied', 'duplicate_effect', 'no_financial_change', 'unknown_reference',
      'amount_mismatch', 'unexpected_capture', 'manual_review', 'unsupported_event', 'reconciled_evidence')),
  processed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  CONSTRAINT service_events_provider_event UNIQUE (gateway, environment, provider_event_id),
  CONSTRAINT service_events_attempt FOREIGN KEY (payment_attempt_id, order_id)
    REFERENCES public.service_payment_attempts(id, order_id) ON DELETE RESTRICT,
  CONSTRAINT service_events_mapping CHECK (payment_attempt_id IS NULL OR order_id IS NOT NULL),
  CONSTRAINT service_events_binding CHECK (CASE WHEN target_kind IS NULL THEN
    target_id IS NULL AND target_revision IS NULL AND expected_state IS NULL AND result_state IS NULL
      AND request_key IS NULL AND consumed_at IS NULL AND consumed_xid IS NULL
    ELSE target_id IS NOT NULL AND target_revision IS NOT NULL AND expected_state IS NOT NULL
      AND result_state IS NOT NULL AND request_key IS NOT NULL AND amount_paise IS NOT NULL
      AND order_id IS NOT NULL AND observed_outcome IS NOT NULL END),
  CONSTRAINT service_events_consumption CHECK ((consumed_at IS NULL) = (consumed_xid IS NULL)
    AND (consumed_at IS NULL) = (applied_target_revision IS NULL)
    AND (consumed_at IS NULL OR status = 'processed')),
  CONSTRAINT service_events_refund_anchor CHECK (NOT refund_identity_anchor OR
    ((target_kind = 'refund') IS TRUE AND provider_object_id IS NOT NULL AND consumed_at IS NOT NULL)),
  CONSTRAINT service_events_reconciliation CHECK (CASE WHEN superseded_by IS NULL THEN
    reconciled_at IS NULL AND reconciled_by IS NULL AND reconciled_action IS NULL AND reconciled_xid IS NULL
    ELSE superseded_by <> id AND reconciled_at IS NOT NULL AND reconciled_by IS NOT NULL
      AND ((consumed_at IS NULL AND status = 'ignored' AND outcome_code = 'reconciled_evidence')
        OR (consumed_at IS NOT NULL AND status = 'processed' AND reconciles_event_id IS NOT NULL
          AND verification_source = 'verified_gateway_api' AND evidence_purpose = 'reconciliation'))
      AND reconciled_action IS NOT NULL AND reconciled_xid IS NOT NULL END),
  CONSTRAINT service_events_root CHECK ((reconciles_event_id IS NULL) = (reconciliation_root_id IS NULL)
    AND (reconciliation_root_id IS NULL OR reconciliation_root_id <> id)),
  CONSTRAINT service_events_source CHECK (reconciles_event_id IS NULL OR
    (reconciles_event_id <> id AND evidence_purpose = 'reconciliation' AND verification_source = 'verified_gateway_api')),
  CONSTRAINT service_events_completion CHECK (
    CASE WHEN status IN ('processed', 'ignored') THEN processed_at IS NOT NULL AND outcome_code IS NOT NULL
    ELSE processed_at IS NULL END)
);
CREATE INDEX service_events_order_history ON public.service_payment_events(order_id, created_at, id);
CREATE INDEX service_events_pending ON public.service_payment_events(status, created_at, id)
  WHERE status IN ('received', 'processing', 'quarantined');
CREATE INDEX service_events_effect ON public.service_payment_events(target_kind, target_id, provider_object_id)
  WHERE consumed_at IS NOT NULL;
CREATE UNIQUE INDEX service_events_refund_owner ON public.service_payment_events(gateway, environment, provider_object_id)
  WHERE refund_identity_anchor;

ALTER TABLE public.service_payment_attempts ADD CONSTRAINT service_attempts_transition_evidence
  FOREIGN KEY (transition_evidence_id) REFERENCES public.service_payment_events(id) ON DELETE RESTRICT;

CREATE TABLE public.service_refunds (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.service_orders(id) ON DELETE RESTRICT,
  payment_attempt_id uuid NOT NULL,
  gateway text NOT NULL DEFAULT 'razorpay' CHECK (gateway = 'razorpay'),
  environment text NOT NULL DEFAULT 'sandbox' CHECK (environment = 'sandbox'),
  request_key uuid NOT NULL,
  amount_paise integer NOT NULL CHECK (amount_paise BETWEEN 1 AND 100000000),
  currency text NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  reason_code text NOT NULL CHECK (reason_code IN
    ('before_work_cancellation', 'completed_work_assessment', 'business_cancellation',
      'service_correction', 'unexpected_capture', 'payment_reconciliation')),
  approved_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  approved_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  status text NOT NULL DEFAULT 'reserved' CHECK (status IN
    ('reserved', 'submitted', 'unknown', 'succeeded', 'failed', 'cancelled', 'review_required')),
  state_revision bigint NOT NULL DEFAULT 0 CHECK (state_revision >= 0),
  transition_evidence_id uuid REFERENCES public.service_payment_events(id) ON DELETE RESTRICT,
  dispatch_started_at timestamptz,
  observed_success_paise bigint NOT NULL DEFAULT 0 CHECK (observed_success_paise >= 0),
  reconciliation_required boolean NOT NULL DEFAULT false,
  approved_action uuid NOT NULL,
  approved_xid text NOT NULL,
  provider_refund_id text CHECK (char_length(provider_refund_id) BETWEEN 1 AND 160),
  verified_at timestamptz,
  verification_digest text CHECK (verification_digest ~ '^[0-9a-f]{64}$'),
  verification_outcome text CHECK (verification_outcome IN ('succeeded', 'failed', 'not_created', 'confirmed')),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  CONSTRAINT service_refunds_attempt FOREIGN KEY (payment_attempt_id, order_id)
    REFERENCES public.service_payment_attempts(id, order_id) ON DELETE RESTRICT,
  CONSTRAINT service_refunds_request UNIQUE (gateway, environment, request_key),
  CONSTRAINT service_refunds_provider UNIQUE (gateway, environment, provider_refund_id),
  CONSTRAINT service_refunds_verification CHECK (
    CASE WHEN status = 'succeeded' THEN provider_refund_id IS NOT NULL
      AND verified_at IS NOT NULL AND verification_digest IS NOT NULL AND verification_outcome = 'succeeded'
    WHEN status = 'failed' THEN verified_at IS NOT NULL AND verification_digest IS NOT NULL
      AND verification_outcome IS NOT NULL AND
      ((verification_outcome = 'failed' AND provider_refund_id IS NOT NULL)
        OR (verification_outcome = 'not_created' AND provider_refund_id IS NULL))
    WHEN status = 'review_required' THEN reconciliation_required
      AND verified_at IS NOT NULL AND verification_digest IS NOT NULL AND verification_outcome IS NOT NULL
    WHEN status = 'submitted' THEN verification_outcome IS NULL OR verification_outcome = 'confirmed'
    ELSE verification_outcome IS NULL END IS TRUE),
  CONSTRAINT service_refunds_review CHECK ((status = 'review_required') = reconciliation_required)
);
CREATE INDEX service_refunds_capture_history ON public.service_refunds(payment_attempt_id, created_at, id);
CREATE INDEX service_refunds_order_history ON public.service_refunds(order_id, created_at, id);

CREATE TABLE public.service_order_actions (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  order_id uuid REFERENCES public.service_orders(id) ON DELETE RESTRICT,
  source_table text NOT NULL CHECK (source_table IN
    ('service_orders', 'service_payment_attempts', 'service_payment_events', 'service_refunds')),
  source_id uuid NOT NULL,
  action_code text NOT NULL CHECK (action_code IN ('created', 'state_changed', 'details_changed')),
  state_field text CHECK (state_field IN
    ('quote_state', 'quote_version', 'payment_state', 'fulfilment_state', 'revision_requests', 'status')),
  previous_state text CHECK (char_length(previous_state) BETWEEN 1 AND 50),
  new_state text CHECK (char_length(new_state) BETWEEN 1 AND 50),
  actor_kind text NOT NULL CHECK (actor_kind IN ('admin', 'system')),
  admin_actor_id uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
  admin_action_id uuid,
  admin_xid text,
  action_anchor boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  CONSTRAINT service_actions_actor CHECK ((actor_kind = 'admin') = (admin_actor_id IS NOT NULL)
    AND (actor_kind = 'admin') = (admin_action_id IS NOT NULL)
    AND (actor_kind = 'admin') = (admin_xid IS NOT NULL)
    AND (NOT action_anchor OR actor_kind = 'admin')),
  CONSTRAINT service_actions_unmatched CHECK (order_id IS NOT NULL OR source_table = 'service_payment_events')
);
CREATE INDEX service_actions_order_history ON public.service_order_actions(order_id, created_at, id);
CREATE UNIQUE INDEX service_actions_admin_context ON public.service_order_actions(admin_action_id)
  WHERE action_anchor;
CREATE INDEX service_orders_customer_history ON public.service_orders(customer_user_id, created_at, id)
  WHERE customer_user_id IS NOT NULL;
CREATE INDEX service_orders_admin_queue ON public.service_orders(fulfilment_state, payment_state, created_at, id);

-- All helpers live outside the exposed public schema. None is a browser RPC.
CREATE FUNCTION service_order_private.write_gate() RETURNS trigger
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $fn$
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('career_alerts.service_orders.sandbox.v1', 0));
  RETURN NULL;
END;
$fn$;
DO $write_gates$
DECLARE item text;
BEGIN
  FOREACH item IN ARRAY ARRAY['service_orders','service_payment_attempts','service_refunds','service_payment_events','service_order_actions'] LOOP
    EXECUTE pg_catalog.format('CREATE TRIGGER %I BEFORE INSERT OR UPDATE OR DELETE OR TRUNCATE ON public.%I FOR EACH STATEMENT EXECUTE FUNCTION service_order_private.write_gate()', item || '_write_gate', item);
  END LOOP;
END;
$write_gates$;

CREATE FUNCTION service_order_private.assert_admin(actor uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
BEGIN
  IF actor IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.user_roles r WHERE r.user_id = actor AND r.role = 'admin'::public.app_role
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Verified server administrator context required';
  END IF;
END;
$fn$;

CREATE FUNCTION service_order_private.lock_order(target uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
BEGIN
  -- A real write, not just SELECT FOR UPDATE: stale higher-isolation snapshots
  -- must conflict with the updated parent before evaluating child aggregates.
  UPDATE public.service_orders SET financial_revision = financial_revision + 1 WHERE id = target;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = '23503', MESSAGE = 'Order association is invalid';
  END IF;
END;
$fn$;

CREATE FUNCTION service_order_private.current_admin() RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE actor uuid; action_id uuid;
BEGIN
  BEGIN
    actor := NULLIF(pg_catalog.current_setting('career_alerts.service_admin_actor', true), '')::uuid;
    action_id := NULLIF(pg_catalog.current_setting('career_alerts.service_admin_action', true), '')::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Invalid trusted administrator transaction context';
  END;
  IF actor IS NULL OR action_id IS NULL OR
    pg_catalog.current_setting('career_alerts.service_admin_xid', true) IS DISTINCT FROM pg_catalog.pg_current_xact_id()::text THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'A current trusted administrator transaction is required';
  END IF;
  PERFORM service_order_private.assert_admin(actor);
  -- Serialise reuse of an action nonce and bind it to exactly one actor/xid.
  -- This also rejects stale pooled actor/action settings even if only xid was refreshed.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(action_id::text, 0));
  IF EXISTS (SELECT 1 FROM public.service_order_actions a WHERE a.admin_action_id = action_id AND a.action_anchor
    AND (a.admin_xid IS DISTINCT FROM pg_catalog.pg_current_xact_id()::text OR a.admin_actor_id IS DISTINCT FROM actor)) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Administrator action nonce belongs to another transaction or actor';
  END IF;
  RETURN actor;
END;
$fn$;

CREATE FUNCTION service_order_private.refund_identity_claim(evidence public.service_payment_events) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE owner_id uuid;
BEGIN
  IF evidence.target_kind IS DISTINCT FROM 'refund' OR evidence.provider_object_id IS NULL THEN RETURN false; END IF;
  SELECT e.target_id INTO owner_id FROM public.service_payment_events e
    WHERE e.gateway = evidence.gateway AND e.environment = evidence.environment
      AND e.provider_object_id = evidence.provider_object_id AND e.refund_identity_anchor;
  IF owner_id IS NOT NULL AND owner_id IS DISTINCT FROM evidence.target_id THEN
    RAISE EXCEPTION USING ERRCODE = '23505', MESSAGE = 'Provider refund identity already belongs to another logical refund';
  END IF;
  IF EXISTS (SELECT 1 FROM public.service_refunds r WHERE r.gateway = evidence.gateway
    AND r.environment = evidence.environment AND r.provider_refund_id = evidence.provider_object_id
    AND r.id <> evidence.target_id) THEN
    RAISE EXCEPTION USING ERRCODE = '23505', MESSAGE = 'Provider refund identity conflicts with an existing refund';
  END IF;
  -- BEFORE STATEMENT serialisation gives a current READ COMMITTED view. The unique
  -- partial index is also authoritative for a stale higher-isolation snapshot.
  RETURN owner_id IS NULL;
END;
$fn$;

CREATE FUNCTION service_order_private.consume_evidence(evidence_id uuid, kind text, target uuid,
  revision bigint, previous text, following text, target_order uuid, operation_key uuid,
  related_id text) RETURNS public.service_payment_events
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE evidence public.service_payment_events%ROWTYPE;
BEGIN
  SELECT * INTO evidence FROM public.service_payment_events WHERE id = evidence_id FOR UPDATE;
  IF NOT FOUND OR evidence.consumed_at IS NOT NULL OR evidence.status NOT IN ('received', 'processing')
    OR evidence.target_kind IS DISTINCT FROM kind OR evidence.target_id IS DISTINCT FROM target
    OR evidence.target_revision IS DISTINCT FROM revision
    OR evidence.expected_state IS DISTINCT FROM previous OR evidence.result_state IS DISTINCT FROM following
    OR evidence.order_id IS DISTINCT FROM target_order OR evidence.request_key IS DISTINCT FROM operation_key
    OR evidence.related_provider_id IS DISTINCT FROM related_id OR evidence.currency <> 'INR'
    OR evidence.gateway <> 'razorpay' OR evidence.environment <> 'sandbox' THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Fresh unconsumed evidence must match this exact operation, revision and transition';
  END IF;
  UPDATE public.service_payment_events SET status = 'processed', outcome_code = 'applied',
    processed_at = pg_catalog.clock_timestamp(), consumed_at = pg_catalog.clock_timestamp(),
    applied_target_revision = revision + 1,
    refund_identity_anchor = service_order_private.refund_identity_claim(evidence),
    consumed_xid = pg_catalog.pg_current_xact_id()::text WHERE id = evidence.id;
  RETURN evidence;
END;
$fn$;

CREATE FUNCTION service_order_private.validate_reconciliation(proof public.service_payment_events,
  prior public.service_payment_events, applied boolean) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE attempt public.service_payment_attempts%ROWTYPE; refund public.service_refunds%ROWTYPE; revision bigint;
  link_capture boolean;
BEGIN
  PERFORM service_order_private.current_admin();
  link_capture := proof.target_kind = 'attempt' AND proof.event_type = 'payment_captured'
    AND prior.event_type IN ('link_updated','payment_authorised','payment_failed')
    AND prior.provider_object_id IS NOT NULL AND prior.provider_object_id = proof.related_provider_id;
  IF (prior.consumed_at IS NOT NULL AND (prior.reconciles_event_id IS NULL
      OR prior.verification_source <> 'verified_gateway_api' OR prior.evidence_purpose <> 'reconciliation'))
    OR prior.superseded_by IS NOT NULL OR proof.id = prior.id OR proof.reconciles_event_id IS NULL
    OR proof.reconciliation_root_id IS DISTINCT FROM COALESCE(prior.reconciliation_root_id, prior.id)
    OR proof.verification_source <> 'verified_gateway_api' OR proof.evidence_purpose <> 'reconciliation'
    OR proof.signature_verified_at <= prior.signature_verified_at OR proof.created_at <= prior.created_at
    OR proof.gateway <> prior.gateway OR proof.environment <> prior.environment
    OR (proof.event_type <> prior.event_type AND NOT COALESCE(link_capture, false)) OR proof.event_type = 'dispute_reported'
    OR proof.order_id IS NULL OR proof.target_kind IS NULL
    OR (prior.order_id IS NOT NULL AND proof.order_id IS DISTINCT FROM prior.order_id)
    OR (prior.target_kind IS NOT NULL AND ROW(proof.target_kind, proof.target_id, proof.request_key)
      IS DISTINCT FROM ROW(prior.target_kind, prior.target_id, prior.request_key))
    OR (prior.provider_object_id IS NOT NULL AND proof.provider_object_id IS DISTINCT FROM prior.provider_object_id
      AND NOT COALESCE(link_capture, false))
    OR (prior.related_provider_id IS NOT NULL AND proof.related_provider_id IS DISTINCT FROM prior.related_provider_id)
    OR (prior.amount_paise IS NOT NULL AND proof.amount_paise IS DISTINCT FROM prior.amount_paise)
    OR (prior.observed_outcome = 'succeeded' AND proof.observed_outcome IS DISTINCT FROM 'succeeded')
    OR (prior.event_type IN ('payment_captured','refund_updated') AND
      (prior.provider_object_id IS NULL OR prior.amount_paise IS NULL)) THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Reconciliation needs fresh API evidence of the same financial identity and amount';
  END IF;
  IF applied AND (proof.consumed_at IS NULL OR proof.status <> 'processed' OR proof.superseded_by IS NOT NULL) THEN
    RAISE EXCEPTION 'Reconciliation proof must already have a guarded effect';
  END IF;
  revision := CASE WHEN applied THEN proof.applied_target_revision ELSE proof.target_revision END;
  IF proof.target_kind = 'attempt' THEN
    SELECT * INTO STRICT attempt FROM public.service_payment_attempts WHERE id = proof.target_id;
    IF ROW(attempt.order_id, attempt.state_revision, attempt.status, attempt.request_key)
      IS DISTINCT FROM ROW(proof.order_id, revision, proof.result_state, proof.request_key)
      OR (NOT applied AND proof.expected_state IS DISTINCT FROM attempt.status)
      OR (attempt.status = 'captured' AND (proof.event_type <> 'payment_captured'
        OR proof.observed_outcome <> 'succeeded' OR proof.provider_object_id IS DISTINCT FROM attempt.provider_payment_id
        OR proof.amount_paise IS DISTINCT FROM attempt.captured_amount_paise
        OR proof.related_provider_id IS DISTINCT FROM COALESCE(attempt.provider_link_id,
          (SELECT a.provider_link_id FROM public.service_payment_attempts a WHERE a.id = attempt.origin_attempt_id))))
      OR (attempt.status <> 'captured' AND (attempt.status NOT IN ('active','authorised','failed','expired','cancelled')
        OR proof.event_type NOT IN ('link_updated','payment_authorised','payment_failed')
        OR proof.amount_paise IS DISTINCT FROM attempt.expected_amount_paise
        OR proof.provider_object_id IS DISTINCT FROM attempt.provider_link_id
        OR (attempt.status IN ('active','authorised') AND proof.observed_expires_at IS DISTINCT FROM attempt.link_expires_at))) THEN
      RAISE EXCEPTION 'Reconciliation cannot authorise an unrelated or newer payment state';
    END IF;
  ELSE
    SELECT * INTO STRICT refund FROM public.service_refunds WHERE id = proof.target_id;
    SELECT * INTO STRICT attempt FROM public.service_payment_attempts WHERE id = refund.payment_attempt_id;
    IF ROW(refund.order_id, refund.state_revision, refund.status, refund.request_key)
      IS DISTINCT FROM ROW(proof.order_id, revision, proof.result_state, proof.request_key)
      OR (NOT applied AND proof.expected_state IS DISTINCT FROM refund.status)
      OR proof.event_type <> 'refund_updated' OR refund.reconciliation_required
      OR proof.amount_paise IS DISTINCT FROM refund.amount_paise
      OR proof.related_provider_id IS DISTINCT FROM attempt.provider_payment_id
      OR (refund.status = 'succeeded' AND (proof.observed_outcome <> 'succeeded'
        OR refund.observed_success_paise <> refund.amount_paise OR proof.provider_object_id IS DISTINCT FROM refund.provider_refund_id))
      OR (refund.status = 'failed' AND (refund.observed_success_paise <> 0
        OR proof.observed_outcome IS DISTINCT FROM refund.verification_outcome
        OR proof.provider_object_id IS DISTINCT FROM refund.provider_refund_id))
      OR refund.status NOT IN ('succeeded','failed') THEN
      RAISE EXCEPTION 'Reconciliation cannot release unresolved or unrelated refund evidence';
    END IF;
  END IF;
END;
$fn$;

CREATE FUNCTION service_order_private.refund_observed_total(target uuid) RETURNS bigint
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = '' AS $fn$
  SELECT COALESCE(sum(observed.amount), 0)::bigint FROM (
    SELECT e.provider_object_id, max(e.amount_paise)::bigint AS amount
    FROM public.service_payment_events e
    WHERE e.target_kind = 'refund' AND e.target_id = target AND e.consumed_at IS NOT NULL
      AND e.result_state = 'succeeded' AND e.observed_outcome = 'succeeded'
      AND e.provider_object_id IS NOT NULL
    GROUP BY e.provider_object_id
  ) observed;
$fn$;

CREATE FUNCTION service_order_private.revision_window_open(first_delivery timestamptz, requested_at timestamptz) RETURNS boolean
LANGUAGE sql IMMUTABLE SECURITY DEFINER SET search_path = '' AS $fn$
  SELECT first_delivery IS NOT NULL AND requested_at IS NOT NULL AND requested_at >= first_delivery
    AND requested_at <= (((first_delivery AT TIME ZONE 'Asia/Kolkata') + interval '7 days') AT TIME ZONE 'Asia/Kolkata');
$fn$;

CREATE FUNCTION service_order_private.guard_order() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE
  quote_changed boolean;
  new_snapshot jsonb;
  item text;
BEGIN
  FOREACH item IN ARRAY NEW.deliverables LOOP
    IF item IS NULL OR char_length(item) NOT BETWEEN 1 AND 500 OR btrim(item) = '' THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Deliverables must be bounded nonempty text';
    END IF;
  END LOOP;
  IF TG_OP = 'INSERT' THEN
    IF NEW.quote_version <> 1 OR NEW.quote_state <> 'draft' OR NEW.accepted_at IS NOT NULL
      OR NEW.accepted_quote_history <> '[]'::jsonb OR NEW.payment_state <> 'unpaid'
      OR NEW.fulfilment_state <> 'awaiting_scope' OR NEW.financial_revision <> 0
      OR NEW.canonical_payment_attempt_id IS NOT NULL OR NEW.captured_paise <> 0
      OR NEW.refund_reserved_paise <> 0 OR NEW.refunded_paise <> 0 OR NEW.financial_hold
      OR NEW.revision_requests <> 0 OR NEW.delivered_at IS NOT NULL
      OR NEW.tax_treatment <> 'pending' OR NEW.scope_confirmed_by IS NOT NULL
      OR NEW.scope_confirmed_at IS NOT NULL OR NEW.availability_confirmed_by IS NOT NULL
      OR NEW.availability_confirmed_at IS NOT NULL THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Orders must start as unpaid synthetic drafts';
    END IF;
    IF NEW.customer_user_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM auth.users u WHERE u.id = NEW.customer_user_id AND u.email_confirmed_at IS NOT NULL
    ) THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Initial ownership requires a verified identity';
    END IF;
    IF NEW.last_admin_actor IS NOT NULL OR NEW.last_admin_action IS NOT NULL OR NEW.last_admin_xid IS NOT NULL
      OR NEW.first_delivered_at IS NOT NULL THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'New drafts cannot contain previous administrator or delivery attribution';
    END IF;
  ELSE
    IF pg_catalog.pg_trigger_depth() = 1 THEN
      NEW.last_admin_actor := service_order_private.current_admin();
      NEW.last_admin_action := pg_catalog.current_setting('career_alerts.service_admin_action')::uuid;
      NEW.last_admin_xid := pg_catalog.pg_current_xact_id()::text;
    ELSIF ROW(NEW.last_admin_actor, NEW.last_admin_action, NEW.last_admin_xid)
      IS DISTINCT FROM ROW(OLD.last_admin_actor, OLD.last_admin_action, OLD.last_admin_xid) THEN
      RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'System transitions cannot reuse or change administrator attribution';
    END IF;
    IF ROW(NEW.id, NEW.public_reference, NEW.request_key, NEW.environment, NEW.synthetic_only,
      NEW.customer_user_id, NEW.customer_verified_at, NEW.created_at)
      IS DISTINCT FROM ROW(OLD.id, OLD.public_reference, OLD.request_key, OLD.environment, OLD.synthetic_only,
        OLD.customer_user_id, OLD.customer_verified_at, OLD.created_at) THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Order identity and ownership are immutable; guest claiming is disabled';
    END IF;
    IF ROW(NEW.first_delivered_at, NEW.delivered_at, NEW.revision_requests)
      IS DISTINCT FROM ROW(OLD.first_delivered_at, OLD.delivered_at, OLD.revision_requests) THEN
      RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Delivery clocks and revision counts are trigger-managed';
    END IF;
    IF NEW.accepted_quote_history IS DISTINCT FROM OLD.accepted_quote_history THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Accepted quotation history is append-only and trigger-managed';
    END IF;
    IF ROW(NEW.payment_state, NEW.canonical_payment_attempt_id, NEW.captured_paise,
      NEW.refund_reserved_paise, NEW.refunded_paise, NEW.financial_hold, NEW.financial_revision,
      NEW.refund_reconciliation_required, NEW.refund_overcommit_paise)
      IS DISTINCT FROM ROW(OLD.payment_state, OLD.canonical_payment_attempt_id, OLD.captured_paise,
        OLD.refund_reserved_paise, OLD.refunded_paise, OLD.financial_hold, OLD.financial_revision,
        OLD.refund_reconciliation_required, OLD.refund_overcommit_paise)
      AND pg_catalog.pg_trigger_depth() < 2 THEN
      RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Financial summaries are trigger-managed';
    END IF;
    quote_changed := ROW(NEW.service_slug, NEW.variant_id, NEW.catalogue_version, NEW.scope_summary,
      NEW.deliverables, NEW.delivery_min_days, NEW.delivery_max_days, NEW.revision_kind,
      NEW.revision_rounds, NEW.revision_window_days, NEW.session_minutes, NEW.policy_version,
      NEW.policy_snapshot, NEW.base_amount_paise, NEW.currency, NEW.tax_treatment,
      NEW.tax_amount_paise, NEW.quoted_total_paise, NEW.tax_approved_by, NEW.tax_approved_at,
      NEW.scope_confirmed_by, NEW.scope_confirmed_at, NEW.availability_confirmed_by,
      NEW.availability_confirmed_at, NEW.quote_expires_at)
      IS DISTINCT FROM ROW(OLD.service_slug, OLD.variant_id, OLD.catalogue_version, OLD.scope_summary,
        OLD.deliverables, OLD.delivery_min_days, OLD.delivery_max_days, OLD.revision_kind,
        OLD.revision_rounds, OLD.revision_window_days, OLD.session_minutes, OLD.policy_version,
        OLD.policy_snapshot, OLD.base_amount_paise, OLD.currency, OLD.tax_treatment,
        OLD.tax_amount_paise, OLD.quoted_total_paise, OLD.tax_approved_by, OLD.tax_approved_at,
        OLD.scope_confirmed_by, OLD.scope_confirmed_at, OLD.availability_confirmed_by,
        OLD.availability_confirmed_at, OLD.quote_expires_at);
    IF NEW.quote_version <> OLD.quote_version THEN
      PERFORM service_order_private.assert_admin(NEW.last_admin_actor);
      IF NEW.quote_version <> OLD.quote_version + 1 OR NEW.quote_state <> 'draft'
        OR OLD.fulfilment_state NOT IN ('awaiting_scope', 'awaiting_payment', 'cancelled')
        OR EXISTS (SELECT 1 FROM public.service_payment_attempts a WHERE a.order_id = OLD.id
          AND a.status IN ('creating', 'dispatching', 'active', 'authorised', 'unknown'))
        OR OLD.financial_hold OR OLD.captured_paise <> OLD.refunded_paise
        OR OLD.refund_reserved_paise <> OLD.refunded_paise THEN
        RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Quote revision requires reconciled payments, closed links and renewed decisions';
      END IF;
      NEW.payment_state := 'unpaid';
      NEW.accepted_at := NULL;
      NEW.acceptance_digest := NULL;
      NEW.quote_expires_at := NULL;
      NEW.tax_treatment := 'pending';
      NEW.tax_amount_paise := NULL;
      NEW.quoted_total_paise := NULL;
      NEW.tax_approved_by := NULL;
      NEW.tax_approved_at := NULL;
      NEW.scope_confirmed_by := NULL;
      NEW.scope_confirmed_at := NULL;
      NEW.availability_confirmed_by := NULL;
      NEW.availability_confirmed_at := NULL;
      NEW.canonical_payment_attempt_id := NULL;
      NEW.financial_hold := false;
      NEW.fulfilment_state := 'awaiting_scope';
      NEW.necessary_information_at := NULL;
      NEW.delivered_at := NULL;
      NEW.revision_requests := 0;
    ELSE
      IF OLD.accepted_at IS NOT NULL AND (quote_changed
        OR NEW.accepted_at IS DISTINCT FROM OLD.accepted_at
        OR NEW.acceptance_digest IS DISTINCT FROM OLD.acceptance_digest) THEN
        RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Accepted quote snapshots cannot be edited; create a new version';
      END IF;
      IF NEW.quote_state IS DISTINCT FROM OLD.quote_state AND NOT (
        (OLD.quote_state = 'draft' AND NEW.quote_state IN ('accepted', 'withdrawn'))
        OR (OLD.quote_state = 'accepted' AND NEW.quote_state IN ('expired', 'withdrawn'))
      ) THEN
        RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Invalid quotation state transition';
      END IF;
      IF NEW.quote_state = 'withdrawn' AND NEW.quote_state IS DISTINCT FROM OLD.quote_state THEN
        PERFORM service_order_private.assert_admin(NEW.last_admin_actor);
        IF EXISTS (SELECT 1 FROM public.service_payment_attempts a WHERE a.order_id = OLD.id
          AND a.status IN ('creating', 'dispatching', 'active', 'authorised', 'unknown')) THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Close and reconcile payable links before withdrawing a quotation';
        END IF;
      END IF;
      IF NEW.quote_state = 'expired' AND NEW.quote_state IS DISTINCT FROM OLD.quote_state
        AND (OLD.quote_expires_at IS NULL OR OLD.quote_expires_at > pg_catalog.clock_timestamp()) THEN
        RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Quotation expiry has not been reached';
      END IF;
    END IF;
    IF NEW.fulfilment_state IS DISTINCT FROM OLD.fulfilment_state THEN
      PERFORM service_order_private.assert_admin(NEW.last_admin_actor);
      IF NEW.quote_version = OLD.quote_version AND NOT (
        (OLD.fulfilment_state = 'awaiting_scope' AND NEW.fulfilment_state IN ('awaiting_payment', 'cancelled'))
        OR (OLD.fulfilment_state = 'awaiting_payment' AND NEW.fulfilment_state IN ('awaiting_information', 'cancelled'))
        OR (OLD.fulfilment_state = 'awaiting_information' AND NEW.fulfilment_state IN ('ready', 'cancelled'))
        OR (OLD.fulfilment_state = 'ready' AND NEW.fulfilment_state IN ('in_progress', 'cancelled'))
        OR (OLD.fulfilment_state = 'in_progress' AND NEW.fulfilment_state IN ('delivered', 'cancelled'))
        OR (OLD.fulfilment_state = 'delivered' AND NEW.fulfilment_state IN ('revision_requested', 'completed', 'cancelled'))
        OR (OLD.fulfilment_state = 'completed' AND NEW.fulfilment_state = 'revision_requested')
        OR (OLD.fulfilment_state = 'revision_requested' AND NEW.fulfilment_state IN ('in_progress', 'cancelled'))
      ) THEN
        RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Invalid fulfilment state transition';
      END IF;
      IF NEW.fulfilment_state = 'cancelled' AND EXISTS (
        SELECT 1 FROM public.service_payment_attempts a WHERE a.order_id = OLD.id
          AND a.status IN ('creating', 'dispatching', 'active', 'authorised', 'unknown')
      ) THEN
        RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Reconcile or close all in-flight payment links before cancelling the order';
      END IF;
      IF NEW.fulfilment_state = 'awaiting_payment' AND NEW.quote_state <> 'accepted' THEN
        RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Accepted scope and quotation required';
      END IF;
      IF NEW.fulfilment_state IN ('awaiting_information', 'ready', 'in_progress', 'delivered', 'revision_requested', 'completed')
        AND (NEW.payment_state <> 'paid' OR NEW.financial_hold) THEN
        RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Verified unencumbered payment required before service progression';
      END IF;
      IF NEW.fulfilment_state IN ('ready', 'in_progress', 'delivered', 'revision_requested', 'completed')
        AND NEW.necessary_information_at IS NULL THEN
        RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Necessary information prerequisite is incomplete';
      END IF;
      IF NEW.fulfilment_state = 'delivered' THEN
        NEW.delivered_at := pg_catalog.clock_timestamp();
        NEW.first_delivered_at := COALESCE(OLD.first_delivered_at, NEW.delivered_at);
      END IF;
      IF NEW.fulfilment_state = 'revision_requested' THEN
        IF NEW.revision_rounds IS NULL OR OLD.revision_requests >= NEW.revision_rounds
          OR NOT service_order_private.revision_window_open(OLD.first_delivered_at, pg_catalog.clock_timestamp()) THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Revision or clarification allowance/window is unavailable';
        END IF;
        NEW.revision_requests := OLD.revision_requests + 1;
      END IF;
    END IF;
    IF quote_changed OR NEW.last_admin_actor IS DISTINCT FROM OLD.last_admin_actor
      OR NEW.necessary_information_at IS DISTINCT FROM OLD.necessary_information_at THEN
      PERFORM service_order_private.assert_admin(NEW.last_admin_actor);
    END IF;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.quote_version = OLD.quote_version AND OLD.accepted_at IS NULL THEN
    IF ROW(NEW.tax_treatment, NEW.tax_amount_paise, NEW.quoted_total_paise)
      IS DISTINCT FROM ROW(OLD.tax_treatment, OLD.tax_amount_paise, OLD.quoted_total_paise) THEN
      IF NEW.tax_treatment = 'pending' THEN NEW.tax_approved_by := NULL; NEW.tax_approved_at := NULL;
      ELSE NEW.tax_approved_by := service_order_private.current_admin(); NEW.tax_approved_at := pg_catalog.clock_timestamp(); END IF;
    END IF;
    IF NEW.scope_confirmed_at IS DISTINCT FROM OLD.scope_confirmed_at THEN
      IF NEW.scope_confirmed_at IS NULL THEN NEW.scope_confirmed_by := NULL;
      ELSE NEW.scope_confirmed_by := service_order_private.current_admin(); NEW.scope_confirmed_at := pg_catalog.clock_timestamp(); END IF;
    ELSIF ROW(NEW.service_slug, NEW.variant_id, NEW.scope_summary, NEW.deliverables)
      IS DISTINCT FROM ROW(OLD.service_slug, OLD.variant_id, OLD.scope_summary, OLD.deliverables) THEN
      NEW.scope_confirmed_by := NULL; NEW.scope_confirmed_at := NULL;
    END IF;
    IF NEW.availability_confirmed_at IS DISTINCT FROM OLD.availability_confirmed_at THEN
      IF NEW.availability_confirmed_at IS NULL THEN NEW.availability_confirmed_by := NULL;
      ELSE NEW.availability_confirmed_by := service_order_private.current_admin(); NEW.availability_confirmed_at := pg_catalog.clock_timestamp(); END IF;
    ELSIF NEW.service_slug IS DISTINCT FROM OLD.service_slug THEN
      NEW.availability_confirmed_by := NULL; NEW.availability_confirmed_at := NULL;
    END IF;
  END IF;
  IF NEW.quote_state = 'accepted' AND (TG_OP = 'INSERT' OR OLD.quote_state <> 'accepted') THEN
    PERFORM service_order_private.assert_admin(NEW.last_admin_actor);
    IF NEW.tax_treatment = 'pending' OR NEW.quoted_total_paise IS NULL
      OR NEW.contact_name IS NULL OR NEW.contact_email IS NULL
      OR NEW.scope_confirmed_by IS NULL OR NEW.scope_confirmed_at IS NULL
      OR (NEW.service_slug = 'career-guidance' AND
        (NEW.availability_confirmed_by IS NULL OR NEW.availability_confirmed_at IS NULL))
      OR NEW.acceptance_digest IS NULL OR NEW.quote_expires_at IS NULL
      OR NEW.quote_expires_at <= pg_catalog.clock_timestamp() THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Unresolved decisions prevent a payable quotation';
    END IF;
    NEW.accepted_at := pg_catalog.clock_timestamp();
    new_snapshot := pg_catalog.jsonb_build_object(
      'version', NEW.quote_version, 'service', NEW.service_slug, 'variant', NEW.variant_id,
      'catalogue_version', NEW.catalogue_version, 'scope', NEW.scope_summary, 'deliverables', NEW.deliverables,
      'delivery_min_days', NEW.delivery_min_days, 'delivery_max_days', NEW.delivery_max_days,
      'revision_kind', NEW.revision_kind, 'revision_rounds', NEW.revision_rounds,
      'revision_window_days', NEW.revision_window_days, 'revision_window_start', 'initial_delivery',
      'redelivery_restarts_revision_window', false, 'session_minutes', NEW.session_minutes,
      'policy_version', NEW.policy_version, 'policy', NEW.policy_snapshot,
      'base_paise', NEW.base_amount_paise, 'currency', NEW.currency, 'tax_treatment', NEW.tax_treatment,
      'tax_paise', NEW.tax_amount_paise, 'total_paise', NEW.quoted_total_paise,
      'accepted_at', NEW.accepted_at, 'acceptance_digest', NEW.acceptance_digest,
      'expires_at', NEW.quote_expires_at);
    NEW.accepted_quote_history := NEW.accepted_quote_history || pg_catalog.jsonb_build_array(new_snapshot);
  END IF;
  NEW.updated_at := pg_catalog.clock_timestamp();
  RETURN NEW;
END;
$fn$;

CREATE TRIGGER service_orders_guard BEFORE INSERT OR UPDATE ON public.service_orders
  FOR EACH ROW EXECUTE FUNCTION service_order_private.guard_order();

CREATE FUNCTION service_order_private.guard_attempt() RETURNS trigger
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE
  parent public.service_orders%ROWTYPE;
  origin public.service_payment_attempts%ROWTYPE;
  evidence public.service_payment_events%ROWTYPE;
  claim boolean := false;
  fresh_link boolean := false;
  needs_evidence boolean := false;
  previous text := 'absent';
  related text;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    previous := OLD.status;
    IF ROW(NEW.id, NEW.order_id, NEW.quote_version, NEW.gateway, NEW.environment,
      NEW.attempt_kind, NEW.origin_attempt_id, NEW.request_key, NEW.expected_amount_paise,
      NEW.currency, NEW.dispatch_started_at, NEW.state_revision, NEW.created_at)
      IS DISTINCT FROM ROW(OLD.id, OLD.order_id, OLD.quote_version, OLD.gateway, OLD.environment,
        OLD.attempt_kind, OLD.origin_attempt_id, OLD.request_key, OLD.expected_amount_paise,
        OLD.currency, OLD.dispatch_started_at, OLD.state_revision, OLD.created_at) THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Payment attempt identity and revision are trigger-managed';
    END IF;
    IF OLD.status = 'captured' AND (pg_catalog.to_jsonb(NEW) - 'updated_at')
      IS DISTINCT FROM (pg_catalog.to_jsonb(OLD) - 'updated_at') THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Captured payment evidence is immutable';
    END IF;
    IF OLD.provider_link_id IS NOT NULL AND NEW.provider_link_id IS DISTINCT FROM OLD.provider_link_id THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'A provider link identifier cannot be replaced';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
      (OLD.status = 'creating' AND NEW.status IN ('dispatching', 'cancelled', 'captured'))
      OR (OLD.status = 'dispatching' AND NEW.status IN ('active', 'unknown', 'failed', 'captured'))
      OR (OLD.status = 'active' AND NEW.status IN ('authorised', 'unknown', 'expired', 'cancelled', 'captured'))
      OR (OLD.status = 'authorised' AND NEW.status IN ('unknown', 'failed', 'captured'))
      OR (OLD.status = 'unknown' AND NEW.status IN ('active', 'authorised', 'failed', 'expired', 'cancelled', 'captured'))
      OR (OLD.status IN ('failed', 'expired', 'cancelled') AND NEW.status = 'captured')
    ) THEN RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Invalid payment-attempt state transition'; END IF;
    claim := OLD.status = 'creating' AND NEW.status = 'dispatching';
  ELSE
    IF NEW.state_revision <> 0 THEN RAISE EXCEPTION 'New attempts start at revision zero'; END IF;
    fresh_link := NEW.attempt_kind = 'link';
    IF fresh_link AND (NEW.status <> 'creating' OR NEW.dispatch_started_at IS NOT NULL
      OR NEW.provider_link_id IS NOT NULL OR NEW.transition_evidence_id IS NOT NULL) THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Links must begin with an undispatched reservation';
    END IF;
  END IF;
  PERFORM service_order_private.lock_order(NEW.order_id);
  SELECT * INTO STRICT parent FROM public.service_orders WHERE id = NEW.order_id;

  -- Revalidate against the locked CURRENT order both at reservation AND dispatch.
  IF fresh_link OR claim THEN
    IF NEW.quote_version <> parent.quote_version OR parent.quote_state <> 'accepted'
      OR parent.accepted_at IS NULL OR parent.acceptance_digest IS NULL
      OR parent.quote_expires_at IS NULL OR parent.quote_expires_at <= pg_catalog.clock_timestamp()
      OR NEW.expected_amount_paise IS DISTINCT FROM parent.quoted_total_paise
      OR parent.tax_treatment = 'pending' OR parent.scope_confirmed_at IS NULL
      OR (parent.service_slug = 'career-guidance' AND parent.availability_confirmed_at IS NULL)
      OR parent.financial_hold OR parent.refund_reconciliation_required
      OR parent.fulfilment_state NOT IN ('awaiting_scope', 'awaiting_payment')
      OR NOT EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(parent.accepted_quote_history) q
        WHERE (q ->> 'version')::integer = NEW.quote_version
          AND (q ->> 'total_paise')::integer = NEW.expected_amount_paise)
      OR EXISTS (SELECT 1 FROM public.service_payment_attempts a WHERE a.order_id = NEW.order_id AND a.id <> NEW.id
        AND (a.status IN ('creating', 'dispatching', 'active', 'authorised', 'unknown')
          OR (a.status = 'captured' AND a.quote_version = NEW.quote_version))) THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Current payable quotation or dispatch eligibility is invalid';
    END IF;
    IF claim THEN NEW.dispatch_started_at := pg_catalog.clock_timestamp(); END IF;
  END IF;

  IF NEW.attempt_kind = 'additional_capture' THEN
    SELECT * INTO STRICT origin FROM public.service_payment_attempts WHERE id = NEW.origin_attempt_id;
    IF origin.order_id <> NEW.order_id OR origin.attempt_kind <> 'link'
      OR origin.gateway <> NEW.gateway OR origin.environment <> NEW.environment
      OR origin.quote_version <> NEW.quote_version OR origin.expected_amount_paise <> NEW.expected_amount_paise
      OR NEW.status <> 'captured' THEN RAISE EXCEPTION 'Additional capture association is invalid'; END IF;
    related := origin.provider_link_id;
  ELSIF NEW.status = 'captured' THEN related := NEW.provider_link_id;
  END IF;
  IF NEW.status = 'captured' AND related IS NULL THEN RAISE EXCEPTION 'Capture link association must be reconciled first'; END IF;

  needs_evidence := NEW.status IN ('active', 'authorised', 'failed', 'expired', 'cancelled', 'captured')
    AND (TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status
      OR NEW.transition_evidence_id IS DISTINCT FROM OLD.transition_evidence_id
      OR ROW(NEW.provider_link_id, NEW.link_expires_at) IS DISTINCT FROM ROW(OLD.provider_link_id, OLD.link_expires_at));
  IF TG_OP = 'UPDATE' AND OLD.status = 'creating' AND NEW.status = 'cancelled'
    AND OLD.dispatch_started_at IS NULL AND NEW.provider_link_id IS NULL THEN needs_evidence := false; END IF;
  IF needs_evidence THEN
    evidence := service_order_private.consume_evidence(NEW.transition_evidence_id, 'attempt', NEW.id,
      NEW.state_revision, previous, NEW.status, NEW.order_id, NEW.request_key, related);
    IF NEW.status = 'captured' THEN
      IF evidence.event_type <> 'payment_captured' OR evidence.observed_outcome <> 'succeeded'
        OR NEW.provider_payment_id IS DISTINCT FROM evidence.provider_object_id
        OR NEW.captured_amount_paise IS DISTINCT FROM evidence.amount_paise THEN
        RAISE EXCEPTION 'Capture evidence does not match the observed payment';
      END IF;
      NEW.captured_at := evidence.observed_at;
      NEW.capture_verified_at := evidence.signature_verified_at;
    ELSE
      IF evidence.amount_paise <> NEW.expected_amount_paise
        OR evidence.provider_object_id IS DISTINCT FROM NEW.provider_link_id
        OR evidence.event_type NOT IN ('link_updated', 'payment_authorised', 'payment_failed') THEN
        RAISE EXCEPTION 'Link evidence does not match the reserved operation';
      END IF;
      IF NEW.status IN ('active','authorised') AND NEW.link_expires_at IS DISTINCT FROM evidence.observed_expires_at THEN
        RAISE EXCEPTION 'Link expiry must match the verified observation';
      END IF;
      IF previous IN ('unknown', 'dispatching') AND NEW.status IN ('failed', 'expired', 'cancelled')
        AND (evidence.verification_source <> 'verified_gateway_api' OR evidence.evidence_purpose <> 'reconciliation') THEN
        RAISE EXCEPTION 'Ambiguous link closure requires fresh gateway API reconciliation';
      END IF;
      NEW.terminal_verified_at := evidence.signature_verified_at;
      NEW.terminal_verification_digest := evidence.payload_sha256;
    END IF;
    NEW.verification_source := evidence.verification_source;
    NEW.verification_digest := evidence.payload_sha256;
  ELSIF NEW.status IN ('creating', 'dispatching', 'unknown', 'cancelled') THEN
    IF TG_OP = 'UPDATE' AND ROW(NEW.provider_link_id, NEW.link_expires_at)
      IS DISTINCT FROM ROW(OLD.provider_link_id, OLD.link_expires_at) THEN
      RAISE EXCEPTION 'Provider metadata requires transition-bound evidence';
    END IF;
    NEW.transition_evidence_id := NULL;
    NEW.terminal_verified_at := NULL; NEW.terminal_verification_digest := NULL;
    NEW.verification_source := NULL; NEW.verification_digest := NULL;
  END IF;

  IF NEW.status IN ('active', 'authorised') AND (NEW.provider_link_id IS NULL OR NEW.link_expires_at IS NULL
    OR NEW.link_expires_at > parent.quote_expires_at) THEN RAISE EXCEPTION 'Active link bounds are invalid'; END IF;
  IF NEW.status = 'captured' AND (TG_OP = 'INSERT' OR OLD.status <> 'captured') THEN
    -- Receipt after cancellation is unexpected, even if the gateway timestamp predates cancellation.
    IF NEW.attempt_kind = 'link' AND NEW.quote_version = parent.quote_version
      AND NEW.dispatch_started_at IS NOT NULL AND parent.quote_state = 'accepted'
      AND parent.fulfilment_state IN ('awaiting_scope', 'awaiting_payment')
      AND NEW.captured_at <= parent.quote_expires_at AND NEW.captured_at <= pg_catalog.clock_timestamp()
      AND NEW.captured_amount_paise = NEW.expected_amount_paise
      AND NOT EXISTS (SELECT 1 FROM public.service_payment_attempts a WHERE a.order_id = NEW.order_id
        AND a.quote_version = NEW.quote_version AND a.capture_disposition = 'primary' AND a.id <> NEW.id)
      AND previous NOT IN ('failed', 'expired', 'cancelled') THEN NEW.capture_disposition := 'primary';
    ELSE NEW.capture_disposition := 'unexpected'; END IF;
  END IF;
  IF TG_OP = 'INSERT' OR (pg_catalog.to_jsonb(NEW) - 'updated_at') IS DISTINCT FROM (pg_catalog.to_jsonb(OLD) - 'updated_at') THEN
    NEW.state_revision := NEW.state_revision + 1;
  END IF;
  NEW.updated_at := pg_catalog.clock_timestamp();
  RETURN NEW;
END;
$fn$;
CREATE TRIGGER service_attempts_guard BEFORE INSERT OR UPDATE ON public.service_payment_attempts
  FOR EACH ROW EXECUTE FUNCTION service_order_private.guard_attempt();

CREATE FUNCTION service_order_private.guard_refund() RETURNS trigger
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE
  capture public.service_payment_attempts%ROWTYPE;
  parent public.service_orders%ROWTYPE;
  evidence public.service_payment_events%ROWTYPE;
  reserved bigint;
  requested text := NEW.status;
  contradiction boolean := false;
  reconciled boolean := false;
  observation boolean := false;
  object_count integer;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF ROW(NEW.id, NEW.order_id, NEW.payment_attempt_id, NEW.gateway, NEW.environment,
      NEW.request_key, NEW.amount_paise, NEW.currency, NEW.reason_code, NEW.approved_by,
      NEW.approved_at, NEW.approved_action, NEW.approved_xid, NEW.state_revision,
      NEW.dispatch_started_at, NEW.observed_success_paise, NEW.reconciliation_required, NEW.created_at)
      IS DISTINCT FROM ROW(OLD.id, OLD.order_id, OLD.payment_attempt_id, OLD.gateway, OLD.environment,
        OLD.request_key, OLD.amount_paise, OLD.currency, OLD.reason_code, OLD.approved_by,
        OLD.approved_at, OLD.approved_action, OLD.approved_xid, OLD.state_revision,
        OLD.dispatch_started_at, OLD.observed_success_paise, OLD.reconciliation_required, OLD.created_at) THEN
      RAISE EXCEPTION 'Refund approval, economic identity and derived evidence totals are immutable';
    END IF;
    IF (pg_catalog.to_jsonb(NEW) - 'updated_at') = (pg_catalog.to_jsonb(OLD) - 'updated_at') THEN RETURN NEW; END IF;
  END IF;
  PERFORM service_order_private.lock_order(NEW.order_id);
  SELECT * INTO STRICT capture FROM public.service_payment_attempts WHERE id = NEW.payment_attempt_id;
  SELECT * INTO STRICT parent FROM public.service_orders WHERE id = NEW.order_id;
  IF capture.order_id <> NEW.order_id OR capture.status <> 'captured'
    OR capture.gateway <> NEW.gateway OR capture.environment <> NEW.environment THEN
    RAISE EXCEPTION 'Refund must reference the exact verified capture';
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.approved_by := service_order_private.current_admin();
    NEW.approved_action := pg_catalog.current_setting('career_alerts.service_admin_action')::uuid;
    NEW.approved_xid := pg_catalog.pg_current_xact_id()::text;
    NEW.approved_at := pg_catalog.clock_timestamp();
    IF NEW.status <> 'reserved' OR NEW.provider_refund_id IS NOT NULL OR NEW.transition_evidence_id IS NOT NULL
      OR NEW.observed_success_paise <> 0 OR NEW.reconciliation_required OR NEW.state_revision <> 0 THEN
      RAISE EXCEPTION 'Refunds must begin with an undispatched synthetic reservation';
    END IF;
  ELSIF OLD.status = 'reserved' AND NEW.status IN ('submitted', 'cancelled') THEN
    IF NEW.provider_refund_id IS NOT NULL OR NEW.transition_evidence_id IS NOT NULL THEN
      RAISE EXCEPTION 'Local dispatch/cancellation cannot contain provider outcome evidence';
    END IF;
    IF NEW.status = 'submitted' THEN NEW.dispatch_started_at := pg_catalog.clock_timestamp();
    ELSE PERFORM service_order_private.current_admin(); END IF;
  ELSIF OLD.status = 'submitted' AND NEW.status = 'unknown' THEN
    IF NEW.provider_refund_id IS DISTINCT FROM OLD.provider_refund_id THEN RAISE EXCEPTION 'Provider identity needs fresh evidence'; END IF;
    NEW.transition_evidence_id := NULL;
    NEW.verified_at := NULL; NEW.verification_digest := NULL; NEW.verification_outcome := NULL;
  ELSIF NEW.status IN ('succeeded', 'failed')
    OR (OLD.status = 'submitted' AND NEW.status = 'submitted' AND NEW.transition_evidence_id IS DISTINCT FROM OLD.transition_evidence_id) THEN
    observation := true;
    evidence := service_order_private.consume_evidence(NEW.transition_evidence_id, 'refund', NEW.id,
      OLD.state_revision, OLD.status, requested, NEW.order_id, NEW.request_key, capture.provider_payment_id);
    IF evidence.event_type <> 'refund_updated' OR
      (requested = 'succeeded' AND (evidence.observed_outcome <> 'succeeded' OR evidence.provider_object_id IS NULL))
      OR (requested = 'failed' AND evidence.observed_outcome NOT IN ('failed', 'not_created'))
      OR (requested = 'submitted' AND evidence.observed_outcome <> 'confirmed') THEN
      RAISE EXCEPTION 'Refund observation does not match its exact transition';
    END IF;
    NEW.verified_at := evidence.signature_verified_at;
    NEW.verification_digest := evidence.payload_sha256;
    NEW.verification_outcome := evidence.observed_outcome;
    NEW.observed_success_paise := service_order_private.refund_observed_total(NEW.id);
    IF NEW.observed_success_paise < OLD.observed_success_paise THEN RAISE EXCEPTION 'Observed financial success cannot be erased'; END IF;
    contradiction := OLD.reconciliation_required OR
      (OLD.status IN ('failed', 'cancelled') AND requested = 'succeeded')
      OR (requested = 'failed' AND NEW.observed_success_paise > 0)
      OR (OLD.provider_refund_id IS NOT NULL AND evidence.provider_object_id IS DISTINCT FROM OLD.provider_refund_id)
      OR evidence.amount_paise <> NEW.amount_paise;
    -- A negative webhook is evidence, not permission to release refund capacity.
    IF requested = 'failed' AND (evidence.verification_source <> 'verified_gateway_api'
      OR evidence.evidence_purpose <> 'reconciliation') THEN contradiction := true; END IF;
    NEW.provider_refund_id := COALESCE(OLD.provider_refund_id, evidence.provider_object_id);
    IF evidence.evidence_purpose = 'reconciliation' THEN
      IF evidence.verification_source <> 'verified_gateway_api' THEN RAISE EXCEPTION 'Reconciliation requires a new verified gateway API observation'; END IF;
      PERFORM service_order_private.current_admin();
      SELECT count(DISTINCT e.provider_object_id) INTO object_count FROM public.service_payment_events e
        WHERE e.target_kind = 'refund' AND e.target_id = NEW.id AND e.consumed_at IS NOT NULL
          AND e.result_state = 'succeeded' AND e.observed_outcome = 'succeeded';
      reconciled := (requested = 'succeeded' AND NEW.observed_success_paise = NEW.amount_paise
        AND evidence.amount_paise = NEW.amount_paise AND object_count = 1
        AND NEW.provider_refund_id IS NOT DISTINCT FROM evidence.provider_object_id)
        OR (requested = 'failed' AND NEW.observed_success_paise = 0
          AND evidence.amount_paise = NEW.amount_paise
          AND ((evidence.observed_outcome = 'not_created' AND NEW.provider_refund_id IS NULL)
            OR (evidence.observed_outcome = 'failed' AND NEW.provider_refund_id = evidence.provider_object_id)));
      IF reconciled THEN contradiction := false; END IF;
    END IF;
    NEW.reconciliation_required := contradiction;
    IF contradiction THEN NEW.status := 'review_required'; END IF;
  ELSE
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Refund transition requires fresh operation-bound evidence or a valid local claim';
  END IF;

  SELECT COALESCE(sum(CASE WHEN r.status IN ('reserved','submitted','unknown','succeeded','review_required')
      OR r.observed_success_paise > 0 THEN greatest(r.amount_paise::bigint, r.observed_success_paise) ELSE 0 END), 0)
    INTO reserved FROM public.service_refunds r WHERE r.payment_attempt_id = NEW.payment_attempt_id AND r.id <> NEW.id;
  IF NEW.status IN ('reserved','submitted','unknown','succeeded','review_required') OR NEW.observed_success_paise > 0 THEN
    reserved := reserved + greatest(NEW.amount_paise::bigint, NEW.observed_success_paise);
  END IF;
  IF observation AND reserved > capture.captured_amount_paise THEN
    -- Record the actual contradiction, not a duplicate gateway refund or a lost event.
    NEW.status := 'review_required'; NEW.reconciliation_required := true;
  ELSIF reserved > capture.captured_amount_paise THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Pending reservations exceed captured funds';
  END IF;

  IF TG_OP = 'INSERT' OR (TG_OP = 'UPDATE' AND OLD.status = 'reserved' AND NEW.status = 'submitted') THEN
    IF parent.refund_reconciliation_required OR parent.refund_overcommit_paise > 0
      OR EXISTS (SELECT 1 FROM public.service_payment_events e WHERE e.order_id = NEW.order_id
        AND (e.status = 'quarantined' OR ((e.target_kind IS NOT NULL
          OR e.event_type IN ('payment_captured','refund_updated','dispute_reported'))
          AND e.consumed_at IS NULL AND e.status <> 'ignored')
          OR (e.reconciles_event_id IS NOT NULL AND e.superseded_by IS NULL AND NOT EXISTS (SELECT 1 FROM public.service_payment_events prior
            WHERE prior.id = e.reconciliation_root_id AND prior.superseded_by IS NOT NULL))))
      OR (parent.financial_hold AND NEW.reason_code <> 'unexpected_capture') THEN
      RAISE EXCEPTION 'Unresolved financial evidence blocks new refund reservations and dispatch';
    END IF;
  END IF;
  IF TG_OP = 'INSERT' AND NEW.reason_code IN ('before_work_cancellation', 'business_cancellation', 'unexpected_capture')
    AND reserved <> capture.captured_amount_paise THEN RAISE EXCEPTION 'This reason requires refunding the full remaining captured amount'; END IF;
  IF TG_OP = 'INSERT' AND NEW.reason_code = 'before_work_cancellation' AND EXISTS (
    SELECT 1 FROM public.service_order_actions a WHERE a.order_id = NEW.order_id
      AND a.source_table = 'service_orders' AND a.state_field = 'fulfilment_state' AND a.new_state = 'in_progress'
  ) THEN RAISE EXCEPTION 'Completed work requires an approved assessment'; END IF;
  IF NEW.reason_code = 'unexpected_capture' AND capture.capture_disposition <> 'unexpected' THEN
    RAISE EXCEPTION 'Unexpected-capture refunds require the exact quarantined capture';
  END IF;
  NEW.state_revision := NEW.state_revision + 1;
  NEW.updated_at := pg_catalog.clock_timestamp();
  RETURN NEW;
END;
$fn$;
CREATE TRIGGER service_refunds_guard BEFORE INSERT OR UPDATE ON public.service_refunds
  FOR EACH ROW EXECUTE FUNCTION service_order_private.guard_refund();

CREATE FUNCTION service_order_private.guard_event() RETURNS trigger
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE
  attempt public.service_payment_attempts%ROWTYPE;
  proof public.service_payment_events%ROWTYPE;
  prior_receipt public.service_payment_events%ROWTYPE;
  internal_consumption boolean := false;
  direct_reconciliation boolean := false;
  resolution boolean := false;
BEGIN
  IF NEW.order_id IS NOT NULL THEN PERFORM service_order_private.lock_order(NEW.order_id); END IF;
  IF TG_OP = 'UPDATE' THEN
    resolution := NEW.superseded_by IS DISTINCT FROM OLD.superseded_by;
    IF (pg_catalog.to_jsonb(NEW) - ARRAY['status','outcome_code','processed_at','updated_at','consumed_at','consumed_xid',
        'applied_target_revision','refund_identity_anchor','superseded_by','reconciled_at','reconciled_by','reconciled_action','reconciled_xid'])
      IS DISTINCT FROM (pg_catalog.to_jsonb(OLD) - ARRAY['status','outcome_code','processed_at','updated_at','consumed_at','consumed_xid',
        'applied_target_revision','refund_identity_anchor','superseded_by','reconciled_at','reconciled_by','reconciled_action','reconciled_xid']) THEN
      RAISE EXCEPTION 'Verified event identity, binding and observation are immutable';
    END IF;
    IF OLD.superseded_by IS NOT NULL AND (pg_catalog.to_jsonb(NEW) - 'updated_at')
      IS DISTINCT FROM (pg_catalog.to_jsonb(OLD) - 'updated_at') THEN
      RAISE EXCEPTION 'Consumed financial evidence cannot be changed or erased';
    END IF;
    IF OLD.consumed_at IS NOT NULL AND (pg_catalog.to_jsonb(NEW) - ARRAY['updated_at','superseded_by',
        'reconciled_at','reconciled_by','reconciled_action','reconciled_xid'])
      IS DISTINCT FROM (pg_catalog.to_jsonb(OLD) - ARRAY['updated_at','superseded_by',
        'reconciled_at','reconciled_by','reconciled_action','reconciled_xid']) THEN
      RAISE EXCEPTION 'Consumed financial evidence cannot be changed or erased';
    END IF;
    IF ROW(NEW.reconciled_at, NEW.reconciled_by, NEW.reconciled_action, NEW.reconciled_xid)
      IS DISTINCT FROM ROW(OLD.reconciled_at, OLD.reconciled_by, OLD.reconciled_action, OLD.reconciled_xid) THEN
      RAISE EXCEPTION 'Reconciliation attribution is trigger-managed';
    END IF;
    IF resolution THEN
      SELECT * INTO STRICT proof FROM public.service_payment_events WHERE id = NEW.superseded_by FOR UPDATE;
      PERFORM service_order_private.validate_reconciliation(proof, OLD, true);
      IF OLD.consumed_at IS NULL THEN
        NEW.status := 'ignored'; NEW.outcome_code := 'reconciled_evidence';
        NEW.processed_at := pg_catalog.clock_timestamp();
      END IF;
      NEW.reconciled_by := service_order_private.current_admin();
      NEW.reconciled_at := pg_catalog.clock_timestamp();
      NEW.reconciled_action := pg_catalog.current_setting('career_alerts.service_admin_action')::uuid;
      NEW.reconciled_xid := pg_catalog.pg_current_xact_id()::text;
    END IF;
    -- A captured row stays immutable. Fresh API proof can attest the exact current
    -- already-recorded fact without writing that capture again or adding money.
    direct_reconciliation := NOT resolution AND NEW.status = 'processed' AND OLD.consumed_at IS NULL
      AND NEW.reconciles_event_id IS NOT NULL AND pg_catalog.pg_trigger_depth() = 1;
    IF direct_reconciliation THEN
      SELECT * INTO STRICT prior_receipt FROM public.service_payment_events WHERE id = NEW.reconciles_event_id FOR UPDATE;
      PERFORM service_order_private.validate_reconciliation(NEW, prior_receipt, false);
      NEW.consumed_at := pg_catalog.clock_timestamp();
      NEW.consumed_xid := pg_catalog.pg_current_xact_id()::text;
      NEW.applied_target_revision := NEW.target_revision;
      NEW.refund_identity_anchor := service_order_private.refund_identity_claim(NEW);
      NEW.outcome_code := 'no_financial_change'; NEW.processed_at := NEW.consumed_at;
    END IF;
    internal_consumption := NEW.consumed_at IS DISTINCT FROM OLD.consumed_at
      OR NEW.consumed_xid IS DISTINCT FROM OLD.consumed_xid;
    IF internal_consumption AND (NOT direct_reconciliation AND pg_catalog.pg_trigger_depth() < 2
      OR OLD.consumed_at IS NOT NULL OR NEW.consumed_at IS NULL OR NEW.status <> 'processed'
      OR NEW.consumed_xid IS DISTINCT FROM pg_catalog.pg_current_xact_id()::text) THEN
      RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Only guarded financial triggers may consume verification evidence';
    END IF;
    IF NOT internal_consumption AND ROW(NEW.applied_target_revision, NEW.refund_identity_anchor)
      IS DISTINCT FROM ROW(OLD.applied_target_revision, OLD.refund_identity_anchor) THEN
      RAISE EXCEPTION 'Evidence ownership and applied revision are trigger-managed';
    END IF;
    IF NEW.target_kind IS NOT NULL AND NEW.status = 'processed' AND NEW.consumed_at IS NULL THEN
      RAISE EXCEPTION 'Financial event completion must be atomic with its guarded effect';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status AND NOT internal_consumption AND NOT resolution AND NOT (
      (OLD.status = 'received' AND NEW.status IN ('processing','quarantined','ignored'))
      OR (OLD.status = 'processing' AND NEW.status IN ('quarantined','ignored'))
      OR (OLD.status = 'quarantined' AND NEW.status IN ('processing','ignored'))
    ) THEN RAISE EXCEPTION 'Invalid event state transition'; END IF;
    IF (NEW.target_kind IS NOT NULL OR NEW.event_type IN ('payment_captured','refund_updated','dispute_reported'))
      AND NEW.status = 'ignored' AND NEW.status IS DISTINCT FROM OLD.status AND NOT resolution THEN
      RAISE EXCEPTION 'Financial evidence requires guarded reconciliation, not manual dismissal';
    ELSIF OLD.status = 'quarantined' AND NEW.status = 'ignored' AND NOT resolution THEN
      PERFORM service_order_private.current_admin();
    END IF;
  ELSE
    IF NEW.status NOT IN ('received','quarantined') OR NEW.consumed_at IS NOT NULL OR NEW.consumed_xid IS NOT NULL
      OR NEW.applied_target_revision IS NOT NULL OR NEW.refund_identity_anchor OR NEW.superseded_by IS NOT NULL
      OR NEW.reconciliation_root_id IS NOT NULL
      OR NEW.reconciled_at IS NOT NULL OR NEW.reconciled_by IS NOT NULL OR NEW.reconciled_action IS NOT NULL
      OR NEW.reconciled_xid IS NOT NULL THEN RAISE EXCEPTION 'Events begin unconsumed'; END IF;
    NEW.signature_verified_at := pg_catalog.clock_timestamp();
    IF NEW.order_id IS NULL THEN NEW.status := 'quarantined'; NEW.outcome_code := 'unknown_reference'; END IF;
    IF NEW.evidence_purpose = 'reconciliation' AND NEW.verification_source <> 'verified_gateway_api' THEN
      RAISE EXCEPTION 'Reconciliation evidence must come from a freshly verified gateway API response';
    END IF;
    IF NEW.reconciles_event_id IS NOT NULL THEN
      SELECT * INTO STRICT prior_receipt FROM public.service_payment_events WHERE id = NEW.reconciles_event_id;
      IF NEW.target_kind IS NULL OR NEW.order_id IS NULL
        OR (prior_receipt.consumed_at IS NOT NULL AND prior_receipt.reconciles_event_id IS NULL) THEN
        RAISE EXCEPTION 'Recovery proof must map an unresolved receipt or reconciliation proof to a known target';
      END IF;
      NEW.reconciliation_root_id := COALESCE(prior_receipt.reconciliation_root_id, prior_receipt.id);
      IF NOT EXISTS (SELECT 1 FROM public.service_payment_events root WHERE root.id = NEW.reconciliation_root_id
        AND root.reconciles_event_id IS NULL) THEN RAISE EXCEPTION 'Reconciliation root must be an original immutable receipt'; END IF;
    END IF;
    IF NEW.target_kind = 'refund' AND NEW.event_type <> 'refund_updated' THEN RAISE EXCEPTION 'Refund evidence type mismatch'; END IF;
    IF NEW.target_kind = 'refund' AND NEW.provider_object_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.service_payment_events e WHERE e.refund_identity_anchor
        AND e.gateway = NEW.gateway AND e.environment = NEW.environment
        AND e.provider_object_id = NEW.provider_object_id AND e.target_id IS DISTINCT FROM NEW.target_id
    ) THEN NEW.status := 'quarantined'; NEW.outcome_code := 'manual_review'; END IF;
  END IF;
  IF NEW.payment_attempt_id IS NOT NULL THEN
    SELECT * INTO STRICT attempt FROM public.service_payment_attempts WHERE id = NEW.payment_attempt_id;
    IF NEW.order_id IS DISTINCT FROM attempt.order_id OR NEW.gateway <> attempt.gateway
      OR NEW.environment <> attempt.environment THEN RAISE EXCEPTION 'Event association does not match the payment attempt'; END IF;
  END IF;
  IF NEW.status IN ('processing','processed') AND NEW.order_id IS NULL THEN RAISE EXCEPTION 'Unmatched evidence must remain quarantined'; END IF;
  NEW.updated_at := pg_catalog.clock_timestamp();
  RETURN NEW;
END;
$fn$;
CREATE TRIGGER service_events_guard BEFORE INSERT OR UPDATE ON public.service_payment_events
  FOR EACH ROW EXECUTE FUNCTION service_order_private.guard_event();

CREATE FUNCTION service_order_private.refresh_order() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE
  target uuid := NEW.order_id;
  parent public.service_orders%ROWTYPE;
  primary_capture uuid;
  primary_amount bigint;
  primary_refunded bigint;
  all_captured bigint;
  all_reserved bigint;
  all_refunded bigint;
  unexpected boolean;
  pending boolean;
  quarantined boolean;
  refund_review boolean;
  overcommit bigint;
  next_state text;
BEGIN
  IF target IS NULL THEN
    IF TG_TABLE_NAME = 'service_payment_events' THEN
      IF NEW.superseded_by IS NOT NULL THEN
        SELECT e.order_id INTO target FROM public.service_payment_events e WHERE e.id = NEW.superseded_by;
      END IF;
    END IF;
  END IF;
  IF target IS NULL THEN RETURN NULL; END IF;
  SELECT * INTO STRICT parent FROM public.service_orders WHERE id = target FOR UPDATE;
  SELECT COALESCE(sum(a.captured_amount_paise::bigint), 0) INTO all_captured
    FROM public.service_payment_attempts a WHERE a.order_id = target AND a.status = 'captured';
  SELECT COALESCE(sum(CASE WHEN r.status IN ('reserved','submitted','unknown','succeeded','review_required')
      OR r.observed_success_paise > 0 THEN greatest(r.amount_paise::bigint, r.observed_success_paise) ELSE 0 END), 0),
    COALESCE(sum(r.observed_success_paise), 0),
    COALESCE(bool_or(r.status IN ('reserved','submitted','unknown')), false),
    COALESCE(bool_or(r.reconciliation_required), false)
    INTO all_reserved, all_refunded, pending, refund_review FROM public.service_refunds r WHERE r.order_id = target;
  SELECT COALESCE(sum(greatest(0::bigint, COALESCE((SELECT sum(
    CASE WHEN r.status IN ('reserved','submitted','unknown','succeeded','review_required') OR r.observed_success_paise > 0
      THEN greatest(r.amount_paise::bigint, r.observed_success_paise) ELSE 0 END)
    FROM public.service_refunds r WHERE r.payment_attempt_id = a.id), 0) - a.captured_amount_paise::bigint)), 0)
    INTO overcommit FROM public.service_payment_attempts a WHERE a.order_id = target AND a.status = 'captured';
  SELECT EXISTS (SELECT 1 FROM public.service_payment_attempts a
    WHERE a.order_id = target AND a.capture_disposition = 'unexpected'
      AND a.captured_amount_paise::bigint > COALESCE((
        SELECT sum(r.observed_success_paise) FROM public.service_refunds r
        WHERE r.payment_attempt_id = a.id), 0)) INTO unexpected;
  SELECT EXISTS (SELECT 1 FROM public.service_payment_events e
    WHERE e.order_id = target AND (e.status = 'quarantined'
      OR ((e.target_kind IS NOT NULL OR e.event_type IN ('payment_captured','refund_updated','dispute_reported'))
        AND e.consumed_at IS NULL AND e.status <> 'ignored')
      OR (e.reconciles_event_id IS NOT NULL AND e.superseded_by IS NULL AND NOT EXISTS (SELECT 1 FROM public.service_payment_events prior
        WHERE prior.id = e.reconciliation_root_id AND prior.superseded_by IS NOT NULL)))) INTO quarantined;
  SELECT a.id, a.captured_amount_paise::bigint INTO primary_capture, primary_amount
    FROM public.service_payment_attempts a
    WHERE a.order_id = target AND a.quote_version = parent.quote_version AND a.capture_disposition = 'primary';
  SELECT COALESCE(sum(r.observed_success_paise), 0) INTO primary_refunded
    FROM public.service_refunds r WHERE r.payment_attempt_id = primary_capture;
  next_state := CASE WHEN unexpected OR quarantined OR refund_review OR overcommit > 0 THEN 'review_required'
    WHEN pending THEN 'refund_pending' WHEN primary_capture IS NULL THEN 'unpaid'
    WHEN primary_refunded >= primary_amount THEN 'refunded'
    WHEN primary_refunded > 0 THEN 'partially_refunded' ELSE 'paid' END;
  UPDATE public.service_orders SET payment_state = next_state,
    canonical_payment_attempt_id = primary_capture, captured_paise = all_captured,
    refund_reserved_paise = all_reserved, refunded_paise = all_refunded,
    financial_hold = unexpected OR quarantined OR refund_review OR overcommit > 0,
    refund_reconciliation_required = refund_review OR overcommit > 0,
    refund_overcommit_paise = overcommit WHERE id = target;
  RETURN NULL;
END;
$fn$;
CREATE TRIGGER service_attempts_refresh AFTER INSERT OR UPDATE ON public.service_payment_attempts
  FOR EACH ROW EXECUTE FUNCTION service_order_private.refresh_order();
CREATE TRIGGER service_refunds_refresh AFTER INSERT OR UPDATE ON public.service_refunds
  FOR EACH ROW EXECUTE FUNCTION service_order_private.refresh_order();
CREATE TRIGGER service_events_refresh AFTER INSERT OR UPDATE ON public.service_payment_events
  FOR EACH ROW EXECUTE FUNCTION service_order_private.refresh_order();

CREATE FUNCTION service_order_private.audit_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE
  prior jsonb;
  following jsonb := pg_catalog.to_jsonb(NEW);
  target uuid;
  old_state text;
  next_state text;
  actor uuid;
  field text;
  fields text[];
  changed boolean := false;
BEGIN
  IF TG_OP = 'UPDATE' THEN prior := pg_catalog.to_jsonb(OLD); END IF;
  IF TG_OP = 'UPDATE' AND (following - ARRAY['financial_revision', 'updated_at']) =
    (prior - ARRAY['financial_revision', 'updated_at']) THEN RETURN NULL; END IF;
  IF TG_TABLE_NAME = 'service_orders' THEN
    -- Never copy contact data, requirements or quotation bodies into the audit.
    target := NEW.id;
    fields := ARRAY['quote_state', 'quote_version', 'payment_state', 'fulfilment_state', 'revision_requests'];
    IF TG_OP = 'UPDATE' AND (following - ARRAY['financial_revision', 'updated_at']) =
      (prior - ARRAY['financial_revision', 'updated_at']) THEN RETURN NULL; END IF;
    IF pg_catalog.pg_trigger_depth() = 1 AND TG_OP = 'UPDATE' THEN actor := service_order_private.current_admin(); END IF;
  ELSE
    target := NEW.order_id;
    fields := ARRAY['status'];
    IF TG_TABLE_NAME = 'service_payment_events' AND TG_OP = 'UPDATE' THEN
      IF NEW.superseded_by IS DISTINCT FROM OLD.superseded_by
        OR (pg_catalog.pg_trigger_depth() = 1 AND NEW.consumed_at IS DISTINCT FROM OLD.consumed_at
          AND NEW.evidence_purpose = 'reconciliation') THEN actor := service_order_private.current_admin(); END IF;
    END IF;
    IF TG_TABLE_NAME = 'service_refunds' THEN
      IF TG_OP = 'INSERT' OR (TG_OP = 'UPDATE' AND OLD.status = 'reserved' AND NEW.status = 'cancelled')
        OR EXISTS (SELECT 1 FROM public.service_payment_events e WHERE e.id = NEW.transition_evidence_id
          AND e.evidence_purpose = 'reconciliation') THEN actor := service_order_private.current_admin(); END IF;
    END IF;
  END IF;
  FOREACH field IN ARRAY fields LOOP
    old_state := prior ->> field;
    next_state := following ->> field;
    IF TG_OP = 'INSERT' OR old_state IS DISTINCT FROM next_state THEN
      INSERT INTO public.service_order_actions(order_id, source_table, source_id,
        action_code, state_field, previous_state, new_state, actor_kind, admin_actor_id, admin_action_id, admin_xid)
      VALUES (target, TG_TABLE_NAME, NEW.id,
        CASE WHEN TG_OP = 'INSERT' THEN 'created' ELSE 'state_changed' END,
        field, old_state, next_state, CASE WHEN actor IS NULL THEN 'system' ELSE 'admin' END, actor,
        CASE WHEN actor IS NOT NULL THEN pg_catalog.current_setting('career_alerts.service_admin_action')::uuid END,
        CASE WHEN actor IS NOT NULL THEN pg_catalog.pg_current_xact_id()::text END);
      changed := true;
    END IF;
  END LOOP;
  IF NOT changed THEN
    INSERT INTO public.service_order_actions(order_id, source_table, source_id, action_code, actor_kind,
      admin_actor_id, admin_action_id, admin_xid)
    VALUES (target, TG_TABLE_NAME, NEW.id, 'details_changed', CASE WHEN actor IS NULL THEN 'system' ELSE 'admin' END, actor,
      CASE WHEN actor IS NOT NULL THEN pg_catalog.current_setting('career_alerts.service_admin_action')::uuid END,
      CASE WHEN actor IS NOT NULL THEN pg_catalog.pg_current_xact_id()::text END);
  END IF;
  RETURN NULL;
END;
$fn$;
CREATE TRIGGER service_orders_audit AFTER INSERT OR UPDATE ON public.service_orders
  FOR EACH ROW EXECUTE FUNCTION service_order_private.audit_change();
CREATE TRIGGER service_attempts_audit AFTER INSERT OR UPDATE ON public.service_payment_attempts
  FOR EACH ROW EXECUTE FUNCTION service_order_private.audit_change();
CREATE TRIGGER service_events_audit AFTER INSERT OR UPDATE ON public.service_payment_events
  FOR EACH ROW EXECUTE FUNCTION service_order_private.audit_change();
CREATE TRIGGER service_refunds_audit AFTER INSERT OR UPDATE ON public.service_refunds
  FOR EACH ROW EXECUTE FUNCTION service_order_private.audit_change();

CREATE FUNCTION service_order_private.deny_history_removal() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
BEGIN
  RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Financial and order history removal is disabled pending retention approval';
END;
$fn$;
CREATE FUNCTION service_order_private.guard_audit_insert() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
BEGIN
  IF pg_catalog.pg_trigger_depth() < 2 THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Audit entries may be created only by order-management triggers';
  END IF;
  IF NEW.source_table = 'service_payment_events' THEN
    IF NOT EXISTS (SELECT 1 FROM public.service_payment_events e WHERE e.id = NEW.source_id
      AND e.order_id IS NOT DISTINCT FROM NEW.order_id) THEN
      RAISE EXCEPTION 'Event audit association must match the immutable receipt, including unmatched receipts';
    END IF;
  ELSIF NEW.order_id IS NULL THEN RAISE EXCEPTION 'Only unmatched event audits may omit an order'; END IF;
  IF NEW.actor_kind = 'admin' THEN
    IF NEW.admin_xid IS DISTINCT FROM pg_catalog.pg_current_xact_id()::text
      OR NEW.admin_action_id::text IS DISTINCT FROM pg_catalog.current_setting('career_alerts.service_admin_action', true)
      OR NEW.admin_actor_id::text IS DISTINCT FROM pg_catalog.current_setting('career_alerts.service_admin_actor', true) THEN
      RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Audit administrator attribution must match the current trusted action';
    END IF;
    NEW.action_anchor := NOT EXISTS (SELECT 1 FROM public.service_order_actions a
      WHERE a.admin_action_id = NEW.admin_action_id AND a.action_anchor);
    -- Unique anchor is the final arbiter even for stale higher-isolation snapshots.
    -- A reused nonce cannot silently bind a second actor or transaction.
  ELSE NEW.action_anchor := false;
  END IF;
  RETURN NEW;
END;
$fn$;
CREATE TRIGGER service_actions_insert_guard BEFORE INSERT ON public.service_order_actions
  FOR EACH ROW EXECUTE FUNCTION service_order_private.guard_audit_insert();
CREATE TRIGGER service_actions_immutable BEFORE UPDATE OR DELETE ON public.service_order_actions
  FOR EACH ROW EXECUTE FUNCTION service_order_private.deny_history_removal();

DO $history_guards$
DECLARE item text;
BEGIN
  FOREACH item IN ARRAY ARRAY['service_orders', 'service_payment_attempts', 'service_payment_events', 'service_refunds'] LOOP
    EXECUTE pg_catalog.format('CREATE TRIGGER %I BEFORE DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION service_order_private.deny_history_removal()', item || '_no_delete', item);
  END LOOP;
  FOREACH item IN ARRAY ARRAY['service_orders', 'service_payment_attempts', 'service_payment_events', 'service_refunds', 'service_order_actions'] LOOP
    EXECUTE pg_catalog.format('CREATE TRIGGER %I BEFORE TRUNCATE ON public.%I FOR EACH STATEMENT EXECUTE FUNCTION service_order_private.deny_history_removal()', item || '_no_truncate', item);
  END LOOP;
END;
$history_guards$;

-- Browser roles have no mutation policies. Server policies do not authenticate
-- administrators: future handlers must do that before using service_role.
ALTER TABLE public.service_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_payment_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_payment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_order_actions ENABLE ROW LEVEL SECURITY;

CREATE POLICY service_orders_customer_read ON public.service_orders FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL AND customer_user_id = (SELECT auth.uid())
    AND customer_verified_at IS NOT NULL);
CREATE POLICY service_orders_server ON public.service_orders FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY service_attempts_server ON public.service_payment_attempts FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY service_events_server ON public.service_payment_events FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY service_refunds_server ON public.service_refunds FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY service_actions_server ON public.service_order_actions FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Invoker semantics preserve RLS. The explicit owner predicate is intentional
-- defence in depth. Underlying column grants expose this same safe subset only.
CREATE VIEW public.customer_service_orders WITH (security_invoker = true, security_barrier = true) AS
  SELECT id, public_reference, service_slug, variant_id, catalogue_version, quote_version,
    quote_state, scope_summary, deliverables, delivery_min_days, delivery_max_days,
    revision_kind, revision_rounds, revision_window_days, session_minutes,
    policy_version, policy_snapshot, base_amount_paise, currency, tax_treatment,
    tax_amount_paise, quoted_total_paise, accepted_at, quote_expires_at,
    payment_state, fulfilment_state, financial_hold, delivered_at, first_delivered_at,
    revision_requests,
    created_at, updated_at
  FROM public.service_orders
  WHERE (SELECT auth.uid()) IS NOT NULL AND customer_user_id = (SELECT auth.uid())
    AND customer_verified_at IS NOT NULL AND environment = 'sandbox' AND synthetic_only;

REVOKE ALL PRIVILEGES ON TABLE public.service_orders, public.service_payment_attempts,
  public.service_payment_events, public.service_refunds, public.service_order_actions,
  public.customer_service_orders FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT ON TABLE public.service_orders, public.service_payment_attempts,
  public.service_payment_events, public.service_refunds, public.service_order_actions,
  public.customer_service_orders TO service_role;

-- Explicit columns: the server cannot choose a predictable public reference,
-- replace identity/history, or directly set derived financial summaries.
GRANT INSERT (request_key, customer_user_id, customer_verified_at, contact_name, contact_email, requirements,
  service_slug, variant_id, catalogue_version, scope_summary, deliverables,
  delivery_min_days, delivery_max_days, revision_kind, revision_rounds,
  session_minutes, policy_version, policy_snapshot, base_amount_paise)
  ON public.service_orders TO service_role;
GRANT UPDATE (contact_name, contact_email, requirements, service_slug, variant_id,
  catalogue_version, quote_version, quote_state, scope_summary, deliverables,
  delivery_min_days, delivery_max_days, revision_kind, revision_rounds, session_minutes,
  policy_version, policy_snapshot, base_amount_paise, tax_treatment, tax_amount_paise,
  quoted_total_paise, scope_confirmed_at, availability_confirmed_at, acceptance_digest, quote_expires_at,
  fulfilment_state, necessary_information_at)
  ON public.service_orders TO service_role;

GRANT INSERT (id, order_id, quote_version, attempt_kind, origin_attempt_id, request_key,
  status, expected_amount_paise, provider_link_id, link_expires_at,
  provider_payment_id, captured_amount_paise,
  transition_evidence_id) ON public.service_payment_attempts TO service_role;
GRANT UPDATE (status, provider_link_id, link_expires_at, provider_payment_id,
  captured_amount_paise, transition_evidence_id)
  ON public.service_payment_attempts TO service_role;

GRANT INSERT (provider_event_id, event_type, payload_sha256, signature_verified_at,
  observed_at, observed_expires_at, verification_source, evidence_purpose, target_kind, target_id, target_revision,
  expected_state, result_state, request_key, amount_paise, provider_object_id, related_provider_id,
  observed_outcome, order_id, payment_attempt_id, status, outcome_code, reconciles_event_id) ON public.service_payment_events TO service_role;
GRANT UPDATE (status, outcome_code, processed_at, superseded_by)
  ON public.service_payment_events TO service_role;

GRANT INSERT (order_id, payment_attempt_id, request_key, amount_paise, reason_code)
  ON public.service_refunds TO service_role;
GRANT UPDATE (status, provider_refund_id, transition_evidence_id)
  ON public.service_refunds TO service_role;
-- No server INSERT/UPDATE/DELETE on service_order_actions: triggers append it.

GRANT SELECT (id, public_reference, customer_user_id, customer_verified_at,
  environment, synthetic_only, service_slug, variant_id, catalogue_version, quote_version,
  quote_state, scope_summary, deliverables, delivery_min_days, delivery_max_days,
  revision_kind, revision_rounds, revision_window_days, session_minutes, policy_version,
  policy_snapshot, base_amount_paise, currency, tax_treatment, tax_amount_paise,
  quoted_total_paise, accepted_at, quote_expires_at, payment_state, fulfilment_state,
  financial_hold, delivered_at, first_delivered_at,
  revision_requests, created_at, updated_at)
  ON public.service_orders TO authenticated;
GRANT SELECT ON public.customer_service_orders TO authenticated;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA service_order_private FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON SCHEMA service_order_private FROM PUBLIC, anon, authenticated, service_role;

-- Final effective-privilege checks apply only to the NEW objects. They do not
-- ban managed roles or alter shared default grants. NULL column ACLs are passed
-- directly to aclexplode; an empty ACL array is not a valid replacement argument.
DO $verify$
DECLARE
  target oid;
  object_name text;
  privilege_name text;
  api record;
  col record;
  allowed_insert text[];
  allowed_update text[];
  wanted boolean;
  allowed_select text[] := ARRAY[
    'id', 'public_reference', 'customer_user_id', 'customer_verified_at', 'environment', 'synthetic_only',
    'service_slug', 'variant_id', 'catalogue_version', 'quote_version', 'quote_state', 'scope_summary',
    'deliverables', 'delivery_min_days', 'delivery_max_days', 'revision_kind', 'revision_rounds',
    'revision_window_days', 'session_minutes', 'policy_version', 'policy_snapshot', 'base_amount_paise',
    'currency', 'tax_treatment', 'tax_amount_paise', 'quoted_total_paise', 'accepted_at', 'quote_expires_at',
    'payment_state', 'fulfilment_state', 'financial_hold', 'delivered_at', 'first_delivered_at',
    'revision_requests', 'created_at', 'updated_at'];
BEGIN
  IF (SELECT count(*) FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname IN ('service_orders', 'service_payment_attempts',
        'service_payment_events', 'service_refunds', 'service_order_actions')
      AND c.relkind = 'r' AND c.relrowsecurity AND c.relowner = 'postgres'::regrole) <> 5 THEN
    RAISE EXCEPTION 'Expected exactly five new postgres-owned RLS tables';
  END IF;
  IF (SELECT count(*) FROM pg_catalog.pg_policy p WHERE p.polrelid IN
      ('public.service_orders'::regclass, 'public.service_payment_attempts'::regclass,
        'public.service_payment_events'::regclass, 'public.service_refunds'::regclass,
        'public.service_order_actions'::regclass)) <> 6 THEN
    RAISE EXCEPTION 'Expected one customer-read policy and five server policies';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_class c WHERE c.oid = 'public.customer_service_orders'::regclass
    AND c.reloptions @> ARRAY['security_invoker=true', 'security_barrier=true']::text[]) THEN
    RAISE EXCEPTION 'Customer projection must preserve invoker RLS and a security barrier';
  END IF;

  -- Inherited or SET ROLE access is checked as well as the API role itself.
  FOR api IN SELECT actor.rolname AS actor_name, reachable.oid AS context_oid,
      reachable.rolname AS context_name, actor.oid = reachable.oid AS self_context,
      reachable.rolsuper, reachable.rolbypassrls, reachable.rolcreaterole,
      reachable.rolcreatedb, reachable.rolreplication, reachable.rolcanlogin
    FROM pg_catalog.pg_roles actor CROSS JOIN pg_catalog.pg_roles reachable
    WHERE actor.rolname IN ('anon', 'authenticated') AND (actor.oid = reachable.oid
      OR pg_catalog.pg_has_role(actor.oid, reachable.oid, 'USAGE')
      OR pg_catalog.pg_has_role(actor.oid, reachable.oid, 'SET')) LOOP
    -- Same privileged-context checks as the accepted dashboard/public-table
    -- migrations; inspect forward API memberships, not authenticator's normal
    -- reverse memberships. A privileged server_role itself is not a browser.
    IF api.rolsuper OR api.rolbypassrls OR api.rolcreaterole OR api.rolcreatedb OR api.rolreplication
      OR (api.self_context AND api.rolcanlogin)
      OR (NOT api.self_context AND (api.context_name IN
        ('postgres','service_role','supabase_admin','authenticator','anon','authenticated')
        OR api.context_name ~ '^pg_')) THEN
      RAISE EXCEPTION 'Unexpected privileged API role context requires separate review';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_catalog.pg_auth_members m
      WHERE m.member = api.context_oid AND m.admin_option) THEN
      RAISE EXCEPTION 'Unexpected API role ADMIN OPTION requires separate review';
    END IF;
    FOREACH object_name IN ARRAY ARRAY['service_orders', 'service_payment_attempts',
      'service_payment_events', 'service_refunds', 'service_order_actions', 'customer_service_orders'] LOOP
      target := pg_catalog.to_regclass('public.' || object_name);
      FOREACH privilege_name IN ARRAY ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN'] LOOP
        IF pg_catalog.has_table_privilege(api.context_oid, target, privilege_name)
          AND NOT (api.actor_name = 'authenticated' AND object_name = 'customer_service_orders' AND privilege_name = 'SELECT') THEN
          RAISE EXCEPTION 'Unexpected effective API table privilege on a new object';
        END IF;
        IF pg_catalog.has_table_privilege(api.context_oid, target, privilege_name || ' WITH GRANT OPTION') THEN
          RAISE EXCEPTION 'API grant options are forbidden';
        END IF;
        IF api.self_context AND api.actor_name = 'authenticated'
          AND object_name = 'customer_service_orders' AND privilege_name = 'SELECT'
          AND NOT pg_catalog.has_table_privilege(api.context_oid, target, privilege_name) THEN
          RAISE EXCEPTION 'Authenticated customer projection SELECT is missing';
        END IF;
      END LOOP;
      FOR col IN SELECT a.attnum, a.attname FROM pg_catalog.pg_attribute a
        WHERE a.attrelid = target AND a.attnum > 0 AND NOT a.attisdropped LOOP
        FOREACH privilege_name IN ARRAY ARRAY['SELECT', 'INSERT', 'UPDATE', 'REFERENCES'] LOOP
          IF pg_catalog.has_column_privilege(api.context_oid, target, col.attnum, privilege_name)
            AND NOT (api.actor_name = 'authenticated' AND privilege_name = 'SELECT'
              AND (object_name = 'customer_service_orders' OR
                (object_name = 'service_orders' AND col.attname = ANY(allowed_select)))) THEN
            RAISE EXCEPTION 'Unexpected effective API column privilege on a new object';
          END IF;
          IF pg_catalog.has_column_privilege(api.context_oid, target, col.attnum, privilege_name || ' WITH GRANT OPTION') THEN
            RAISE EXCEPTION 'API column grant options are forbidden';
          END IF;
          IF api.self_context AND api.actor_name = 'authenticated' AND object_name = 'service_orders'
            AND privilege_name = 'SELECT' AND col.attname = ANY(allowed_select)
            AND NOT pg_catalog.has_column_privilege(api.context_oid, target, col.attnum, privilege_name) THEN
            RAISE EXCEPTION 'A required safe customer column grant is missing';
          END IF;
        END LOOP;
      END LOOP;
      IF EXISTS (SELECT 1 FROM pg_catalog.pg_class c
        CROSS JOIN LATERAL pg_catalog.aclexplode(c.relacl) a WHERE c.oid = target AND a.grantee = 0)
        OR EXISTS (SELECT 1 FROM pg_catalog.pg_attribute c
          CROSS JOIN LATERAL pg_catalog.aclexplode(c.attacl) a WHERE c.attrelid = target AND a.grantee = 0) THEN
        RAISE EXCEPTION 'PUBLIC ACLs are forbidden on the new relations';
      END IF;
    END LOOP;
    IF pg_catalog.has_schema_privilege(api.context_oid, 'service_order_private', 'USAGE')
      OR pg_catalog.has_schema_privilege(api.context_oid, 'service_order_private', 'CREATE')
      OR EXISTS (SELECT 1 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'service_order_private'
          AND pg_catalog.has_function_privilege(api.context_oid, p.oid, 'EXECUTE')) THEN
      RAISE EXCEPTION 'API roles must not access privileged order functions';
    END IF;
  END LOOP;
  -- Check the server capability too: SELECT plus exact INSERT/UPDATE columns,
  -- never whole-table mutation grants, audit writes, DELETE/TRUNCATE or grants.
  FOREACH object_name IN ARRAY ARRAY['service_orders', 'service_payment_attempts',
    'service_payment_events', 'service_refunds', 'service_order_actions', 'customer_service_orders'] LOOP
    target := pg_catalog.to_regclass('public.' || object_name);
allowed_insert := CASE object_name
      WHEN 'service_orders' THEN ARRAY['request_key', 'customer_user_id', 'customer_verified_at', 'contact_name', 'contact_email', 'requirements', 'service_slug', 'variant_id', 'catalogue_version', 'scope_summary', 'deliverables', 'delivery_min_days', 'delivery_max_days', 'revision_kind', 'revision_rounds', 'session_minutes', 'policy_version', 'policy_snapshot', 'base_amount_paise']
      WHEN 'service_payment_attempts' THEN ARRAY['id', 'order_id', 'quote_version', 'attempt_kind', 'origin_attempt_id', 'request_key', 'status', 'expected_amount_paise', 'provider_link_id', 'link_expires_at', 'provider_payment_id', 'captured_amount_paise', 'transition_evidence_id']
      WHEN 'service_payment_events' THEN ARRAY['provider_event_id', 'event_type', 'payload_sha256', 'signature_verified_at', 'observed_at', 'observed_expires_at', 'verification_source', 'evidence_purpose', 'target_kind', 'target_id', 'target_revision', 'expected_state', 'result_state', 'request_key', 'amount_paise', 'provider_object_id', 'related_provider_id', 'observed_outcome', 'order_id', 'payment_attempt_id', 'status', 'outcome_code', 'reconciles_event_id']
      WHEN 'service_refunds' THEN ARRAY['order_id', 'payment_attempt_id', 'request_key', 'amount_paise', 'reason_code']
      ELSE ARRAY[]::text[] END;
allowed_update := CASE object_name
      WHEN 'service_orders' THEN ARRAY['contact_name', 'contact_email', 'requirements', 'service_slug', 'variant_id', 'catalogue_version', 'quote_version', 'quote_state', 'scope_summary', 'deliverables', 'delivery_min_days', 'delivery_max_days', 'revision_kind', 'revision_rounds', 'session_minutes', 'policy_version', 'policy_snapshot', 'base_amount_paise', 'tax_treatment', 'tax_amount_paise', 'quoted_total_paise', 'scope_confirmed_at', 'availability_confirmed_at', 'acceptance_digest', 'quote_expires_at', 'fulfilment_state', 'necessary_information_at']
      WHEN 'service_payment_attempts' THEN ARRAY['status', 'provider_link_id', 'link_expires_at', 'provider_payment_id', 'captured_amount_paise', 'transition_evidence_id']
      WHEN 'service_payment_events' THEN ARRAY['status', 'outcome_code', 'processed_at', 'superseded_by']
      WHEN 'service_refunds' THEN ARRAY['status', 'provider_refund_id', 'transition_evidence_id']
      ELSE ARRAY[]::text[] END;
    FOREACH privilege_name IN ARRAY ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN'] LOOP
      IF pg_catalog.has_table_privilege('service_role', target, privilege_name) IS DISTINCT FROM (privilege_name = 'SELECT')
        OR pg_catalog.has_table_privilege('service_role', target, privilege_name || ' WITH GRANT OPTION') THEN
        RAISE EXCEPTION 'Unexpected effective server table privilege on a new object';
      END IF;
    END LOOP;
    FOR col IN SELECT a.attnum, a.attname FROM pg_catalog.pg_attribute a
      WHERE a.attrelid = target AND a.attnum > 0 AND NOT a.attisdropped LOOP
      FOREACH privilege_name IN ARRAY ARRAY['SELECT', 'INSERT', 'UPDATE', 'REFERENCES'] LOOP
        wanted := privilege_name = 'SELECT'
          OR (privilege_name = 'INSERT' AND col.attname = ANY(allowed_insert))
          OR (privilege_name = 'UPDATE' AND col.attname = ANY(allowed_update));
        IF pg_catalog.has_column_privilege('service_role', target, col.attnum, privilege_name) IS DISTINCT FROM wanted
          OR pg_catalog.has_column_privilege('service_role', target, col.attnum, privilege_name || ' WITH GRANT OPTION') THEN
          RAISE EXCEPTION 'Unexpected effective server column privilege on a new object';
        END IF;
      END LOOP;
    END LOOP;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'service_order_private' AND (NOT p.prosecdef OR p.proowner <> 'postgres'::regrole
      OR p.proconfig IS NULL OR pg_catalog.cardinality(p.proconfig) <> 1
      OR NOT (p.proconfig @> ARRAY['search_path=""']::text[]
        OR p.proconfig @> ARRAY['search_path=']::text[]))) THEN
    RAISE EXCEPTION 'Private functions require postgres ownership, SECURITY DEFINER and an empty search_path';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'service_order_private'
      AND pg_catalog.has_function_privilege('service_role', p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'Server role must use guarded DML rather than privileged financial RPCs';
  END IF;
END;
$verify$;

END;
$service_order_migration$;
