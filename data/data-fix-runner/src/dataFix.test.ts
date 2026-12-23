import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { Client } from "pg";

import { fetchCACert, getSecret } from "./rds";
import {
  DATA_FIX_BODY_TIMEOUT_MS,
  DATA_FIX_IDLE_IN_TRANSACTION_SESSION_TIMEOUT_MS,
  DATA_FIX_LOCK_TIMEOUT_MS,
  DATA_FIX_STATEMENT_TIMEOUT_MS,
  dataFix,
  dataFixLint,
  resolveFixFilePath,
} from "./dataFix";

vi.mock("pg");
vi.mock("./rds", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./rds")>()),
  getSecret: vi.fn(),
  fetchCACert: vi.fn(),
}));

const FIXTURES = path.join(__dirname, "__fixtures__");
const VALID_DIR = path.join(FIXTURES, "data_fixes", "valid");
const MIGRATIONS_DIR = path.join(FIXTURES, "migrations");
const DEMOSDFX_FIX = "20260101_DEMOS-1000_example_fix.sql";
const DEMOSDFX_REVERSE = "20260101_DEMOS-1000_revert_example_fix.sql";
const PSQL_FIX = "20260102_DEMOS-1001_psql_style_fix.sql";
const PSQL_REVERSE = "20260102_DEMOS-1001_revert_psql_style_fix.sql";

