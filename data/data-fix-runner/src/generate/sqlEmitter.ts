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

function renderEvidenceSelect(
  strategy: Extract<ReversalStrategy, { kind: "literal-update-swap" }>,
  direction: "forward" | "reverse",
): string {
  const expectedValues = direction === "forward" ? strategy.matchCurrent : strategy.restoreSet;
  const whereClause = formatRowPredicates(strategy.pkPredicates, expectedValues);
  const alias = formatIdentifier(`${strategy.table}_matching_rows`);
  return [
    `SELECT count(*) AS ${alias}`,
    `FROM ${formatIdentifier(strategy.schema)}.${formatIdentifier(strategy.table)}`,
    `WHERE ${whereClause};`,
  ].join("\n");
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

export function emitSqlPair(plan: GenerationPlan): EmittedSqlPair {
  const { meta, forwardFileName, reverseFileName, forwardSlices, reversals } = plan;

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

  if (forwardSlices.length !== 1 || reversals.length !== 1 || reversals[0].kind !== "literal-update-swap") {
    throw new Error("only single-statement literal-update-swap plans are currently supported by emitSqlPair");
  }

  const forwardBody = wrapSingleStatementCte(
    forwardSlices[0],
    renderEvidenceSelect(reversals[0], "forward"),
  );
  const reverseBody = wrapSingleStatementCte(
    renderLiteralUpdateSwap(reversals[0]),
    renderEvidenceSelect(reversals[0], "reverse"),
  );

  return {
    forwardSql: `${forwardHeader}\n\n${forwardBody}\n`,
    reverseSql: `${reverseHeader}\n\n${reverseBody}\n`,
  };
}
