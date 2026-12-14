// Source/catalog-assertion review only. These tests do not execute PostgreSQL or prove live RLS.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";

const originalFetch = globalThis.fetch;
let requests = 0;
globalThis.fetch = () => {
  requests++;
  throw Error("Schema source tests forbid network.");
};
after(() => {
  globalThis.fetch = originalFetch;
  assert.equal(requests, 0);
});

const migration = "20261207000000_add_personal_career_dashboard.sql";
const readMigration = (name) =>
  readFileSync(new URL("../../../supabase/migrations/" + name, import.meta.url), "utf8");
const raw = readMigration(migration);
const sql = raw.replace(/--[^\r\n]*/g, "");
const compact = (value) => value.replace(/\s+/g, " ").trim();
const canonical = (value) =>
  compact(value)
    .replace(/\s*([(),=])\s*/g, "$1")
    .toLowerCase();
// Split comma-separated definitions, preserving quoted strings and nested expressions.
function splitDefinitions(value) {
  const parts = [];
  let depth = 0,
    quoted = false,
    start = 0;
  for (let i = 0; i < value.length; i++) {
    const c = value[i];
    if (c === "'") {
      if (quoted && value[i + 1] === "'") {
        i++;
        continue;
      }
      quoted = !quoted;
    } else if (!quoted) {
      if (c === "(") depth++;
      if (c === ")") depth--;
      assert.ok(depth >= 0, "Unbalanced SQL source expression");
      if (c === "," && depth === 0) {
        parts.push(value.slice(start, i).trim());
        start = i + 1;
      }
    }
  }
  assert.equal(depth, 0);
  assert.equal(quoted, false);
  parts.push(value.slice(start).trim());
  return parts;
}
const tables = Object.fromEntries(
  [...sql.matchAll(/CREATE TABLE public\.(\w+)\s*\(([\s\S]*?)\n\s*\);/g)].map((m) => [
    m[1],
    splitDefinitions(m[2]),
  ]),
);
const columns = (table) =>
  Object.fromEntries(
    tables[table]
      .filter((part) => !/^PRIMARY KEY/.test(part))
      .map((part) => [part.match(/^\w+/)[0], compact(part)]),
  );
const policies = [
  ...sql.matchAll(
    /CREATE POLICY (\w+) ON public\.(\w+) FOR (SELECT|INSERT|UPDATE|DELETE) TO authenticated\s+([\s\S]*?);/g,
  ),
].map((m) => ({ name: m[1], table: m[2], command: m[3], body: canonical(m[4]) }));
const policy = (table, command) =>
  policies.find((p) => p.table === table && p.command === command)?.body;
const owner = "user_id = (SELECT auth.uid())";

