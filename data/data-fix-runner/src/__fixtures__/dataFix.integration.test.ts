import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { format } from "node:util";
import { Client } from "pg";

import { DATA_FIX_BODY_TIMEOUT_MS, dataFix } from "../dataFix.js";
import { generateDataFix } from "../generate/index.js";
import {
  assertLedgerAccessPolicy,
  createRunScope,
  disposableDatabaseConfig,
  integrationState,
  quoteFixtureUuid,
  seedOwnedGraph,
  type IntegrationState,
  type RunScope,
} from "./dataFix.integrationSupport.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const MIGRATIONS = join(ROOT, "server", "src/model/migrations");
const TICKET = "DEMOS-99999";
const APPLY_OPTIONS = {
  apply: true,
  approvedBy: "synthetic-approver",
  appliedBy: "synthetic-operator",
  gitCommit: "a".repeat(40),
  buildUrl: "https://ci.invalid/job/data-fix/1/",
};
const CLEANUP_TIMEOUT_MS = 15_000;
const PAIR_LOCK_QUERY = "SELECT pg_advisory_xact_lock(hashtextextended(current_database() || ':demosdfx:' || $1, 0))";
const PAIR_LOCK_SESSION_QUERY = "SELECT pg_advisory_lock(hashtextextended(current_database() || ':demosdfx:' || $1, 0))";
const PAIR_UNLOCK_SESSION_QUERY = "SELECT pg_advisory_unlock(hashtextextended(current_database() || ':demosdfx:' || $1, 0))";
const BODY_BARRIER_NAMESPACE = 1_900_000_000;

type DataFixOptions = (typeof APPLY_OPTIONS | { apply: false }) & { ciResultFile?: string };

function withTimeout<T>(operation: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    operation,
    new Promise<T>((_, reject) => {
      timer = setTimeout(() => reject(new Error(message)), timeoutMs);
    }),
  ]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

function body(applicationId: string, target: boolean, barrierId?: number): string {
  const applicationIdLiteral = quoteFixtureUuid(applicationId);
  return `CREATE TEMPORARY TABLE data_fix_result (rows_affected integer);
${barrierId === undefined ? "" : `SELECT pg_advisory_xact_lock(${BODY_BARRIER_NAMESPACE}, ${barrierId});\n`}
WITH changed AS (
  UPDATE demos_app.application SET is_migrated_from_pmda = ${target}
  WHERE id = ${applicationIdLiteral} AND is_migrated_from_pmda = ${!target}
  RETURNING 1
)
INSERT INTO pg_temp.data_fix_result SELECT count(*)::integer FROM changed;
SELECT count(*)::integer AS evidence_count,
       bool_and(is_migrated_from_pmda = ${target}) AS checks_passed
FROM demos_app.application WHERE id = ${applicationIdLiteral};
`;
}

function cumulativeTimeoutBody(applicationId: string): string {
  const applicationIdLiteral = quoteFixtureUuid(applicationId);
  return `CREATE TEMPORARY TABLE data_fix_result (rows_affected integer);
SELECT pg_sleep(1);
WITH changed AS (
  UPDATE demos_app.application SET is_migrated_from_pmda = true
  WHERE id = ${applicationIdLiteral} AND is_migrated_from_pmda = false
  RETURNING 1
)
INSERT INTO pg_temp.data_fix_result SELECT count(*)::integer FROM changed;
SELECT pg_sleep(1);
SELECT count(*)::integer AS evidence_count,
       bool_and(is_migrated_from_pmda) AS checks_passed
FROM demos_app.application WHERE id = ${applicationIdLiteral};
`;
}

function checksum(sql: string): string {
  return createHash("sha256").update(sql).digest("hex");
}

function fixHeader(requiredMigration: string, scope: RunScope, reverse: boolean): string {
  return `-- ticket: ${TICKET}
-- author: synthetic-integration-author
-- data_owner: synthetic-integration-owner
-- environments: dev
-- expected_rows: 1
-- source: local synthetic integration fixture, no external data
-- runner: demosdfx
-- requires_migration: ${requiredMigration}
-- reverse: ${reverse ? "none" : scope.reverseFileName}
${reverse ? `-- reverses: ${scope.forwardFileName}\n` : ""}`;
}

async function findRequiredMigration(): Promise<string> {
  const entries = await readdir(MIGRATIONS, { withFileTypes: true });
  const migration = entries.find((entry) => entry.isDirectory() && entry.name.endsWith("_add_data_fix_log"))?.name;
  if (!migration) throw new Error("The data-fix ledger migration is missing from this checkout.");
  return migration;
}

async function writeFixPair(
  directory: string,
  scope: RunScope,
  requiredMigration: string,
  forwardBody: string,
  reverseBody: string,
): Promise<{ forwardPath: string; forwardSql: string; reverseSql: string }> {
  const forwardPath = join(directory, scope.forwardFileName);
  const reversePath = join(directory, scope.reverseFileName);
  const forwardSql = fixHeader(requiredMigration, scope, false) + forwardBody;
  const reverseSql = fixHeader(requiredMigration, scope, true) + reverseBody;
  await Promise.all([writeFile(forwardPath, forwardSql), writeFile(reversePath, reverseSql)]);
  return { forwardPath, forwardSql, reverseSql };
}

async function runFix(
  filePath: string,
  config: ReturnType<typeof disposableDatabaseConfig>,
  options: DataFixOptions,
  captureOutput = true,
  transactionTimeoutMs?: number,
): Promise<{ code: number; output: string }> {
  const client = new Client(config);
  if (transactionTimeoutMs !== undefined) {
    const query = client.query.bind(client);
    client.query = ((statement: string, values?: unknown[]) => query(
      statement === `SET LOCAL transaction_timeout = '${DATA_FIX_BODY_TIMEOUT_MS}ms'`
        ? `SET LOCAL transaction_timeout = '${transactionTimeoutMs}ms'`
        : statement,
      values,
    )) as Client["query"];
  }
  const lifecycle = { ended: false, errored: false };
  client.on("end", () => { lifecycle.ended = true; });
  client.on("error", () => { lifecycle.errored = true; });
  const output: string[] = [];
  const log = captureOutput ? vi.spyOn(console, "log").mockImplementation((...values) => output.push(format(...values))) : undefined;
  const error = captureOutput ? vi.spyOn(console, "error").mockImplementation((...values) => output.push(format(...values))) : undefined;
  try {
    const code = await dataFix("dev", filePath, options, client);
    assert.ok(lifecycle.ended, "the real runner must end its injected client");
    if (transactionTimeoutMs === undefined) {
      assert.ok(!lifecycle.errored, "the real runner client must not emit a connection error");
    }
    return { code, output: output.join("\n") };
  } finally {
    log?.mockRestore();
    error?.mockRestore();
    if (!lifecycle.ended) {
      await withTimeout(client.end(), CLEANUP_TIMEOUT_MS, "data-fix runner connection cleanup timed out");
    }
  }
}

