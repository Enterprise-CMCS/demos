import type { EmittedSqlPair, GenerationPlan, ReversalStrategy } from "./types";

function formatHeader(entries: [string, string][]): string {
  const maxKeyLen = Math.max(...entries.map(([key]) => key.length));
  return entries
    .map(([key, value]) => `-- ${`${key}:`.padEnd(maxKeyLen + 2)}${value}`)
    .join("\n");
}

function indentBlock(sql: string, prefix: string): string {
  return sql
    .split(/\r?\n/)
    .map((line) => (line.trim() === "" ? "" : `${prefix}${line}`))
    .join("\n");
}

function formatIdentifier(identifier: string): string {
  if (/^[a-z_][a-z0-9_]*$/.test(identifier)) {
    return identifier;
  }
  return `"${identifier.replaceAll("\"", "\"\"")}"`;
}

function formatWherePredicate(column: string, literal: string): string {
  const col = formatIdentifier(column);
  if (literal === "NULL") {
    return `${col} IS NULL`;
  }
  return `${col} = ${literal}`;
}

function formatRowPredicates(
  pkPredicates: Record<string, string>,
  columnValues: Record<string, string>,
): string {
  const predicates: string[] = [];
  const seenCols = new Set<string>();

  for (const [pkCol, pkLiteral] of Object.entries(pkPredicates)) {
    predicates.push(formatWherePredicate(pkCol, pkLiteral));
    seenCols.add(pkCol);
  }
  for (const [col, literal] of Object.entries(columnValues)) {
    if (!seenCols.has(col)) {
      predicates.push(formatWherePredicate(col, literal));
      seenCols.add(col);
    }
  }

  return predicates.join(" AND ");
}

function renderLiteralUpdateSwap(
  strategy: Extract<ReversalStrategy, { kind: "literal-update-swap" }>,
): string {
  const setClauses = Object.entries(strategy.restoreSet).map(
    ([col, priorLiteral]) => `${formatIdentifier(col)} = ${priorLiteral}`,
  );

  return [
    `UPDATE ${formatIdentifier(strategy.schema)}.${formatIdentifier(strategy.table)}`,
    `SET ${setClauses.join(", ")}`,
    `WHERE ${formatRowPredicates(strategy.pkPredicates, strategy.matchCurrent)}`,
  ].join("\n");
}

interface EvidenceMetric {
  alias: string;
  countExpr: string;
  schema: string;
  table: string;
  whereClause: string;
}

function joinOrPredicates(predicates: string[]): string {
  if (predicates.length === 1) {
    return predicates[0];
  }
  return predicates.map((predicate) => `(${predicate})`).join(" OR ");
}

