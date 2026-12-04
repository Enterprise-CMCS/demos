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

function renderLiteralUpdateSwap(
  strategy: Extract<ReversalStrategy, { kind: "literal-update-swap" }>,
): string {
  const setClauses = Object.entries(strategy.restoreSet).map(
    ([col, priorLiteral]) => `${formatIdentifier(col)} = ${priorLiteral}`,
  );

  const wherePredicates: string[] = [];
  const seenWhereCols = new Set<string>();

  for (const [pkCol, pkLiteral] of Object.entries(strategy.pkPredicates)) {
    wherePredicates.push(formatWherePredicate(pkCol, pkLiteral));
    seenWhereCols.add(pkCol);
  }
  for (const [col, currentLiteral] of Object.entries(strategy.matchCurrent)) {
    if (!seenWhereCols.has(col)) {
      wherePredicates.push(formatWherePredicate(col, currentLiteral));
      seenWhereCols.add(col);
    }
  }

  return [
    `UPDATE ${formatIdentifier(strategy.schema)}.${formatIdentifier(strategy.table)}`,
    `SET ${setClauses.join(", ")}`,
    `WHERE ${wherePredicates.join(" AND ")}`,
  ].join("\n");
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

function wrapSingleStatementCte(dmlSql: string): string {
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
    "SELECT rows_affected FROM pg_temp.data_fix_result;",
  ].join("\n");
}

function wrapDoBlock(statements: string[], expectedRows: number): string {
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
    "SELECT rows_affected FROM pg_temp.data_fix_result;",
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

  const forwardBody =
    forwardSlices.length === 1 && historyGuardTables.length === 0
      ? wrapSingleStatementCte(forwardSlices[0])
      : wrapDoBlock(forwardSlices, meta.expectedRows);

  const reverseStatements = renderReversalStatements(reversals);
  const reverseBody =
    reversals.length === 1 && reversals[0].kind === "literal-update-swap" && reverseStatements.length === 1
      ? wrapSingleStatementCte(reverseStatements[0])
      : wrapDoBlock(reverseStatements, meta.expectedRows);

  return {
    forwardSql: `${forwardHeader}\n\n${forwardBody}\n`,
    reverseSql: `${reverseHeader}\n\n${reverseBody}\n`,
  };
}