async function waitForLockWait(database: Client, query: string, expectedCount = 1): Promise<void> {
  const deadline = Date.now() + CLEANUP_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const result = await database.query<{ waiting: string }>(
      `SELECT count(*)::text AS waiting FROM pg_stat_activity
       WHERE datname = current_database() AND wait_event_type = 'Lock' AND strpos(query, $1) > 0`,
      [query],
    );
    if (Number(result.rows[0]?.waiting) >= expectedCount) return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error(`timed out waiting for PostgreSQL lock state: ${query}`);
}

async function assertPairLockReleased(database: Client, fileName: string): Promise<void> {
  await database.query("BEGIN");
  try {
    const result = await database.query<{ acquired: boolean }>(
      "SELECT pg_try_advisory_xact_lock(hashtextextended(current_database() || ':demosdfx:' || $1, 0)) AS acquired",
      [fileName],
    );
    assert.equal(result.rows[0]?.acquired, true);
  } finally {
    await database.query("ROLLBACK");
  }
}

async function runWithForwardBodyBarrier(
  database: Client,
  config: ReturnType<typeof disposableDatabaseConfig>,
  forwardPath: string,
  secondPath: string,
  barrierId: number,
): Promise<{ results: { code: number; output: string }[]; messages: string[] }> {
  const bodyBarrierQuery = `SELECT pg_advisory_xact_lock(${BODY_BARRIER_NAMESPACE}, ${barrierId})`;
  const messages: string[] = [];
  const log = vi.spyOn(console, "log").mockImplementation((...values) => messages.push(format(...values)));
  const error = vi.spyOn(console, "error").mockImplementation((...values) => messages.push(format(...values)));
  const runs: Array<Promise<{ code: number; output: string }>> = [];
  let barrierHeld = false;

  try {
    await database.query("SELECT pg_advisory_lock($1, $2)", [BODY_BARRIER_NAMESPACE, barrierId]);
    barrierHeld = true;
    runs.push(runFix(forwardPath, config, APPLY_OPTIONS, false));
    await waitForLockWait(database, bodyBarrierQuery);
    runs.push(runFix(secondPath, config, APPLY_OPTIONS, false));
    await waitForLockWait(database, PAIR_LOCK_QUERY);
  } finally {
    try {
      if (barrierHeld) {
        await withTimeout(
          database.query("SELECT pg_advisory_unlock($1, $2)", [BODY_BARRIER_NAMESPACE, barrierId]),
          CLEANUP_TIMEOUT_MS,
          "data-fix body barrier release timed out",
        );
      }
    } finally {
      try {
        await withTimeout(Promise.allSettled(runs), CLEANUP_TIMEOUT_MS, "data-fix concurrent runs did not finish");
      } finally {
        log.mockRestore();
        error.mockRestore();
      }
    }
  }

  return { results: await Promise.all(runs), messages };
}

function assertApplicationHistoryDelta(before: IntegrationState, after: IntegrationState, ...expectedValues: boolean[]): void {
  assert.equal(after.applicationHistory.length, before.applicationHistory.length + expectedValues.length);
  assert.deepEqual(after.applicationHistory.slice(0, before.applicationHistory.length), before.applicationHistory);
  expectedValues.forEach((expectedValue, index) => {
    const revision = after.applicationHistory[before.applicationHistory.length + index];
    assert.deepEqual(revision, {
      revision_id: revision.revision_id,
      revision_type: "U",
      is_migrated_from_pmda: expectedValue,
    });
  });
}

function assertLedgerRow(
  state: IntegrationState,
  fileName: string,
  sql: string,
  reverseFile: string | null,
  reverses: string | null,
): void {
  const row = state.ledger.find((entry) => entry.file_name === fileName);
  assert.ok(row, `expected ledger row for ${fileName}`);
  assert.deepEqual(row, {
    file_name: fileName,
    checksum: checksum(sql),
    reverse_file: reverseFile,
    reverses,
  });
}

async function demonstrationState(database: Client, applicationId: string) {
  const demonstration = await database.query("SELECT id FROM demos_app.demonstration WHERE id = $1", [applicationId]);
  const history = await database.query(
    "SELECT revision_id FROM demos_app.demonstration_history WHERE id = $1 ORDER BY revision_id",
    [applicationId],
  );
  return { demonstration: demonstration.rows, history: history.rows };
}

async function primaryOfficerState(database: Client, scope: RunScope) {
  const assignment = await database.query(
    `SELECT person_id, demonstration_id, role_id FROM demos_app.primary_demonstration_role_assignment
     WHERE demonstration_id = $1 AND person_id = $2 ORDER BY role_id`,
    [scope.applicationId, scope.personId],
  );
  const history = await database.query(
    `SELECT revision_id FROM demos_app.primary_demonstration_role_assignment_history
     WHERE demonstration_id = $1 AND person_id = $2 ORDER BY revision_id`,
    [scope.applicationId, scope.personId],
  );
  return { assignment: assignment.rows, history: history.rows };
}

async function assertDemonstrationGuardTrigger(database: Client, applicationId: string): Promise<void> {
  await database.query("BEGIN");
  try {
    await database.query("SET LOCAL ROLE demos_data_fix");
    const role = await database.query<{ current_user: string }>("SELECT current_user");
    assert.equal(role.rows[0]?.current_user, "demos_data_fix");
    await assert.rejects(
      database.query("DELETE FROM demos_app.demonstration WHERE id = $1", [applicationId]),
      /Cannot delete from demos_app\.demonstration table while the corresponding record is in demos_app\.application/,
    );
  } finally {
    await database.query("ROLLBACK");
  }
}

