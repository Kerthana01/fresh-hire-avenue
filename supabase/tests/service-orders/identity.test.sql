\set ON_ERROR_STOP on
-- Read-only predicates only. No roles, schema, migration or customer records.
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

SELECT jsonb_build_object(
  'postgresql_version', current_setting('server_version'),
  'database_prefix_valid', starts_with(current_database(), 'ca2_service_orders_'),
  'cluster_identity_valid', current_setting('cluster_name') = 'ca2-service-orders-disposable',
  'server_address_text', inet_server_addr()::text,
  'server_address_host', host(inet_server_addr()),
  'legacy_address_check_rejects', inet_server_addr()::text NOT IN ('127.0.0.1','::1'),
  'corrected_address_check_accepts', host(inet_server_addr()) IN ('127.0.0.1','::1')
)::text;

DO $cases$
DECLARE probe record; reject boolean; tested integer := 0;
BEGIN
  FOR probe IN SELECT * FROM (VALUES
    ('ipv4', 'ca2_service_orders_fixture', 'ca2-service-orders-disposable', '127.0.0.1'::inet, true),
    ('ipv4-mask', 'ca2_service_orders_fixture', 'ca2-service-orders-disposable', '127.0.0.1/32'::inet, true),
    ('ipv6', 'ca2_service_orders_fixture', 'ca2-service-orders-disposable', '::1'::inet, true),
    ('ipv6-mask', 'ca2_service_orders_fixture', 'ca2-service-orders-disposable', '::1/128'::inet, true),
    ('null-address', 'ca2_service_orders_fixture', 'ca2-service-orders-disposable', NULL::inet, false),
    ('other-loopback-host', 'ca2_service_orders_fixture', 'ca2-service-orders-disposable', '127.0.0.2'::inet, false),
    ('private-network', 'ca2_service_orders_fixture', 'ca2-service-orders-disposable', '10.0.0.1'::inet, false),
    ('public-network', 'ca2_service_orders_fixture', 'ca2-service-orders-disposable', '198.51.100.7'::inet, false),
    ('mapped-ipv6', 'ca2_service_orders_fixture', 'ca2-service-orders-disposable', '::ffff:127.0.0.1'::inet, false),
    ('wrong-database', 'postgres', 'ca2-service-orders-disposable', '127.0.0.1'::inet, false),
    ('lookalike-database', 'ca2XserviceYordersZfixture', 'ca2-service-orders-disposable', '127.0.0.1'::inet, false),
    ('null-database', NULL::text, 'ca2-service-orders-disposable', '127.0.0.1'::inet, false),
    ('wrong-cluster', 'ca2_service_orders_fixture', 'another-cluster', '127.0.0.1'::inet, false),
    ('null-cluster', 'ca2_service_orders_fixture', NULL::text, '127.0.0.1'::inet, false)
  ) AS target(label, database_name, cluster_name, address, expected) LOOP
    -- Static regressions require this predicate to match each real SQL guard.
    reject := pg_catalog.starts_with(probe.database_name, 'ca2_service_orders_') IS NOT TRUE
      OR probe.cluster_name IS DISTINCT FROM 'ca2-service-orders-disposable'
      OR probe.address IS NULL
      OR host(probe.address) NOT IN ('127.0.0.1','::1');
    IF (NOT reject) IS DISTINCT FROM probe.expected THEN
      RAISE EXCEPTION 'Identity guard case failed: %', probe.label;
    END IF;
    tested := tested + 1;
  END LOOP;
  IF tested <> 14 THEN RAISE EXCEPTION 'Identity cases incomplete'; END IF;
END;
$cases$;
\echo IDENTITY_GUARD_TESTS_PASSED (14 read-only identity cases)
