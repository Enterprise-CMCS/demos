import { formatSqlString } from "./sqlAnalyzer";
import type {
  EmittedSqlPair,
  GenerationPlan,
  HistoryReversalStrategy,
  ReversalStrategy,
} from "./types";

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

function assertNeverStrategy(strategy: never): never {
  const kind = (strategy as { kind?: unknown } | null | undefined)?.kind;
  throw new Error(`unsupported reversal strategy: ${String(kind ?? strategy)}`);
}

type HistoryRevisionType = "I" | "U" | "D";

const HISTORY_STRATEGY_SPECS: Record<
  Exclude<HistoryReversalStrategy["kind"], "history-restore-upsert">,
  Record<"forward" | "reverse", { revisionType: HistoryRevisionType; suffix: string }>
> = {
  "history-restore-delete": {
    forward: { revisionType: "D", suffix: "deleted_rows" },
    reverse: { revisionType: "I", suffix: "restored_rows" },
  },
  "history-restore-update": {
    forward: { revisionType: "U", suffix: "updated_rows" },
    reverse: { revisionType: "U", suffix: "restored_rows" },
  },
  "history-delete-inserted": {
    forward: { revisionType: "I", suffix: "inserted_rows" },
    reverse: { revisionType: "D", suffix: "deleted_rows" },
  },
};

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
    switch (strategy.kind) {
      case "literal-update-swap": {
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
        break;
      }
      case "fk-ordered-delete": {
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
        break;
      }
      case "history-restore-delete":
      case "history-restore-update":
      case "history-delete-inserted": {
        const { revisionType, suffix } = HISTORY_STRATEGY_SPECS[strategy.kind][direction];
        addMetric(
          `${strategy.schema}.${strategy.historyTable}:${revisionType}:${suffix}`,
          strategy.schema,
          strategy.historyTable,
          `${strategy.table}_${suffix}`,
          `count(*) FILTER (WHERE revision_type = '${revisionType}')`,
          "modified_at = CURRENT_TIMESTAMP",
        );
        break;
      }
      case "history-restore-upsert": {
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
        break;
      }
      default:
        assertNeverStrategy(strategy);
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
    `  AND history.revision_type = '${HISTORY_STRATEGY_SPECS[strategy.kind].forward.revisionType}'`,
  ].join("\n");
}

function formatPkMatch(pkColumns: string[], leftAlias: string, rightAlias: string): string {
  return pkColumns
    .map((pk) => {
      const id = formatIdentifier(pk);
      return `${leftAlias}.${id} = ${rightAlias}.${id}`;
    })
    .join(" AND ");
}

function renderHistoryRestoreUpdate(
  strategy: Extract<ReversalStrategy, { kind: "history-restore-update" }>,
): string {
  const schema = formatIdentifier(strategy.schema);
  const table = formatIdentifier(strategy.table);
  const historyTable = formatIdentifier(strategy.historyTable);
  const colsToRestore = strategy.setColumns;

  const setClauses = colsToRestore
    .map((col) => {
      const id = formatIdentifier(col);
      return `${id} = prev.${id}`;
    })
    .join(",\n    ");

  const curPkCols = strategy.pkColumns.map((pk) => `cur.${formatIdentifier(pk)}`).join(", ");
  const changedSelectCols = [
    curPkCols,
    "cur.revision_id AS first_revision_id",
    ...colsToRestore.map((col) => `cur.${formatIdentifier(col)}`),
  ].join(",\n    ");
  const prevSelectCols = colsToRestore.map((col) => `p.${formatIdentifier(col)}`).join(", ");
  const prevPkMatch = formatPkMatch(strategy.pkColumns, "p", "changed");
  const targetPkMatch = formatPkMatch(strategy.pkColumns, "target", "changed");
  const laterPkMatch = formatPkMatch(strategy.pkColumns, "later", "cur");
  const divergenceGuards = colsToRestore.map((col) => {
    const id = formatIdentifier(col);
    return `  AND target.${id} IS NOT DISTINCT FROM changed.${id}`;
  });

  return [
    `UPDATE ${schema}.${table} AS target`,
    `SET ${setClauses}`,
    "FROM (",
    `  SELECT DISTINCT ON (${curPkCols})`,
    `    ${changedSelectCols}`,
    `  FROM ${schema}.${historyTable} AS cur`,
    "  WHERE cur.modified_at = v_applied_at",
    `    AND cur.revision_type = '${HISTORY_STRATEGY_SPECS[strategy.kind].forward.revisionType}'`,
    "    AND NOT EXISTS (",
    "      SELECT 1",
    `      FROM ${schema}.${historyTable} AS later`,
    `      WHERE ${laterPkMatch}`,
    "        AND later.revision_id > cur.revision_id",
    "    )",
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
    ...divergenceGuards,
  ].join("\n");
}