function renderEvidenceSelect(
  reversals: ReversalStrategy[],
  direction: "forward" | "reverse",
): string {
  const grouped = new Map<
    string,
    { alias: string; countExpr: string; schema: string; table: string; predicates: string[] }
  >();

  const addMetric = (
    key: string,
    schema: string,
    table: string,
    aliasName: string,
    countExpr: string,
    predicate: string,
  ): void => {
    const existing = grouped.get(key);
    if (existing) {
      if (!existing.predicates.includes(predicate)) {
        existing.predicates.push(predicate);
      }
      return;
    }
    grouped.set(key, {
      alias: formatIdentifier(aliasName),
      countExpr,
      schema,
      table,
      predicates: [predicate],
    });
  };

  for (const strategy of reversals) {
    if (strategy.kind === "literal-update-swap") {
      const expectedValues =
        direction === "forward" ? strategy.matchCurrent : strategy.restoreSet;
      addMetric(
        `${strategy.schema}.${strategy.table}:matching_rows`,
        strategy.schema,
        strategy.table,
        `${strategy.table}_matching_rows`,
        "count(*)",
        formatRowPredicates(strategy.pkPredicates, expectedValues),
      );
    } else if (strategy.kind === "fk-ordered-delete") {
      for (const pkTuple of strategy.pkTuples) {
        addMetric(
          `${strategy.schema}.${strategy.table}:present_rows`,
          strategy.schema,
          strategy.table,
          `${strategy.table}_present_rows`,
          "count(*)",
          formatRowPredicates(pkTuple, {}),
        );
      }
    } else if (strategy.kind === "history-restore-delete") {
      const revisionType = direction === "forward" ? "D" : "I";
      const suffix = direction === "forward" ? "deleted_rows" : "restored_rows";
      addMetric(
        `${strategy.schema}.${strategy.historyTable}:${revisionType}:${suffix}`,
        strategy.schema,
        strategy.historyTable,
        `${strategy.table}_${suffix}`,
        `count(*) FILTER (WHERE revision_type = '${revisionType}')`,
        "modified_at = CURRENT_TIMESTAMP",
      );
    } else if (strategy.kind === "history-restore-update") {
      const suffix = direction === "forward" ? "updated_rows" : "restored_rows";
      addMetric(
        `${strategy.schema}.${strategy.historyTable}:U:${suffix}`,
        strategy.schema,
        strategy.historyTable,
        `${strategy.table}_${suffix}`,
        "count(*) FILTER (WHERE revision_type = 'U')",
        "modified_at = CURRENT_TIMESTAMP",
      );
    } else if (strategy.kind === "history-delete-inserted") {
      const revisionType = direction === "forward" ? "I" : "D";
      const suffix = direction === "forward" ? "inserted_rows" : "deleted_rows";
      addMetric(
        `${strategy.schema}.${strategy.historyTable}:${revisionType}:${suffix}`,
        strategy.schema,
        strategy.historyTable,
        `${strategy.table}_${suffix}`,
        `count(*) FILTER (WHERE revision_type = '${revisionType}')`,
        "modified_at = CURRENT_TIMESTAMP",
      );
    } else {
      if (direction === "forward") {
        addMetric(
          `${strategy.schema}.${strategy.historyTable}:I:inserted_rows`,
          strategy.schema,
          strategy.historyTable,
          `${strategy.table}_inserted_rows`,
          "count(*) FILTER (WHERE revision_type = 'I')",
          "modified_at = CURRENT_TIMESTAMP",
        );
        addMetric(
          `${strategy.schema}.${strategy.historyTable}:U:updated_rows`,
          strategy.schema,
          strategy.historyTable,
          `${strategy.table}_updated_rows`,
          "count(*) FILTER (WHERE revision_type = 'U')",
          "modified_at = CURRENT_TIMESTAMP",
        );
      } else {
        addMetric(
          `${strategy.schema}.${strategy.historyTable}:D:deleted_rows`,
          strategy.schema,
          strategy.historyTable,
          `${strategy.table}_deleted_rows`,
          "count(*) FILTER (WHERE revision_type = 'D')",
          "modified_at = CURRENT_TIMESTAMP",
        );
        addMetric(
          `${strategy.schema}.${strategy.historyTable}:U:restored_rows`,
          strategy.schema,
          strategy.historyTable,
          `${strategy.table}_restored_rows`,
          "count(*) FILTER (WHERE revision_type = 'U')",
          "modified_at = CURRENT_TIMESTAMP",
        );
      }
    }
  }

  const metrics: EvidenceMetric[] = [...grouped.values()].map((entry) => ({
    alias: entry.alias,
    countExpr: entry.countExpr,
    schema: entry.schema,
    table: entry.table,
    whereClause: joinOrPredicates(entry.predicates),
  }));

  if (metrics.length === 1) {
    const [metric] = metrics;
    return [
      `SELECT ${metric.countExpr} AS ${metric.alias}`,
      `FROM ${formatIdentifier(metric.schema)}.${formatIdentifier(metric.table)}`,
      `WHERE ${metric.whereClause};`,
    ].join("\n");
  }

  const [firstMetric] = metrics;
  const shareSingleSource = metrics.every(
    (metric) =>
      metric.schema === firstMetric.schema &&
      metric.table === firstMetric.table &&
      metric.whereClause === firstMetric.whereClause,
  );
  if (shareSingleSource) {
    const projections = metrics.map((metric) => `  ${metric.countExpr} AS ${metric.alias}`);
    return [
      "SELECT",
      projections.join(",\n"),
      `FROM ${formatIdentifier(firstMetric.schema)}.${formatIdentifier(firstMetric.table)}`,
      `WHERE ${firstMetric.whereClause};`,
    ].join("\n");
  }

  const subqueries = metrics.map(
    (metric) =>
      `  (SELECT ${metric.countExpr} FROM ${formatIdentifier(metric.schema)}.${formatIdentifier(metric.table)} WHERE ${metric.whereClause}) AS ${metric.alias}`,
  );
  return `SELECT\n${subqueries.join(",\n")};`;
}

