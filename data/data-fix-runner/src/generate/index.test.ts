import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { generateDataFix, listMigrations } from "./index";
import { emitSqlPair } from "./sqlEmitter";
import type { GenerateMeta, ReversalStrategy } from "./types";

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
  const index = Math.max(sql.lastIndexOf("\nSELECT "), sql.lastIndexOf("\nSELECT\n"));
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

    const forwardEvidence = trailingSelect(result.forwardSql);
    const reverseEvidence = trailingSelect(result.reverseSql);
    expect(forwardEvidence).toContain("demos_app.application_date");
    expect(forwardEvidence).toContain(" OR ");
    expect(forwardEvidence).toContain("2026-04-21T04:00:00.000Z");
    expect(forwardEvidence).toContain("2026-05-01T04:00:00.000Z");
    expect(reverseEvidence).toContain("demos_app.application_date");
    expect(reverseEvidence).toContain(" OR ");
    expect(reverseEvidence).toContain("2026-04-20T04:00:00.000Z");
    expect(reverseEvidence).toContain("2026-04-30T04:00:00.000Z");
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

    for (const generatedSql of [result.forwardSql, result.reverseSql]) {
      const evidence = trailingSelect(generatedSql);
      expect(evidence).toContain("demos_app.reference_configuration");
      expect(evidence).toContain("demos_app.reference");
      expect(evidence).toContain("00000000-0000-4000-8000-000000000020");
      expect(evidence).toContain("00000000-0000-4000-8000-000000000010");
    }
  });

  test.for<{
    name: string;
    sql: string;
    historyTable: string;
    forwardRev: string;
    reverseRev: string;
    reverseContains: string[];
    reverseExcludes?: string[];
  }>([
    {
      name: "history-tracked DELETE",
      sql: "DELETE FROM demos_app.public_comment WHERE id = '00000000-0000-4000-8000-000000000001';",
      historyTable: "demos_app.public_comment_history",
      forwardRev: "D",
      reverseRev: "I",
      reverseContains: [
        "INSERT INTO demos_app.public_comment (",
        "FROM demos_app.public_comment_history AS history",
        "WHERE history.modified_at = v_applied_at",
        "AND history.revision_type = 'D'",
      ],
    },
    {
      name: "non-bijective UPDATE",
      sql:
        "UPDATE demos_app.amendment SET description = 'Updated note' " +
        "WHERE id = '00000000-0000-4000-8000-000000000001';",
      historyTable: "demos_app.amendment_history",
      forwardRev: "U",
      reverseRev: "U",
      reverseContains: [
        "UPDATE demos_app.amendment AS target",
        "SET description = prev.description",
        "AND target.description IS NOT DISTINCT FROM changed.description",
        "WHERE cur.modified_at = v_applied_at",
        "AND cur.revision_type = 'U'",
        "AND p.revision_id < changed.first_revision_id",
      ],
      reverseExcludes: ["name = prev.name"],
    },
    {
      name: "dynamic-PK INSERT",
      sql:
        "INSERT INTO demos_app.public_comment (id, deliverable_id, author_user_id, content, updated_at) " +
        "VALUES (gen_random_uuid(), '00000000-0000-4000-8000-000000000001', " +
        "'00000000-0000-4000-8000-000000000002', 'Synthetic comment', CURRENT_TIMESTAMP);",
      historyTable: "demos_app.public_comment_history",
      forwardRev: "I",
      reverseRev: "D",
      reverseContains: [
        "DELETE FROM demos_app.public_comment AS target",
        "FROM demos_app.public_comment_history AS h",
        "WHERE h.modified_at = v_applied_at",
        "AND h.revision_type = 'I'",
      ],
    },
  ])("reverses $name from history table", async (tc) => {
    const result = await generateDataFix({ sql: tc.sql, meta: BASE_META, dryRun: true });

    expect(result.forwardSql).toContain("DO $$");
    expect(result.forwardSql).toContain(`SELECT 1 FROM ${tc.historyTable}`);
    expect(result.forwardSql).toContain("WHERE modified_at = CURRENT_TIMESTAMP");

    expect(result.reverseSql).toContain("FROM demos_app.data_fix_log");
    expect(result.reverseSql).toContain(`WHERE file_name = '${result.forwardFileName}'`);
    for (const fragment of tc.reverseContains) {
      expect(result.reverseSql).toContain(fragment);
    }
    for (const fragment of tc.reverseExcludes ?? []) {
      expect(result.reverseSql).not.toContain(fragment);
    }

    for (const [sqlText, rev] of [
      [result.forwardSql, tc.forwardRev],
      [result.reverseSql, tc.reverseRev],
    ] as const) {
      const evidence = trailingSelect(sqlText);
      expect(evidence).toContain(tc.historyTable);
      expect(evidence).toContain(`revision_type = '${rev}'`);
      expect(evidence).toContain("modified_at = CURRENT_TIMESTAMP");
    }
  });

  test("allows read-only WITH CTE in history-backed UPDATE", async () => {
    const sql =
      "WITH target AS (SELECT id FROM demos_app.public_comment WHERE id = '00000000-0000-4000-8000-000000000001') " +
      "UPDATE demos_app.public_comment SET content = 'Updated' WHERE id IN (SELECT id FROM target);";

    const result = await generateDataFix({ sql, meta: BASE_META, dryRun: true });

    expect(result.forwardSql).toContain("IF v_rows > 0 AND NOT EXISTS (");
    expect(result.forwardSql).toContain("SELECT 1 FROM demos_app.public_comment_history");
    expect(result.reverseSql).toContain("UPDATE demos_app.public_comment AS target");
    expect(result.reverseSql).toContain("SET content = prev.content");
    expect(result.reverseSql).toContain("AND target.content IS NOT DISTINCT FROM changed.content");
  });

  test("gates each history guard on v_rows > 0 after its statement", async () => {
    const sql = [
      "INSERT INTO demos_app.public_comment (id, deliverable_id, author_user_id, content, updated_at)",
      "VALUES ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002',",
      "'00000000-0000-4000-8000-000000000003', 'Comment', CURRENT_TIMESTAMP) ON CONFLICT DO NOTHING;",
      "UPDATE demos_app.amendment SET description = 'Updated note'",
      "WHERE id = '00000000-0000-4000-8000-000000000010';",
    ].join("\n");

    const result = await generateDataFix({
      sql,
      meta: { ...BASE_META, expectedRows: 1 },
      dryRun: true,
    });

    const insertIdx = result.forwardSql.indexOf("INSERT INTO demos_app.public_comment");
    const commentGuardIdx = result.forwardSql.indexOf(
      "IF v_rows > 0 AND NOT EXISTS (\n    SELECT 1 FROM demos_app.public_comment_history",
    );
    const updateIdx = result.forwardSql.indexOf("UPDATE demos_app.amendment");
    const amendmentGuardIdx = result.forwardSql.indexOf(
      "IF v_rows > 0 AND NOT EXISTS (\n    SELECT 1 FROM demos_app.amendment_history",
    );

    expect(insertIdx).toBeGreaterThan(-1);
    expect(commentGuardIdx).toBeGreaterThan(insertIdx);
    expect(updateIdx).toBeGreaterThan(commentGuardIdx);
    expect(amendmentGuardIdx).toBeGreaterThan(updateIdx);
  });

  test("generates history-guarded forward and two-phase reverse SQL for history-tracked UPSERT", async () => {
    const sql = [
      "INSERT INTO demos_app.application_date (application_id, date_type_id, date_value, updated_at)",
      "VALUES ('00000000-0000-4000-8000-000000000001', 'submission-date', '2026-08-01T04:00:00.000Z'::timestamptz, CURRENT_TIMESTAMP)",
      "ON CONFLICT (application_id, date_type_id)",
      "DO UPDATE SET date_value = EXCLUDED.date_value, updated_at = EXCLUDED.updated_at;",
    ].join("\n");

    const result = await generateDataFix({ sql, meta: BASE_META, dryRun: true });

    expect(result.forwardSql).toContain("DO $$");
    expect(result.forwardSql).toContain("SELECT 1 FROM demos_app.application_date_history");
    expect(result.forwardSql).toContain("WHERE modified_at = CURRENT_TIMESTAMP");

    expect(result.reverseSql).toContain("FROM demos_app.data_fix_log");
    expect(result.reverseSql).toContain(`WHERE file_name = '${result.forwardFileName}'`);
    expect(result.reverseSql).toContain("DELETE FROM demos_app.application_date AS target");
    expect(result.reverseSql).toContain("AND h.revision_type = 'I'");
    expect(result.reverseSql).toContain("AND later.revision_id > h.revision_id");
    expect(result.reverseSql).toContain("UPDATE demos_app.application_date AS target");
    expect(result.reverseSql).toContain("AND cur.revision_type = 'U'");
    expect(result.reverseSql).toContain("AND later.revision_id > cur.revision_id");
    expect(result.reverseSql).not.toContain("later.revision_type IN ('D', 'I')");
    expect(result.reverseSql).toContain("AND p.revision_id < changed.first_revision_id");

    const deleteIdx = result.reverseSql.indexOf("DELETE FROM demos_app.application_date AS target");
    const updateIdx = result.reverseSql.indexOf("UPDATE demos_app.application_date AS target");
    const deleteLockIdx = result.reverseSql.indexOf("PERFORM 1");
    const updateLockIdx = result.reverseSql.indexOf("PERFORM 1", deleteIdx);
    expect(deleteLockIdx).toBeGreaterThan(-1);
    expect(deleteLockIdx).toBeLessThan(deleteIdx);
    expect(result.reverseSql.slice(deleteLockIdx, deleteIdx)).toContain("FOR UPDATE OF target");
    expect(updateLockIdx).toBeGreaterThan(deleteIdx);
    expect(updateLockIdx).toBeLessThan(updateIdx);
    expect(result.reverseSql.slice(updateLockIdx, updateIdx)).toContain("FOR UPDATE OF target");

    const forwardEvidence = trailingSelect(result.forwardSql);
    const reverseEvidence = trailingSelect(result.reverseSql);
    expect(forwardEvidence).toContain("demos_app.application_date_history");
    expect(forwardEvidence).toContain("revision_type = 'I'");
    expect(forwardEvidence).toContain("revision_type = 'U'");
    expect(forwardEvidence).toContain("modified_at = CURRENT_TIMESTAMP");
    expect(reverseEvidence).toContain("demos_app.application_date_history");
    expect(reverseEvidence).toContain("revision_type = 'D'");
    expect(reverseEvidence).toContain("revision_type = 'U'");
    expect(reverseEvidence).toContain("modified_at = CURRENT_TIMESTAMP");
  });

  test("orders UPSERT delete and update reversals independently around parent restore", async () => {
    const sql = [
      "INSERT INTO demos_app.application_date (application_id, date_type_id, date_value, updated_at)",
      "VALUES ('00000000-0000-4000-8000-000000000001', 'TEST_DATE_TYPE', '2026-08-01T04:00:00.000Z'::timestamptz, CURRENT_TIMESTAMP)",
      "ON CONFLICT (application_id, date_type_id)",
      "DO UPDATE SET date_value = EXCLUDED.date_value, updated_at = EXCLUDED.updated_at;",
      "DELETE FROM demos_app.application WHERE id = '00000000-0000-4000-8000-000000000001';",
      "INSERT INTO demos_app.date_type (id) VALUES ('TEST_DATE_TYPE');",
    ].join("\n");

    const result = await generateDataFix({
      sql,
      meta: { ...BASE_META, expectedRows: 3 },
      dryRun: true,
    });

    const deleteChildIdx = result.reverseSql.indexOf("DELETE FROM demos_app.application_date AS target");
    const deleteParentIdx = result.reverseSql.indexOf("DELETE FROM demos_app.date_type");
    const restoreParentIdx = result.reverseSql.indexOf("INSERT INTO demos_app.application");
    const restoreChildIdx = result.reverseSql.indexOf("UPDATE demos_app.application_date AS target");

    expect(deleteChildIdx).toBeGreaterThan(-1);
    expect(deleteParentIdx).toBeGreaterThan(-1);
    expect(restoreParentIdx).toBeGreaterThan(-1);
    expect(restoreChildIdx).toBeGreaterThan(-1);
    expect(deleteChildIdx).toBeLessThan(deleteParentIdx);
    expect(restoreParentIdx).toBeLessThan(restoreChildIdx);
  });

  test("rejects UPSERT modifying column covered by ON UPDATE CASCADE", async () => {
    const sql = [
      "INSERT INTO demos_app.uipath_value (id, uipath_result_id, document_id, application_id, field_id, value, text_length, text_start_index, confidence, token_list, updated_at)",
      "VALUES ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000004', 'field-1', 'new-val', 7, 0, 0.9, '[]'::json, CURRENT_TIMESTAMP)",
      "ON CONFLICT (id)",
      "DO UPDATE SET value = EXCLUDED.value;",
    ].join("\n");

    await expect(generateDataFix({ sql, meta: BASE_META, dryRun: true })).rejects.toThrow(
      /UPSERT on demos_app\.uipath_value modifies column\(s\) \(value\) covered by ON UPDATE CASCADE into application_tag_suggestion_extract/,
    );
  });

  test("rejects UPDATE modifying column covered by ON UPDATE CASCADE", async () => {
    const sql =
      "UPDATE demos_app.uipath_value SET value = 'new-val' " +
      "WHERE id = '00000000-0000-4000-8000-000000000001' AND value = 'old-val';";

    await expect(generateDataFix({ sql, meta: BASE_META, dryRun: true })).rejects.toThrow(
      /UPDATE on demos_app\.uipath_value modifies column\(s\) \(value\) covered by ON UPDATE CASCADE into application_tag_suggestion_extract/,
    );
  });

  test("keeps UPSERT delete before restore-update when child INSERT precedes parent UPSERT", async () => {
    const sql = [
      "INSERT INTO demos_app.public_comment (id, deliverable_id, author_user_id, content, updated_at)",
      "VALUES ('00000000-0000-4000-8000-000000000010', '00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000012', 'hello', CURRENT_TIMESTAMP);",
      "INSERT INTO demos_app.users (id, person_type_id, is_migrated_from_pmda, has_logged_in, updated_at)",
      "VALUES ('00000000-0000-4000-8000-000000000012', 'CMS', false, false, CURRENT_TIMESTAMP)",
      "ON CONFLICT (id)",
      "DO UPDATE SET has_logged_in = EXCLUDED.has_logged_in;",
    ].join("\n");

    const result = await generateDataFix({
      sql,
      meta: { ...BASE_META, expectedRows: 2 },
      dryRun: true,
    });

    const deleteCommentIdx = result.reverseSql.indexOf("DELETE FROM demos_app.public_comment");
    const deleteUsersIdx = result.reverseSql.indexOf("DELETE FROM demos_app.users AS target");
    const updateUsersIdx = result.reverseSql.indexOf("UPDATE demos_app.users AS target");

    expect(deleteCommentIdx).toBeGreaterThan(-1);
    expect(deleteUsersIdx).toBeGreaterThan(-1);
    expect(updateUsersIdx).toBeGreaterThan(-1);
    expect(deleteCommentIdx).toBeLessThan(deleteUsersIdx);
    expect(deleteUsersIdx).toBeLessThan(updateUsersIdx);
  });

  test("runs child UPSERT restore-update before parent DELETE", async () => {
    const sql = [
      "INSERT INTO demos_app.users (id, person_type_id, is_migrated_from_pmda, has_logged_in, updated_at)",
      "VALUES ('00000000-0000-4000-8000-000000000012', 'CMS', false, false, CURRENT_TIMESTAMP);",
      "INSERT INTO demos_app.public_comment (id, deliverable_id, author_user_id, content, updated_at)",
      "VALUES ('00000000-0000-4000-8000-000000000010', '00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000012', 'hello', CURRENT_TIMESTAMP)",
      "ON CONFLICT (id)",
      "DO UPDATE SET author_user_id = EXCLUDED.author_user_id;",
      "INSERT INTO demos_app.person (id, person_type_id, first_name, last_name)",
      "VALUES ('00000000-0000-4000-8000-000000000012', 'CMS', 'Test', 'User');",
    ].join("\n");

    const result = await generateDataFix({
      sql,
      meta: { ...BASE_META, expectedRows: 3 },
      dryRun: true,
    });

    const updateCommentIdx = result.reverseSql.indexOf("UPDATE demos_app.public_comment AS target");
    const deleteUsersIdx = result.reverseSql.indexOf("DELETE FROM demos_app.users");
    const deletePersonIdx = result.reverseSql.indexOf("DELETE FROM demos_app.person");

    expect(updateCommentIdx).toBeGreaterThan(-1);
    expect(deleteUsersIdx).toBeGreaterThan(-1);
    expect(deletePersonIdx).toBeGreaterThan(-1);
    expect(updateCommentIdx).toBeLessThan(deleteUsersIdx);
    expect(deleteUsersIdx).toBeLessThan(deletePersonIdx);
  });

  test("allows subquery columns in ON CONFLICT DO UPDATE WHERE", async () => {
    const validSql = [
      "INSERT INTO demos_app.application_date (application_id, date_type_id, date_value, updated_at)",
      "VALUES ('00000000-0000-4000-8000-000000000001', 'submission-date', '2026-08-01T04:00:00.000Z'::timestamptz, CURRENT_TIMESTAMP)",
      "ON CONFLICT (application_id, date_type_id)",
      "DO UPDATE SET date_value = EXCLUDED.date_value",
      "WHERE EXISTS (SELECT 1 FROM demos_app.state WHERE region = 3);",
    ].join("\n");

    const result = await generateDataFix({ sql: validSql, meta: BASE_META, dryRun: true });
    expect(result.forwardSql).toContain("WHERE EXISTS (SELECT 1 FROM demos_app.state WHERE region = 3)");

    const invalidOuterColSql = [
      "INSERT INTO demos_app.application_date (application_id, date_type_id, date_value, updated_at)",
      "VALUES ('00000000-0000-4000-8000-000000000001', 'submission-date', '2026-08-01T04:00:00.000Z'::timestamptz, CURRENT_TIMESTAMP)",
      "ON CONFLICT (application_id, date_type_id)",
      "DO UPDATE SET date_value = EXCLUDED.date_value",
      "WHERE no_such_outer_col IS NOT NULL AND EXISTS (SELECT 1 FROM demos_app.state WHERE region = 3);",
    ].join("\n");

    await expect(
      generateDataFix({ sql: invalidOuterColSql, meta: BASE_META, dryRun: true }),
    ).rejects.toThrow(/unknown column "no_such_outer_col"/);
  });

  test("preserves reverse order for same-table literal updates when parent restore blocks the later update", async () => {
    const sql = [
      "DELETE FROM demos_app.application WHERE id = '00000000-0000-4000-8000-000000000099';",
      "UPDATE demos_app.application_action " +
        "SET action_timestamp = '2026-08-02T00:00:00.000Z'::timestamptz " +
        "WHERE id = '00000000-0000-4000-8000-000000000001' " +
        "AND action_timestamp = '2026-08-01T00:00:00.000Z'::timestamptz;",
      "UPDATE demos_app.application_action " +
        "SET action_timestamp = '2026-08-03T00:00:00.000Z'::timestamptz, " +
        "application_id = '00000000-0000-4000-8000-000000000002' " +
        "WHERE id = '00000000-0000-4000-8000-000000000001' " +
        "AND action_timestamp = '2026-08-02T00:00:00.000Z'::timestamptz " +
        "AND application_id = '00000000-0000-4000-8000-000000000003';",
    ].join("\n");

    const result = await generateDataFix({
      sql,
      meta: { ...BASE_META, expectedRows: 3 },
      dryRun: true,
    });

    const restoreParentIdx = result.reverseSql.indexOf("INSERT INTO demos_app.application");
    const restoreCtoBIdx = result.reverseSql.indexOf(
      "SET action_timestamp = '2026-08-02T00:00:00.000Z'::timestamptz, application_id = '00000000-0000-4000-8000-000000000003'",
    );
    const restoreBtoAIdx = result.reverseSql.indexOf(
      "SET action_timestamp = '2026-08-01T00:00:00.000Z'::timestamptz\n",
    );

    expect(restoreParentIdx).toBeGreaterThan(-1);
    expect(restoreCtoBIdx).toBeGreaterThan(-1);
    expect(restoreBtoAIdx).toBeGreaterThan(-1);
    expect(restoreParentIdx).toBeLessThan(restoreCtoBIdx);
    expect(restoreCtoBIdx).toBeLessThan(restoreBtoAIdx);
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

  test("emits deduplicated trigger warnings for guarded tables while still returning valid SQL", async () => {
    const sql = [
      "UPDATE demos_app.demonstration SET name = 'Demo A Updated' " +
        "WHERE id = '00000000-0000-4000-8000-000000000001' AND name = 'Demo A';",
      "UPDATE demos_app.demonstration SET name = 'Demo B Updated' " +
        "WHERE id = '00000000-0000-4000-8000-000000000002' AND name = 'Demo B';",
    ].join("\n");

    const result = await generateDataFix({
      sql,
      meta: { ...BASE_META, expectedRows: 2 },
      dryRun: true,
    });

    expect(result.forwardSql).toContain("DO $$");
    expect(result.reverseSql).toContain("SET name = 'Demo A'");
    expect(result.warnings.length).toBeGreaterThan(0);
    expect(new Set(result.warnings).size).toBe(result.warnings.length);
    expect(result.warnings).toContainEqual(
      expect.stringContaining("prevent_changing_immutable_demonstration_fields"),
    );
    expect(result.warnings).toContainEqual(
      expect.stringContaining("_disable_redundant_updates"),
    );
  });

  test("returns no trigger warnings for unguarded tables", async () => {
    const sql = "UPDATE demos_app.state SET name = 'New Maryland' WHERE id = 'MD' AND name = 'Maryland';";

    const result = await generateDataFix({ sql, meta: BASE_META, dryRun: true });

    expect(result.warnings).toEqual([]);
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
      name: "unknown column in ON CONFLICT index expression",
      sql:
        "INSERT INTO demos_app.application_date (application_id, date_type_id, date_value, updated_at) " +
        "VALUES ('00000000-0000-4000-8000-000000000001', 'submission-date', '2026-08-01T04:00:00.000Z'::timestamptz, CURRENT_TIMESTAMP) " +
        "ON CONFLICT (lower(no_such_expr_col)) DO UPDATE SET date_value = EXCLUDED.date_value;",
      error: /unknown column "no_such_expr_col"/,
    },
    {
      name: "unknown column in ON CONFLICT target WHERE",
      sql:
        "INSERT INTO demos_app.application_date (application_id, date_type_id, date_value, updated_at) " +
        "VALUES ('00000000-0000-4000-8000-000000000001', 'submission-date', '2026-08-01T04:00:00.000Z'::timestamptz, CURRENT_TIMESTAMP) " +
        "ON CONFLICT (application_id, date_type_id) WHERE no_such_where_col IS NOT NULL DO UPDATE SET date_value = EXCLUDED.date_value;",
      error: /unknown column "no_such_where_col"/,
    },
    {
      name: "UPSERT on table with incoming ON DELETE CASCADE",
      sql:
        "INSERT INTO demos_app.budget_neutrality_workbook (id, document_type_id, validation_status_id, validation_data, updated_at) " +
        "VALUES ('00000000-0000-4000-8000-000000000001', 'doc', 'status', '{}'::jsonb, CURRENT_TIMESTAMP) " +
        "ON CONFLICT (id) DO UPDATE SET actuals = EXCLUDED.actuals;",
      error: /UPSERT on demos_app\.budget_neutrality_workbook triggers ON DELETE CASCADE into budget_neutrality_workbook_hypothetical_value, budget_neutrality_workbook_hypothetical_year, budget_neutrality_workbook_spending_limit/,
    },
    {
      name: "unknown column in ON CONFLICT DO UPDATE",
      sql:
        "INSERT INTO demos_app.application_date (application_id, date_type_id, date_value, updated_at) " +
        "VALUES ('00000000-0000-4000-8000-000000000001', 'submission-date', '2026-08-01T04:00:00.000Z'::timestamptz, CURRENT_TIMESTAMP) " +
        "ON CONFLICT (application_id, no_such_col) DO UPDATE SET date_value = EXCLUDED.date_value;",
      error: /unknown column "no_such_col"/,
    },
    {
      name: "non-bijective UPDATE missing prior value on non-history table",
      sql: "UPDATE demos_app.state SET name = 'New Name' WHERE id = 'MD';",
      error: /not bijective.*has no history trigger/i,
    },
    {
      name: "non-bijective UPDATE missing primary key on non-history table",
      sql: "UPDATE demos_app.state SET name = 'New Name' WHERE name = 'Maryland';",
      error: /not bijective.*has no history trigger/i,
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
      name: "INSERT without explicit column list on non-history table",
      sql: "INSERT INTO demos_app.state VALUES ('MD', 'Maryland', 3);",
      error: /must specify explicit columns and static VALUES rows.*has no history trigger in history_triggers\.sql/,
    },
    {
      name: "INSERT ... SELECT on non-history table",
      sql: "INSERT INTO demos_app.state (id, name, region) SELECT id, name, region FROM demos_app.state;",
      error: /must specify explicit columns and static VALUES rows.*has no history trigger in history_triggers\.sql/,
    },
    {
      name: "dynamic-PK INSERT on non-history table",
      sql: "INSERT INTO demos_app.state (id, name, region) VALUES (gen_random_uuid()::text, 'Maryland', 3);",
      error: /missing a static literal for primary key column "id".*has no history trigger in history_triggers\.sql/,
    },
    {
      name: "INSERT ... ON CONFLICT DO NOTHING on non-history table",
      sql: "INSERT INTO demos_app.state (id, name, region) VALUES ('MD', 'Maryland', 3) ON CONFLICT DO NOTHING;",
      error: /ON CONFLICT DO NOTHING.*cannot be reversed by static PK DELETE.*has no history trigger in history_triggers\.sql/,
    },
    {
      name: "UPSERT on non-history table",
      sql:
        "INSERT INTO demos_app.state (id, name, region) VALUES ('MD', 'Maryland', 3) " +
        "ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;",
      error: /UPSERT \(INSERT \.\.\. ON CONFLICT DO UPDATE\) on demos_app\.state cannot be reversed deterministically.*has no history trigger in history_triggers\.sql/,
    },
    {
      name: "DELETE on non-history table",
      sql: "DELETE FROM demos_app.state WHERE id = 'MD';",
      error: /DELETE on demos_app\.state cannot be reversed deterministically.*has no history trigger in history_triggers\.sql/,
    },
    {
      name: "data-modifying CTE in UPDATE",
      sql:
        "WITH d AS (DELETE FROM demos_app.public_comment WHERE id = '00000000-0000-4000-8000-000000000001' RETURNING id) " +
        "UPDATE demos_app.amendment SET description = 'Updated' WHERE id IN (SELECT id FROM d);",
      error: /data-modifying CTE/i,
    },
    {
      name: "data-modifying CTE in DELETE",
      sql:
        "WITH u AS (UPDATE demos_app.public_comment SET content = 'x' WHERE id = '00000000-0000-4000-8000-000000000001' RETURNING id) " +
        "DELETE FROM demos_app.public_comment WHERE id IN (SELECT id FROM u);",
      error: /data-modifying CTE/i,
    },
    {
      name: "data-modifying CTE in INSERT",
      sql:
        "WITH d AS (DELETE FROM demos_app.public_comment WHERE id = '00000000-0000-4000-8000-000000000001' RETURNING id) " +
        "INSERT INTO demos_app.public_comment (id, deliverable_id, author_user_id, content, updated_at) " +
        "SELECT id, '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000003', 'c', CURRENT_TIMESTAMP FROM d;",
      error: /data-modifying CTE/i,
    },
    {
      name: "DELETE on amendment whose history omits demonstration_status_id",
      sql: "DELETE FROM demos_app.amendment WHERE id = '00000000-0000-4000-8000-000000000001';",
      error: /history omits column\(s\): demonstration_status_id/i,
    },
    {
      name: "DELETE on extension whose history omits demonstration_status_id",
      sql: "DELETE FROM demos_app.extension WHERE id = '00000000-0000-4000-8000-000000000001';",
      error: /history omits column\(s\): demonstration_status_id/i,
    },
    {
      name: "non-bijective UPDATE modifying unlogged column on amendment",
      sql:
        "UPDATE demos_app.amendment SET demonstration_status_id = 'Approved' " +
        "WHERE id = '00000000-0000-4000-8000-000000000001';",
      error: /not logged in demos_app\.amendment_history: demonstration_status_id/i,
    },
    {
      name: "DELETE on budget_neutrality_workbook with ON DELETE CASCADE children",
      sql: "DELETE FROM demos_app.budget_neutrality_workbook WHERE id = '00000000-0000-4000-8000-000000000001';",
      error: /ON DELETE CASCADE.*budget_neutrality_workbook_spending_limit/i,
    },
    {
      name: "multiple non-bijective UPDATEs on one table",
      sql: [
        "UPDATE demos_app.amendment SET description = 'First' WHERE id = '00000000-0000-4000-8000-000000000001';",
        "UPDATE demos_app.amendment SET description = 'Second' WHERE id = '00000000-0000-4000-8000-000000000002';",
      ].join("\n"),
      meta: { expectedRows: 2 },
      error: /multiple statements on demos_app\.amendment.*history-based reversal/i,
    },
    {
      name: "mixed bijective and history-backed UPDATE on one table",
      sql: [
        "UPDATE demos_app.amendment SET description = 'First' WHERE id = '00000000-0000-4000-8000-000000000001' AND description = 'Old';",
        "UPDATE demos_app.amendment SET description = 'Second' WHERE id = '00000000-0000-4000-8000-000000000002';",
      ].join("\n"),
      meta: { expectedRows: 2 },
      error: /multiple statements on demos_app\.amendment.*history-based reversal/i,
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

  it("reports the strategy kind when emitSqlPair receives an unsupported strategy", () => {
    const bogusStrategy = { kind: "bogus-strategy" } as unknown as ReversalStrategy;
    expect(() =>
      emitSqlPair({
        forwardFileName: "20261203_DEMOS-3152_fix_amendment.sql",
        reverseFileName: "20261203_DEMOS-3152_fix_amendment.reverse.sql",
        folderName: "20261203_DEMOS-3152_fix_amendment",
        meta: {
          ...BASE_META,
          datePrefix: "20261203",
          requiresMigration: "20260101000000_init",
          allowGuards: [],
        },
        forwardStatements: [{ sql: VALID_UPDATE }],
        forwardGuards: [],
        emitGuardTable: false,
        reversals: [bogusStrategy],
        warnings: [],
      }),
    ).toThrow(/unsupported reversal strategy: bogus-strategy/);
  });

  test("emits data_fix_guard and per-FK empty_parent_insert checks for INSERT on application_date", async () => {
    const sql =
      "INSERT INTO demos_app.application_date (application_id, date_type_id, date_value, updated_at) " +
      "VALUES ('00000000-0000-4000-8000-000000000001', 'DT1', '2026-01-01T00:00:00Z'::timestamptz, CURRENT_TIMESTAMP);";

    const result = await generateDataFix({ sql, meta: BASE_META, dryRun: true });
    expect(result.forwardSql).toContain("CREATE TEMPORARY TABLE data_fix_guard");
    expect(result.forwardSql).toContain("'empty_parent_insert', 'demos_app.application_date', 'application_id'");
    expect(result.forwardSql).toContain("application_date_history");
    expect(result.forwardSql).not.toContain("-- allow_guards:");
    expect(result.reverseSql).not.toContain("-- allow_guards:");
  });

  test("emits allow_guards header only on forward SQL when allowGuards is provided", async () => {
    const sql =
      "INSERT INTO demos_app.application_date (application_id, date_type_id, date_value, updated_at) " +
      "VALUES ('00000000-0000-4000-8000-000000000001', 'DT1', '2026-01-01T00:00:00Z'::timestamptz, CURRENT_TIMESTAMP);";

    const result = await generateDataFix({
      sql,
      meta: {
        ...BASE_META,
        allowGuards: ["empty_parent_insert:demos_app.application_date(application_id)=1"],
      },
      dryRun: true,
    });
    expect(result.forwardSql).toContain(
      "-- allow_guards:",
    );
    expect(result.forwardSql).toContain(
      "empty_parent_insert:demos_app.application_date(application_id)=1",
    );
    expect(result.reverseSql).not.toContain("-- allow_guards:");
  });

  test("emits both empty_parent_insert and historical-first never_populated_update guards for UPSERT", async () => {
    const sql =
      "INSERT INTO demos_app.application_date (application_id, date_type_id, date_value, updated_at) " +
      "VALUES ('00000000-0000-4000-8000-000000000001', 'DT1', '2026-01-01T00:00:00Z'::timestamptz, CURRENT_TIMESTAMP) " +
      "ON CONFLICT (application_id, date_type_id) DO UPDATE SET date_value = EXCLUDED.date_value, updated_at = EXCLUDED.updated_at;";

    const result = await generateDataFix({ sql, meta: BASE_META, dryRun: true });
    expect(result.forwardSql).toContain("CREATE TEMPORARY TABLE data_fix_guard");
    expect(result.forwardSql).toContain("'empty_parent_insert'");
    expect(result.forwardSql).toContain("'never_populated_update'");
    expect(result.forwardSql).toContain("AND p.date_value IS NOT NULL");
  });

  test("routes bijective NULL-fill UPDATE through history-never-populated guard and warns", async () => {
    const sql =
      "UPDATE demos_app.application SET is_migrated_from_pmda = true " +
      "WHERE id = '00000000-0000-4000-8000-000000000001' AND is_migrated_from_pmda IS NULL;";

    const result = await generateDataFix({ sql, meta: BASE_META, dryRun: true });
    expect(result.forwardSql).toContain("CREATE TEMPORARY TABLE data_fix_guard");
    expect(result.forwardSql).toContain("'never_populated_update', 'demos_app.application', 'is_migrated_from_pmda'");
    expect(result.forwardSql).toContain("AND p.is_migrated_from_pmda IS NOT NULL");
    expect(result.warnings).toContain('UPDATE on demos_app.application populates NULL column "is_migrated_from_pmda"');
  });

  test("keeps bijective non-NULL UPDATE as single-statement CTE without data_fix_guard", async () => {
    const result = await generateDataFix({ sql: VALID_UPDATE, meta: BASE_META, dryRun: true });
    expect(result.forwardSql).not.toContain("data_fix_guard");
    expect(result.forwardSql).toContain("WITH affected AS (");
  });

  test("rejects bijective NULL-fill UPDATE on non-history table", async () => {
    const sql = "UPDATE demos_app.state SET name = 'Maryland' WHERE id = 'MD' AND name IS NULL;";
    await expect(
      generateDataFix({ sql, meta: BASE_META, dryRun: true }),
    ).rejects.toThrow(/populates NULL column\(s\) \(name\).*has no history trigger in history_triggers\.sql.*use runner: psql instead/);
  });
});
