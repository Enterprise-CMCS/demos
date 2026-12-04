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
    { alias: string; schema: string; table: string; predicates: string[] }
  >();

  const addPredicate = (
    schema: string,
    table: string,
    suffix: string,
    predicate: string,
  ): void => {
    const key = `${schema}.${table}:${suffix}`;
    const existing = grouped.get(key);
    if (existing) {
      if (!existing.predicates.includes(predicate)) {
        existing.predicates.push(predicate);
      }
      return;
    }
    grouped.set(key, {
      alias: formatIdentifier(`${table}_${suffix}`),
      schema,
      table,
      predicates: [predicate],
    });
  };

  for (const strategy of reversals) {
    if (strategy.kind === "literal-update-swap") {
      const expectedValues =
        direction === "forward" ? strategy.matchCurrent : strategy.restoreSet;
      addPredicate(
        strategy.schema,
        strategy.table,
        "matching_rows",
        formatRowPredicates(strategy.pkPredicates, expectedValues),
      );
    } else if (strategy.kind === "fk-ordered-delete") {
      for (const pkTuple of strategy.pkTuples) {
        addPredicate(
          strategy.schema,
          strategy.table,
          "present_rows",
          formatRowPredicates(pkTuple, {}),
        );
      }
    } else {
      throw new Error(`reversal strategy "${strategy.kind}" is not yet supported by emitSqlPair`);
    }
  }

  const metrics: EvidenceMetric[] = [...grouped.values()].map((entry) => ({
    alias: entry.alias,
    schema: entry.schema,
    table: entry.table,
    whereClause: joinOrPredicates(entry.predicates),
  }));

  if (metrics.length === 1) {
    const [metric] = metrics;
    return [
      `SELECT count(*) AS ${metric.alias}`,
      `FROM ${formatIdentifier(metric.schema)}.${formatIdentifier(metric.table)}`,
      `WHERE ${metric.whereClause};`,
    ].join("\n");
  }

  const subqueries = metrics.map(
    (metric) =>
      `  (SELECT count(*) FROM ${formatIdentifier(metric.schema)}.${formatIdentifier(metric.table)} WHERE ${metric.whereClause}) AS ${metric.alias}`,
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

function renderReversalStatements(reversals: ReversalStrategy[]): string[] {
  const statements: string[] = [];
  for (const strategy of reversals) {
    if (strategy.kind === "literal-update-swap") {
      statements.push(renderLiteralUpdateSwap(strategy));
    } else if (strategy.kind === "fk-ordered-delete") {
      statements.push(...renderFkOrderedDelete(strategy));
    } else {
      throw new Error(`reversal strategy "${strategy.kind}" is not yet supported by emitSqlPair`);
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

function wrapDoBlock(
  statements: string[],
  expectedRows: number,
  evidenceSql: string,
): string {
  const tag = pickDollarTag(statements);
  const statementBlocks = statements.map((stmtSql) =>
    [
      `${indentBlock(stmtSql, "  ")};`,
      "  GET DIAGNOSTICS v_rows = ROW_COUNT;",
      "  v_total_rows := v_total_rows + v_rows;",
    ].join("\n"),
  );

  return [
    "CREATE TEMPORARY TABLE data_fix_result (rows_affected INT) ON COMMIT DROP;",
    "",
    `DO ${tag}`,
    "DECLARE",
    "  v_rows INT;",
    "  v_total_rows INT := 0;",
    "BEGIN",
    statementBlocks.join("\n\n"),
    "",
    `  IF v_total_rows <> ${expectedRows} THEN`,
    `    RAISE EXCEPTION 'Expected % rows affected, got %', ${expectedRows}, v_total_rows;`,
    "  END IF;",
    "",
    "  INSERT INTO pg_temp.data_fix_result (rows_affected) VALUES (v_total_rows);",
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
      : wrapDoBlock(forwardSlices, meta.expectedRows, forwardEvidence);

  const reverseStatements = renderReversalStatements(reversals);
  const reverseBody =
    reversals.length === 1 &&
    reversals[0].kind === "literal-update-swap" &&
    reverseStatements.length === 1
      ? wrapSingleStatementCte(reverseStatements[0], reverseEvidence)
      : wrapDoBlock(reverseStatements, meta.expectedRows, reverseEvidence);

  return {
    forwardSql: `${forwardHeader}\n\n${forwardBody}\n`,
    reverseSql: `${reverseHeader}\n\n${reverseBody}\n`,
  };
}