describe("dataFixLint", () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "data-fix-lint-"));
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  const writeTempFile = (name: string, content: string) => fs.writeFileSync(path.join(tempDir, name), content);
  const writeTempFixFile = (directory: string, name: string, content: string) => {
    const fixDir = path.join(tempDir, directory);
    fs.mkdirSync(fixDir, { recursive: true });
    fs.writeFileSync(path.join(fixDir, name), content);
  };
  const lintTempDir = () => dataFixLint(tempDir, MIGRATIONS_DIR);

  const copyValidFixtures = (directory = tempDir) => {
    fs.mkdirSync(directory, { recursive: true });
    for (const file of fs.readdirSync(VALID_DIR)) {
      fs.copyFileSync(path.join(VALID_DIR, file), path.join(directory, file));
    }
  };

  const replaceHeader = (file: string, key: "reverse" | "reverses", value: string) => {
    const sql = fs.readFileSync(path.join(tempDir, file), "utf8");
    writeTempFile(file, sql.replace(new RegExp(`^-- ${key}:.*$`, "m"), `-- ${key}: ${value}`));
  };

  test("should pass the valid demosdfx and psql fixtures and ignore README.md", async () => {
    const sqlFiles = fs.readdirSync(VALID_DIR).filter((file) => file.endsWith(".sql"));
    expect(await dataFixLint(VALID_DIR, MIGRATIONS_DIR)).toEqual(0);
    expect(console.log).toHaveBeenCalledWith(`data fix lint passed for ${sqlFiles.length} file(s)`);
    expect(console.error).not.toHaveBeenCalled();
  });

  test("should lint valid pairs in multiple subdirectories", async () => {
    copyValidFixtures(path.join(tempDir, "fix-one"));
    copyValidFixtures(path.join(tempDir, "fix-two"));

    expect(await lintTempDir()).toEqual(0);
    expect(console.log).toHaveBeenCalledWith("data fix lint passed for 8 file(s)");
    expect(console.error).not.toHaveBeenCalled();
  });

  test("should pass a folder with only README.md", async () => {
    writeTempFile("README.md", "# No fix files\n");
    expect(await lintTempDir()).toEqual(0);
    expect(console.log).toHaveBeenCalledWith(expect.stringContaining("no fix files"));
  });

  test("should pass when the folder does not exist", async () => {
    expect(await dataFixLint(path.join(tempDir, "missing"), MIGRATIONS_DIR)).toEqual(0);
    expect(console.log).toHaveBeenCalledWith(expect.stringContaining("no fix files"));
  });

  test("should reject a CSV in the folder", async () => {
    copyValidFixtures();
    writeTempFile("mapping.csv", "id,value\n");

    expect(await lintTempDir()).toEqual(1);
    expect(console.error).toHaveBeenCalledWith("mapping.csv: CSV files must not be committed to the data fix folder");
  });

  test("should reject a CSV even when there are no fix files", async () => {
    writeTempFile("mapping.CSV", "id,value\n");

    expect(await lintTempDir()).toEqual(1);
  });

  test("should reject SQL file names with an uppercase extension", async () => {
    writeTempFile("invalid.SQL", "");

    expect(await lintTempDir()).toEqual(1);
    expect(console.error).toHaveBeenCalledWith("invalid.SQL: SQL file names must use the lowercase .sql extension");
    expect(console.error).not.toHaveBeenCalledWith(expect.stringMatching(/^invalid\.SQL: missing header field /));
  });

  test("should report nested CSV and uppercase SQL files with their relative folder", async () => {
    writeTempFixFile("named-fix", "mapping.CSV", "id,value\n");
    writeTempFixFile("named-fix", "invalid.SQL", "");

    expect(await lintTempDir()).toEqual(1);
    expect(console.error).toHaveBeenCalledWith(
      "named-fix/invalid.SQL: SQL file names must use the lowercase .sql extension",
    );
    expect(console.error).toHaveBeenCalledWith(
      "named-fix/mapping.CSV: CSV files must not be committed to the data fix folder",
    );
  });

  test("should not resolve a forward/reversal pair across subdirectories", async () => {
    writeTempFixFile("forward", DEMOSDFX_FIX, fs.readFileSync(path.join(VALID_DIR, DEMOSDFX_FIX), "utf8"));
    writeTempFixFile("reverse", DEMOSDFX_REVERSE, fs.readFileSync(path.join(VALID_DIR, DEMOSDFX_REVERSE), "utf8"));

    expect(await lintTempDir()).toEqual(1);
    expect(console.error).toHaveBeenCalledWith(`forward/${DEMOSDFX_FIX}: reverse file ${DEMOSDFX_REVERSE} not found`);
    expect(console.error).toHaveBeenCalledWith(`reverse/${DEMOSDFX_REVERSE}: reverses file ${DEMOSDFX_FIX} not found`);
  });

  test.each([
    ["demosdfx", DEMOSDFX_FIX, DEMOSDFX_REVERSE, PSQL_REVERSE],
    ["psql", PSQL_FIX, PSQL_REVERSE, DEMOSDFX_REVERSE],
  ])("should require a %s forward fix to name its actual reversal", async (_runner, fix, reverse, otherReverse) => {
    copyValidFixtures();
    replaceHeader(fix, "reverse", otherReverse);

    expect(await lintTempDir()).toEqual(1);
    expect(console.error).toHaveBeenCalledWith(`${reverse}: reverses file ${fix} must declare reverse: ${reverse}`);
  });

  test.each([
    ["demosdfx", DEMOSDFX_FIX, DEMOSDFX_REVERSE, PSQL_FIX],
    ["psql", PSQL_FIX, PSQL_REVERSE, DEMOSDFX_FIX],
  ])("should require a %s reversal to point at its actual forward fix", async (_runner, fix, reverse, otherFix) => {
    copyValidFixtures();
    replaceHeader(reverse, "reverses", otherFix);

    expect(await lintTempDir()).toEqual(1);
    expect(console.error).toHaveBeenCalledWith(`${fix}: reverse file ${reverse} must declare reverses: ${fix}`);
  });

  test("should report problems with the file name and fail", async () => {
    copyValidFixtures();
    const file = "20260101_DEMOS-1000_example_fix.sql";
    const sql = fs.readFileSync(path.join(tempDir, file), "utf8");
    writeTempFile(file, sql.replace("DO $$", "BEGIN;\nDO $$"));

    expect(await lintTempDir()).toEqual(1);
    expect(console.error).toHaveBeenCalledWith(expect.stringMatching(/^20260101_DEMOS-1000_example_fix\.sql: /));
    expect(console.error).toHaveBeenCalledWith("data fix lint failed with 1 problem(s)");
  });

  test("should report problems from every bad file", async () => {
    writeTempFile("first.sql", "");
    writeTempFile("second.sql", "");

    expect(await lintTempDir()).toEqual(1);
    expect(console.error).toHaveBeenCalledWith(expect.stringMatching(/^first\.sql: /));
    expect(console.error).toHaveBeenCalledWith(expect.stringMatching(/^second\.sql: /));
    expect(console.error).toHaveBeenCalledWith("data fix lint failed with 2 problem(s)");
  });

  test("should fail a demosdfx file when its migration folder is missing", async () => {
    copyValidFixtures();

    expect(await dataFixLint(tempDir, path.join(tempDir, "no-migrations"))).toEqual(1);
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining("requires_migration 20260101000000_example_migration is not a folder"),
    );
  });
});