function pickDollarTag(sqlParts: string[]): string {
  if (!sqlParts.some((part) => part.includes("$$"))) {
    return "$$";
  }
  for (let suffix = 0; ; suffix += 1) {
    const tag = suffix === 0 ? "$demosdfx$" : `$demosdfx_${suffix}$`;
    if (!sqlParts.some((part) => part.includes(tag))) {
      return tag;
    }
  }
}

function renderFkOrderedDelete(
  strategy: Extract<ReversalStrategy, { kind: "fk-ordered-delete" }>,
): string[] {
  return [...strategy.pkTuples].reverse().map((pkTuple) => {
    const wherePredicates = Object.entries(pkTuple).map(([col, literal]) =>
      formatWherePredicate(col, literal),
    );
    return [
      `DELETE FROM ${formatIdentifier(strategy.schema)}.${formatIdentifier(strategy.table)}`,
      `WHERE ${wherePredicates.join(" AND ")}`,
    ].join("\n");
  });
}

function formatSqlString(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

function renderHistoryRestoreDelete(
  strategy: Extract<ReversalStrategy, { kind: "history-restore-delete" }>,
): string {
  const schema = formatIdentifier(strategy.schema);
  const table = formatIdentifier(strategy.table);
  const historyTable = formatIdentifier(strategy.historyTable);
  const colList = strategy.columns.map(formatIdentifier).join(", ");
  const selectList = strategy.columns.map((col) => `history.${formatIdentifier(col)}`).join(", ");

  return [
    `INSERT INTO ${schema}.${table} (${colList})`,
    `SELECT ${selectList}`,
    `FROM ${schema}.${historyTable} AS history`,
    "WHERE history.modified_at = v_applied_at",
    "  AND history.revision_type = 'D'",
  ].join("\n");
}

function renderHistoryRestoreUpdate(
  strategy: Extract<ReversalStrategy, { kind: "history-restore-update" }>,
): string {
  const schema = formatIdentifier(strategy.schema);
  const table = formatIdentifier(strategy.table);
  const historyTable = formatIdentifier(strategy.historyTable);
  const pkSet = new Set(strategy.pkColumns);
  const updateCols = strategy.columns.filter((col) => !pkSet.has(col));
  const colsToRestore = updateCols.length > 0 ? updateCols : strategy.columns;

  const setClauses = colsToRestore
    .map((col) => {
      const id = formatIdentifier(col);
      return `${id} = prev.${id}`;
    })
    .join(",\n    ");

  const curPkCols = strategy.pkColumns.map((pk) => `cur.${formatIdentifier(pk)}`).join(", ");
  const prevSelectCols = colsToRestore.map((col) => `p.${formatIdentifier(col)}`).join(", ");
  const prevPkMatch = strategy.pkColumns
    .map((pk) => {
      const id = formatIdentifier(pk);
      return `p.${id} = changed.${id}`;
    })
    .join(" AND ");
  const targetPkMatch = strategy.pkColumns
    .map((pk) => {
      const id = formatIdentifier(pk);
      return `target.${id} = changed.${id}`;
    })
    .join(" AND ");

  return [
    `UPDATE ${schema}.${table} AS target`,
    `SET ${setClauses}`,
    "FROM (",
    `  SELECT DISTINCT ON (${curPkCols})`,
    `    ${curPkCols},`,
    "    cur.revision_id AS first_revision_id",
    `  FROM ${schema}.${historyTable} AS cur`,
    "  WHERE cur.modified_at = v_applied_at",
    "    AND cur.revision_type = 'U'",
    `  ORDER BY ${curPkCols}, cur.revision_id ASC`,
    ") AS changed",
    "CROSS JOIN LATERAL (",
    `  SELECT ${prevSelectCols}`,
    `  FROM ${schema}.${historyTable} AS p`,
    `  WHERE ${prevPkMatch}`,
    "    AND p.revision_id < changed.first_revision_id",
    "  ORDER BY p.revision_id DESC",
    "  LIMIT 1",
    ") AS prev",
    `WHERE ${targetPkMatch}`,
  ].join("\n");
}

function renderHistoryDeleteInserted(
  strategy: Extract<ReversalStrategy, { kind: "history-delete-inserted" }>,
): string {
  const schema = formatIdentifier(strategy.schema);
  const table = formatIdentifier(strategy.table);
  const historyTable = formatIdentifier(strategy.historyTable);
  const hPkCols = strategy.pkColumns.map((pk) => `h.${formatIdentifier(pk)}`).join(", ");
  const targetPkMatch = strategy.pkColumns
    .map((pk) => {
      const id = formatIdentifier(pk);
      return `target.${id} = inserted.${id}`;
    })
    .join(" AND ");

  return [
    `DELETE FROM ${schema}.${table} AS target`,
    "USING (",
    `  SELECT DISTINCT ${hPkCols}`,
    `  FROM ${schema}.${historyTable} AS h`,
    "  WHERE h.modified_at = v_applied_at",
    "    AND h.revision_type = 'I'",
    ") AS inserted",
    `WHERE ${targetPkMatch}`,
  ].join("\n");
}

function renderHistoryRestoreUpsert(
  strategy: Extract<ReversalStrategy, { kind: "history-restore-upsert" }>,
): string[] {
  return [
    renderHistoryDeleteInserted({
      kind: "history-delete-inserted",
      schema: strategy.schema,
      table: strategy.table,
      historyTable: strategy.historyTable,
      pkColumns: strategy.pkColumns,
    }),
    renderHistoryRestoreUpdate({
      kind: "history-restore-update",
      schema: strategy.schema,
      table: strategy.table,
      historyTable: strategy.historyTable,
      pkColumns: strategy.pkColumns,
      columns: strategy.columns,
    }),
  ];
}

function renderReversalStatements(reversals: ReversalStrategy[]): string[] {
  const statements: string[] = [];
  for (const strategy of reversals) {
    if (strategy.kind === "literal-update-swap") {
      statements.push(renderLiteralUpdateSwap(strategy));
    } else if (strategy.kind === "fk-ordered-delete") {
      statements.push(...renderFkOrderedDelete(strategy));
    } else if (strategy.kind === "history-restore-delete") {
      statements.push(renderHistoryRestoreDelete(strategy));
    } else if (strategy.kind === "history-restore-update") {
      statements.push(renderHistoryRestoreUpdate(strategy));
    } else if (strategy.kind === "history-delete-inserted") {
      statements.push(renderHistoryDeleteInserted(strategy));
    } else {
      statements.push(...renderHistoryRestoreUpsert(strategy));
    }
  }
  return statements;
}

function wrapSingleStatementCte(dmlSql: string, evidenceSql: string): string {
  return [
    "CREATE TEMPORARY TABLE data_fix_result (rows_affected INT) ON COMMIT DROP;",
    "",
    "WITH affected AS (",
    indentBlock(dmlSql, "  "),
    "  RETURNING 1",
    ")",
    "INSERT INTO data_fix_result (rows_affected)",
    "SELECT count(*)::integer FROM affected;",
    "",
    evidenceSql,
  ].join("\n");
}

interface DoBlockOptions {
  expectedRows: number;
  evidenceSql: string;
  historyGuardTables?: string[];
  lookupAppliedAtForFile?: string;
}

function wrapDoBlock(statements: string[], options: DoBlockOptions): string {
  const { expectedRows, evidenceSql, historyGuardTables = [], lookupAppliedAtForFile } = options;
  const tag = pickDollarTag(statements);
  const declarations = [
    "  v_rows INT;",
    "  v_total_rows INT := 0;",
  ];
  if (lookupAppliedAtForFile) {
    declarations.push("  v_applied_at TIMESTAMPTZ;");
  }

  const bodySections: string[] = [];

  if (lookupAppliedAtForFile) {
    const fileLiteral = formatSqlString(lookupAppliedAtForFile);
    bodySections.push(
      [
        "  SELECT applied_at",
        "  INTO v_applied_at",
        "  FROM demos_app.data_fix_log",
        `  WHERE file_name = ${fileLiteral}`,
        "  ORDER BY applied_at DESC",
        "  LIMIT 1;",
        "",
        "  IF v_applied_at IS NULL THEN",
        `    RAISE EXCEPTION 'No applied data_fix_log entry found for %', ${fileLiteral};`,
        "  END IF;",
      ].join("\n"),
    );
  }

  for (const stmtSql of statements) {
    bodySections.push(
      [
        `${indentBlock(stmtSql, "  ")};`,
        "  GET DIAGNOSTICS v_rows = ROW_COUNT;",
        "  v_total_rows := v_total_rows + v_rows;",
      ].join("\n"),
    );
  }

  bodySections.push(
    [
      `  IF v_total_rows <> ${expectedRows} THEN`,
      `    RAISE EXCEPTION 'Expected % rows affected, got %', ${expectedRows}, v_total_rows;`,
      "  END IF;",
    ].join("\n"),
  );

  if (expectedRows > 0 && historyGuardTables.length > 0) {
    for (const historyTable of historyGuardTables) {
      const qualified = `demos_app.${formatIdentifier(historyTable)}`;
      bodySections.push(
        [
          "  IF NOT EXISTS (",
          `    SELECT 1 FROM ${qualified}`,
          "    WHERE modified_at = CURRENT_TIMESTAMP",
          "  ) THEN",
          `    RAISE EXCEPTION 'Expected history rows in ${qualified} at CURRENT_TIMESTAMP for reversal';`,
          "  END IF;",
        ].join("\n"),
      );
    }
  }

  bodySections.push("  INSERT INTO pg_temp.data_fix_result (rows_affected) VALUES (v_total_rows);");

  return [
    "CREATE TEMPORARY TABLE data_fix_result (rows_affected INT) ON COMMIT DROP;",
    "",
    `DO ${tag}`,
    "DECLARE",
    declarations.join("\n"),
    "BEGIN",
    bodySections.join("\n\n"),
    `END ${tag};`,
    "",
    evidenceSql,
  ].join("\n");
}

export function emitSqlPair(plan: GenerationPlan): EmittedSqlPair {
  const { meta, forwardFileName, reverseFileName, forwardSlices, historyGuardTables, reversals } = plan;

  const forwardHeader = formatHeader([
    ["ticket", meta.ticket],
    ["author", meta.author],
    ["data_owner", meta.dataOwner],
    ["environments", meta.environments],
    ["expected_rows", String(meta.expectedRows)],
    ["source", meta.source],
    ["runner", "demosdfx"],
    ["requires_migration", meta.requiresMigration],
    ["reverse", reverseFileName],
  ]);

  const reverseHeader = formatHeader([
    ["ticket", meta.ticket],
    ["author", meta.author],
    ["data_owner", meta.dataOwner],
    ["environments", meta.environments],
    ["expected_rows", String(meta.expectedRows)],
    ["source", `Reverse of ${forwardFileName}`],
    ["runner", "demosdfx"],
    ["requires_migration", meta.requiresMigration],
    ["reverse", "none"],
    ["reverses", forwardFileName],
  ]);

  const forwardEvidence = renderEvidenceSelect(reversals, "forward");
  const reverseEvidence = renderEvidenceSelect(reversals, "reverse");

  const forwardBody =
    forwardSlices.length === 1 &&
    historyGuardTables.length === 0 &&
    reversals.length === 1 &&
    reversals[0].kind === "literal-update-swap"
      ? wrapSingleStatementCte(forwardSlices[0], forwardEvidence)
      : wrapDoBlock(forwardSlices, {
        expectedRows: meta.expectedRows,
        evidenceSql: forwardEvidence,
        historyGuardTables,
      });

  const usesHistoryReversal = reversals.some((strategy) => strategy.kind.startsWith("history-"));
  const reverseStatements = renderReversalStatements(reversals);
  const reverseBody =
    reversals.length === 1 &&
    reversals[0].kind === "literal-update-swap" &&
    reverseStatements.length === 1
      ? wrapSingleStatementCte(reverseStatements[0], reverseEvidence)
      : wrapDoBlock(reverseStatements, {
        expectedRows: meta.expectedRows,
        evidenceSql: reverseEvidence,
        lookupAppliedAtForFile: usesHistoryReversal ? forwardFileName : undefined,
      });

  return {
    forwardSql: `${forwardHeader}\n\n${forwardBody}\n`,
    reverseSql: `${reverseHeader}\n\n${reverseBody}\n`,
  };
}