test("one atomic statement creates only the three approved tables and published view", () => {
  assert.equal((sql.match(/\bDO \$dashboard\$/g) ?? []).length, 1);
  assert.match(sql.trim(), /^DO \$dashboard\$[\s\S]*END;\s*\$dashboard\$;$/);
  assert.deepEqual(Object.keys(tables).sort(), ["job_applications", "saved_jobs", "user_profiles"]);
  assert.equal((sql.match(/CREATE VIEW\b/g) ?? []).length, 1);
  assert.doesNotMatch(
    sql,
    /CREATE OR REPLACE|CREATE (?:TABLE|VIEW|INDEX) IF NOT EXISTS|\bDROP\s|ALTER DEFAULT PRIVILEGES|ALTER ROLE|ALTER USER|CONCURRENTLY|^\s*(?:COMMIT|ROLLBACK|START TRANSACTION)\b/m,
  );
  assert.doesNotMatch(sql, /^\s*(?:INSERT INTO|UPDATE public\.|DELETE FROM|TRUNCATE\s)/m);
  assert.match(sql, /current_user <> 'postgres'/);
  assert.match(sql, /server_version_num'\)::integer < 170000/);
});

test("referenced job columns and UUID auth key match historical schema definitions", () => {
  const base = readMigration("20260614044735_76bb6a9c-8b08-430c-b525-ceed98e2bab0.sql");
  const jobBlock = base.match(/CREATE TABLE public\.jobs \(([\s\S]*?)\n\);/)[1];
  const types = {
    id: "UUID",
    slug: "TEXT",
    company_name: "TEXT",
    company_logo: "TEXT",
    job_title: "TEXT",
    location: "TEXT",
    experience: "TEXT",
    salary: "TEXT",
    created_at: "TIMESTAMPTZ",
    is_featured: "BOOLEAN",
    is_published: "BOOLEAN",
  };
  for (const [name, type] of Object.entries(types))
    assert.match(jobBlock, new RegExp("\\b" + name + " " + type + "\\b"));
  assert.match(base, /user_id UUID NOT NULL REFERENCES auth\.users\(id\)/);
  assert.match(sql, /a\.attname = expected\.column_name/);
  assert.match(sql, /a\.atttypid = expected\.type_oid AND a\.attnotnull = expected\.not_null/);
  assert.match(sql, /a\.attrelid = 'auth\.users'::regclass/);
});

test("all private columns have the approved names and types", () => {
  const expected = {
    user_profiles: {
      user_id: "uuid",
      display_name: "text",
      career_level: "text",
      preferred_roles: "text",
      preferred_locations: "text",
      skills: "text",
      created_at: "timestamptz",
      updated_at: "timestamptz",
    },
    saved_jobs: { user_id: "uuid", job_id: "uuid", created_at: "timestamptz" },
    job_applications: {
      id: "uuid",
      user_id: "uuid",
      job_id: "uuid",
      job_title: "text",
      company_name: "text",
      application_date: "date",
      status: "text",
      interview_at: "timestamptz",
      notes: "text",
      created_at: "timestamptz",
      updated_at: "timestamptz",
    },
  };
  for (const [table, fields] of Object.entries(expected)) {
    const actual = columns(table);
    assert.deepEqual(Object.keys(actual), Object.keys(fields));
    for (const [name, type] of Object.entries(fields))
      assert.match(actual[name], new RegExp("^" + name + " " + type + "\\b"));
    assert.match(actual.user_id, /DEFAULT auth\.uid\(\)/);
    assert.match(actual.created_at, /NOT NULL DEFAULT now\(\)/);
  }
  assert.match(columns("job_applications").id, /PRIMARY KEY DEFAULT gen_random_uuid\(\)/);
  assert.match(columns("user_profiles").user_id, /PRIMARY KEY/);
});

test("profile limits, optional fields and career levels are bounded without adding sensitive fields", () => {
  const c = columns("user_profiles");
  for (const [name, max] of [
    ["display_name", 120],
    ["preferred_roles", 500],
    ["preferred_locations", 500],
    ["skills", 1000],
  ])
    assert.match(c[name], new RegExp("char_length\\(" + name + "\\) <= " + max + "\\b"));
  assert.match(c.display_name, /btrim\(display_name\) <> ''/);
  assert.deepEqual(
    [...c.career_level.matchAll(/'([^']+)'/g)].map((m) => m[1]),
    ["student", "fresher", "internship", "experienced", "career_switcher"],
  );
  assert.doesNotMatch(
    tables.user_profiles.join(" "),
    /resume|password|token|salary|cover_letter|email|birth|gender/i,
  );
});

test("application statuses, text and finite dates are constrained without invented dates", () => {
  const c = columns("job_applications");
  for (const name of ["job_title", "company_name"]) {
    assert.match(c[name], /NOT NULL CHECK/);
    assert.match(c[name], /BETWEEN 1 AND 200/);
    assert.match(c[name], new RegExp("btrim\\(" + name + "\\) <> ''"));
  }
  assert.match(c.notes, /char_length\(notes\) <= 4000/);
  assert.deepEqual(
    [...c.status.matchAll(/'([^']+)'/g)].map((m) => m[1]),
    [
      "saved",
      "saved",
      "applied",
      "shortlisted",
      "interview_scheduled",
      "offer_received",
      "accepted",
      "rejected",
      "withdrawn",
    ],
  );
  for (const name of ["application_date", "interview_at"]) {
    assert.ok(c[name].includes(`isfinite(${name})`));
    assert.doesNotMatch(c[name], /DEFAULT|NOT NULL/);
  }
});

test("bookmark uniqueness and all deletion actions preserve application snapshots", () => {
  assert.ok(tables.saved_jobs.some((part) => canonical(part) === "primary key(user_id,job_id)"));
  for (const table of Object.keys(tables))
    assert.match(columns(table).user_id, /REFERENCES auth\.users\(id\) ON DELETE CASCADE/);
  assert.match(
    columns("saved_jobs").job_id,
    /NOT NULL REFERENCES public\.jobs\(id\) ON DELETE CASCADE/,
  );
  assert.match(
    columns("job_applications").job_id,
    /REFERENCES public\.jobs\(id\) ON DELETE SET NULL/,
  );
  assert.doesNotMatch(columns("job_applications").job_id, /NOT NULL/);
  for (const name of ["job_title", "company_name"])
    assert.doesNotMatch(columns("job_applications")[name], /REFERENCES|GENERATED/);
});

test("five query and foreign-key indexes have the reviewed stable ordering", () => {
  const actual = [...sql.matchAll(/CREATE INDEX (\w+)\s+ON public\.(\w+)\s*\(([^)]+)\);/g)].map(
    (m) => `${m[1]}:${m[2]}:${compact(m[3])}`,
  );
  assert.deepEqual(actual, [
    "dashboard_saved_jobs_user_created_idx:saved_jobs:user_id, created_at DESC, job_id",
    "dashboard_saved_jobs_job_idx:saved_jobs:job_id",
    "dashboard_applications_user_updated_idx:job_applications:user_id, updated_at DESC, id",
    "dashboard_applications_user_status_idx:job_applications:user_id, status",
    "dashboard_applications_job_idx:job_applications:job_id",
  ]);
});

