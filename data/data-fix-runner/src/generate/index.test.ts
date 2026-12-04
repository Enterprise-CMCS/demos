import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { generateDataFix, listMigrations } from "./index";
import type { GenerateMeta } from "./types";

const BASE_META: GenerateMeta = {
  ticket: "DEMOS-3152",
  slug: "fix_amendment",
  datePrefix: "20261203",
  author: "Test Author",
  dataOwner: "Test Owner",
  environments: "dev, test",
  source: "Jira DEMOS-3152",
  expectedRows: 1,
};

const VALID_UPDATE =
  "UPDATE demos_app.application SET is_migrated_from_pmda = true " +
  "WHERE id = '00000000-0000-4000-8000-000000000001' AND is_migrated_from_pmda = false;";

describe("generateDataFix", () => {
  const tempDirs: string[] = [];

  function makeTempDir(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "demosdfx-gen-"));
    tempDirs.push(dir);
    return dir;
  }

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test("generates deterministic CTE SQL preserving inline comments, UTF-8 characters, and swapped literals", async () => {
    const sql = [
      "-- Fix café amendment title — DEMOS-3152",
      "UPDATE demos_app.amendment",
      "SET name = 'Café Résumé — Updated'",
      "WHERE id = '00000000-0000-4000-8000-000000000001'",
      "  AND name = 'Café Résumé — Original';",
    ].join("\n");

    const first = await generateDataFix({ sql, meta: BASE_META, dryRun: true });
    const second = await generateDataFix({ sql, meta: BASE_META, dryRun: true });

    expect(first.forwardSql).toBe(second.forwardSql);
    expect(first.reverseSql).toBe(second.reverseSql);
    expect(first.forwardFileName).toBe("20261203_DEMOS-3152_fix_amendment.sql");
    expect(first.reverseFileName).toBe("20261203_DEMOS-3152_revert_fix_amendment.sql");

    expect(first.forwardSql).toContain("WITH affected AS (");
    expect(first.forwardSql).toContain("-- Fix café amendment title — DEMOS-3152");
    expect(first.forwardSql).toContain("SET name = 'Café Résumé — Updated'");
    expect(first.forwardSql).toContain("RETURNING 1");

    expect(first.reverseSql).toContain("SET name = 'Café Résumé — Original'");
    expect(first.reverseSql).toContain(
      "WHERE id = '00000000-0000-4000-8000-000000000001' AND name = 'Café Résumé — Updated'",
    );
  });

  test.for([
    {
      name: "NULL to value",
      sql:
        "UPDATE demos_app.amendment SET description = 'Added note' " +
        "WHERE id = '00000000-0000-4000-8000-000000000001' AND description IS NULL;",
      expectedSet: "SET description = NULL",
      expectedWhere: "WHERE id = '00000000-0000-4000-8000-000000000001' AND description = 'Added note'",
    },
    {
      name: "value to NULL",
      sql:
        "UPDATE demos_app.amendment SET description = NULL " +
        "WHERE id = '00000000-0000-4000-8000-000000000001' AND description = 'Old note';",
      expectedSet: "SET description = 'Old note'",
      expectedWhere: "WHERE id = '00000000-0000-4000-8000-000000000001' AND description IS NULL",
    },
  ])("swaps $name bijectively in reverse SQL", async ({ sql, expectedSet, expectedWhere }) => {
    const result = await generateDataFix({ sql, meta: BASE_META, dryRun: true });

    expect(result.reverseSql).toContain(expectedSet);
    expect(result.reverseSql).toContain(expectedWhere);
  });

  test("wraps multi-statement composite-PK UPDATE in DO block with literal-swap reversals", async () => {
    const sql = [
      "UPDATE demos_app.application_date",
      "SET date_value = '2026-04-21T04:00:00.000Z'::timestamptz",
      "WHERE application_id = '00000000-0000-4000-8000-000000000001'",
      "  AND date_type_id = 'submission-date'",
      "  AND date_value = '2026-04-20T04:00:00.000Z'::timestamptz;",
      "",
      "UPDATE demos_app.application_date",
      "SET date_value = '2026-05-01T04:00:00.000Z'::timestamptz",
      "WHERE application_id = '00000000-0000-4000-8000-000000000001'",
      "  AND date_type_id = 'approval-date'",
      "  AND date_value = '2026-04-30T04:00:00.000Z'::timestamptz;",
    ].join("\n");

    const result = await generateDataFix({
      sql,
      meta: { ...BASE_META, expectedRows: 2 },
      dryRun: true,
    });

    for (const generatedSql of [result.forwardSql, result.reverseSql]) {
      expect(generatedSql).toContain("DO $$");
      expect(generatedSql).toContain("GET DIAGNOSTICS v_rows = ROW_COUNT;");
      expect(generatedSql).toContain("IF v_total_rows <> 2 THEN");
      expect(generatedSql).toContain(
        "INSERT INTO pg_temp.data_fix_result (rows_affected) VALUES (v_total_rows);",
      );
      expect(generatedSql).toContain("END $$;");
    }

    expect(result.reverseSql).toContain("SET date_value = '2026-04-20T04:00:00.000Z'::timestamptz");
    expect(result.reverseSql).toContain(
      "WHERE application_id = '00000000-0000-4000-8000-000000000001' " +
        "AND date_type_id = 'submission-date' " +
        "AND date_value = '2026-04-21T04:00:00.000Z'::timestamptz",
    );
    expect(result.reverseSql).toContain("SET date_value = '2026-04-30T04:00:00.000Z'::timestamptz");
    expect(result.reverseSql).toContain(
      "WHERE application_id = '00000000-0000-4000-8000-000000000001' " +
        "AND date_type_id = 'approval-date' " +
        "AND date_value = '2026-05-01T04:00:00.000Z'::timestamptz",
    );
  });

  test("orders multi-table static-PK INSERT reversals children-before-parents in DO block", async () => {
    const sql = [
      "INSERT INTO demos_app.reference (id, name, description, s3_path, owner_user_id, owner_person_type_id, updated_at)",
      "VALUES ('00000000-0000-4000-8000-000000000010', 'Guide', 'Notes', 'refs/guide.pdf', " +
        "'00000000-0000-4000-8000-000000000099', 'demos-cms-user', CURRENT_TIMESTAMP);",
      "",
      "INSERT INTO demos_app.reference_configuration (id, reference_id, status_id)",
      "VALUES ('00000000-0000-4000-8000-000000000020', '00000000-0000-4000-8000-000000000010', 'draft');",
    ].join("\n");

    const result = await generateDataFix({
      sql,
      meta: { ...BASE_META, expectedRows: 2 },
      dryRun: true,
    });

    expect(result.forwardSql).toContain("DO $$");
    expect(result.reverseSql).toContain("DO $$");
    expect(result.reverseSql).toContain("IF v_total_rows <> 2 THEN");

    const childDeleteIdx = result.reverseSql.indexOf(
      "DELETE FROM demos_app.reference_configuration\n  WHERE id = '00000000-0000-4000-8000-000000000020'",
    );
    const parentDeleteIdx = result.reverseSql.indexOf(
      "DELETE FROM demos_app.reference\n  WHERE id = '00000000-0000-4000-8000-000000000010'",
    );
    expect(childDeleteIdx).toBeGreaterThan(-1);
    expect(parentDeleteIdx).toBeGreaterThan(-1);
    expect(childDeleteIdx).toBeLessThan(parentDeleteIdx);
  });

  test("avoids dollar-quote collisions when a multi-statement DO block contains $$", async () => {
    const sql = [
      "UPDATE demos_app.amendment SET description = 'Cost $$10' " +
        "WHERE id = '00000000-0000-4000-8000-000000000001' AND description = 'Cost $5';",
      "UPDATE demos_app.amendment SET description = 'Cost $20' " +
        "WHERE id = '00000000-0000-4000-8000-000000000002' AND description = 'Cost $15';",
    ].join("\n");

    const result = await generateDataFix({
      sql,
      meta: { ...BASE_META, expectedRows: 2 },
      dryRun: true,
    });

    expect(result.forwardSql).toContain("DO $demosdfx$");
    expect(result.forwardSql).toContain("END $demosdfx$;");
    expect(result.reverseSql).toContain("DO $demosdfx$");
    expect(result.reverseSql).toContain("END $demosdfx$;");
  });

  test("resolves default requires_migration and writes no files in dryRun mode", async () => {
    const outDir = makeTempDir();
    const latestMigration = listMigrations().at(-1);
    expect(latestMigration).toBeDefined();

    const result = await generateDataFix({
      sql: VALID_UPDATE,
      meta: BASE_META,
      outDir,
      dryRun: true,
    });

    expect(result.written).toBe(false);
    expect(fs.existsSync(result.folderPath)).toBe(false);
    expect(result.forwardSql).toContain(`-- requires_migration: ${latestMigration}`);
    expect(result.reverseSql).toContain(`-- requires_migration: ${latestMigration}`);
  });

  test("writes forward and reverse files to outDir and refuses overwrite unless force is true", async () => {
    const outDir = makeTempDir();

    const first = await generateDataFix({ sql: VALID_UPDATE, meta: BASE_META, outDir });
    expect(first.written).toBe(true);
    expect(fs.readFileSync(first.forwardPath, "utf8")).toBe(first.forwardSql);
    expect(fs.readFileSync(first.reversePath, "utf8")).toBe(first.reverseSql);

    await expect(
      generateDataFix({ sql: VALID_UPDATE, meta: BASE_META, outDir }),
    ).rejects.toThrow(/refusing to overwrite existing file/);

    const overwritten = await generateDataFix({
      sql: VALID_UPDATE,
      meta: BASE_META,
      outDir,
      force: true,
    });
    expect(overwritten.written).toBe(true);
    expect(fs.readFileSync(overwritten.forwardPath, "utf8")).toBe(overwritten.forwardSql);
  });

  test.for<{
    name: string;
    sql: string;
    meta?: Partial<GenerateMeta>;
    error: RegExp;
  }>([
    {
      name: "disallowed BEGIN transaction control",
      sql: `BEGIN; ${VALID_UPDATE} COMMIT;`,
      error: /disallowed statement in central SQL: transaction control/,
    },
    {
      name: "disallowed SET ROLE",
      sql: "SET ROLE demos_app;",
      error: /disallowed statement in central SQL: SET\/RESET/,
    },
    {
      name: "disallowed SELECT",
      sql: "SELECT 1;",
      error: /disallowed statement in central SQL: SELECT/,
    },
    {
      name: "banned set_config string",
      sql:
        "UPDATE demos_app.amendment SET description = set_config('app.x', '1', true) " +
        "WHERE id = '00000000-0000-4000-8000-000000000001' AND description = 'old';",
      error: /disallowed SQL pattern in central SQL: set_config/,
    },
    {
      name: "RETURNING clause in central SQL",
      sql:
        "UPDATE demos_app.application SET is_migrated_from_pmda = true " +
        "WHERE id = '00000000-0000-4000-8000-000000000001' AND is_migrated_from_pmda = false RETURNING id;",
      error: /must not include a RETURNING clause/,
    },
    {
      name: "unknown table",
      sql: "UPDATE demos_app.no_such_table SET col = 'b' WHERE id = '1' AND col = 'a';",
      error: /unknown table "demos_app\.no_such_table"/,
    },
    {
      name: "unknown column",
      sql:
        "UPDATE demos_app.application SET no_such_col = true " +
        "WHERE id = '00000000-0000-4000-8000-000000000001' AND no_such_col = false;",
      error: /unknown column "no_such_col"/,
    },
    {
      name: "non-bijective UPDATE missing prior value",
      sql: "UPDATE demos_app.application SET is_migrated_from_pmda = true WHERE id = '00000000-0000-4000-8000-000000000001';",
      error: /not bijective: WHERE must pin prior value\(s\)/,
    },
    {
      name: "non-bijective UPDATE missing primary key",
      sql: "UPDATE demos_app.application SET is_migrated_from_pmda = true WHERE is_migrated_from_pmda = false;",
      error: /not bijective: WHERE must pin primary key column\(s\)/,
    },
    {
      name: "INSERT without explicit column list",
      sql:
        "INSERT INTO demos_app.reference_configuration " +
        "VALUES ('00000000-0000-4000-8000-000000000020', '00000000-0000-4000-8000-000000000010', 'draft');",
      error: /must specify explicit columns and static VALUES rows to extract primary keys/,
    },
    {
      name: "INSERT ... SELECT",
      sql:
        "INSERT INTO demos_app.reference_configuration (id, reference_id, status_id) " +
        "SELECT id, reference_id, status_id FROM demos_app.reference_configuration;",
      error: /must specify explicit columns and static VALUES rows to extract primary keys/,
    },
    {
      name: "INSERT missing static PK value",
      sql:
        "INSERT INTO demos_app.reference_configuration (id, reference_id, status_id) " +
        "VALUES (gen_random_uuid(), '00000000-0000-4000-8000-000000000010', 'draft');",
      error: /missing a static literal for primary key column "id"/,
    },
    {
      name: "INSERT ... ON CONFLICT DO NOTHING",
      sql:
        "INSERT INTO demos_app.reference_configuration (id, reference_id, status_id) " +
        "VALUES ('00000000-0000-4000-8000-000000000020', '00000000-0000-4000-8000-000000000010', 'draft') " +
        "ON CONFLICT DO NOTHING;",
      error: /ON CONFLICT DO NOTHING.*cannot be reversed by static PK DELETE/,
    },
    {
      name: "invalid ticket format",
      sql: VALID_UPDATE,
      meta: { ticket: "BAD-123" },
      error: /ticket must match DEMOS-<number>/,
    },
    {
      name: "placeholder in metadata",
      sql: VALID_UPDATE,
      meta: { author: "<your name>" },
      error: /must not contain angle-bracket placeholders/,
    },
    {
      name: "negative expectedRows",
      sql: VALID_UPDATE,
      meta: { expectedRows: -1 },
      error: /expected_rows must be a non-negative integer/,
    },
  ])("rejects $name", async ({ sql, meta, error }) => {
    await expect(
      generateDataFix({
        sql,
        meta: { ...BASE_META, ...meta },
        dryRun: true,
      }),
    ).rejects.toThrow(error);
  });
});