describe("data-fix disposable PostgreSQL integration", () => {
  let config: ReturnType<typeof disposableDatabaseConfig>;
  let database: Client;
  let connected = false;
  let databaseErrored = false;
  let requiredMigration: string;
  let scope: RunScope;
  let temporaryDirectory: string;

  beforeAll(async () => {
    config = disposableDatabaseConfig(process.env);
    requiredMigration = await findRequiredMigration();
    database = new Client(config);
    database.on("error", () => { databaseErrored = true; });
    await database.connect();
    connected = true;
    await database.query("SET lock_timeout = '5s'");
    await database.query("SET statement_timeout = '10s'");
    await database.query("SET idle_in_transaction_session_timeout = '10s'");
    await assertLedgerAccessPolicy(database);
  });

  beforeEach(async () => {
    scope = createRunScope();
    temporaryDirectory = await mkdtemp(join(tmpdir(), "demosdfx-it-"));
    await seedOwnedGraph(database, scope);
  });

  afterEach(async () => {
    if (temporaryDirectory) {
      await withTimeout(rm(temporaryDirectory, { recursive: true, force: true }), CLEANUP_TIMEOUT_MS,
        "data-fix fixture cleanup timed out");
    }
    assert.ok(!databaseErrored, "the integration database client must not emit a connection error");
  });

  afterAll(async () => {
    if (connected) {
      await withTimeout(database.end(), CLEANUP_TIMEOUT_MS, "integration database connection cleanup timed out");
    }
    assert.ok(!databaseErrored, "the integration database client must not emit a connection error");
  });

  const writePair = (forwardBody: string, reverseBody = body(scope.applicationId, false)) =>
    writeFixPair(temporaryDirectory, scope, requiredMigration, forwardBody, reverseBody);

  const generateIntegrationPair = (
    sql: string,
    slugPrefix: string,
    expectedRows: number,
    extraMeta?: { allowGuards?: string[] },
  ) =>
    generateDataFix({
      sql,
      meta: {
        ticket: TICKET,
        slug: `${slugPrefix}_${scope.applicationId.replaceAll("-", "").slice(0, 12)}`,
        datePrefix: "20261203",
        author: "synthetic-integration-author",
        dataOwner: "synthetic-integration-owner",
        environments: "dev",
        source: `local synthetic ${slugPrefix} integration test`,
        expectedRows,
        requiresMigration: requiredMigration,
        ...extraMeta,
      },
      outDir: temporaryDirectory,
    });

  test("dry-runs, concurrently applies, retries, and reverses one persisted fix", async () => {
    const barrierId = Number.parseInt(scope.applicationId.replaceAll("-", "").slice(0, 7), 16);
    const fixtures = await writePair(body(scope.applicationId, true, barrierId));
    const before = await integrationState(database, scope);

    const dryRun = await runFix(fixtures.forwardPath, config, { apply: false });
    assert.equal(dryRun.code, 0, dryRun.output);
    assert.match(dryRun.output, /dry run rolled back:/);
    assert.deepEqual(await integrationState(database, scope), before);

    const { results, messages } = await runWithForwardBodyBarrier(
      database, config, fixtures.forwardPath, fixtures.forwardPath, barrierId,
    );
    const [applyResult, retryResult] = results;
    assert.equal(applyResult.code, 0, applyResult.output);
    assert.equal(retryResult.code, 0, retryResult.output);
    assert.equal(messages.filter((message) => message.startsWith("applied:")).length, 1);
    assert.equal(messages.filter((message) => message.startsWith("already applied:")).length, 1);
    assert.deepEqual(messages.filter((message) => message.startsWith("data fix failed")), []);
    const committed = await integrationState(database, scope);
    assert.equal(committed.application?.is_migrated_from_pmda, true);
    assertApplicationHistoryDelta(before, committed, true);
    assert.equal(committed.ledger.length, 1);
    assertLedgerRow(committed, scope.forwardFileName, fixtures.forwardSql, scope.reverseFileName, null);

    const reverse = await runFix(join(temporaryDirectory, scope.reverseFileName), config, APPLY_OPTIONS);
    assert.equal(reverse.code, 0, reverse.output);
    assert.match(reverse.output, /applied:/);
    const reversed = await integrationState(database, scope);
    assert.equal(reversed.application?.is_migrated_from_pmda, false);
    assertApplicationHistoryDelta(committed, reversed, false);
    assert.equal(reversed.ledger.length, 2);
    assertLedgerRow(reversed, scope.forwardFileName, fixtures.forwardSql, scope.reverseFileName, null);
    assertLedgerRow(reversed, scope.reverseFileName, fixtures.reverseSql, null, scope.forwardFileName);
  });

  test.each([
    { mode: "dry run", options: { apply: false } as DataFixOptions },
    { mode: "apply", options: APPLY_OPTIONS as DataFixOptions },
  ])("rolls back a cumulative SQL timeout in $mode mode", async ({ options }) => {
    const fixtures = await writePair(cumulativeTimeoutBody(scope.applicationId));
    const before = await integrationState(database, scope);

    const result = await runFix(fixtures.forwardPath, config, options, true, 1_500);

    assert.equal(result.code, 1, result.output);
    assert.match(result.output, /data fix SQL body exceeded its transaction timeout/);
    assert.doesNotMatch(result.output, /25P04|terminating connection|server closed|FATAL/);
    assert.deepEqual(await integrationState(database, scope), before);
    await assertPairLockReleased(database, scope.forwardFileName);
  });

  test("waits for the forward commit before applying its reversal", async () => {
    const barrierId = Number.parseInt(scope.applicationId.replaceAll("-", "").slice(0, 7), 16);
    const fixtures = await writePair(body(scope.applicationId, true, barrierId));
    const before = await integrationState(database, scope);
    const { results } = await runWithForwardBodyBarrier(
      database, config, fixtures.forwardPath, join(temporaryDirectory, scope.reverseFileName), barrierId,
    );
    const [forwardResult, reverseResult] = results;
    assert.equal(forwardResult.code, 0, forwardResult.output);
    assert.equal(reverseResult.code, 0, reverseResult.output);
    const after = await integrationState(database, scope);
    assert.equal(after.application?.is_migrated_from_pmda, false);
    assertApplicationHistoryDelta(before, after, true, false);
    assert.equal(after.ledger.length, 2);
    assertLedgerRow(after, scope.forwardFileName, fixtures.forwardSql, scope.reverseFileName, null);
    assertLedgerRow(after, scope.reverseFileName, fixtures.reverseSql, null, scope.forwardFileName);
  });

  test("refuses reversal after the forward body rolls back in both modes", async () => {
    const failingBody = `CREATE TEMPORARY TABLE data_fix_result (rows_affected integer);
INSERT INTO pg_temp.data_fix_result VALUES (1);
SELECT count(*) / 0 AS evidence_count FROM demos_app.application;
`;
    const fixtures = await writePair(failingBody, failingBody);
    const before = await integrationState(database, scope);

    const failedForward = await runFix(fixtures.forwardPath, config, APPLY_OPTIONS);
    assert.equal(failedForward.code, 1);
    assert.match(failedForward.output, /data fix failed during fix body/);
    assert.deepEqual(await integrationState(database, scope), before);

    for (const options of [{ apply: false } as const, APPLY_OPTIONS]) {
      const reverse = await runFix(join(temporaryDirectory, scope.reverseFileName), config, options);
      assert.equal(reverse.code, 1);
      assert.match(reverse.output, /matching forward data fix/);
      assert.doesNotMatch(reverse.output, /data fix failed during fix body/);
      assert.deepEqual(await integrationState(database, scope), before);
    }
  });

  test("refuses a reversal when the pair lock deadline expires", async () => {
    await writePair(body(scope.applicationId, true));
    const before = await integrationState(database, scope);
    await database.query(PAIR_LOCK_SESSION_QUERY, [scope.forwardFileName]);
    try {
      const reverse = await runFix(join(temporaryDirectory, scope.reverseFileName), config, APPLY_OPTIONS);
      assert.equal(reverse.code, 1);
      assert.match(reverse.output, /data-fix pair is locked; retry after the current run completes/);
      assert.doesNotMatch(reverse.output, /55P03|postgresql:\/\//i);
      assert.deepEqual(await integrationState(database, scope), before);
    } finally {
      await database.query(PAIR_UNLOCK_SESSION_QUERY, [scope.forwardFileName]);
    }
  });

  test("checks the exact demonstration guard and rolls back a redacted runner failure", async () => {
    const applicationId = quoteFixtureUuid(scope.applicationId);
    const guardBody = `UPDATE demos_app.application SET is_migrated_from_pmda = true WHERE id = ${applicationId} AND is_migrated_from_pmda = false;
DELETE FROM demos_app.demonstration WHERE id = ${applicationId};
CREATE TEMPORARY TABLE data_fix_result (rows_affected integer);
INSERT INTO pg_temp.data_fix_result VALUES (1);
SELECT count(*)::integer AS evidence_count FROM demos_app.application WHERE id = ${applicationId};
`;
    const fixtures = await writePair(guardBody);
    const before = await integrationState(database, scope);
    const demonstrationBefore = await demonstrationState(database, scope.applicationId);
    await assertDemonstrationGuardTrigger(database, scope.applicationId);

    const result = await runFix(fixtures.forwardPath, config, APPLY_OPTIONS);
    assert.equal(result.code, 1);
    assert.match(result.output, /data fix failed during fix body/);
    assert.doesNotMatch(result.output, /Cannot delete from demos_app\.demonstration|postgresql:\/\//i);
    assert.deepEqual(await integrationState(database, scope), before);
    assert.deepEqual(await demonstrationState(database, scope.applicationId), demonstrationBefore);
  });

  test.each([
    { mode: "dry run", options: { apply: false } as const },
    { mode: "apply", options: APPLY_OPTIONS },
  ])("rolls back deferred-constraint failure in $mode", async ({ options }) => {
    const applicationId = quoteFixtureUuid(scope.applicationId);
    const personId = quoteFixtureUuid(scope.personId);
    const deferredViolationBody = `DELETE FROM demos_app.primary_demonstration_role_assignment
WHERE demonstration_id = ${applicationId} AND person_id = ${personId};
CREATE TEMPORARY TABLE data_fix_result (rows_affected integer);
INSERT INTO pg_temp.data_fix_result VALUES (1);
SELECT count(*)::integer AS evidence_count FROM demos_app.demonstration WHERE id = ${applicationId};
`;
    const fixtures = await writePair(deferredViolationBody);
    const before = await integrationState(database, scope);
    const officerBefore = await primaryOfficerState(database, scope);

    const result = await runFix(fixtures.forwardPath, config, options);
    assert.equal(result.code, 1);
    assert.match(result.output, /data fix failed during deferred constraints/);
    assert.deepEqual(await integrationState(database, scope), before);
    assert.deepEqual(await primaryOfficerState(database, scope), officerBefore);
  });

  test("generates a bijective UPDATE pair, applies it, and reverses it to exact original state", async () => {
    const applicationIdLiteral = quoteFixtureUuid(scope.applicationId);
    const centralSql = `-- Toggle synthetic application PMDA flag
UPDATE demos_app.application
SET is_migrated_from_pmda = true
WHERE id = ${applicationIdLiteral}
  AND is_migrated_from_pmda = false;
`;
    const generated = await generateIntegrationPair(centralSql, "gen_bijective", 1);

    const before = await integrationState(database, scope);

    const dryRun = await runFix(generated.forwardPath, config, { apply: false });
    assert.equal(dryRun.code, 0, dryRun.output);
    assert.match(dryRun.output, /dry run rolled back:/);
    assert.match(dryRun.output, /application_matching_rows/);
    assert.deepEqual(await integrationState(database, scope), before);

    const applied = await runFix(generated.forwardPath, config, APPLY_OPTIONS);
    assert.equal(applied.code, 0, applied.output);
    assert.match(applied.output, /applied:/);
    assert.match(applied.output, /application_matching_rows/);
    const committed = await integrationState(database, scope);
    assert.equal(committed.application?.is_migrated_from_pmda, true);
    assertApplicationHistoryDelta(before, committed, true);

    const reversedRun = await runFix(generated.reversePath, config, APPLY_OPTIONS);
    assert.equal(reversedRun.code, 0, reversedRun.output);
    assert.match(reversedRun.output, /applied:/);
    assert.match(reversedRun.output, /application_matching_rows/);
    const reversed = await integrationState(database, scope);
    assert.equal(reversed.application?.is_migrated_from_pmda, false);
    assertApplicationHistoryDelta(committed, reversed, false);
  });

  test("generates a multi-table static-PK INSERT pair with FK-ordered reverse DELETE and round-trips cleanly", async () => {
    await database.query(
      `INSERT INTO demos_app.users (id, person_type_id, cognito_subject, username, is_migrated_from_pmda, has_logged_in, updated_at)
       VALUES ($1, 'demos-cms-user', $2, $3, false, true, CURRENT_TIMESTAMP)`,
      [scope.personId, randomUUID(), `synth-${scope.suffix}`],
    );
    const statuses = await database.query<{ id: string }>(
      "SELECT id FROM demos_app.reference_configuration_status ORDER BY id LIMIT 1",
    );
    assert.equal(statuses.rows.length, 1, "expected at least 1 reference_configuration_status row");
    const statusId = statuses.rows[0].id;

    const refId = randomUUID();
    const refConfigId = randomUUID();
    const refIdLit = quoteFixtureUuid(refId);
    const refConfigIdLit = quoteFixtureUuid(refConfigId);
    const ownerIdLit = quoteFixtureUuid(scope.personId);

    const centralSql = `-- Parent reference row
INSERT INTO demos_app.reference (id, name, description, s3_path, owner_user_id, owner_person_type_id, updated_at)
VALUES (${refIdLit}, 'Synthetic Guide', 'Integration test guide', 'refs/synth.pdf', ${ownerIdLit}, 'demos-cms-user', CURRENT_TIMESTAMP);

-- Child reference_configuration row referencing parent
INSERT INTO demos_app.reference_configuration (id, reference_id, status_id)
VALUES (${refConfigIdLit}, ${refIdLit}, '${statusId}');
`;

    const generated = await generateIntegrationPair(centralSql, "gen_multi_ins", 2, {
      allowGuards: [
        "empty_parent_insert:demos_app.reference(owner_person_type_id)=1",
        "empty_parent_insert:demos_app.reference(owner_user_id+owner_person_type_id)=1",
        "empty_parent_insert:demos_app.reference_configuration(reference_agreement_id)=1",
        "empty_parent_insert:demos_app.reference_configuration(reference_id)=1",
        "empty_parent_insert:demos_app.reference_configuration(status_id)=1",
      ],
    });

    const countInserted = async () => {
      const refCount = await database.query<{ cnt: string }>(
        "SELECT count(*)::text AS cnt FROM demos_app.reference WHERE id = $1",
        [refId],
      );
      const cfgCount = await database.query<{ cnt: string }>(
        "SELECT count(*)::text AS cnt FROM demos_app.reference_configuration WHERE id = $1",
        [refConfigId],
      );
      return { ref: Number(refCount.rows[0]?.cnt), cfg: Number(cfgCount.rows[0]?.cnt) };
    };

    assert.deepEqual(await countInserted(), { ref: 0, cfg: 0 });

    const applied = await runFix(generated.forwardPath, config, APPLY_OPTIONS);
    assert.equal(applied.code, 0, applied.output);
    assert.match(applied.output, /reference_present_rows/);
    assert.match(applied.output, /reference_configuration_present_rows/);
    assert.deepEqual(await countInserted(), { ref: 1, cfg: 1 });

    const reversedRun = await runFix(generated.reversePath, config, APPLY_OPTIONS);
    assert.equal(reversedRun.code, 0, reversedRun.output);
    assert.match(reversedRun.output, /reference_present_rows/);
    assert.match(reversedRun.output, /reference_configuration_present_rows/);
    assert.deepEqual(await countInserted(), { ref: 0, cfg: 0 });
  });

  test("reverses history-tracked DELETE and restores row", async () => {
    const dateTypes = await database.query<{ id: string }>(
      "SELECT id FROM demos_app.date_type ORDER BY id LIMIT 1",
    );
    assert.equal(dateTypes.rows.length, 1, "expected at least 1 seeded date_type row");
    const dt1 = dateTypes.rows[0].id;
    const origDate = "2026-04-20T04:00:00.000Z";

    await database.query(
      `INSERT INTO demos_app.application_date (application_id, date_type_id, date_value, updated_at)
       VALUES ($1, $2, $3::timestamptz, CURRENT_TIMESTAMP)`,
      [scope.applicationId, dt1, origDate],
    );

    const appIdLit = quoteFixtureUuid(scope.applicationId);
    const centralSql = `-- Remove synthetic application_date row
DELETE FROM demos_app.application_date
WHERE application_id = ${appIdLit}
  AND date_type_id = '${dt1}';
`;

    const generated = await generateIntegrationPair(centralSql, "gen_hist_del", 1);

    const readRow = async () => {
      const res = await database.query<{ date_value: Date; is_migrated_from_pmda: boolean }>(
        `SELECT date_value, is_migrated_from_pmda FROM demos_app.application_date
         WHERE application_id = $1 AND date_type_id = $2`,
        [scope.applicationId, dt1],
      );
      return res.rows[0]
        ? { iso: res.rows[0].date_value.toISOString(), pmda: res.rows[0].is_migrated_from_pmda }
        : null;
    };

    const before = await readRow();
    assert.deepEqual(before, { iso: origDate, pmda: false });

    const applied = await runFix(generated.forwardPath, config, APPLY_OPTIONS);
    assert.equal(applied.code, 0, applied.output);
    assert.match(applied.output, /application_date_deleted_rows/);
    assert.equal(await readRow(), null);

    const reversedRun = await runFix(generated.reversePath, config, APPLY_OPTIONS);
    assert.equal(reversedRun.code, 0, reversedRun.output);
    assert.match(reversedRun.output, /application_date_restored_rows/);
    assert.deepEqual(await readRow(), before);
  });

  test("generates a history-tracked UPSERT pair that deletes inserted rows and restores pre-existing rows on reverse", async () => {
    const dateTypes = await database.query<{ id: string }>(
      "SELECT id FROM demos_app.date_type ORDER BY id LIMIT 2",
    );
    assert.equal(dateTypes.rows.length, 2, "expected at least 2 seeded date_type rows");
    const [dtExisting, dtNew] = dateTypes.rows.map((row) => row.id);

    const originalExistingDate = "2026-04-20T04:00:00.000Z";
    const updatedExistingDate = "2026-08-01T04:00:00.000Z";
    const insertedNewDate = "2026-09-15T04:00:00.000Z";

    // Pre-seed only dtExisting so the UPSERT updates dtExisting and inserts dtNew
    await database.query(
      `INSERT INTO demos_app.application_date (application_id, date_type_id, date_value, updated_at)
       VALUES ($1, $2, $3::timestamptz, CURRENT_TIMESTAMP)`,
      [scope.applicationId, dtExisting, originalExistingDate],
    );

    const appIdLit = quoteFixtureUuid(scope.applicationId);
    const centralSql = `-- Mixed UPSERT: updates pre-existing row and inserts new row (DEMOS-3197 pattern)
INSERT INTO demos_app.application_date (application_id, date_type_id, date_value, updated_at)
VALUES
  (${appIdLit}, '${dtExisting}', '${updatedExistingDate}'::timestamptz, CURRENT_TIMESTAMP),
  (${appIdLit}, '${dtNew}', '${insertedNewDate}'::timestamptz, CURRENT_TIMESTAMP)
ON CONFLICT (application_id, date_type_id)
DO UPDATE SET date_value = EXCLUDED.date_value, updated_at = EXCLUDED.updated_at;
`;

    const generated = await generateIntegrationPair(centralSql, "gen_hist_ups", 2, {
      allowGuards: ["empty_parent_insert:demos_app.application_date(date_type_id)=1"],
    });

    const readDates = async () => {
      const res = await database.query<{ date_type_id: string; date_value: Date }>(
        `SELECT date_type_id, date_value FROM demos_app.application_date
         WHERE application_id = $1 AND date_type_id = ANY($2::text[]) ORDER BY date_type_id`,
        [scope.applicationId, [dtExisting, dtNew]],
      );
      return res.rows.map((row) => ({ id: row.date_type_id, iso: row.date_value.toISOString() }));
    };

    assert.deepEqual(await readDates(), [{ id: dtExisting, iso: originalExistingDate }]);

    const applied = await runFix(generated.forwardPath, config, APPLY_OPTIONS);
    assert.equal(applied.code, 0, applied.output);
    assert.match(applied.output, /application_date_inserted_rows/);
    assert.match(applied.output, /application_date_updated_rows/);
    assert.deepEqual(await readDates(), [
      { id: dtExisting, iso: updatedExistingDate },
      { id: dtNew, iso: insertedNewDate },
    ]);

    const reversedRun = await runFix(generated.reversePath, config, APPLY_OPTIONS);
    assert.equal(reversedRun.code, 0, reversedRun.output);
    assert.match(reversedRun.output, /application_date_deleted_rows/);
    assert.match(reversedRun.output, /application_date_restored_rows/);
    assert.deepEqual(await readDates(), [{ id: dtExisting, iso: originalExistingDate }]);
  });

  test("aborts UPSERT reversal when inserted row is edited or updated row is replaced", async () => {
    const dateTypes = await database.query<{ id: string }>(
      "SELECT id FROM demos_app.date_type ORDER BY id LIMIT 2",
    );
    assert.equal(dateTypes.rows.length, 2, "expected at least 2 seeded date_type rows");
    const [dtExisting, dtNew] = dateTypes.rows.map((row) => row.id);

    const originalExistingDate = "2026-04-20T04:00:00.000Z";
    const updatedExistingDate = "2026-08-01T04:00:00.000Z";
    const insertedNewDate = "2026-09-15T04:00:00.000Z";
    const postFixNewDate = "2026-10-01T04:00:00.000Z";
    const appIdLit = quoteFixtureUuid(scope.applicationId);

    const readRows = async (types: string[]) => {
      const res = await database.query<{ date_type_id: string; date_value: Date; is_migrated_from_pmda: boolean }>(
        `SELECT date_type_id, date_value, is_migrated_from_pmda FROM demos_app.application_date
         WHERE application_id = $1 AND date_type_id = ANY($2::text[]) ORDER BY date_type_id`,
        [scope.applicationId, types],
      );
      return res.rows.map((row) => ({
        id: row.date_type_id,
        iso: row.date_value.toISOString(),
        pmda: row.is_migrated_from_pmda,
      }));
    };

    // Case 1: Inserted row edited after fix → reversal aborts and rolls back.
    await database.query(
      `INSERT INTO demos_app.application_date (application_id, date_type_id, date_value, updated_at)
       VALUES ($1, $2, $3::timestamptz, CURRENT_TIMESTAMP)`,
      [scope.applicationId, dtExisting, originalExistingDate],
    );

    const mixedSql = `INSERT INTO demos_app.application_date (application_id, date_type_id, date_value, updated_at)
VALUES
  (${appIdLit}, '${dtExisting}', '${updatedExistingDate}'::timestamptz, CURRENT_TIMESTAMP),
  (${appIdLit}, '${dtNew}', '${insertedNewDate}'::timestamptz, CURRENT_TIMESTAMP)
ON CONFLICT (application_id, date_type_id)
DO UPDATE SET date_value = EXCLUDED.date_value, updated_at = EXCLUDED.updated_at;
`;
    const mixedPair = await generateIntegrationPair(mixedSql, "gen_ups_div_ins", 2);
    const mixedApplied = await runFix(mixedPair.forwardPath, config, APPLY_OPTIONS);
    assert.equal(mixedApplied.code, 0, mixedApplied.output);

    await database.query(
      `UPDATE demos_app.application_date SET date_value = $3::timestamptz, updated_at = CURRENT_TIMESTAMP
       WHERE application_id = $1 AND date_type_id = $2`,
      [scope.applicationId, dtNew, postFixNewDate],
    );

    const mixedReversed = await runFix(mixedPair.reversePath, config, APPLY_OPTIONS);
    assert.notEqual(mixedReversed.code, 0, "expected reversal to abort after post-fix edit on inserted row");
    assert.match(mixedReversed.output, /data fix failed during fix body/);
    assert.deepEqual(await readRows([dtExisting, dtNew]), [
      { id: dtExisting, iso: updatedExistingDate, pmda: false },
      { id: dtNew, iso: postFixNewDate, pmda: false },
    ]);

    // Case 2a: Later U edit (unrelated column or in-place PK move) after UPDATE-only UPSERT → reversal aborts.
    const updateOnlySql = `INSERT INTO demos_app.application_date (application_id, date_type_id, date_value, updated_at)
VALUES (${appIdLit}, '${dtExisting}', '${updatedExistingDate}'::timestamptz, CURRENT_TIMESTAMP)
ON CONFLICT (application_id, date_type_id)
DO UPDATE SET date_value = EXCLUDED.date_value;
`;
    await database.query(
      `DELETE FROM demos_app.application_date WHERE application_id = $1 AND date_type_id = ANY($2::text[])`,
      [scope.applicationId, [dtExisting, dtNew]],
    );
    await database.query(
      `INSERT INTO demos_app.application_date (application_id, date_type_id, date_value, updated_at)
       VALUES ($1, $2, $3::timestamptz, CURRENT_TIMESTAMP)`,
      [scope.applicationId, dtExisting, originalExistingDate],
    );

    const unrelatedPair = await generateIntegrationPair(updateOnlySql, "gen_ups_unrel_u", 1);
    const unrelatedApplied = await runFix(unrelatedPair.forwardPath, config, APPLY_OPTIONS);
    assert.equal(unrelatedApplied.code, 0, unrelatedApplied.output);

    await database.query(
      `UPDATE demos_app.application_date SET is_migrated_from_pmda = true
       WHERE application_id = $1 AND date_type_id = $2`,
      [scope.applicationId, dtExisting],
    );

    const unrelatedReversed = await runFix(unrelatedPair.reversePath, config, APPLY_OPTIONS);
    assert.notEqual(unrelatedReversed.code, 0, "expected reversal to abort after later U revision");
    assert.match(unrelatedReversed.output, /data fix failed during fix body/);
    assert.deepEqual(await readRows([dtExisting]), [
      { id: dtExisting, iso: updatedExistingDate, pmda: true },
    ]);

    // In-place PK move into the vacated (application_id, date_type_id) with matching date_value → reversal aborts.
    await database.query(
      `DELETE FROM demos_app.application_date WHERE application_id = $1 AND date_type_id = ANY($2::text[])`,
      [scope.applicationId, [dtExisting, dtNew]],
    );
    await database.query(
      `INSERT INTO demos_app.application_date (application_id, date_type_id, date_value, updated_at)
       VALUES ($1, $2, $3::timestamptz, CURRENT_TIMESTAMP)`,
      [scope.applicationId, dtExisting, originalExistingDate],
    );

    const pkMovePair = await generateIntegrationPair(updateOnlySql, "gen_ups_pk_move", 1);
    const pkMoveApplied = await runFix(pkMovePair.forwardPath, config, APPLY_OPTIONS);
    assert.equal(pkMoveApplied.code, 0, pkMoveApplied.output);

    await database.query(
      `DELETE FROM demos_app.application_date WHERE application_id = $1 AND date_type_id = $2`,
      [scope.applicationId, dtExisting],
    );
    await database.query(
      `INSERT INTO demos_app.application_date (application_id, date_type_id, date_value, is_migrated_from_pmda, updated_at)
       VALUES ($1, $2, $3::timestamptz, true, CURRENT_TIMESTAMP)`,
      [scope.applicationId, dtNew, updatedExistingDate],
    );
    await database.query(
      `UPDATE demos_app.application_date SET date_type_id = $2
       WHERE application_id = $1 AND date_type_id = $3`,
      [scope.applicationId, dtExisting, dtNew],
    );

    const pkMoveReversed = await runFix(pkMovePair.reversePath, config, APPLY_OPTIONS);
    assert.notEqual(pkMoveReversed.code, 0, "expected reversal to abort after in-place PK move");
    assert.match(pkMoveReversed.output, /data fix failed during fix body/);
    assert.deepEqual(await readRows([dtExisting]), [
      { id: dtExisting, iso: updatedExistingDate, pmda: true },
    ]);

    // Case 2b: DELETE + re-INSERT with matching date_value → reversal aborts and leaves replacement row untouched.
    await database.query(
      `DELETE FROM demos_app.application_date WHERE application_id = $1 AND date_type_id = ANY($2::text[])`,
      [scope.applicationId, [dtExisting, dtNew]],
    );
    await database.query(
      `INSERT INTO demos_app.application_date (application_id, date_type_id, date_value, updated_at)
       VALUES ($1, $2, $3::timestamptz, CURRENT_TIMESTAMP)`,
      [scope.applicationId, dtExisting, originalExistingDate],
    );

    const replacedPair = await generateIntegrationPair(updateOnlySql, "gen_ups_repl_row", 1);
    const replacedApplied = await runFix(replacedPair.forwardPath, config, APPLY_OPTIONS);
    assert.equal(replacedApplied.code, 0, replacedApplied.output);

    await database.query(
      `DELETE FROM demos_app.application_date WHERE application_id = $1 AND date_type_id = $2`,
      [scope.applicationId, dtExisting],
    );
    await database.query(
      `INSERT INTO demos_app.application_date (application_id, date_type_id, date_value, is_migrated_from_pmda, updated_at)
       VALUES ($1, $2, $3::timestamptz, false, CURRENT_TIMESTAMP)`,
      [scope.applicationId, dtExisting, updatedExistingDate],
    );

    const replacedReversed = await runFix(replacedPair.reversePath, config, APPLY_OPTIONS);
    assert.notEqual(replacedReversed.code, 0, "expected reversal to abort after delete and re-insert");
    assert.match(replacedReversed.output, /data fix failed during fix body/);
    assert.deepEqual(await readRows([dtExisting]), [
      { id: dtExisting, iso: updatedExistingDate, pmda: false },
    ]);
  });

  test("aborts UPSERT reversal when a concurrent transaction updates an inserted row before DELETE acquires the lock", async () => {
    const dtConcurrent = `UPSERT_CONC_${randomUUID().slice(0, 8)}`;
    const insertedDate = "2026-10-01T00:00:00.000Z";
    const postFixDate = "2026-10-02T00:00:00.000Z";
    await database.query(`INSERT INTO demos_app.date_type (id) VALUES ($1)`, [dtConcurrent]);

    const appIdLit = quoteFixtureUuid(scope.applicationId);
    const insertSql = `INSERT INTO demos_app.application_date (application_id, date_type_id, date_value, updated_at)
VALUES (${appIdLit}, '${dtConcurrent}', '${insertedDate}'::timestamptz, CURRENT_TIMESTAMP)
ON CONFLICT (application_id, date_type_id)
DO UPDATE SET date_value = EXCLUDED.date_value;
`;
    const pair = await generateIntegrationPair(insertSql, "gen_ups_conc_lock", 1, {
      allowGuards: ["empty_parent_insert:demos_app.application_date(date_type_id)=1"],
    });
    const applied = await runFix(pair.forwardPath, config, APPLY_OPTIONS);
    assert.equal(applied.code, 0, applied.output);

    const conn2 = new Client(config);
    await conn2.connect();
    try {
      await conn2.query("BEGIN");
      await conn2.query(
        `UPDATE demos_app.application_date SET date_value = $3::timestamptz
         WHERE application_id = $1 AND date_type_id = $2`,
        [scope.applicationId, dtConcurrent, postFixDate],
      );

      const reversePromise = runFix(pair.reversePath, config, APPLY_OPTIONS);

      const deadline = Date.now() + 10_000;
      let waitingForLock = false;
      while (Date.now() < deadline) {
        const res = await database.query(
          `SELECT 1 FROM pg_stat_activity
           WHERE wait_event_type = 'Lock'
             AND pid <> pg_backend_pid()
             AND datname = current_database()
             AND query LIKE '%PERFORM 1%'`,
        );
        if (res.rowCount && res.rowCount > 0) {
          waitingForLock = true;
          break;
        }
        await new Promise((resolveDelay) => setTimeout(resolveDelay, 25));
      }
      assert.equal(waitingForLock, true, "expected reversal to block on PERFORM ... FOR UPDATE OF target");

      await conn2.query("COMMIT");
      const reversed = await reversePromise;
      assert.notEqual(reversed.code, 0, "expected reversal to abort after concurrent update");
      assert.match(reversed.output, /data fix failed during fix body/);
    } finally {
      await conn2.query("ROLLBACK").catch(() => undefined);
      await conn2.end();
    }

    const surviving = await database.query<{ iso: string }>(
      `SELECT to_char(date_value AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS iso
       FROM demos_app.application_date
       WHERE application_id = $1 AND date_type_id = $2`,
      [scope.applicationId, dtConcurrent],
    );
    assert.deepEqual(surviving.rows, [{ iso: postFixDate }]);
  });

  test("empty-parent INSERT guard warns on dry-run, blocks apply, and commits with exact allow_guards", async () => {
    const dateTypes = await database.query<{ id: string }>(
      "SELECT id FROM demos_app.date_type ORDER BY id LIMIT 1",
    );
    assert.equal(dateTypes.rows.length, 1, "expected at least 1 seeded date_type row");
    const [dt1] = dateTypes.rows.map((row) => row.id);

    // Use a brand-new parent with zero prior application_date rows in history (DEMOS-3197 shape).
    // Clear the auto-seeded 'Concept Start Date' row created by create_phases_and_dates_for_new_application.
    const emptyScope = createRunScope();
    const emptyParentLit = quoteFixtureUuid(emptyScope.applicationId);
    await seedOwnedGraph(database, emptyScope);
    await database.query("DELETE FROM demos_app.application_date WHERE application_id = $1", [emptyScope.applicationId]);
    await database.query("DELETE FROM demos_app.application_date_history WHERE application_id = $1", [emptyScope.applicationId]);

    const centralSql = `-- DEMOS-3197 empty-parent insert shape
INSERT INTO demos_app.application_date (application_id, date_type_id, date_value, updated_at)
VALUES (${emptyParentLit}, '${dt1}', '2026-09-01T04:00:00.000Z'::timestamptz, CURRENT_TIMESTAMP);
`;

    const generated = await generateIntegrationPair(centralSql, "gen_emp_par", 1);
    const resultFile = join(dirname(generated.forwardPath), "dry-run-result.json");
    const dryRun = await runFix(generated.forwardPath, config, {
      apply: false,
      ciResultFile: resultFile,
    });
    assert.equal(dryRun.code, 0, dryRun.output);
    const dryResult = JSON.parse(readFileSync(resultFile, "utf8")) as {
      outcome: string;
      guards: { code: string; table: string; target: string; count: number }[];
    };
    assert.equal(dryResult.outcome, "rolled-back");
    assert.ok(
      dryResult.guards.some(
        (g) =>
          g.code === "empty_parent_insert" &&
          g.table === "demos_app.application_date" &&
          g.target === "application_id" &&
          g.count === 1,
      ),
      `expected empty_parent_insert(application_id)=1, got ${JSON.stringify(dryResult.guards)}`,
    );

    const applyResultFile = join(dirname(generated.forwardPath), "apply-blocked-result.json");
    const blocked = await runFix(generated.forwardPath, config, {
      ...APPLY_OPTIONS,
      ciResultFile: applyResultFile,
    });
    assert.equal(blocked.code, 1, blocked.output);
    assert.match(blocked.output, /guard blocked apply/);
    const blockedResult = JSON.parse(readFileSync(applyResultFile, "utf8")) as {
      outcome: string;
      failurePhase: string | null;
    };
    assert.equal(blockedResult.outcome, "failed");
    assert.equal(blockedResult.failurePhase, "guard check");

    const allowed = await generateIntegrationPair(centralSql, "gen_emp_par_ok", 1, {
      allowGuards: dryResult.guards.map((g) => `${g.code}:${g.table}(${g.target})=${g.count}`),
    });
    const committed = await runFix(allowed.forwardPath, config, APPLY_OPTIONS);
    assert.equal(committed.code, 0, committed.output);
  });

  test("historical-first never_populated_update guard distinguishes re-populated vs never-populated columns", async () => {
    const demoIdLit = quoteFixtureUuid(scope.applicationId);

    // Case 1: description was previously non-NULL -> set to NULL -> refilled to non-NULL (must emit 0 guards)
    await database.query("UPDATE demos_app.demonstration SET description = 'prior value' WHERE id = $1", [scope.applicationId]);
    await database.query("UPDATE demos_app.demonstration SET description = NULL WHERE id = $1", [scope.applicationId]);
    const refillSql =
      `UPDATE demos_app.demonstration SET description = 'restored value' WHERE id = ${demoIdLit} AND description IS NULL;\n`;
    const refillGen = await generateIntegrationPair(refillSql, "gen_refill_ok", 1);
    const refillResultFile = join(dirname(refillGen.forwardPath), "refill-result.json");
    const refillRun = await runFix(refillGen.forwardPath, config, {
      apply: false,
      ciResultFile: refillResultFile,
    });
    assert.equal(refillRun.code, 0, refillRun.output);
    const refillResult = JSON.parse(readFileSync(refillResultFile, "utf8")) as { guards: unknown[] };
    assert.deepEqual(refillResult.guards, []);

    // Case 2: description was ALWAYS NULL in history -> set to non-NULL (must emit 1 guard)
    const freshScope = createRunScope();
    const freshIdLit = quoteFixtureUuid(freshScope.applicationId);
    await seedOwnedGraph(database, freshScope);

    const neverPopSql =
      `UPDATE demos_app.demonstration SET description = 'first value' WHERE id = ${freshIdLit} AND description IS NULL;\n`;
    const neverPopGen = await generateIntegrationPair(neverPopSql, "gen_never_pop", 1);
    const neverPopResultFile = join(dirname(neverPopGen.forwardPath), "never-pop-result.json");
    const neverPopRun = await runFix(neverPopGen.forwardPath, config, {
      apply: false,
      ciResultFile: neverPopResultFile,
    });
    assert.equal(neverPopRun.code, 0, neverPopRun.output);
    const neverPopResult = JSON.parse(readFileSync(neverPopResultFile, "utf8")) as {
      guards: { code: string; table: string; target: string; count: number }[];
    };
    assert.deepEqual(neverPopResult.guards, [
      {
        code: "never_populated_update",
        table: "demos_app.demonstration",
        target: "description",
        count: 1,
      },
    ]);
  });

  test("static-empty-parent guard preserves UUID type inference for bare UUID literals on reference_agreement_acceptance", async () => {
    await database.query(
      `INSERT INTO demos_app.users (id, person_type_id, cognito_subject, username, is_migrated_from_pmda, has_logged_in, updated_at)
       VALUES ($1, 'demos-cms-user', $2, $3, false, true, CURRENT_TIMESTAMP)`,
      [scope.personId, randomUUID(), `synth-raa-${scope.suffix}`],
    );
    const statuses = await database.query<{ id: string }>(
      "SELECT id FROM demos_app.reference_configuration_status ORDER BY id LIMIT 1",
    );
    assert.equal(statuses.rows.length, 1, "expected at least 1 reference_configuration_status row");
    const statusId = statuses.rows[0].id;

    const refId = randomUUID();
    const agreementId = randomUUID();
    const refConfigId = randomUUID();
    await database.query(
      `INSERT INTO demos_app.reference (id, name, description, s3_path, owner_user_id, owner_person_type_id, updated_at)
       VALUES ($1, 'Synthetic RAA Guide', 'Static FK test', 'refs/raa.pdf', $2, 'demos-cms-user', CURRENT_TIMESTAMP)`,
      [refId, scope.personId],
    );
    await database.query(
      `INSERT INTO demos_app.reference_agreement (id, name, s3_path, owner_user_id, owner_person_type_id, updated_at)
       VALUES ($1, 'Synthetic RAA Agreement', 'refs/raa-agr.pdf', $2, 'demos-cms-user', CURRENT_TIMESTAMP)`,
      [agreementId, scope.personId],
    );
    await database.query(
      `INSERT INTO demos_app.reference_configuration (id, reference_id, reference_agreement_id, status_id)
       VALUES ($1, $2, $3, $4)`,
      [refConfigId, refId, agreementId, statusId],
    );

    // Intentionally use bare (uncast) UUID string literals to verify PostgreSQL infers uuid instead of text.
    const centralSql = `-- Non-history static-FK INSERT with bare UUID literals
INSERT INTO demos_app.reference_agreement_acceptance (reference_id, reference_agreement_id, user_id, acceptance_timestamp)
VALUES ('${refId}', '${agreementId}', '${scope.personId}', '2026-09-01T04:00:00.000Z'::timestamptz);
`;
    const generated = await generateIntegrationPair(centralSql, "gen_static_uuid", 1);
    const resultFile = join(dirname(generated.forwardPath), "static-uuid-result.json");
    const dryRun = await runFix(generated.forwardPath, config, {
      apply: false,
      ciResultFile: resultFile,
    });
    assert.equal(dryRun.code, 0, dryRun.output);
    const dryResult = JSON.parse(readFileSync(resultFile, "utf8")) as {
      outcome: string;
      guards: { code: string; table: string; target: string; count: number }[];
    };
    assert.equal(dryResult.outcome, "rolled-back");
    assert.deepEqual(dryResult.guards, [
      {
        code: "empty_parent_insert",
        table: "demos_app.reference_agreement_acceptance",
        target: "reference_id+reference_agreement_id",
        count: 1,
      },
      {
        code: "empty_parent_insert",
        table: "demos_app.reference_agreement_acceptance",
        target: "user_id",
        count: 1,
      },
    ]);
  });
});