test("existing timestamp helper is narrowly verified and bound only to the two mutable tables", () => {
  assert.match(sql, /NOT p\.prosecdef AND l\.lanname = 'plpgsql'/);
  assert.match(sql, /p\.prorettype = 'pg_catalog\.trigger'::regtype AND p\.pronargs = 0/);
  assert.match(sql, /p\.proconfig = ARRAY\['search_path=public'\]::text\[\]/);
  assert.ok(sql.includes("'beginnew.updated_at=now();returnnew;end;'"));
  assert.doesNotMatch(sql, /CREATE (?:OR REPLACE )?FUNCTION|GRANT EXECUTE/);
  const triggers = [
    ...sql.matchAll(
      /CREATE TRIGGER (\w+) BEFORE UPDATE ON public\.(\w+)\s+FOR EACH ROW EXECUTE FUNCTION public\.set_updated_at\(\);/g,
    ),
  ].map((m) => m[2]);
  assert.deepEqual(triggers, ["user_profiles", "job_applications"]);
  assert.match(sql, /t\.tgtype = 19 AND t\.tgenabled = 'O'/);
  assert.match(sql, /t\.tgattr = ''::pg_catalog\.int2vector/);
});

test("each table explicitly enables RLS and defines precisely four authenticated policies", () => {
  assert.equal((sql.match(/CREATE POLICY\b/g) ?? []).length, 12);
  assert.equal(policies.length, 12);
  for (const table of Object.keys(tables)) {
    assert.ok(sql.includes(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`));
    assert.deepEqual(
      policies.filter((p) => p.table === table).map((p) => p.command),
      ["SELECT", "INSERT", "UPDATE", "DELETE"],
    );
    assert.equal(policy(table, "SELECT"), canonical(`USING (${owner})`));
    assert.equal(policy(table, "DELETE"), canonical(`USING (${owner})`));
  }
  assert.doesNotMatch(
    policies.map((p) => p.body).join(" "),
    /has_role|admin|service_role|true\s+or/,
  );
});

test("mutable rows require ownership in both USING and WITH CHECK; saved updates deny all", () => {
  for (const table of ["user_profiles", "job_applications"])
    assert.equal(policy(table, "UPDATE"), canonical(`USING (${owner}) WITH CHECK (${owner})`));
  assert.equal(policy("user_profiles", "INSERT"), canonical(`WITH CHECK (${owner})`));
  assert.equal(policy("saved_jobs", "UPDATE"), "using(false)with check(false)");
  assert.match(sql, /Unexpected ownership USING expression/);
  assert.match(sql, /Unexpected ownership WITH CHECK expression/);
});

test("new associations require ownership AND a published job; unpublishing does not block removal", () => {
  assert.equal(
    policy("saved_jobs", "INSERT"),
    canonical(
      `WITH CHECK (${owner} AND EXISTS (SELECT 1 FROM public.jobs j WHERE j.id = saved_jobs.job_id AND j.is_published IS TRUE))`,
    ),
  );
  assert.equal(
    policy("job_applications", "INSERT"),
    canonical(
      `WITH CHECK (${owner} AND (job_id IS NULL OR EXISTS (SELECT 1 FROM public.jobs j WHERE j.id = job_applications.job_id AND j.is_published IS TRUE)))`,
    ),
  );
  assert.doesNotMatch(
    policy("saved_jobs", "SELECT") +
      policy("saved_jobs", "DELETE") +
      policy("job_applications", "UPDATE"),
    /published|exists|job_id/,
  );
});

test("published view has an exact card projection and explicit SQL publication filter", () => {
  const match = sql.match(
    /CREATE VIEW public\.dashboard_published_jobs\s+WITH\s*\(([^)]+)\) AS\s+SELECT ([\s\S]*?)\s+FROM public\.jobs WHERE ([^;]+);/,
  );
  assert.ok(match);
  assert.equal(canonical(match[1]), "security_invoker=true,security_barrier=true");
  assert.deepEqual(splitDefinitions(match[2]), [
    "id",
    "slug",
    "company_name",
    "company_logo",
    "job_title",
    "location",
    "experience",
    "salary",
    "created_at",
    "is_featured",
  ]);
  assert.equal(compact(match[3]), "is_published IS TRUE");
  assert.doesNotMatch(match[0], /SELECT \*|job_description|notes|user_id|has_role/);
});

function grants() {
  const result = [];
  for (const m of sql.matchAll(
    /\bGRANT\s+([\s\S]*?)\s+ON\s+(?:TABLE\s+)?([\s\S]*?)\s+TO\s+([^;]+);/g,
  )) {
    const objects = splitDefinitions(m[2]).map((s) => s.replace(/^public\./, ""));
    const roles = splitDefinitions(m[3]);
    for (const clause of splitDefinitions(m[1])) {
      const privilege = clause.match(/^(SELECT|INSERT|UPDATE|DELETE)(?:\s*\(([^)]+)\))?$/);
      assert.ok(privilege, "Unexpected new GRANT source clause");
      for (const object of objects)
        for (const role of roles)
          result.push({
            object,
            role,
            privilege: privilege[1],
            columns: privilege[2] ? splitDefinitions(privilege[2]) : null,
          });
    }
  }
  return result;
}
test("new object ACLs are reset without changing old objects or global defaults", () => {
  const resets = [...sql.matchAll(/REVOKE ALL PRIVILEGES ON TABLE ([\s\S]*?) FROM ([^;]+);/g)];
  assert.equal(resets.length, 1);
  assert.deepEqual(
    splitDefinitions(resets[0][1])
      .map((s) => s.replace(/^public\./, ""))
      .sort(),
    ["dashboard_published_jobs", "job_applications", "saved_jobs", "user_profiles"],
  );
  assert.deepEqual(splitDefinitions(resets[0][2]), [
    "PUBLIC",
    "anon",
    "authenticated",
    "service_role",
  ]);
});

test("ordinary table grants are SELECT/DELETE only; view grants are SELECT only", () => {
  const all = grants();
  assert.ok(!all.some((g) => ["PUBLIC", "anon"].includes(g.role)));
  for (const object of Object.keys(tables)) {
    assert.deepEqual(
      all
        .filter((g) => g.object === object && g.role === "authenticated" && !g.columns)
        .map((g) => g.privilege),
      ["SELECT", "DELETE"],
    );
    assert.deepEqual(
      all.filter((g) => g.object === object && g.role === "service_role").map((g) => g.privilege),
      ["SELECT", "INSERT", "UPDATE", "DELETE"],
    );
  }
  for (const role of ["authenticated", "service_role"])
    assert.deepEqual(
      all
        .filter((g) => g.object === "dashboard_published_jobs" && g.role === role)
        .map((g) => g.privilege),
      ["SELECT"],
    );
});

test("authenticated INSERT and UPDATE column allowlists are exact and exclude protected updates", () => {
  const all = grants().filter((g) => g.role === "authenticated" && g.columns);
  assert.equal(all.length, 5);
  const allowed = {
    "user_profiles:INSERT": [
      "user_id",
      "display_name",
      "career_level",
      "preferred_roles",
      "preferred_locations",
      "skills",
    ],
    "user_profiles:UPDATE": [
      "display_name",
      "career_level",
      "preferred_roles",
      "preferred_locations",
      "skills",
    ],
    "saved_jobs:INSERT": ["user_id", "job_id"],
    "job_applications:INSERT": [
      "id",
      "user_id",
      "job_id",
      "job_title",
      "company_name",
      "application_date",
      "status",
      "interview_at",
      "notes",
    ],
    "job_applications:UPDATE": [
      "job_title",
      "company_name",
      "application_date",
      "status",
      "interview_at",
      "notes",
    ],
  };
  for (const g of all) {
    assert.deepEqual(g.columns, allowed[g.object + ":" + g.privilege]);
    if (g.privilege === "UPDATE")
      for (const name of ["id", "user_id", "job_id", "created_at", "updated_at"])
        assert.ok(!g.columns.includes(name));
  }
});

test("effective privileges include column ACLs, grant options and PostgreSQL 17 MAINTAIN", () => {
  assert.ok(sql.includes("'TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN'"));
  assert.match(
    sql,
    /pg_catalog\.has_table_privilege\(ctx\.context_oid, object_oid, privilege_name\)/,
  );
  assert.match(
    sql,
    /pg_catalog\.has_column_privilege\(ctx\.context_oid, object_oid, col\.attnum, privilege_name\)/,
  );
  for (const name of ["has_table_privilege", "has_column_privilege"])
    assert.match(sql, new RegExp(name + "\\([^;]+privilege_name \\|\\| ' WITH GRANT OPTION'\\)"));
  assert.match(sql, /a\.grantee NOT IN \(postgres_oid, auth_oid, service_oid\)/);
  assert.match(sql, /pg_catalog\.aclexplode\(c\.attacl\)/);
  assert.match(sql, /ctx\.self_context AND pg_catalog\.has_column_privilege/);
  assert.match(sql, /NOT wanted AND pg_catalog\.has_table_privilege/);
});

// These are source assertions, not a PostgreSQL emulator or a database test.
// Separate read-only PostgreSQL 17.12 diagnostics confirmed that aclexplode is
// strict, NULL returns zero rows, and '{}'::aclitem[] raises SQLSTATE 22023.
const columnAclInspection = sql.match(
  /SELECT 1 FROM pg_catalog\.pg_attribute c\s+CROSS JOIN LATERAL ([\s\S]*?)\n\s*\) THEN RAISE EXCEPTION 'Unexpected dashboard ACL grantee or grant option'/,
)?.[1];

test("nullable column ACLs pass directly to strict aclexplode without the invalid empty-array fallback", () => {
  assert.ok(columnAclInspection);
  assert.match(columnAclInspection, /^pg_catalog\.aclexplode\(c\.attacl\) a\s+WHERE/);
  assert.doesNotMatch(columnAclInspection, /COALESCE|CASE|ARRAY\s*\[|'\{\}'/);
  assert.doesNotMatch(sql, /aclexplode\(\s*COALESCE\(\s*c\.attacl/);
  assert.doesNotMatch(sql, /aclexplode\(\s*'\{\}'\s*::/);
});

test("explicit column ACL inspection preserves scope, grantee rejection and grant-option rejection", () => {
  assert.ok(columnAclInspection);
  assert.equal(
    canonical(columnAclInspection),
    canonical(`pg_catalog.aclexplode(c.attacl) a
      WHERE c.attrelid = ANY(new_oids) AND c.attnum > 0 AND NOT c.attisdropped
        AND (a.grantee NOT IN (postgres_oid, auth_oid, service_oid)
          OR (a.grantee <> postgres_oid AND a.is_grantable))`),
  );
});

test("NULL column ACLs do not skip effective table, column or inherited-role security checks", () => {
  const effectiveChecks = sql.slice(sql.indexOf("FOREACH object_name IN ARRAY object_names LOOP"));
  assert.doesNotMatch(effectiveChecks, /attacl|relacl/);
  for (const name of ["has_table_privilege", "has_column_privilege"]) {
    assert.match(
      effectiveChecks,
      new RegExp(name + "\\([^;]+privilege_name \\|\\| ' WITH GRANT OPTION'\\)"),
    );
    assert.match(effectiveChecks, new RegExp("NOT wanted AND pg_catalog\\." + name + "\\("));
  }
  assert.match(sql, /privileges constant text\[\] := ARRAY\[[^;]*'MAINTAIN'\]/);
  for (const kind of ["USAGE", "SET"])
    assert.ok(sql.includes(`pg_catalog.pg_has_role(actor.oid, reachable.oid, '${kind}')`));
  assert.match(
    sql,
    /EXISTS \(SELECT 1 FROM pg_catalog\.pg_auth_members m\s+WHERE m\.member = ctx\.context_oid AND m\.admin_option\)/,
  );
});

test("API contexts check inheritance, SET ROLE, bypass attributes and independent ADMIN OPTION", () => {
  for (const kind of ["USAGE", "SET"])
    assert.ok(sql.includes(`pg_catalog.pg_has_role(actor.oid, reachable.oid, '${kind}')`));
  for (const flag of [
    "rolsuper",
    "rolbypassrls",
    "rolcreaterole",
    "rolcreatedb",
    "rolreplication",
    "rolcanlogin",
  ])
    assert.ok(sql.includes("ctx." + flag));
  assert.match(
    sql,
    /pg_catalog\.pg_auth_members m\s+WHERE m\.member = ctx\.context_oid AND m\.admin_option/,
  );
  assert.match(sql, /actor\.oid = reachable\.oid OR \(actor\.oid <> service_oid/);
  assert.match(sql, /ctx\.actor_oid <> service_oid AND/);
  assert.match(sql, /pg_catalog\.has_schema_privilege/);
  assert.match(sql, /pg_catalog\.has_function_privilege/);
});

test("catalog assertions inspect object owners, twelve policy scopes and view security", () => {
  for (const fragment of [
    "c.relowner = postgres_oid AND c.relrowsecurity",
    "pg_catalog.cardinality(private_oids) IS DISTINCT FROM 3",
    "pg_catalog.cardinality(new_oids) IS DISTINCT FROM 4",
    "security_invoker=true",
    "security_barrier=true",
    "p.polroles = ARRAY[auth_oid]::oid[]",
    "p.polcmd::text = expected.command",
    "(p.polqual IS NOT NULL) = expected.has_using",
    "(p.polwithcheck IS NOT NULL) = expected.has_check",
    "<> 12",
    "Unexpected dashboard ACL grantee or grant option",
  ])
    assert.ok(sql.includes(fragment), fragment);
});

test("protected signatures exclude expected new internal FK triggers and preserve prior security metadata", () => {
  assert.match(sql, /FOR phase IN 1\.\.2 LOOP/);
  assert.match(sql, /FROM pg_catalog\.pg_trigger t WHERE NOT t\.tgisinternal/);
  for (const name of [
    "existing_table",
    "existing_policy",
    "existing_trigger",
    "timestamp_function",
    "postgres_default",
  ])
    assert.ok(sql.includes("'" + name + "'"));
  assert.match(sql, /protected_now IS DISTINCT FROM protected_before THEN\s+RAISE EXCEPTION/);
  assert.doesNotMatch(
    sql,
    /EXCEPTION\s+WHEN|WHEN OTHERS|ALTER TABLE public\.(?:jobs|categories|subscribers|user_roles)\b/,
  );
});

// Immutable historical source fingerprints, normalized only for platform line endings.
const previousMigrations = {
  "20260614044735_76bb6a9c-8b08-430c-b525-ceed98e2bab0.sql":
    "2bb703754aea015a67bd7a32f68a7b7734c28cdc89d44a6e79cfa8b7c96e1254",
  "20260614044820_11379cac-fc48-4e2f-9ab9-0135afdb1fd4.sql":
    "aa5d397713e101208399e6066ffb72b5727673e85769745e5b4e46f032698801",
  "20260614070000_grant_has_role.sql":
    "86d67f0a62b63611a002137be6ab2dd4c81d1eab1876170b0dd77b3e1cc350dd",
  "20260614095727_30d347b9-5459-4072-81f7-e306da83f0a4.sql":
    "eb2aaa091f209a9617a8046cb1cfb302ac5242188ca4328564cded43b33ff2b9",
  "20260623034147_d8e6421b-ced4-4dcf-9c4e-1b31472a6bb7.sql":
    "4025c94be9a5cfc2964da3b8b5035348a5101f5e30f69f8e1c20c9d67eed5c07",
  "20260623042726_586c4ba3-5512-4c6c-9381-b83b9a1089fe.sql":
    "a61e2eb0c3b5e2a690e6b5982ec7d281305ed71c7935c8c0b54e506b52e72e8f",
  "20260624082116_c6f72af9-db83-416c-b8b6-619c2f32aaf3.sql":
    "1f16169d5f912f4b3a37f0458523c894de285aab995abc7f3dfe3fd506aa2b3b",
  "20260624082855_46dd60e9-8337-430c-ac75-d416ea096e42.sql":
    "50d5127ca3985a59c4f205da769e43f46bf6a94553da3ad36f28c6d501a8a297",
  "20260717170938_273ef2c3-9e7a-46c1-a71f-b2b058f801db.sql":
    "4aba6daadca370226387fe835b7535956126b8c717ae2dbdf18d561d829939fa",
  "20260808080233_8f934bca-1fc3-4384-a109-5870592dbdad.sql":
    "23548d9da36ee2cfe348647eb636f864877f6aec4c1126c0bda327503071b1a9",
  "20261127080525_fix_auth_role_security.sql":
    "09a2333881363edd58c581da05bedca4d443897912460683b0b79c46363cc640",
  "20261127084352_grant_public_schema_usage.sql":
    "3913a27f77110ecc7f2b0e1d1a04dba7046a14aea1ad5f929e0f0f56186ede62",
  "20261129092010_harden_public_table_privileges.sql":
    "19581373affd4c6fe2647cae2c2bb74ba7e96d01b127314643cbee581963a24a",
};
test("all thirteen historical migrations retain their accepted source contents", () => {
  assert.equal(Object.keys(previousMigrations).length, 13);
  for (const [name, hash] of Object.entries(previousMigrations))
    assert.equal(
      createHash("sha256").update(readMigration(name).replace(/\r\n/g, "\n")).digest("hex"),
      hash,
      name,
    );
});
