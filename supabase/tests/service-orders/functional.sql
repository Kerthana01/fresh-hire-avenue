\set ON_ERROR_STOP on
DO $local$
BEGIN
  IF pg_catalog.starts_with(current_database(), 'ca2_service_orders_') IS NOT TRUE
    OR current_setting('cluster_name') IS DISTINCT FROM 'ca2-service-orders-disposable'
    OR inet_server_addr() IS NULL
    OR host(inet_server_addr()) NOT IN ('127.0.0.1','::1') THEN
    RAISE EXCEPTION 'Disposable loopback test cluster required';
  END IF;
END;
$local$;
CREATE SCHEMA service_order_test;
CREATE FUNCTION service_order_test.ok(condition boolean, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF condition IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAIL: %', label; END IF; END;
$$;
CREATE FUNCTION service_order_test.denied(statement text, states text[] DEFAULT ARRAY['23514','42501','P0001','23505','23503'])
RETURNS void LANGUAGE plpgsql AS $$
DECLARE failed boolean := false;
BEGIN
  BEGIN EXECUTE statement;
  EXCEPTION WHEN OTHERS THEN
    IF SQLSTATE = ANY(states) THEN failed := true; ELSE RAISE; END IF;
  END;
  IF NOT failed THEN RAISE EXCEPTION 'Expected an authorization or integrity rejection'; END IF;
END;
$$;
CREATE FUNCTION service_order_test.admin_context() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('career_alerts.service_admin_actor','10000000-0000-4000-8000-000000000001',true);
  PERFORM set_config('career_alerts.service_admin_action',gen_random_uuid()::text,true);
  PERFORM set_config('career_alerts.service_admin_xid',pg_current_xact_id()::text,true);
END;
$$;
CREATE FUNCTION service_order_test.make_order(label text,
  owner_id uuid DEFAULT '20000000-0000-4000-8000-000000000002', lifetime interval DEFAULT interval '1 hour')
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE target uuid;
BEGIN
  PERFORM service_order_test.admin_context();
  INSERT INTO public.service_orders(request_key, customer_user_id, customer_verified_at,
    contact_name, contact_email, service_slug, variant_id, catalogue_version, scope_summary,
    deliverables, delivery_min_days, delivery_max_days, revision_kind, revision_rounds,
    policy_version, policy_snapshot, base_amount_paise)
  VALUES (gen_random_uuid(),owner_id,clock_timestamp(),'Fictional Example','fixture@example.invalid',
    'resume-creation','fresher','synthetic-v1',label,ARRAY['Synthetic deliverable'],2,3,'revision',2,
    'synthetic-v1','Synthetic policy fixture; not a production tax decision.',49900) RETURNING id INTO target;
  UPDATE public.service_orders SET tax_treatment='approved_no_additional_tax',tax_amount_paise=0,
    quoted_total_paise=49900,scope_confirmed_at=clock_timestamp(),quote_expires_at=clock_timestamp()+lifetime WHERE id=target;
  UPDATE public.service_orders SET quote_state='accepted',acceptance_digest=repeat('a',64) WHERE id=target;
  RETURN target;
END;
$$;
CREATE FUNCTION service_order_test.reserve_link(target uuid) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE result uuid;
BEGIN
  INSERT INTO public.service_payment_attempts(order_id,quote_version,request_key,expected_amount_paise)
    SELECT id,quote_version,gen_random_uuid(),quoted_total_paise FROM public.service_orders WHERE id=target
    RETURNING id INTO result;
  RETURN result;
END;
$$;
CREATE FUNCTION service_order_test.evidence(kind text, target uuid, next_state text,
  outcome text DEFAULT 'confirmed', source text DEFAULT 'verified_gateway_api',
  purpose text DEFAULT 'observation', object_id text DEFAULT NULL, prior_id uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE o uuid; revision bigint; prior text; operation uuid; amount integer; related text;
  event_name text; expires timestamptz; result uuid;
BEGIN
  IF kind='attempt' THEN
    SELECT a.order_id,a.state_revision,a.status,a.request_key,
      CASE WHEN next_state='captured' THEN a.expected_amount_paise ELSE a.expected_amount_paise END,
      CASE WHEN next_state='captured' THEN a.provider_link_id END,p.quote_expires_at
      INTO o,revision,prior,operation,amount,related,expires
      FROM public.service_payment_attempts a JOIN public.service_orders p ON p.id=a.order_id WHERE a.id=target;
    event_name := CASE WHEN next_state='captured' THEN 'payment_captured' ELSE 'link_updated' END;
  ELSE
    SELECT r.order_id,r.state_revision,r.status,r.request_key,r.amount_paise,a.provider_payment_id
      INTO o,revision,prior,operation,amount,related
      FROM public.service_refunds r JOIN public.service_payment_attempts a ON a.id=r.payment_attempt_id WHERE r.id=target;
    event_name := 'refund_updated';
  END IF;
  INSERT INTO public.service_payment_events(provider_event_id,event_type,payload_sha256,signature_verified_at,
    verification_source,evidence_purpose,target_kind,target_id,target_revision,expected_state,result_state,
    request_key,amount_paise,provider_object_id,related_provider_id,observed_outcome,observed_expires_at,order_id,reconciles_event_id)
  VALUES ('evt_'||gen_random_uuid(),event_name,repeat('b',64),clock_timestamp(),source,purpose,kind,target,
    revision,prior,next_state,operation,amount,object_id,related,outcome,expires,o,prior_id) RETURNING id INTO result;
  RETURN result;
END;
$$;
CREATE FUNCTION service_order_test.activate_link(target uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE evidence uuid; link_id text := 'link_'||replace(target::text,'-',''); expires timestamptz;
BEGIN
  UPDATE public.service_payment_attempts SET status='dispatching' WHERE id=target AND status='creating';
  evidence := service_order_test.evidence('attempt',target,'active','confirmed','verified_gateway_api','observation',link_id);
  SELECT p.quote_expires_at INTO expires FROM public.service_orders p
    JOIN public.service_payment_attempts a ON a.order_id=p.id WHERE a.id=target;
  UPDATE public.service_payment_attempts SET status='active',provider_link_id=link_id,
    link_expires_at=expires,transition_evidence_id=evidence WHERE id=target;
END;
$$;
CREATE FUNCTION service_order_test.capture(target uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE evidence uuid; payment_id text := 'pay_'||replace(target::text,'-','');
BEGIN
  evidence := service_order_test.evidence('attempt',target,'captured','succeeded','verified_webhook','observation',payment_id);
  UPDATE public.service_payment_attempts SET status='captured',provider_payment_id=payment_id,
    captured_amount_paise=expected_amount_paise,transition_evidence_id=evidence WHERE id=target;
END;
$$;
CREATE FUNCTION service_order_test.paid_order(label text) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE o uuid; a uuid;
BEGIN o:=service_order_test.make_order(label); a:=service_order_test.reserve_link(o);
  PERFORM service_order_test.activate_link(a); PERFORM service_order_test.capture(a); RETURN o;
END;
$$;
CREATE FUNCTION service_order_test.reserve_refund(target uuid, amount integer) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE result uuid;
BEGIN
  PERFORM service_order_test.admin_context();
  INSERT INTO public.service_refunds(order_id,payment_attempt_id,request_key,amount_paise,reason_code)
    SELECT a.order_id,a.id,gen_random_uuid(),amount,'service_correction'
      FROM public.service_payment_attempts a WHERE a.id=target RETURNING id INTO result;
  RETURN result;
END;
$$;
CREATE FUNCTION service_order_test.refund_result(target uuid, next_state text, outcome text,
  source text DEFAULT 'verified_webhook', purpose text DEFAULT 'observation', object_id text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE e uuid; provider text;
BEGIN
  IF purpose='reconciliation' THEN PERFORM service_order_test.admin_context(); END IF;
  SELECT provider_refund_id INTO provider FROM public.service_refunds WHERE id=target;
  IF object_id IS NOT NULL THEN provider:=object_id;
  ELSIF outcome<>'not_created' AND provider IS NULL THEN provider:='rfnd_'||replace(target::text,'-',''); END IF;
  e:=service_order_test.evidence('refund',target,next_state,outcome,source,purpose,provider);
  UPDATE public.service_refunds SET status=next_state,provider_refund_id=provider,transition_evidence_id=e WHERE id=target;
END;
$$;
GRANT USAGE ON SCHEMA service_order_test TO anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION service_order_test.ok(boolean,text),service_order_test.denied(text,text[]) TO anon,authenticated,service_role;

BEGIN;
-- All functional fixtures are rolled back; helpers persist only in the disposable DB.
-- Every positive financial operation below runs with the actual restricted DML
-- grants. Test helpers are SECURITY INVOKER; none elevates service_role to owner.
SET LOCAL ROLE service_role;
SELECT service_order_test.ok(current_user='service_role','restricted positive workflow role');
SELECT service_order_test.ok(NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='service_order_test' AND p.prosecdef),'test helpers never elevate the restricted role');
DO $tests$
DECLARE o uuid; a uuid; e uuid; r uuid; r2 uuid; id2 uuid; n bigint; original uuid; abandoned uuid; retry uuid; snapshot jsonb; initial_delivery timestamptz; fresh uuid; other_order uuid; other_capture uuid; other_refund uuid; provider text;
BEGIN
  o:=service_order_test.make_order('expiry',lifetime=>interval '1 second'); a:=service_order_test.reserve_link(o);
  PERFORM pg_sleep(1.1);
  PERFORM service_order_test.denied(format('UPDATE public.service_payment_attempts SET status=''dispatching'' WHERE id=%L',a));
  PERFORM service_order_test.ok((SELECT dispatch_started_at IS NULL FROM public.service_payment_attempts WHERE id=a),'expired dispatch denied');

  o:=service_order_test.make_order('hold before dispatch'); a:=service_order_test.reserve_link(o);
  INSERT INTO public.service_payment_events(provider_event_id,event_type,payload_sha256,signature_verified_at,order_id,status)
    VALUES ('evt_'||gen_random_uuid(),'unrecognised',repeat('c',64),clock_timestamp(),o,'quarantined');
  PERFORM service_order_test.denied(format('UPDATE public.service_payment_attempts SET status=''dispatching'' WHERE id=%L',a));
  PERFORM service_order_test.denied(format('INSERT INTO public.service_payment_attempts(order_id,quote_version,request_key,expected_amount_paise) VALUES(%L,1,gen_random_uuid(),1)',o));

  o:=service_order_test.make_order('cancellation'); a:=service_order_test.reserve_link(o);
  PERFORM service_order_test.denied(format('UPDATE public.service_orders SET fulfilment_state=''cancelled'' WHERE id=%L',o));
  PERFORM service_order_test.activate_link(a);
  PERFORM service_order_test.denied(format('UPDATE public.service_orders SET quote_state=''withdrawn'' WHERE id=%L',o));
  PERFORM service_order_test.denied(format('UPDATE public.service_orders SET fulfilment_state=''cancelled'' WHERE id=%L',o));
  UPDATE public.service_payment_attempts SET status='unknown' WHERE id=a;
  PERFORM service_order_test.denied(format('UPDATE public.service_orders SET fulfilment_state=''cancelled'' WHERE id=%L',o));
  e:=service_order_test.evidence('attempt',a,'cancelled','confirmed','verified_gateway_api','reconciliation','link_'||replace(a::text,'-',''));
  UPDATE public.service_payment_attempts SET status='cancelled',transition_evidence_id=e WHERE id=a;
  UPDATE public.service_orders SET fulfilment_state='cancelled' WHERE id=o;
  PERFORM service_order_test.capture(a);
  PERFORM service_order_test.ok((SELECT capture_disposition='unexpected' FROM public.service_payment_attempts WHERE id=a),'capture after order cancellation quarantined');
  PERFORM service_order_test.ok((SELECT financial_hold AND payment_state='review_required' FROM public.service_orders WHERE id=o),'late capture holds order');

  o:=service_order_test.make_order('stale proof'); a:=service_order_test.reserve_link(o);
  PERFORM service_order_test.activate_link(a);
  e:=service_order_test.evidence('attempt',a,'failed','confirmed','verified_gateway_api','reconciliation','link_'||replace(a::text,'-',''));
  UPDATE public.service_payment_attempts SET status='unknown' WHERE id=a;
  PERFORM service_order_test.denied(format('UPDATE public.service_payment_attempts SET status=''failed'',transition_evidence_id=%L WHERE id=%L',e,a));
  PERFORM service_order_test.ok((SELECT consumed_at IS NULL FROM public.service_payment_events WHERE id=e),'stale evidence retained unconsumed');

  PERFORM service_order_test.denied(format('UPDATE public.service_payment_events SET status=''ignored'',processed_at=clock_timestamp(),outcome_code=''duplicate_effect'' WHERE id=%L',e));
  PERFORM service_order_test.admin_context();
  fresh:=service_order_test.evidence('attempt',a,'failed','confirmed','verified_gateway_api','reconciliation',
    'link_'||replace(a::text,'-',''),e);
  UPDATE public.service_payment_attempts SET status='failed',transition_evidence_id=fresh WHERE id=a;
  PERFORM service_order_test.ok((SELECT financial_hold FROM public.service_orders WHERE id=o),'stale receipt holds until explicit reconciliation');
  UPDATE public.service_payment_events SET superseded_by=fresh WHERE id=e;
  PERFORM service_order_test.ok((SELECT NOT financial_hold FROM public.service_orders WHERE id=o),'fresh exact API proof resolves stale receipt');
  PERFORM service_order_test.ok((SELECT superseded_by=fresh AND consumed_at IS NULL AND reconciled_by='10000000-0000-4000-8000-000000000001'
    AND reconciled_xid=pg_current_xact_id()::text FROM public.service_payment_events WHERE id=e),'immutable stale evidence retains current admin attribution');
  PERFORM service_order_test.denied(format('UPDATE public.service_payment_events SET superseded_by=NULL WHERE id=%L',e));

  o:=service_order_test.paid_order('unmatched receipt');
  SELECT canonical_payment_attempt_id INTO a FROM public.service_orders WHERE id=o;
  SELECT provider_payment_id INTO provider FROM public.service_payment_attempts WHERE id=a;
  INSERT INTO public.service_payment_events(provider_event_id,event_type,payload_sha256,signature_verified_at,
    provider_object_id,related_provider_id,amount_paise,observed_outcome)
    SELECT 'evt_'||gen_random_uuid(),'payment_captured',repeat('c',64),clock_timestamp(),provider,provider_link_id,49900,'succeeded'
      FROM public.service_payment_attempts WHERE id=a RETURNING id INTO e;
  PERFORM service_order_test.ok((SELECT status='quarantined' AND order_id IS NULL FROM public.service_payment_events WHERE id=e),'unmatched verified receipt preserved');
  PERFORM service_order_test.ok(EXISTS(SELECT 1 FROM public.service_order_actions WHERE source_id=e AND order_id IS NULL
    AND source_table='service_payment_events'),'unmatched event-only audit preserved');
  fresh:=service_order_test.evidence('attempt',a,'captured','succeeded','verified_gateway_api','reconciliation',provider,e);
  UPDATE public.service_payment_events SET status='processed' WHERE id=fresh;
  PERFORM service_order_test.ok((SELECT financial_hold AND captured_paise=49900 FROM public.service_orders WHERE id=o),'unmatched reconciliation proof does not prematurely clear hold or double count');
  UPDATE public.service_payment_events SET superseded_by=fresh WHERE id=e;
  PERFORM service_order_test.ok((SELECT NOT financial_hold AND captured_paise=49900 FROM public.service_orders WHERE id=o),'matched receipt reconciles without capture rewrite');
  PERFORM service_order_test.ok(EXISTS(SELECT 1 FROM public.service_order_actions WHERE source_id=e AND actor_kind='admin'
    AND admin_action_id=current_setting('career_alerts.service_admin_action')::uuid),'reconciliation audit uses current administrator');

  -- Committed receipts are represented by outer-transaction rows; the exception
  -- subtransaction models a worker losing its transaction after proof consumption.
  o:=service_order_test.paid_order('interrupted and abandoned proofs');
  SELECT canonical_payment_attempt_id INTO a FROM public.service_orders WHERE id=o;
  SELECT provider_payment_id INTO provider FROM public.service_payment_attempts WHERE id=a;
  INSERT INTO public.service_payment_events(provider_event_id,event_type,payload_sha256,signature_verified_at,
    provider_object_id,related_provider_id,amount_paise,observed_outcome)
    SELECT 'evt_'||gen_random_uuid(),'payment_captured',repeat('d',64),clock_timestamp(),provider,provider_link_id,49900,'succeeded'
      FROM public.service_payment_attempts WHERE id=a RETURNING id INTO original;
  abandoned:=service_order_test.evidence('attempt',a,'captured','succeeded','verified_gateway_api','reconciliation',provider,original);
  BEGIN
    UPDATE public.service_payment_events SET status='processed' WHERE id=abandoned;
    RAISE EXCEPTION USING ERRCODE='P0002',MESSAGE='Simulated interrupted reconciliation transaction';
  EXCEPTION WHEN no_data_found THEN NULL;
  END;
  PERFORM service_order_test.ok((SELECT consumed_at IS NULL AND superseded_by IS NULL FROM public.service_payment_events WHERE id=abandoned),'interrupted proof consumption rolls back');
  PERFORM service_order_test.ok((SELECT financial_hold AND captured_paise=49900 FROM public.service_orders WHERE id=o),'interrupted proof keeps hold and financial totals');
  retry:=service_order_test.evidence('attempt',a,'captured','succeeded','verified_gateway_api','reconciliation',provider,abandoned);
  PERFORM service_order_test.ok((SELECT reconciliation_root_id=original FROM public.service_payment_events WHERE id=retry),'proof descendants share immutable original root');
  UPDATE public.service_payment_events SET status='processed' WHERE id=retry;
  UPDATE public.service_payment_events SET superseded_by=retry WHERE id=abandoned;
  PERFORM service_order_test.ok((SELECT financial_hold FROM public.service_orders WHERE id=o),'retiring abandoned child does not release unmatched root hold');
  UPDATE public.service_payment_events SET superseded_by=retry WHERE id=original;
  PERFORM service_order_test.ok((SELECT NOT financial_hold AND captured_paise=49900 FROM public.service_orders WHERE id=o),'abandoned proof and unmatched root recover without permanent hold');

  -- A consumed proof can become stale before its original receipt is linked.
  -- A later success advances the refund revision but never adds a second payment.
  o:=service_order_test.paid_order('superseded consumed refund proof');
  SELECT canonical_payment_attempt_id INTO a FROM public.service_orders WHERE id=o;
  r:=service_order_test.reserve_refund(a,49900); UPDATE public.service_refunds SET status='submitted' WHERE id=r;
  provider:='rfnd_recovery_'||replace(r::text,'-','');
  original:=service_order_test.evidence('refund',r,'failed','failed','verified_gateway_api','reconciliation',provider);
  abandoned:=service_order_test.evidence('refund',r,'succeeded','succeeded','verified_gateway_api','reconciliation',provider,original);
  UPDATE public.service_refunds SET status='succeeded',provider_refund_id=provider,transition_evidence_id=abandoned WHERE id=r;
  SELECT to_jsonb(event_row)-ARRAY['updated_at','superseded_by','reconciled_at','reconciled_by','reconciled_action','reconciled_xid']
    INTO snapshot FROM public.service_payment_events AS event_row WHERE event_row.id=abandoned;
  PERFORM service_order_test.refund_result(r,'succeeded','succeeded',object_id=>provider);
  PERFORM service_order_test.denied(format('UPDATE public.service_payment_events SET superseded_by=%L WHERE id=%L',abandoned,original));
  retry:=service_order_test.evidence('refund',r,'succeeded','succeeded','verified_gateway_api','reconciliation',provider,original);
  UPDATE public.service_payment_events SET status='processed' WHERE id=retry;
  UPDATE public.service_payment_events SET superseded_by=retry WHERE id=abandoned;
  PERFORM service_order_test.ok((SELECT (to_jsonb(event_row)-ARRAY['updated_at','superseded_by','reconciled_at','reconciled_by','reconciled_action','reconciled_xid'])=snapshot
    AND event_row.consumed_at IS NOT NULL AND event_row.refund_identity_anchor AND event_row.status='processed' FROM public.service_payment_events AS event_row WHERE event_row.id=abandoned),'superseded consumed proof preserves immutable money and owner anchor');
  PERFORM service_order_test.ok((SELECT financial_hold AND refunded_paise=49900 FROM public.service_orders WHERE id=o),'root hold persists after consumed proof retirement');
  UPDATE public.service_payment_events SET superseded_by=retry WHERE id=original;
  PERFORM service_order_test.ok((SELECT NOT financial_hold AND refunded_paise=49900 AND refund_reserved_paise=49900 FROM public.service_orders WHERE id=o),'superseded financial proof recovers without duplicate refund or permanent hold');
  -- Even an unnecessary new proof after root resolution can be retired safely.
  abandoned:=service_order_test.evidence('refund',r,'succeeded','succeeded','verified_gateway_api','reconciliation',provider,original);
  retry:=service_order_test.evidence('refund',r,'succeeded','succeeded','verified_gateway_api','reconciliation',provider,abandoned);
  UPDATE public.service_payment_events SET status='processed' WHERE id=retry;
  PERFORM service_order_test.ok((SELECT financial_hold FROM public.service_orders WHERE id=o),'abandoned proof still holds despite already resolved root');
  UPDATE public.service_payment_events SET superseded_by=retry WHERE id=abandoned;
  PERFORM service_order_test.ok((SELECT NOT financial_hold AND refunded_paise=49900 FROM public.service_orders WHERE id=o),'unneeded proof after root resolution has guarded recovery');
  PERFORM service_order_test.denied(format('UPDATE public.service_payment_events SET payload_sha256=repeat(''a'',64),superseded_by=%L WHERE id=%L',retry,abandoned));

  o:=service_order_test.make_order('late capture while recovering proof');
  a:=service_order_test.reserve_link(o); PERFORM service_order_test.activate_link(a);
  provider:='link_'||replace(a::text,'-','');
  original:=service_order_test.evidence('attempt',a,'failed','confirmed','verified_gateway_api','reconciliation',provider);
  UPDATE public.service_payment_attempts SET status='unknown' WHERE id=a;
  abandoned:=service_order_test.evidence('attempt',a,'cancelled','confirmed','verified_gateway_api','reconciliation',provider,original);
  UPDATE public.service_payment_attempts SET status='cancelled',transition_evidence_id=abandoned WHERE id=a;
  PERFORM service_order_test.capture(a);
  SELECT provider_payment_id INTO provider FROM public.service_payment_attempts WHERE id=a;
  retry:=service_order_test.evidence('attempt',a,'captured','succeeded','verified_gateway_api','reconciliation',provider,original);
  UPDATE public.service_payment_events SET status='processed' WHERE id=retry;
  UPDATE public.service_payment_events SET superseded_by=retry WHERE id=abandoned;
  UPDATE public.service_payment_events SET superseded_by=retry WHERE id=original;
  PERFORM service_order_test.ok((SELECT financial_hold AND captured_paise=49900 AND payment_state='review_required' FROM public.service_orders WHERE id=o),'recovering superseded link proof preserves genuine late-capture hold');
  PERFORM service_order_test.ok((SELECT capture_disposition='unexpected' FROM public.service_payment_attempts WHERE id=a),'recovery does not reclassify unexpected money');

  o:=service_order_test.paid_order('global refund owner');
  SELECT canonical_payment_attempt_id INTO a FROM public.service_orders WHERE id=o;
  r:=service_order_test.reserve_refund(a,10000); UPDATE public.service_refunds SET status='submitted' WHERE id=r;
  provider:='rfnd_primary_'||replace(r::text,'-','');
  PERFORM service_order_test.refund_result(r,'succeeded','succeeded',object_id=>provider);
  provider:='rfnd_additional_'||replace(r::text,'-','');
  PERFORM service_order_test.refund_result(r,'succeeded','succeeded',object_id=>provider);
  PERFORM service_order_test.ok((SELECT reconciliation_required AND observed_success_paise=20000 FROM public.service_refunds WHERE id=r),'additional refund identity retains monetary facts');
  other_order:=service_order_test.paid_order('duplicate secondary identity');
  SELECT canonical_payment_attempt_id INTO other_capture FROM public.service_orders WHERE id=other_order;
  other_refund:=service_order_test.reserve_refund(other_capture,10000); UPDATE public.service_refunds SET status='submitted' WHERE id=other_refund;
  fresh:=service_order_test.evidence('refund',other_refund,'failed','failed','verified_gateway_api','reconciliation',provider);
  PERFORM service_order_test.ok((SELECT status='quarantined' FROM public.service_payment_events WHERE id=fresh),'duplicate refund identity quarantined even for contradictory negative outcome');
  UPDATE public.service_payment_events SET status='processing' WHERE id=fresh;
  PERFORM service_order_test.denied(format('UPDATE public.service_refunds SET status=''failed'',transition_evidence_id=%L WHERE id=%L',fresh,other_refund),ARRAY['23505']);
  -- A conflict remains evidence, never a second owner or a discarded observation.
  PERFORM service_order_test.ok((SELECT count(*)=1 FROM public.service_payment_events WHERE provider_object_id=provider AND refund_identity_anchor),'one globally unique provider refund owner');
  PERFORM service_order_test.ok((SELECT consumed_at IS NULL FROM public.service_payment_events WHERE id=fresh),'conflicting refund receipt remains unconsumed');
  PERFORM service_order_test.ok((SELECT financial_hold FROM public.service_orders WHERE id=other_order),'identity conflict keeps affected order on hold');

  o:=service_order_test.paid_order('positive then negative'); SELECT canonical_payment_attempt_id INTO a FROM public.service_orders WHERE id=o;
  r:=service_order_test.reserve_refund(a,49900); UPDATE public.service_refunds SET status='submitted' WHERE id=r;
  PERFORM service_order_test.refund_result(r,'succeeded','succeeded');
  PERFORM service_order_test.refund_result(r,'failed','failed');
  PERFORM service_order_test.ok((SELECT status='review_required' AND observed_success_paise=49900 FROM public.service_refunds WHERE id=r),'contradiction retains observed success');
  PERFORM service_order_test.ok((SELECT financial_hold AND refunded_paise=49900 FROM public.service_orders WHERE id=o),'negative evidence cannot erase refunded money');
  PERFORM service_order_test.refund_result(r,'succeeded','succeeded','verified_gateway_api','reconciliation');
  PERFORM service_order_test.ok((SELECT status='succeeded' AND NOT reconciliation_required FROM public.service_refunds WHERE id=r),'fresh admin API reconciliation resolves consistent facts');
  PERFORM service_order_test.refund_result(r,'succeeded','succeeded');
  PERFORM service_order_test.ok((SELECT refunded_paise=49900 FROM public.service_orders WHERE id=o),'repeated success is not counted twice');

  o:=service_order_test.paid_order('late success after absence'); SELECT canonical_payment_attempt_id INTO a FROM public.service_orders WHERE id=o;
  r:=service_order_test.reserve_refund(a,30000); UPDATE public.service_refunds SET status='submitted' WHERE id=r;
  PERFORM service_order_test.refund_result(r,'failed','not_created','verified_gateway_api','reconciliation');
  r2:=service_order_test.reserve_refund(a,40000);
  PERFORM service_order_test.refund_result(r,'succeeded','succeeded');
  PERFORM service_order_test.ok((SELECT financial_hold AND refund_overcommit_paise=20100 AND refunded_paise=30000 FROM public.service_orders WHERE id=o),'late financial fact retained with explicit overcommit');
  PERFORM service_order_test.denied(format('UPDATE public.service_refunds SET status=''submitted'' WHERE id=%L',r2));
  PERFORM service_order_test.admin_context(); UPDATE public.service_refunds SET status='cancelled' WHERE id=r2;
  PERFORM service_order_test.ok((SELECT financial_hold FROM public.service_orders WHERE id=o),'cancelling unsubmitted reservation alone does not clear contradiction');
  PERFORM service_order_test.refund_result(r,'succeeded','succeeded','verified_gateway_api','reconciliation');
  PERFORM service_order_test.ok((SELECT NOT financial_hold AND refunded_paise=30000 FROM public.service_orders WHERE id=o),'fresh evidence resolves hold after capacity is restored');

  o:=service_order_test.paid_order('revision window');
  UPDATE public.service_orders SET fulfilment_state='awaiting_payment' WHERE id=o;
  UPDATE public.service_orders SET fulfilment_state='awaiting_information' WHERE id=o;
  UPDATE public.service_orders SET necessary_information_at=clock_timestamp(),fulfilment_state='ready' WHERE id=o;
  UPDATE public.service_orders SET fulfilment_state='in_progress' WHERE id=o;
  UPDATE public.service_orders SET fulfilment_state='delivered' WHERE id=o;
  UPDATE public.service_orders SET fulfilment_state='revision_requested' WHERE id=o;
  UPDATE public.service_orders SET fulfilment_state='in_progress' WHERE id=o;
  UPDATE public.service_orders SET fulfilment_state='delivered' WHERE id=o;
  SELECT first_delivered_at INTO initial_delivery FROM public.service_orders WHERE id=o;
  UPDATE public.service_orders SET fulfilment_state='completed' WHERE id=o;
  UPDATE public.service_orders SET fulfilment_state='revision_requested' WHERE id=o;
  PERFORM service_order_test.ok((SELECT revision_requests=2 AND first_delivered_at=initial_delivery FROM public.service_orders WHERE id=o),'redelivery preserves remaining included revision in original window');
  UPDATE public.service_orders SET fulfilment_state='in_progress' WHERE id=o;
  UPDATE public.service_orders SET fulfilment_state='delivered' WHERE id=o;
  PERFORM service_order_test.ok((SELECT first_delivered_at=initial_delivery AND delivered_at>=initial_delivery FROM public.service_orders WHERE id=o),'redelivery does not renew initial window');
  PERFORM service_order_test.denied(format('UPDATE public.service_orders SET fulfilment_state=''revision_requested'' WHERE id=%L',o));

  o:=service_order_test.make_order('administrator attribution');
  PERFORM set_config('career_alerts.service_admin_xid','0',true);
  PERFORM service_order_test.denied(format('UPDATE public.service_orders SET requirements=''Fictional update'' WHERE id=%L',o),ARRAY['42501']);
  PERFORM service_order_test.admin_context();
  UPDATE public.service_orders SET requirements='Fictional current action' WHERE id=o;
  PERFORM service_order_test.ok((SELECT last_admin_xid=pg_current_xact_id()::text AND last_admin_action=current_setting('career_alerts.service_admin_action')::uuid FROM public.service_orders WHERE id=o),'current transaction attribution');
  PERFORM service_order_test.denied('UPDATE public.service_order_actions SET action_code=''details_changed''');
  PERFORM service_order_test.denied('DELETE FROM public.service_order_actions');
  PERFORM service_order_test.denied('TRUNCATE public.service_order_actions');
  PERFORM service_order_test.denied('UPDATE public.service_payment_events SET payload_sha256=repeat(''c'',64) WHERE consumed_at IS NOT NULL');

  -- Persist only inside this rollback transaction for API-role isolation assertions.
  o:=service_order_test.make_order('owner A');
  id2:=service_order_test.make_order('owner B','30000000-0000-4000-8000-000000000003');
END;
$tests$;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
SELECT service_order_test.ok(NOT EXISTS(SELECT 1 FROM public.customer_service_orders WHERE scope_summary='owner B'),'A cannot read B');
SELECT service_order_test.ok(EXISTS(SELECT 1 FROM public.customer_service_orders WHERE scope_summary='owner A'),'A reads own safe projection');
SELECT service_order_test.denied('SELECT contact_email FROM public.service_orders',ARRAY['42501']);
SELECT service_order_test.denied('UPDATE public.service_orders SET fulfilment_state=''cancelled''',ARRAY['42501']);
SELECT service_order_test.denied('SELECT * FROM public.service_refunds',ARRAY['42501']);
SELECT service_order_test.denied('SELECT service_order_private.current_admin()',ARRAY['42501']);
SELECT set_config('request.jwt.claim.sub','30000000-0000-4000-8000-000000000003',true);
SELECT service_order_test.ok(NOT EXISTS(SELECT 1 FROM public.customer_service_orders WHERE scope_summary='owner A'),'B cannot read A');
SELECT service_order_test.ok(EXISTS(SELECT 1 FROM public.customer_service_orders WHERE scope_summary='owner B'),'B reads own projection');
SET LOCAL ROLE anon;
SELECT service_order_test.denied('SELECT * FROM public.customer_service_orders',ARRAY['42501']);
SELECT service_order_test.denied('INSERT INTO public.service_orders(request_key) VALUES(gen_random_uuid())',ARRAY['42501']);
RESET ROLE;
-- Pure deadline arithmetic runs as the test owner because private helpers remain
-- non-executable by service_role. Financial workflows above use its real grants.
SET LOCAL TIME ZONE 'America/New_York';
SELECT service_order_test.ok(service_order_private.revision_window_open('2026-12-04 10:00:00+05:30','2026-12-07 10:00:00+05:30'),'calendar window includes weekends');
SELECT service_order_test.ok(service_order_private.revision_window_open('2026-12-04 10:00:00+05:30','2026-12-11 10:00:00+05:30'),'exact seven-calendar-day boundary included');
SELECT service_order_test.ok(NOT service_order_private.revision_window_open('2026-12-04 10:00:00+05:30','2026-12-11 10:00:00.000001+05:30'),'after original window rejected');
SELECT service_order_test.ok(NOT service_order_private.revision_window_open('2026-12-04 10:00:00+05:30','2026-12-04 09:59:59+05:30'),'requests before initial delivery rejected');
SELECT service_order_test.ok(NOT service_order_private.revision_window_open(NULL,clock_timestamp()),'undelivered service has no revision window');
ROLLBACK;
\echo LOCAL_FUNCTIONAL_TESTS_PASSED
