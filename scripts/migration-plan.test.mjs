import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { isMigrationFile, migrationName, pendingMigrations } from "./migration-plan.mjs";
const projectRoot = () => join(dirname(fileURLToPath(import.meta.url)), "..");

const AUTH_MIGRATION = "0001_auth.sql";

/**
 * The auth-on copy of the Better Auth schema and its source, or null when the
 * app has not turned sign-in on (the shipped state).
 */
function authSchemaCopy(root) {
  const copy = join(root, "migrations", AUTH_MIGRATION);
  const source = join(root, "migrations/auth", AUTH_MIGRATION);
  if (!existsSync(copy) || !existsSync(source)) return null;
  return { copy: readFileSync(copy, "utf8"), source: readFileSync(source, "utf8") };
}

test("_migrations keys on basename, not path", () => {
  assert.equal(migrationName("/migrations/0002_todos.sql"), "0002_todos.sql");
  assert.equal(migrationName("migrations/auth/0001_auth.sql"), "0001_auth.sql");
  assert.equal(migrationName("0001_auth.sql"), "0001_auth.sql");
});

test("a file already applied from another directory does not re-apply", () => {
  // The auth-on path copies migrations/auth/0001_auth.sql into the globbed
  // directory; a database that already has it must not run it twice.
  assert.deepEqual(pendingMigrations(["/migrations/0001_auth.sql"], ["0001_auth.sql"]), []);
});

test("pending migrations are returned in name order", () => {
  assert.deepEqual(
    pendingMigrations(
      ["/migrations/0003_c.sql", "/migrations/0001_a.sql", "/migrations/0002_b.sql"],
      ["0001_a.sql"],
    ),
    [
      { name: "0002_b.sql", path: "/migrations/0002_b.sql" },
      { name: "0003_c.sql", path: "/migrations/0003_c.sql" },
    ],
  );
});

test("non-.sql entries are dropped (readdir also yields the auth/ directory)", () => {
  assert.equal(isMigrationFile("auth"), false);
  assert.deepEqual(pendingMigrations(["auth", "README.md"], []), []);
});

test("the auth schema is copied into the active migration directory", () => {
  const migrationsDir = join(projectRoot(), "migrations");
  assert.deepEqual(pendingMigrations(readdirSync(migrationsDir), []), [
    { name: "0001_auth.sql", path: "0001_auth.sql" },
    { name: "0002_kida_core.sql", path: "0002_kida_core.sql" },
    { name: "0003_customer_booking_preferences.sql", path: "0003_customer_booking_preferences.sql" },
    { name: "0004_client_commercial_rules.sql", path: "0004_client_commercial_rules.sql" },
    { name: "0005_captain_app.sql", path: "0005_captain_app.sql" },
    { name: "0006_captain_schema_compat.sql", path: "0006_captain_schema_compat.sql" },
    { name: "0007_captain_application_reviews.sql", path: "0007_captain_application_reviews.sql" },
    { name: "0008_client_requirements_v2.sql", path: "0008_client_requirements_v2.sql" },
    { name: "0009_support_grievance_ops.sql", path: "0009_support_grievance_ops.sql" },
    { name: "0010_captain_identity_and_validity.sql", path: "0010_captain_identity_and_validity.sql" },
    { name: "0011_campaign_client_approval.sql", path: "0011_campaign_client_approval.sql" },
    { name: "0012_captain_ratings.sql", path: "0012_captain_ratings.sql" },
    { name: "0012_customer_paid_platform_fee_ledger.sql", path: "0012_customer_paid_platform_fee_ledger.sql" },
    { name: "0013_trip_change_requests.sql", path: "0013_trip_change_requests.sql" },
    { name: "0014_full_captain_share.sql", path: "0014_full_captain_share.sql" },
    { name: "0015_separate_account_portals.sql", path: "0015_separate_account_portals.sql" },
    { name: "0016_captain_private_documents.sql", path: "0016_captain_private_documents.sql" },
    { name: "0017_private_captain_approval_guard.sql", path: "0017_private_captain_approval_guard.sql" },
  ]);
  assert.ok(readdirSync(join(migrationsDir, "auth")).includes("0001_auth.sql"));
});

test("this workspace's auth schema copy is byte-identical to its source", () => {
  // An edited copy diverges silently: basename keying skips it on a database
  // that already ran the original, and applies it on a fresh PGLite preview.
  const pair = authSchemaCopy(projectRoot());
  if (pair === null) return; // sign-in off — nothing has been copied up
  assert.equal(
    pair.copy,
    pair.source,
    "migrations/0001_auth.sql has been edited — it must stay a verbatim copy of migrations/auth/0001_auth.sql",
  );
});

test("the copy check reads both files and catches an edit", () => {
  const root = mkdtempSync(join(tmpdir(), "auth-schema-"));
  mkdirSync(join(root, "migrations/auth"), { recursive: true });
  writeFileSync(join(root, "migrations/auth", AUTH_MIGRATION), "create table t ();\n");
  assert.equal(authSchemaCopy(root), null);

  writeFileSync(join(root, "migrations", AUTH_MIGRATION), "create table t ();\n");
  const same = authSchemaCopy(root);
  assert.equal(same.copy, same.source);

  writeFileSync(join(root, "migrations", AUTH_MIGRATION), "create table t (x int);\n");
  const drifted = authSchemaCopy(root);
  assert.notEqual(drifted.copy, drifted.source);
});