describe("dataFix", () => {
  const migration = "20261104004932_add_data_fix_log";
  const applyOptions = {
    apply: true,
    approvedBy: "test-approver",
    appliedBy: "test-build-user",
    gitCommit: "test-commit",
    buildUrl: "https://example.invalid/build/1",
  };
  let tempDir: string;
  let client: Client;
  let sql: string;
  let reverseSql: string;
  let noticeHandler: (notice: { message: string }) => void;
  let clientErrorHandler: (error: Error) => void;
  let normalQuery: (query: string) => Promise<unknown>;

  const fixPath = () => path.join(tempDir, DEMOSDFX_FIX);
  const reversePath = () => path.join(tempDir, DEMOSDFX_REVERSE);
  const writeFix = (content: string) => fs.writeFileSync(fixPath(), content);
  const statements = () => vi.mocked(client.query).mock.calls.map(([query]) => query);
  const expectQueryOrder = (...queries: (string | RegExp)[]) => {
    const actual = statements();
    let previousIndex = -1;
    for (const query of queries) {
      const index = actual.findIndex((statement) => typeof statement === "string" && (
        typeof query === "string" ? statement === query : query.test(statement)
      ));
      expect(index, `expected query ${query.toString()} after index ${previousIndex}`).toBeGreaterThan(previousIndex);
      previousIndex = index;
    }
  };
  const runFile = (filePath: string, options: Parameters<typeof dataFix>[2] = { apply: false }) =>
    dataFix("dev", filePath, options, client);
  const run = (options: Parameters<typeof dataFix>[2] = { apply: false }) => runFile(fixPath(), options);
  const checksum = () => createHash("sha256").update(sql).digest("hex");
  const mockQuery = (implementation: (query: string) => Promise<unknown>) => {
    client.query = vi.fn(implementation) as unknown as typeof client.query;
  };

  beforeEach(() => {
    vi.resetAllMocks();
    tempDir = fs.mkdtempSync(path.join(__dirname, "data-fix-runner-"));
    sql = fs.readFileSync(path.join(VALID_DIR, DEMOSDFX_FIX), "utf8")
      .replace("20260101000000_example_migration", migration);
    reverseSql = fs.readFileSync(path.join(VALID_DIR, DEMOSDFX_REVERSE), "utf8")
      .replace("20260101000000_example_migration", migration);
    writeFix(sql);
    fs.writeFileSync(path.join(tempDir, DEMOSDFX_REVERSE), reverseSql);
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    client = new Client();
    normalQuery = async (query: string) => {
      if (query.includes("_prisma_migrations")) {
        return { rows: [{ exists: 1 }] };
      }
      if (query.startsWith("SELECT checksum")) {
        return { rows: [] };
      }
      if (query === sql || query === reverseSql) {
        noticeHandler({ message: "aggregate check passed" });
        return [
          { command: "UPDATE", rows: [] },
          { command: "SELECT", rows: [{ remaining_old_rows: "0" }] },
        ];
      }
      if (query.includes("pg_temp.data_fix_result")) {
        return { rows: [{ rows_affected: 2 }] };
      }
      if (query === "SELECT current_user") {
        return { rows: [{ current_user: "demos_data_fix" }] };
      }
      if (query.includes("to_regclass('pg_temp.data_fix_guard')")) {
        return { rows: [{ exists: false }] };
      }
      return { rows: [] };
    };
    mockQuery(normalQuery);
    vi.mocked(client.on).mockImplementation((event, listener) => {
      if (event === "notice") {
        noticeHandler = listener as typeof noticeHandler;
      } else if (event === "error") {
        clientErrorHandler = listener as typeof clientErrorHandler;
      }
      return client;
    });
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  test("should dry run without Jenkins metadata and roll back the whole body", async () => {
    const resultFile = path.join(tempDir, "data-fix-result.json");
    mockQuery(async (query: string) => {
      if (query === sql) {
        noticeHandler({ message: "aggregate check passed" });
        noticeHandler({ message: `dry run rolled back: ${DEMOSDFX_FIX}\nrows affected: 900` });
        return [
          { command: "UPDATE", rows: [] },
          { command: "SELECT", rows: [{ remaining_old_rows: "0", untrusted: `already applied: ${DEMOSDFX_FIX}` }] },
        ];
      }
      return normalQuery(query);
    });

    expect(await run({ apply: false, ciResultFile: resultFile })).toEqual(0);
    expectQueryOrder(
      /_prisma_migrations/,
      "BEGIN",
      "SET TRANSACTION ISOLATION LEVEL READ COMMITTED",
      `SET LOCAL lock_timeout = '${DATA_FIX_LOCK_TIMEOUT_MS}ms'`,
      /pg_advisory_xact_lock/,
      /SELECT checksum/,
      `SET LOCAL statement_timeout = '${DATA_FIX_STATEMENT_TIMEOUT_MS}ms'`,
      `SET LOCAL idle_in_transaction_session_timeout = '${DATA_FIX_IDLE_IN_TRANSACTION_SESSION_TIMEOUT_MS}ms'`,
      "SET LOCAL ROLE demos_data_fix",
      `SET LOCAL transaction_timeout = '${DATA_FIX_BODY_TIMEOUT_MS}ms'`,
      sql,
      "SET LOCAL transaction_timeout = 0",
      "SELECT rows_affected FROM pg_temp.data_fix_result",
      "SELECT current_user",
      /to_regclass\('pg_temp\.data_fix_guard'\)/,
      "SET CONSTRAINTS ALL IMMEDIATE",
      "RESET ROLE",
      "ROLLBACK",
    );
    expect(vi.mocked(client.query).mock.calls.find(([query]) => typeof query === "string" && query.includes("pg_advisory_xact_lock"))?.[1])
      .toEqual([DEMOSDFX_FIX]);
    expect(statements()).not.toContain("COMMIT");
    expect(client.query).not.toHaveBeenCalledWith(expect.stringContaining("INSERT INTO demos_app.data_fix_log"), expect.any(Array));
    expect(vi.mocked(client.query).mock.calls.find(([query]) => query === sql)).toEqual([sql]);
    expect(console.log).toHaveBeenCalledWith("rows affected:", 2);
    expect(console.log).toHaveBeenCalledWith("evidence:", [{ remaining_old_rows: "0", untrusted: `already applied: ${DEMOSDFX_FIX}` }]);
    expect(console.log).toHaveBeenCalledWith("notice:", "aggregate check passed");
    expect(console.log).toHaveBeenCalledWith("dry run rolled back:", DEMOSDFX_FIX);
    expect(console.error).not.toHaveBeenCalled();
    expect(client.connect).toHaveBeenCalledOnce();
    expect(client.end).toHaveBeenCalledOnce();
    expect(client.removeListener).toHaveBeenCalledWith("notice", noticeHandler);
    expect(client.removeListener).toHaveBeenCalledWith("error", clientErrorHandler);
    expect(getSecret).not.toHaveBeenCalled();
    const result = fs.readFileSync(resultFile, "utf8");
    expect(JSON.parse(result)).toEqual({
      version: 1,
      environment: "dev",
      filename: DEMOSDFX_FIX,
      mode: "dry-run",
      outcome: "rolled-back",
      rowsAffected: 2,
      guards: [],
      failurePhase: null,
      rollbackStatus: "acknowledged",
      cleanupStatus: "succeeded",
    });
    expect(result).not.toContain("already applied:");
    expect(result).not.toContain("900");
    expect(result).not.toContain("untrusted");
    expect(fs.statSync(resultFile).mode & 0o777).toEqual(0o600);
  });

  test("should insert the ledger after RESET ROLE and commit an apply", async () => {
    expect(await run(applyOptions)).toEqual(0);
    const calls = vi.mocked(client.query).mock.calls;
    const insertIndex = calls.findIndex(([query]) => typeof query === "string" && query.includes("INSERT INTO demos_app.data_fix_log"));
    expectQueryOrder(
      "SET LOCAL ROLE demos_data_fix",
      `SET LOCAL transaction_timeout = '${DATA_FIX_BODY_TIMEOUT_MS}ms'`,
      sql,
      "SET LOCAL transaction_timeout = 0",
      "SELECT rows_affected FROM pg_temp.data_fix_result",
      "SELECT current_user",
      /to_regclass\('pg_temp\.data_fix_guard'\)/,
      "SET CONSTRAINTS ALL IMMEDIATE",
      "RESET ROLE",
      /INSERT INTO demos_app\.data_fix_log/,
      "COMMIT",
    );
    expect(calls[insertIndex][0]).toContain("reverse_file");
    expect(calls[insertIndex][1]).toEqual([
      DEMOSDFX_FIX, checksum(), "DEMOS-1000", "dev", 2, DEMOSDFX_REVERSE, null,
      applyOptions.gitCommit, applyOptions.appliedBy, applyOptions.approvedBy, applyOptions.buildUrl,
    ]);
    expect(statements().at(-1)).toEqual("COMMIT");
    expect(statements()).not.toContain("ROLLBACK");
  });

  describe.each([undefined, "", "  "])("missing Jenkins value %j", (value) => {
    test.each(["approvedBy", "appliedBy", "gitCommit", "buildUrl"] as const)("should refuse apply without %s before connecting", async (key) => {
      expect(await run({ ...applyOptions, [key]: value })).toEqual(1);
      expect(console.error).toHaveBeenCalledWith("apply only runs from Jenkins");
      expect(client.connect).not.toHaveBeenCalled();
      expect(getSecret).not.toHaveBeenCalled();
    });
  });

  test("should refuse a missing, unfinished, or rolled-back release migration before BEGIN", async () => {
    vi.mocked(client.query).mockResolvedValueOnce({ rows: [] } as never);
    expect(await run()).toEqual(1);
    expect(console.error).toHaveBeenCalledWith(`release migration \`${migration}\` to \`dev\` first`);
    expect(statements()).not.toContain("BEGIN");
    const migrationQuery = statements().find((query) => typeof query === "string" && query.includes("_prisma_migrations"));
    expect(migrationQuery).toContain("finished_at IS NOT NULL");
    expect(migrationQuery).toContain("rolled_back_at IS NULL");
    expect(client.query).toHaveBeenCalledWith(expect.stringContaining("_prisma_migrations"), [migration]);
  });

  test.each([
    { outcome: "matching", checksum: () => checksum(), options: applyOptions, code: 0 },
    { outcome: "changed", checksum: () => "different", options: { apply: false }, code: 1 },
  ])("should resolve an $outcome checksum after taking the pair lock", async ({ outcome, checksum: currentChecksum, options, code }) => {
    const resultFile = path.join(tempDir, "data-fix-result.json");
    mockQuery((query) => {
      if (query.startsWith("SELECT checksum")) return Promise.resolve({ rows: [{ checksum: currentChecksum() }] });
      return normalQuery(query);
    });

    expect(await run(outcome === "matching" ? { ...options, ciResultFile: resultFile } : options)).toEqual(code);

    expectQueryOrder("BEGIN", /pg_advisory_xact_lock/, /SELECT checksum/, "ROLLBACK");
    expect(statements()).not.toContain(sql);
    expect(statements()).not.toContain("COMMIT");
    if (outcome === "matching") {
      expect(console.log).toHaveBeenCalledWith("already applied:", DEMOSDFX_FIX);
      expect(console.error).not.toHaveBeenCalled();
      expect(JSON.parse(fs.readFileSync(resultFile, "utf8"))).toMatchObject({
        outcome: "no-op",
        rowsAffected: 0,
        rollbackStatus: "acknowledged",
        cleanupStatus: "succeeded",
      });
    } else {
      expect(console.error).toHaveBeenCalledWith(expect.stringContaining("different checksum"));
      expect(console.log).not.toHaveBeenCalledWith("already applied:", DEMOSDFX_FIX);
    }
  });

  test("should refuse a reversal whose forward ledger row links another reversal", async () => {
    mockQuery((query) => {
      if (query.startsWith("SELECT checksum")) return Promise.resolve({ rows: [] });
      if (query.startsWith("SELECT reverse_file")) return Promise.resolve({ rows: [{ reverse_file: "other-reversal.sql" }] });
      return normalQuery(query);
    });

    expect(await runFile(reversePath(), applyOptions)).toEqual(1);

    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("matching forward data fix"));
    expect(statements()).not.toContain(reverseSql);
    expect(statements()).not.toContain("SET LOCAL ROLE demos_data_fix");
    expect(statements()).not.toContain("COMMIT");
    expectQueryOrder("BEGIN", /pg_advisory_xact_lock/, /SELECT checksum/, /SELECT reverse_file/, "ROLLBACK");
    expect(client.query).toHaveBeenCalledWith(expect.stringMatching(/pg_advisory_xact_lock/), [DEMOSDFX_FIX]);
  });

  test("should report pair-lock timeouts as a safe retryable refusal", async () => {
    const resultFile = path.join(tempDir, "data-fix-result.json");
    mockQuery((query) => query.includes("pg_advisory_xact_lock")
      ? Promise.reject(Object.assign(new Error("lock detail must not be printed"), { code: "55P03" }))
      : normalQuery(query));

    expect(await run({ apply: false, ciResultFile: resultFile })).toEqual(1);

    expect(console.error).toHaveBeenCalledExactlyOnceWith("data-fix pair is locked; retry after the current run completes");
    expectQueryOrder("BEGIN", /pg_advisory_xact_lock/, "ROLLBACK");
    expect(statements()).not.toContain(sql);
    expect(console.error).not.toHaveBeenCalledWith(expect.stringContaining("lock detail"));
    expect(JSON.parse(fs.readFileSync(resultFile, "utf8"))).toMatchObject({
      outcome: "failed",
      failurePhase: "pair lock",
      rollbackStatus: "acknowledged",
      cleanupStatus: "succeeded",
    });
  });

  test("should fail closed when the transaction timeout cannot be armed", async () => {
    const fail = vi.fn(() => Promise.reject(new Error("synthetic database failure")));
    mockQuery((query) => query === `SET LOCAL transaction_timeout = '${DATA_FIX_BODY_TIMEOUT_MS}ms'` ? fail() : normalQuery(query));

    expect(await run(applyOptions)).toEqual(1);

    expect(fail).toHaveBeenCalledOnce();
    expect(console.error).toHaveBeenCalledExactlyOnceWith("data fix failed during transaction setup");
    expect(statements()).not.toContain(sql);
    expect(statements()).toContain("ROLLBACK");
    expect(statements()).not.toContain("COMMIT");
  });

  test.each(["body query", "timeout disarm"])("should report a transaction timeout during the %s without rolling back a closed session", async (stage) => {
    const resultFile = path.join(tempDir, "data-fix-result.json");
    const timeout = Object.assign(new Error("raw transaction timeout details"), { code: "25P04" });
    mockQuery((query) => {
      if (
        (stage === "body query" && query === sql) ||
        (stage === "timeout disarm" && query === "SET LOCAL transaction_timeout = 0")
      ) {
        clientErrorHandler(timeout);
        return Promise.reject(timeout);
      }
      return normalQuery(query);
    });

    expect(await run({ apply: false, ciResultFile: resultFile })).toEqual(1);

    expect(console.error).toHaveBeenCalledExactlyOnceWith("data fix SQL body exceeded its transaction timeout");
    expect(statements()).toContain(sql);
    expect(statements().includes("SET LOCAL transaction_timeout = 0")).toBe(stage === "timeout disarm");
    expect(statements()).not.toContain("ROLLBACK");
    expect(statements()).not.toContain("COMMIT");
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("raw transaction timeout details");
    expect(client.end).toHaveBeenCalledOnce();
    expect(JSON.parse(fs.readFileSync(resultFile, "utf8"))).toMatchObject({
      outcome: "failed",
      failurePhase: stage === "body query" ? "fix body" : "transaction setup",
      rollbackStatus: "unconfirmed",
      cleanupStatus: "succeeded",
    });
  });

  test("should refuse a pre-existing CI result before connecting", async () => {
    const resultFile = path.join(tempDir, "data-fix-result.json");
    fs.writeFileSync(resultFile, "stale result");

    expect(await run({ apply: false, ciResultFile: resultFile })).toEqual(1);

    expect(fs.readFileSync(resultFile, "utf8")).toEqual("stale result");
    expect(console.error).toHaveBeenCalledExactlyOnceWith("unable to create data-fix CI result");
    expect(client.connect).not.toHaveBeenCalled();
    expect(getSecret).not.toHaveBeenCalled();
  });

  test.each([
    ["row-count mismatch", [{ rows_affected: 1 }], "demos_data_fix", "row count mismatch: expected 2, got 1"],
    ["negative result", [{ rows_affected: -1 }], "demos_data_fix", "data_fix_result must contain exactly one integer rows_affected"],
    ["missing result row", [], "demos_data_fix", "data_fix_result must contain exactly one integer rows_affected"],
    ["multiple result rows", [{ rows_affected: 2 }, { rows_affected: 2 }], "demos_data_fix", "data_fix_result must contain exactly one integer rows_affected"],
    ["null result", [{ rows_affected: null }], "demos_data_fix", "data_fix_result must contain exactly one integer rows_affected"],
    ["noninteger result", [{ rows_affected: "2" }], "demos_data_fix", "data_fix_result must contain exactly one integer rows_affected"],
    ["changed role", [{ rows_affected: 2 }], "demos_admin", "data fix body changed current_user; refusing to continue"],
  ])("should roll back %s without writing the ledger", async (_name, rows, role, message) => {
    mockQuery((query: string) => {
      if (query.includes("pg_temp.data_fix_result")) {
        return Promise.resolve({ rows });
      }
      if (query === "SELECT current_user") {
        return Promise.resolve({ rows: [{ current_user: role }] });
      }
      return normalQuery(query);
    });
    expect(await run(applyOptions)).toEqual(1);
    expect(client.query).toHaveBeenCalledWith(sql);
    expect(client.query).toHaveBeenCalledWith("SELECT rows_affected FROM pg_temp.data_fix_result");
    expect(console.error).toHaveBeenCalledExactlyOnceWith(message);
    expect(statements().at(-1)).toEqual("ROLLBACK");
    expect(statements()).not.toContain("COMMIT");
    expect(statements().some((query) => typeof query === "string" && query.includes("INSERT INTO demos_app.data_fix_log"))).toEqual(false);
    expect(client.removeListener).toHaveBeenCalledWith("notice", noticeHandler);
    expect(client.end).toHaveBeenCalledOnce();
  });

  test.each([
    ["body", "fix body"],
    ["deferred", "deferred constraints"],
    ["ledger", "ledger insert"],
    ["commit", "commit"],
  ])("should roll back a %s error and close the connection", async (phase, reportedPhase) => {
    const fail = vi.fn(() => Promise.reject(new Error("synthetic database failure")));
    mockQuery((query: string) => {
      if ((phase === "body" && query === sql) || (phase === "deferred" && query === "SET CONSTRAINTS ALL IMMEDIATE") || (phase === "ledger" && query.includes("INSERT INTO demos_app.data_fix_log")) || (phase === "commit" && query === "COMMIT")) {
        return fail();
      }
      return normalQuery(query);
    });
    expect(await run(applyOptions)).toEqual(1);
    expect(fail).toHaveBeenCalledOnce();
    expect(console.error).toHaveBeenCalledExactlyOnceWith(`data fix failed during ${reportedPhase}`);
    expect(statements().at(-1)).toEqual("ROLLBACK");
    if (phase === "deferred") {
      expect(statements()).not.toContain("RESET ROLE");
      expect(statements().some((query) => typeof query === "string" && query.includes("INSERT INTO demos_app.data_fix_log"))).toEqual(false);
    }
    if (phase !== "commit") {
      expect(statements()).not.toContain("COMMIT");
    }
    expect(client.removeListener).toHaveBeenCalledWith("notice", noticeHandler);
    expect(client.end).toHaveBeenCalledOnce();
  });

  test("should report rollback and disconnect failures after a body error", async () => {
    mockQuery((query: string) => {
      if (query === sql || query === "ROLLBACK") {
        return Promise.reject(new Error("synthetic failure"));
      }
      return normalQuery(query);
    });
    vi.mocked(client.end).mockRejectedValueOnce(new Error("synthetic disconnect failure"));
    expect(await run()).toEqual(1);
    expect(vi.mocked(console.error).mock.calls).toEqual([
      ["data fix failed during fix body"],
      ["rollback failed; closing database connection"],
      ["failed to close database connection"],
    ]);
    expect(client.query).toHaveBeenCalledWith(sql);
    expect(client.query).toHaveBeenCalledWith("ROLLBACK");
    expect(client.removeListener).toHaveBeenCalledWith("notice", noticeHandler);
    expect(client.end).toHaveBeenCalledOnce();
  });

  test("should roll back when the last statement is not evidence", async () => {
    mockQuery((query: string) => {
      if (query === sql) {
        return Promise.resolve([{ command: "INSERT", rows: [] }]);
      }
      return normalQuery(query);
    });
    expect(await run()).toEqual(1);
    expect(client.query).toHaveBeenCalledWith(sql);
    expect(console.error).toHaveBeenCalledExactlyOnceWith("data fix body must end with an aggregate evidence SELECT");
    expect(statements().at(-1)).toEqual("ROLLBACK");
    expect(statements()).not.toContain("SELECT rows_affected FROM pg_temp.data_fix_result");
    expect(statements()).not.toContain("COMMIT");
    expect(client.end).toHaveBeenCalledOnce();
  });

  test("should connect to demos using secret fields and verified TLS without logging credentials", async () => {
    vi.mocked(getSecret).mockResolvedValueOnce(JSON.stringify({ username: "synthetic-user", password: "synthetic-password/@", host: "example.invalid", port: 15432 })); // pragma: allowlist secret
    vi.mocked(fetchCACert).mockResolvedValueOnce("synthetic-ca");
    vi.mocked(Client).mockImplementationOnce(function () { return client; });
    expect(await dataFix("dev", fixPath(), { apply: false })).toEqual(0);
    expect(getSecret).toHaveBeenCalledWith("demos-dev-rds-admin");
    expect(Client).toHaveBeenLastCalledWith({
      user: "synthetic-user", password: "synthetic-password/@", host: "example.invalid", port: 15432, // pragma: allowlist secret
      database: "demos", ssl: { ca: "synthetic-ca", rejectUnauthorized: true },
    });
    expect(JSON.stringify([...vi.mocked(console.log).mock.calls, ...vi.mocked(console.error).mock.calls])).not.toContain("synthetic-password");
  });

  test.each([undefined, "not-json", "{}", '{"username":"user","password":"secret"}'])("should fail closed on invalid secret data: %s", async (secret) => { // pragma: allowlist secret
    vi.mocked(getSecret).mockResolvedValueOnce(secret);
    expect(await dataFix("dev", fixPath(), { apply: false })).toEqual(1);
    expect(getSecret).toHaveBeenCalledExactlyOnceWith("demos-dev-rds-admin");
    expect(console.error).toHaveBeenCalledExactlyOnceWith(secret ? "invalid database credentials" : "unable to retrieve database credentials");
    expect(fetchCACert).not.toHaveBeenCalled();
    expect(client.connect).not.toHaveBeenCalled();
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("secret");
  });

  test("should not print connection errors that could contain credentials", async () => {
    vi.mocked(client.connect).mockRejectedValueOnce(new Error("synthetic-password is invalid"));
    expect(await run()).toEqual(1);
    expect(client.connect).toHaveBeenCalledOnce();
    expect(client.query).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledExactlyOnceWith("data fix failed during database connection");
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("synthetic-password");
    expect(client.removeListener).toHaveBeenCalledWith("notice", noticeHandler);
    expect(client.end).toHaveBeenCalledOnce();
  });

  test("should warn and roll back on dry-run when guard rows are present", async () => {
    const resultFile = path.join(tempDir, "data-fix-result.json");
    mockQuery((query: string) => {
      if (query.includes("to_regclass('pg_temp.data_fix_guard')")) {
        return Promise.resolve({ rows: [{ exists: true }] });
      }
      if (query.includes("FROM pg_temp.data_fix_guard")) {
        return Promise.resolve({
          rows: [
            {
              code: "empty_parent_insert",
              table_name: "demos_app.application_date",
              target: "application_id",
              count: 2,
            },
          ],
        });
      }
      return normalQuery(query);
    });

    expect(await run({ apply: false, ciResultFile: resultFile })).toEqual(0);
    expect(console.warn).toHaveBeenCalledWith(
      "guard warning: empty_parent_insert:demos_app.application_date(application_id)=2 (allowed: 0)",
    );
    expect(statements()).toContain("ROLLBACK");
    expect(statements()).not.toContain("COMMIT");
    expect(JSON.parse(fs.readFileSync(resultFile, "utf8"))).toMatchObject({
      outcome: "rolled-back",
      guards: [
        {
          code: "empty_parent_insert",
          table: "demos_app.application_date",
          target: "application_id",
          count: 2,
        },
      ],
    });
  });

  test("should block apply without matching allow_guards and roll back during guard check", async () => {
    const resultFile = path.join(tempDir, "data-fix-result.json");
    mockQuery((query: string) => {
      if (query.includes("to_regclass('pg_temp.data_fix_guard')")) {
        return Promise.resolve({ rows: [{ exists: true }] });
      }
      if (query.includes("FROM pg_temp.data_fix_guard")) {
        return Promise.resolve({
          rows: [
            {
              code: "empty_parent_insert",
              table_name: "demos_app.application_date",
              target: "application_id",
              count: 2,
            },
          ],
        });
      }
      return normalQuery(query);
    });

    expect(await run({ ...applyOptions, ciResultFile: resultFile })).toEqual(1);
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining("guard blocked apply: unacknowledged guard(s): empty_parent_insert:demos_app.application_date(application_id)=2"),
    );
    expect(statements()).toContain("ROLLBACK");
    expect(statements()).not.toContain("COMMIT");
    expect(JSON.parse(fs.readFileSync(resultFile, "utf8"))).toMatchObject({
      outcome: "failed",
      failurePhase: "guard check",
      rollbackStatus: "acknowledged",
    });
  });

  test.each([
    ["different table", "empty_parent_insert:demos_app.deliverable(application_id)=2"],
    ["different target", "empty_parent_insert:demos_app.application_date(date_type_id)=2"],
    ["wrong count", "empty_parent_insert:demos_app.application_date(application_id)=1"],
  ])("should block apply when allow_guards has %s", async (_label, allowGuards) => {
    const guardedSql = sql.replace(
      /^(-- reverse:\s+.*)$/m,
      `$1\n-- allow_guards:       ${allowGuards}`,
    );
    writeFix(guardedSql);
    mockQuery((query: string) => {
      if (query === guardedSql) {
        return Promise.resolve([
          { command: "UPDATE", rows: [] },
          { command: "SELECT", rows: [{ remaining_old_rows: "0" }] },
        ]);
      }
      if (query.includes("to_regclass('pg_temp.data_fix_guard')")) {
        return Promise.resolve({ rows: [{ exists: true }] });
      }
      if (query.includes("FROM pg_temp.data_fix_guard")) {
        return Promise.resolve({
          rows: [
            {
              code: "empty_parent_insert",
              table_name: "demos_app.application_date",
              target: "application_id",
              count: 2,
            },
          ],
        });
      }
      return normalQuery(query);
    });

    expect(await run(applyOptions)).toEqual(1);
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("guard blocked apply"));
    expect(statements()).toContain("ROLLBACK");
    expect(statements()).not.toContain("COMMIT");
  });

  test("should commit apply when allow_guards matches exact guard key and count", async () => {
    const guardedSql = sql.replace(
      /^(-- reverse:\s+.*)$/m,
      "$1\n-- allow_guards:       empty_parent_insert:demos_app.application_date(application_id)=2",
    );
    writeFix(guardedSql);
    mockQuery((query: string) => {
      if (query === guardedSql) {
        return Promise.resolve([
          { command: "UPDATE", rows: [] },
          { command: "SELECT", rows: [{ remaining_old_rows: "0" }] },
        ]);
      }
      if (query.includes("to_regclass('pg_temp.data_fix_guard')")) {
        return Promise.resolve({ rows: [{ exists: true }] });
      }
      if (query.includes("FROM pg_temp.data_fix_guard")) {
        return Promise.resolve({
          rows: [
            {
              code: "empty_parent_insert",
              table_name: "demos_app.application_date",
              target: "application_id",
              count: 2,
            },
          ],
        });
      }
      return normalQuery(query);
    });

    expect(await run(applyOptions)).toEqual(0);
    expect(statements().at(-1)).toEqual("COMMIT");
    expect(statements()).not.toContain("ROLLBACK");
  });
});

