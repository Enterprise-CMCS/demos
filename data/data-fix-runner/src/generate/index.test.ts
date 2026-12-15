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

function trailingSelect(sql: string): string {
  const index = sql.lastIndexOf("\nSELECT ");
  return index === -1 ? "" : sql.slice(index + 1);
}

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

  test("emits deterministic bijective UPDATE pair preserving comments and UTF-8", async () => {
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

    expect(first.forwardSql).toContain("-- Fix café amendment title — DEMOS-3152");
    expect(first.forwardSql).toContain("SET name = 'Café Résumé — Updated'");
    expect(first.reverseSql).toContain("SET name = 'Café Résumé — Original'");
    expect(first.reverseSql).toContain("name = 'Café Résumé — Updated'");

    const forwardEvidence = trailingSelect(first.forwardSql);
    const reverseEvidence = trailingSelect(first.reverseSql);
    expect(forwardEvidence).toContain("demos_app.amendment");
    expect(forwardEvidence).toContain("name = 'Café Résumé — Updated'");
    expect(reverseEvidence).toContain("demos_app.amendment");
    expect(reverseEvidence).toContain("name = 'Café Résumé — Original'");
  });

  test.for([
    {
      name: "NULL to value",
      sql:
        "UPDATE demos_app.amendment SET description = 'Added note' " +
        "WHERE id = '00000000-0000-4000-8000-000000000001' AND description IS NULL;",
      expectedReverseSet: "SET description = NULL",
      expectedReverseWhere: "description = 'Added note'",
      expectedForwardEvidence: "description = 'Added note'",
      expectedReverseEvidence: "description IS NULL",
    },
    {
      name: "value to NULL",
      sql:
        "UPDATE demos_app.amendment SET description = NULL " +
        "WHERE id = '00000000-0000-4000-8000-000000000001' AND description = 'Old note';",
      expectedReverseSet: "SET description = 'Old note'",
      expectedReverseWhere: "description IS NULL",
      expectedForwardEvidence: "description IS NULL",
      expectedReverseEvidence: "description = 'Old note'",
    },
  ])(
    "handles $name in reverse SQL and evidence",
    async ({
      sql,
      expectedReverseSet,
      expectedReverseWhere,
      expectedForwardEvidence,
      expectedReverseEvidence,
    }) => {
      const result = await generateDataFix({ sql, meta: BASE_META, dryRun: true });

      expect(result.reverseSql).toContain(expectedReverseSet);
      expect(result.reverseSql).toContain(expectedReverseWhere);
      expect(trailingSelect(result.forwardSql)).toContain(expectedForwardEvidence);
      expect(trailingSelect(result.reverseSql)).toContain(expectedReverseEvidence);
      expect(trailingSelect(result.forwardSql)).not.toContain("= NULL");
      expect(trailingSelect(result.reverseSql)).not.toContain("= NULL");
    },
  );

  test("defaults requires_migration and skips disk writes in dryRun", async () => {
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

  test("writes pair to outDir and blocks overwrite until force is set", async () => {
    const outDir = makeTempDir();

    const first = await generateDataFix({ sql: VALID_UPDATE, meta: BASE_META, outDir });
    expect(first.written).toBe(true);
    expect(fs.readFileSync(first.forwardPath, "utf8")).toBe(first.forwardSql);
    expect(fs.readFileSync(first.reversePath, "utf8")).toBe(first.reverseSql);

    await expect(
      generateDataFix({ sql: VALID_UPDATE, meta: BASE_META, outDir }),
    ).rejects.toThrow(/overwrite/i);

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
      error: /transaction control/i,
    },
    {
      name: "disallowed SET ROLE",
      sql: "SET ROLE demos_app;",
      error: /SET\/RESET/i,
    },
    {
      name: "disallowed SELECT",
      sql: "SELECT 1;",
      error: /SELECT/i,
    },
    {
      name: "banned set_config string",
      sql:
        "UPDATE demos_app.amendment SET description = set_config('app.x', '1', true) " +
        "WHERE id = '00000000-0000-4000-8000-000000000001' AND description = 'old';",
      error: /set_config/i,
    },
    {
      name: "RETURNING clause in central SQL",
      sql:
        "UPDATE demos_app.application SET is_migrated_from_pmda = true " +
        "WHERE id = '00000000-0000-4000-8000-000000000001' AND is_migrated_from_pmda = false RETURNING id;",
      error: /RETURNING/i,
    },
    {
      name: "unknown table",
      sql: "UPDATE demos_app.no_such_table SET col = 'b' WHERE id = '1' AND col = 'a';",
      error: /unknown table/i,
    },
    {
      name: "unknown column",
      sql:
        "UPDATE demos_app.application SET no_such_col = true " +
        "WHERE id = '00000000-0000-4000-8000-000000000001' AND no_such_col = false;",
      error: /unknown column/i,
    },
    {
      name: "non-bijective UPDATE missing prior value",
      sql: "UPDATE demos_app.application SET is_migrated_from_pmda = true WHERE id = '00000000-0000-4000-8000-000000000001';",
      error: /not bijective/i,
    },
    {
      name: "non-bijective UPDATE missing primary key",
      sql: "UPDATE demos_app.application SET is_migrated_from_pmda = true WHERE is_migrated_from_pmda = false;",
      error: /not bijective/i,
    },
    {
      name: "UPDATE modifying primary key column",
      sql:
        "UPDATE demos_app.application SET id = '00000000-0000-4000-8000-000000000002' " +
        "WHERE id = '00000000-0000-4000-8000-000000000001';",
      error: /primary key.*psql/i,
    },
    {
      name: "UPDATE modifying composite primary key column",
      sql:
        "UPDATE demos_app.application_date SET date_type_id = 'NEW_TYPE' " +
        "WHERE application_id = '00000000-0000-4000-8000-000000000001' AND date_type_id = 'OLD_TYPE';",
      error: /primary key.*psql/i,
    },
    {
      name: "invalid ticket format",
      sql: VALID_UPDATE,
      meta: { ticket: "BAD-123" },
      error: /ticket/i,
    },
    {
      name: "placeholder in metadata",
      sql: VALID_UPDATE,
      meta: { author: "<your name>" },
      error: /placeholder/i,
    },
    {
      name: "negative expectedRows",
      sql: VALID_UPDATE,
      meta: { expectedRows: -1 },
      error: /expected_rows/i,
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