function renderHistoryDeleteInserted(
  strategy: Extract<ReversalStrategy, { kind: "history-delete-inserted" }>,
): string {
  const schema = formatIdentifier(strategy.schema);
  const table = formatIdentifier(strategy.table);
  const historyTable = formatIdentifier(strategy.historyTable);
  const hPkCols = strategy.pkColumns.map((pk) => `h.${formatIdentifier(pk)}`).join(", ");
  const targetPkMatch = formatPkMatch(strategy.pkColumns, "target", "inserted");
  const laterPkMatch = formatPkMatch(strategy.pkColumns, "later", "h");

  return [
    `DELETE FROM ${schema}.${table} AS target`,
    "USING (",
    `  SELECT DISTINCT ${hPkCols}`,
    `  FROM ${schema}.${historyTable} AS h`,
    "  WHERE h.modified_at = v_applied_at",
    `    AND h.revision_type = '${HISTORY_STRATEGY_SPECS[strategy.kind].forward.revisionType}'`,
    "    AND NOT EXISTS (",
    "      SELECT 1",
    `      FROM ${schema}.${historyTable} AS later`,
    `      WHERE ${laterPkMatch}`,
    "        AND later.revision_id > h.revision_id",
    "    )",
    ") AS inserted",
    `WHERE ${targetPkMatch}`,
  ].join("\n");
}

interface DoBlockStatement {
  sql: string;
  historyGuardTable?: string;
  countRows?: boolean;
}

function renderHistoryRowLock(
  schemaName: string,
  tableName: string,
  historyTableName: string,
  pkColumns: string[],
  forwardRevisionType: "I" | "U",
): string {
  const schema = formatIdentifier(schemaName);
  const table = formatIdentifier(tableName);
  const historyTable = formatIdentifier(historyTableName);
  const hPkCols = pkColumns.map((pk) => `h.${formatIdentifier(pk)}`).join(", ");
  const candidatePkMatch = formatPkMatch(pkColumns, "target", "candidates");
  const targetPkOrder = pkColumns.map((pk) => `target.${formatIdentifier(pk)}`).join(", ");

  return [
    "PERFORM 1",
    `FROM ${schema}.${table} AS target`,
    "JOIN (",
    `  SELECT DISTINCT ${hPkCols}`,
    `  FROM ${schema}.${historyTable} AS h`,
    "  WHERE h.modified_at = v_applied_at",
    `    AND h.revision_type = '${forwardRevisionType}'`,
    ") AS candidates",
    `  ON ${candidatePkMatch}`,
    `ORDER BY ${targetPkOrder}`,
    "FOR UPDATE OF target",
  ].join("\n");
}

function renderHistoryDeleteWithLock(
  strategy: Extract<ReversalStrategy, { kind: "history-delete-inserted" }>,
): DoBlockStatement[] {
  return [
    {
      sql: renderHistoryRowLock(
        strategy.schema,
        strategy.table,
        strategy.historyTable,
        strategy.pkColumns,
        "I",
      ),
      countRows: false,
    },
    { sql: renderHistoryDeleteInserted(strategy) },
  ];
}

function renderHistoryUpdateWithLock(
  strategy: Extract<ReversalStrategy, { kind: "history-restore-update" }>,
): DoBlockStatement[] {
  return [
    {
      sql: renderHistoryRowLock(
        strategy.schema,
        strategy.table,
        strategy.historyTable,
        strategy.pkColumns,
        "U",
      ),
      countRows: false,
    },
    { sql: renderHistoryRestoreUpdate(strategy) },
  ];
}

function renderHistoryRestoreUpsert(
  strategy: Extract<ReversalStrategy, { kind: "history-restore-upsert" }>,
): DoBlockStatement[] {
  return [
    ...renderHistoryDeleteWithLock({
      kind: "history-delete-inserted",
      schema: strategy.schema,
      table: strategy.table,
      historyTable: strategy.historyTable,
      pkColumns: strategy.pkColumns,
    }),
    ...renderHistoryUpdateWithLock({
      kind: "history-restore-update",
      schema: strategy.schema,
      table: strategy.table,
      historyTable: strategy.historyTable,
      pkColumns: strategy.pkColumns,
      setColumns: strategy.setColumns,
    }),
  ];
}

