import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import test from "node:test";
import { localEnvironment, parseOptions, validateArchive } from "./restore-local.js";

const validArgs = [
  "--archive",
  "/tmp/backup.dump",
  "--database",
  "demos_renewal_restore_test",
  "--port",
  "5432",
  "--user",
  "postgres",
  "--confirm",
  "RESTORE:demos_renewal_restore_test",
];

test("requires an explicit, new restore database and exact confirmation", () => {
  assert.equal(parseOptions(validArgs).database, "demos_renewal_restore_test");
  assert.throws(() => parseOptions([]), /Missing required options/);
  assert.throws(() => parseOptions([...validArgs, "--database", "other"]), /exactly once/);
  assert.throws(
    () =>
      parseOptions(
        validArgs.map((value) => (value === "demos_renewal_restore_test" ? "demos" : value))
      ),
    /Database name/
  );
  assert.throws(
    () => parseOptions(validArgs.map((value) => (value.startsWith("RESTORE:") ? "yes" : value))),
    /Confirmation/
  );
  assert.throws(
    () => parseOptions(validArgs.map((value) => (value === "5432" ? "0" : value))),
    /Port/
  );
  assert.throws(() => parseOptions([...validArgs, "--host", "remote.example"]), /exactly once/);
});

test("forces loopback and strips connection overrides", () => {
  const environment = localEnvironment(
    {
      PATH: "/bin",
      DATABASE_URL: "postgresql://remote/example",
      PGHOST: "remote",
      PGHOSTADDR: "192.0.2.1",
      PGSERVICE: "remote",
      PGOPTIONS: "-c search_path=other",
      PGPASSFILE: "/tmp/pgpass",
    },
    { port: "5432", user: "postgres" }
  );
  assert.equal(environment.PGHOST, "127.0.0.1");
  assert.equal(environment.PGHOSTADDR, "127.0.0.1");
  assert.equal(environment.PGDATABASE, "postgres");
  assert.equal(environment.PGPASSFILE, "/tmp/pgpass");
  assert.equal(environment.DATABASE_URL, undefined);
  assert.equal(environment.PGSERVICE, undefined);
  assert.equal(environment.PGOPTIONS, undefined);
});

test("rejects plain SQL and accepts only custom archive headers", () => {
  const directory = mkdtempSync(join(tmpdir(), "demos-restore-test-"));
  try {
    const sqlFile = join(directory, "backup.sql");
    const dumpFile = join(directory, "backup.dump");
    writeFileSync(sqlFile, "CREATE TABLE example (id int);");
    writeFileSync(dumpFile, "PGDMPfake");
    assert.throws(() => validateArchive(sqlFile), /custom-format PostgreSQL dump/);
    assert.throws(
      () => validateArchive(join(directory, "missing.dump")),
      /custom-format PostgreSQL dump/
    );
    assert.doesNotThrow(() => validateArchive(dumpFile));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

function runWithFakeTools({ failure, plainSql = false } = {}) {
  const directory = mkdtempSync(join(tmpdir(), "demos-restore-cli-test-"));
  const archive = join(directory, "backup.dump");
  const log = join(directory, "commands.jsonl");
  try {
    writeFileSync(archive, plainSql ? "CREATE TABLE example (id int);" : "PGDMPfake");
    for (const command of ["pg_restore", "createdb", "psql"]) {
      writeFileSync(
        join(directory, command),
        `#!${process.execPath}\n` +
          `const fs = require("node:fs");\n` +
          `const args = process.argv.slice(2);\n` +
          `fs.appendFileSync(process.env.RESTORE_TEST_LOG, JSON.stringify({ command: "${command}", args, host: process.env.PGHOSTADDR, service: process.env.PGSERVICE, options: process.env.PGOPTIONS }) + "\\n");\n` +
          `if (process.env.RESTORE_TEST_FAILURE === "${command}" && ("${command}" !== "pg_restore" || !args.includes("--list"))) { console.error("sensitive fixture"); process.exit(1); }\n` +
          `if ("${command}" === "psql" && args.includes("--tuples-only")) console.log("ok");\n`,
        { mode: 0o700 }
      );
    }
    const result = spawnSync(
      process.execPath,
      [
        new URL("./restore-local.js", import.meta.url).pathname,
        ...validArgs.map((value) => (value === "/tmp/backup.dump" ? archive : value)),
      ],
      {
        encoding: "utf8",
        env: {
          ...process.env,
          PATH: `${directory}:${process.env.PATH}`,
          PGHOSTADDR: "192.0.2.1",
          PGSERVICE: "remote",
          PGOPTIONS: "-c search_path=wrong",
          RESTORE_TEST_LOG: log,
          RESTORE_TEST_FAILURE: failure ?? "",
        },
      }
    );
    const calls = existsSync(log)
      ? readFileSync(log, "utf8")
          .trim()
          .split("\n")
          .map((line) => JSON.parse(line))
      : [];
    return { result, calls };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

test("restores only the application schema in a single transaction on loopback", () => {
  const { result, calls } = runWithFakeTools();
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(
    calls.map((call) => call.command),
    ["pg_restore", "createdb", "psql", "pg_restore", "psql"]
  );
  assert.ok(calls.every((call) => call.host === "127.0.0.1" && !call.service && !call.options));
  assert.ok(calls[3].args.includes("--schema=demos_app"));
  assert.ok(calls[3].args.includes("--single-transaction"));
  assert.ok(calls[3].args.includes("--exit-on-error"));
  assert.ok(calls[3].args.includes("--no-owner"));
  assert.ok(calls[3].args.includes("--no-acl"));
  assert.ok(!calls[3].args.includes("--clean"));
});

test("never restores when database creation fails", () => {
  const { result, calls } = runWithFakeTools({ failure: "createdb" });
  assert.notEqual(result.status, 0);
  assert.deepEqual(
    calls.map((call) => call.command),
    ["pg_restore", "createdb"]
  );
  assert.doesNotMatch(result.stderr, /sensitive fixture/);
});

test("stops after restore errors and does not expose command output", () => {
  const { result, calls } = runWithFakeTools({ failure: "pg_restore" });
  assert.notEqual(result.status, 0);
  assert.deepEqual(
    calls.map((call) => call.command),
    ["pg_restore", "createdb", "psql", "pg_restore"]
  );
  assert.match(result.stderr, /was not removed/);
  assert.doesNotMatch(result.stderr, /sensitive fixture/);
});

test("rejects plain SQL before invoking PostgreSQL tools", () => {
  const { result, calls } = runWithFakeTools({ plainSql: true });
  assert.notEqual(result.status, 0);
  assert.deepEqual(calls, []);
});