describe("resolveFixFilePath", () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "data-fix-resolve-"));
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  test("resolves a bare filename from a direct child subfolder", () => {
    const subfolder = path.join(tempDir, "20260101_DEMOS-1000_example_fix");
    fs.mkdirSync(subfolder, { recursive: true });
    const expected = path.join(subfolder, DEMOSDFX_FIX);
    fs.writeFileSync(expected, "-- fix\n");

    expect(resolveFixFilePath(DEMOSDFX_FIX, tempDir)).toEqual(expected);
    expect(resolveFixFilePath(`20260101_DEMOS-1000_example_fix/${DEMOSDFX_FIX}`, tempDir)).toEqual(expected);
  });

  test("prefers a direct top-level file over subfolder matches", () => {
    const topLevel = path.join(tempDir, DEMOSDFX_FIX);
    const subfolder = path.join(tempDir, "20260101_DEMOS-1000_example_fix");
    fs.mkdirSync(subfolder, { recursive: true });
    fs.writeFileSync(topLevel, "-- top\n");
    fs.writeFileSync(path.join(subfolder, DEMOSDFX_FIX), "-- nested\n");

    expect(resolveFixFilePath(DEMOSDFX_FIX, tempDir)).toEqual(topLevel);
  });

  test("throws on ambiguous bare filenames across multiple subfolders", () => {
    for (const dir of ["20260101_DEMOS-1000_one", "20260101_DEMOS-1000_two"]) {
      const subfolder = path.join(tempDir, dir);
      fs.mkdirSync(subfolder, { recursive: true });
      fs.writeFileSync(path.join(subfolder, DEMOSDFX_FIX), "-- dup\n");
    }

    expect(() => resolveFixFilePath(DEMOSDFX_FIX, tempDir)).toThrow(/ambiguous data fix file name/);
  });

  test("falls back to baseDir path when bare filename is missing", () => {
    expect(resolveFixFilePath(DEMOSDFX_FIX, tempDir)).toEqual(path.join(tempDir, DEMOSDFX_FIX));
  });
});