function renderReversalStatements(reversals: ReversalStrategy[]): DoBlockStatement[] {
  const statements: DoBlockStatement[] = [];
  for (const strategy of reversals) {
    switch (strategy.kind) {
      case "literal-update-swap":
        statements.push({ sql: renderLiteralUpdateSwap(strategy) });
        break;
      case "fk-ordered-delete":
        statements.push(...renderFkOrderedDelete(strategy).map((sql) => ({ sql })));
        break;
      case "history-restore-delete":
        statements.push({ sql: renderHistoryRestoreDelete(strategy) });
        break;
      case "history-restore-update":
        statements.push(...renderHistoryUpdateWithLock(strategy));
        break;
      case "history-delete-inserted":
        statements.push(...renderHistoryDeleteWithLock(strategy));
        break;
      case "history-restore-upsert":
        statements.push(...renderHistoryRestoreUpsert(strategy));
        break;
      default:
        assertNeverStrategy(strategy);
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
  lookupAppliedAtForFile?: string;
}

function wrapDoBlock(statements: DoBlockStatement[], options: DoBlockOptions): string {
  const { expectedRows, evidenceSql, lookupAppliedAtForFile } = options;
  const tag = pickDollarTag(statements.map((stmt) => stmt.sql));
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

  for (const { sql: stmtSql, historyGuardTable, countRows = true } of statements) {
    if (!countRows) {
      bodySections.push(`${indentBlock(stmtSql, "  ")};`);
      continue;
    }
    const lines = [
      `${indentBlock(stmtSql, "  ")};`,
      "  GET DIAGNOSTICS v_rows = ROW_COUNT;",
      "  v_total_rows := v_total_rows + v_rows;",
    ];
    if (historyGuardTable) {
      const qualified = `demos_app.${formatIdentifier(historyGuardTable)}`;
      lines.push(
        "  IF v_rows > 0 AND NOT EXISTS (",
        `    SELECT 1 FROM ${qualified}`,
        "    WHERE modified_at = CURRENT_TIMESTAMP",
        "  ) THEN",
        `    RAISE EXCEPTION 'Expected history rows in ${qualified} at CURRENT_TIMESTAMP for reversal';`,
        "  END IF;",
      );
    }
    bodySections.push(lines.join("\n"));
  }

  bodySections.push(
    [
      `  IF v_total_rows <> ${expectedRows} THEN`,
      `    RAISE EXCEPTION 'Expected % rows affected, got %', ${expectedRows}, v_total_rows;`,
      "  END IF;",
    ].join("\n"),
  );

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
  const { meta, forwardFileName, reverseFileName, forwardStatements, reversals } = plan;

  const sharedHeaderPrefix: [string, string][] = [
    ["ticket", meta.ticket],
    ["author", meta.author],
    ["data_owner", meta.dataOwner],
    ["environments", meta.environments],
    ["expected_rows", String(meta.expectedRows)],
  ];
  const sharedHeaderRunner: [string, string][] = [
    ["runner", "demosdfx"],
    ["requires_migration", meta.requiresMigration],
  ];

  const forwardHeader = formatHeader([
    ...sharedHeaderPrefix,
    ["source", meta.source],
    ...sharedHeaderRunner,
    ["reverse", reverseFileName],
  ]);

  const reverseHeader = formatHeader([
    ...sharedHeaderPrefix,
    ["source", `Reverse of ${forwardFileName}`],
    ...sharedHeaderRunner,
    ["reverse", "none"],
    ["reverses", forwardFileName],
  ]);

  const forwardEvidence = renderEvidenceSelect(reversals, "forward");
  const reverseEvidence = renderEvidenceSelect(reversals, "reverse");
  const usesHistoryReversal = forwardStatements.some((stmt) => stmt.historyGuardTable !== undefined);

  const forwardBody =
    forwardStatements.length === 1 &&
    !usesHistoryReversal &&
    reversals.length === 1 &&
    reversals[0].kind === "literal-update-swap"
      ? wrapSingleStatementCte(forwardStatements[0].sql, forwardEvidence)
      : wrapDoBlock(forwardStatements, {
        expectedRows: meta.expectedRows,
        evidenceSql: forwardEvidence,
      });

  const reverseStatements = renderReversalStatements(reversals);
  const reverseBody =
    reversals.length === 1 && reversals[0].kind === "literal-update-swap"
      ? wrapSingleStatementCte(reverseStatements[0].sql, reverseEvidence)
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
