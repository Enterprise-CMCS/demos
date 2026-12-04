import { hasSqlDetails, parse, parsePlPgSQL, parseSync } from "libpg-query";
import type { ColumnRef, FuncCall, Node, ParseResult, SelectStmt } from "@pgsql/types";

export type DataFixRunner = "demosdfx" | "psql";

export type DataFixHeader = {
  ticket: string;
  author: string;
  dataOwner: string;
  environments: string[];
  expectedRows: number;
  source: string;
  reverse?: string;
  reverses?: string;
  override?: string;
  mappingSha256?: string;
  runner: DataFixRunner;
  requiresMigration?: string;
};

const HEADER_LINE = /^--\s*([a-z][a-z0-9_]*)\s*:\s*(.*?)\s*$/;
const PLACEHOLDER = /<[^>]*>/;
const SQL_FILE_NAME = /^[^/\\]+\.sql$/;
const FOLDER_NAME = /^[^/\\]+$/;

const REQUIRED_KEYS = ["ticket", "author", "data_owner", "environments", "expected_rows", "source", "reverse"];
const HEADER_KEYS = [...REQUIRED_KEYS, "override", "mapping_sha256", "reverses", "runner", "requires_migration"];

const DO_BODY_STATEMENTS: Record<string, string> = {
  SelectStmt: "SELECT",
  InsertStmt: "INSERT",
  UpdateStmt: "UPDATE",
  DeleteStmt: "DELETE",
};
// Besides these, only CREATE TEMPORARY TABLE data_fix_result is allowed at the top level
const TOP_LEVEL_STATEMENTS: Record<string, string> = { DoStmt: "DO", ...DO_BODY_STATEMENTS };

// Readable names for rejected parser node types; any other type is reported by its node name
const REJECTED_STATEMENTS: Record<string, string> = {
  TransactionStmt: "transaction control (BEGIN, COMMIT, ROLLBACK, SAVEPOINT)",
  VariableSetStmt: "SET/RESET",
  AlterTableStmt: "ALTER TABLE",
  DropStmt: "DROP",
  TruncateStmt: "TRUNCATE",
  GrantStmt: "GRANT/REVOKE",
  CopyStmt: "COPY",
  CreateStmt: "CREATE TABLE",
  CreateFunctionStmt: "CREATE FUNCTION",
  LockStmt: "LOCK",
};

// Checked in every string the parser returns: DO bodies, string literals and names
export const BANNED_STRINGS: [RegExp, string][] = [
  [/\bset_config\b/i, "set_config"],
  [/\breset\s+role\b|\bset\s+(?:local|session)\s+role\b|\bset\s+role\b(?!\s*=)/i, "SET ROLE / RESET ROLE"],
  [/\bsession\s+authorization\b/i, "SESSION AUTHORIZATION"],
  [
    /\b(?:set|reset)\s+(?:(?:local|session)\s+)?(?:lock_timeout|statement_timeout|idle_in_transaction_session_timeout|transaction_timeout|all)\b/i,
    "changing the runner's timeouts",
  ],
];

export function findBannedStrings(values: Iterable<string>): string[] {
  const list = Array.isArray(values) ? values : [...values];
  const matched: string[] = [];
  for (const [pattern, label] of BANNED_STRINGS) {
    if (list.some((value) => pattern.test(value))) {
      matched.push(label);
    }
  }
  return matched;
}

function ensure(condition: boolean, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

export function parseHeader(sql: string): DataFixHeader {
  const values = new Map<string, string>();
  for (const line of sql.split(/\r?\n/)) {
    const match = HEADER_LINE.exec(line);
    if (!match) {
      break;
    }
    const [, key, value] = match;
    ensure(HEADER_KEYS.includes(key), `unknown header field ${key}`);
    ensure(!values.has(key), `duplicate header field ${key}`);
    ensure(value !== "", `header field ${key} is empty`);
    ensure(!PLACEHOLDER.test(value), `header field ${key} still has a placeholder`);
    values.set(key, value);
  }

  for (const key of REQUIRED_KEYS) {
    ensure(values.has(key), `missing header field ${key}`);
  }

  const runner = values.get("runner") ?? "psql";
  ensure(runner === "demosdfx" || runner === "psql", `runner must be demosdfx or psql, not ${runner}`);

  const expectedRowsRaw = values.get("expected_rows")!;
  ensure(/^\d+$/.test(expectedRowsRaw), "expected_rows must be a non-negative integer");

  const environments = values.get("environments")!.split(",").map((env) => env.trim()).filter((env) => env !== "");
  ensure(environments.length > 0, "environments must list at least one environment");

  const reverseRaw = values.get("reverse")!;
  const reverses = values.get("reverses");
  const reverse = reverseRaw === "none" ? undefined : reverseRaw;
  if (reverse === undefined) {
    ensure(reverses !== undefined, "reverse: none requires reverses: <forward fix file>");
  } else {
    ensure(SQL_FILE_NAME.test(reverse), "reverse must be none or a .sql file name");
    ensure(reverses === undefined, "reverses is only allowed with reverse: none");
  }
  ensure(reverses === undefined || SQL_FILE_NAME.test(reverses), "reverses must be a .sql file name");

  const requiresMigration = values.get("requires_migration");
  ensure(runner !== "demosdfx" || requiresMigration !== undefined, "runner: demosdfx files require requires_migration");
  ensure(
    requiresMigration === undefined || FOLDER_NAME.test(requiresMigration),
    "requires_migration must be a migration folder name",
  );

  return {
    ticket: values.get("ticket")!,
    author: values.get("author")!,
    dataOwner: values.get("data_owner")!,
    environments,
    expectedRows: Number(expectedRowsRaw),
    source: values.get("source")!,
    reverse,
    reverses,
    override: values.get("override"),
    mappingSha256: values.get("mapping_sha256"),
    runner,
    requiresMigration,
  };
}

export function lintReversePairs(headers: Map<string, DataFixHeader>): Map<string, string[]> {
  const problems = new Map<string, string[]>();
  const addProblem = (fileName: string, problem: string) => {
    problems.set(fileName, [...(problems.get(fileName) ?? []), problem]);
  };

  for (const [fileName, header] of headers) {
    if (header.reverse !== undefined) {
      const reverseHeader = headers.get(header.reverse);
      if (reverseHeader !== undefined && reverseHeader.reverses !== fileName) {
        addProblem(fileName, `reverse file ${header.reverse} must declare reverses: ${fileName}`);
      }
    }
    if (header.reverses !== undefined) {
      const forwardHeader = headers.get(header.reverses);
      if (forwardHeader !== undefined && forwardHeader.reverse !== fileName) {
        addProblem(fileName, `reverses file ${header.reverses} must declare reverse: ${fileName}`);
      }
    }
  }

  return problems;
}

function walk(node: unknown, visit: (key: string, value: unknown) => void): void {
  if (Array.isArray(node)) {
    node.forEach((child) => walk(child, visit));
  } else if (node !== null && typeof node === "object") {
    for (const [key, value] of Object.entries(node)) {
      visit(key, value);
      walk(value, visit);
    }
  }
}

// Collects every string value in the parse tree; comments never reach it
function stringValues(node: unknown): string[] {
  const values: string[] = [];
  walk(node, (key, value) => {
    if (key === "sval" && typeof value === "string") {
      values.push(value);
    }
  });
  return values;
}

function statementsOf(result: ParseResult): Node[] {
  return (result.stmts ?? []).flatMap(({ stmt }) => stmt ?? []);
}

// The readable name of the statement's type when it is not in `allowed`
function rejectedStatement(statement: Node, allowed: Record<string, string>): string | undefined {
  const [type] = Object.keys(statement);
  if (type === "SelectStmt") {
    let createsTable = false;
    walk(statement, (key, value) => {
      if (key === "intoClause" && value !== null && value !== undefined) {
        createsTable = true;
      }
    });
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    if (createsTable) {
      return "SELECT INTO";
    }
  }
  return Object.hasOwn(allowed, type) ? undefined : (REJECTED_STATEMENTS[type] ?? type);
}

function isPlpgsqlDo(statement: Node): boolean {
  if (!("DoStmt" in statement)) {
    return false;
  }
  const language = statement.DoStmt.args?.find((arg) => "DefElem" in arg && arg.DefElem.defname === "language");
  return language === undefined || stringValues(language)[0] === "plpgsql";
}

type DoBodyLintResult = { problems: string[]; strings: string[] };

async function lintDoBodies(sql: string): Promise<DoBodyLintResult> {
  const problems: string[] = [];
  const strings: string[] = [];
  try {
    walk(await parsePlPgSQL(sql), (key, value) => {
      if (["PLpgSQL_stmt_dynexecute", "PLpgSQL_stmt_dynfors", "dynquery"].includes(key)) {
        problems.push("EXECUTE is not allowed in DO blocks");
      }
      if (key === "PLpgSQL_stmt_commit" || key === "PLpgSQL_stmt_rollback") {
        problems.push("transaction control (COMMIT, ROLLBACK) is not allowed in DO blocks");
      }
      if (key === "PLpgSQL_expr") {
        // A node without these fields throws and is reported as a parse problem
        const { query, parseMode } = value as { query: string; parseMode?: number };
        const embedded = parseMode === 0 ? query : `SELECT ${query.replace(":=", "=")}`;
        for (const stmt of statementsOf(parseSync(embedded))) {
          strings.push(...stringValues(stmt));
          const rejected = rejectedStatement(stmt, DO_BODY_STATEMENTS);
          if (rejected !== undefined) {
            problems.push(
              `${rejected} is not allowed in DO blocks; use only ${Object.values(DO_BODY_STATEMENTS).join(", ")}`,
            );
          }
        }
      }
    });
  } catch (error) {
    return { problems: [parseError(sql, error)], strings };
  }
  return { problems, strings };
}

function isDataFixResultTable(node: Node): boolean {
  if (!("CreateStmt" in node)) {
    return false;
  }
  const { relation } = node.CreateStmt;
  return relation?.relname === "data_fix_result" && relation.relpersistence === "t";
}

function parseError(sql: string, error: unknown): string {
  const position = hasSqlDetails(error) ? error.sqlDetails!.cursorPosition : undefined;
  const line = position === undefined ? "" : ` on line ${sql.slice(0, position).split("\n").length}`;
  const metaCommandHint =
    position !== undefined && sql.slice(Math.max(0, position - 1), position + 1).includes("\\")
      ? " (psql meta-commands are not allowed)"
      : "";
  const message = error instanceof Error ? error.message : JSON.stringify(error);
  return `SQL does not parse${line}${metaCommandHint}: ${message}`;
}

const AGGREGATE_FUNCTIONS = new Set([
  "count",
  "sum",
  "avg",
  "min",
  "max",
  "bool_and",
  "bool_or",
  "every",
  "bit_and",
  "bit_or",
  "string_agg",
  "array_agg",
  "json_agg",
  "jsonb_agg",
]);

type EvidenceSelectAnalysis = {
  hasDemosApp: boolean;
  hasAggregate: boolean;
  allTargetsSafe: boolean;
};

type EvidenceExprContext = {
  dataFixResultAliases: Set<string>;
  hasDirectDemosAppFrom: boolean;
  groupByKeys: Set<string>;
};

type EvidenceExprResult = {
  safe: boolean;
  hasAggregate: boolean;
  hasDemosApp: boolean;
};

function stripLocations(node: unknown): unknown {
  if (Array.isArray(node)) {
    return node.map(stripLocations);
  }
  if (node !== null && typeof node === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(node)) {
      if (key !== "location") {
        out[key] = stripLocations(value);
      }
    }
    return out;
  }
  return node;
}

function canonicalAst(node: unknown): string {
  return JSON.stringify(stripLocations(node));
}

function containsStar(node: unknown): boolean {
  let found = false;
  walk(node, (key) => {
    if (key === "A_Star") {
      found = true;
    }
  });
  return found;
}

function referencesDemosApp(node: unknown): boolean {
  let found = false;
  walk(node, (key, value) => {
    if (key === "RangeVar" && value !== null && typeof value === "object") {
      if ((value as { schemaname?: string }).schemaname === "demos_app") {
        found = true;
      }
    }
  });
  return found;
}

function collectFromRelations(nodes: Node[] | undefined): {
  dataFixResultAliases: Set<string>;
  hasDirectDemosAppFrom: boolean;
} {
  const dataFixResultAliases = new Set<string>();
  let hasDirectDemosAppFrom = false;
  const visitFrom = (node: Node | undefined) => {
    if (node === undefined) {
      return;
    }
    if ("RangeVar" in node) {
      const rv = node.RangeVar;
      if (rv.schemaname === "demos_app") {
        hasDirectDemosAppFrom = true;
      }
      if (rv.relname === "data_fix_result" && (rv.schemaname === undefined || rv.schemaname === "pg_temp")) {
        dataFixResultAliases.add(rv.alias?.aliasname ?? "data_fix_result");
      }
    } else if ("JoinExpr" in node) {
      visitFrom(node.JoinExpr.larg);
      visitFrom(node.JoinExpr.rarg);
    }
  };
  for (const node of nodes ?? []) {
    visitFrom(node);
  }
  return { dataFixResultAliases, hasDirectDemosAppFrom };
}

function isAggregateFuncCall(funcCall: FuncCall): boolean {
  if (funcCall.over !== undefined) {
    return false;
  }
  if (funcCall.agg_star === true) {
    return true;
  }
  const parts = (funcCall.funcname ?? [])
    .map((part) => ("String" in part ? part.String.sval?.toLowerCase() : undefined))
    .filter((part): part is string => part !== undefined);
  if (parts.length === 1) {
    return AGGREGATE_FUNCTIONS.has(parts[0]);
  }
  if (parts.length === 2 && parts[0] === "pg_catalog") {
    return AGGREGATE_FUNCTIONS.has(parts[1]);
  }
  return false;
}

function isDataFixResultRowsAffected(columnRef: ColumnRef, ctx: EvidenceExprContext): boolean {
  const fields = columnRef.fields ?? [];
  if (fields.some((field) => "A_Star" in field)) {
    return false;
  }
  const names = fields
    .map((field) => ("String" in field ? field.String.sval : undefined))
    .filter((name): name is string => name !== undefined);
  if (names.length === 1) {
    return names[0] === "rows_affected" && ctx.dataFixResultAliases.size > 0 && !ctx.hasDirectDemosAppFrom;
  }
  if (names.length === 2) {
    return names[1] === "rows_affected" && ctx.dataFixResultAliases.has(names[0]);
  }
  return false;
}

function combineExprResults(nodes: (Node | undefined)[], ctx: EvidenceExprContext): EvidenceExprResult {
  let safe = true;
  let hasAggregate = false;
  let hasDemosApp = false;
  for (const child of nodes) {
    if (child === undefined) {
      continue;
    }
    const res = inspectEvidenceExpr(child, ctx);
    safe &&= res.safe;
    hasAggregate ||= res.hasAggregate;
    hasDemosApp ||= res.hasDemosApp;
  }
  return { safe, hasAggregate, hasDemosApp };
}

function inspectEvidenceExpr(node: Node, ctx: EvidenceExprContext): EvidenceExprResult {
  if (ctx.groupByKeys.has(canonicalAst(node)) && !containsStar(node)) {
    return { safe: true, hasAggregate: false, hasDemosApp: false };
  }
  if ("A_Const" in node || "ParamRef" in node || "SQLValueFunction" in node) {
    return { safe: true, hasAggregate: false, hasDemosApp: false };
  }
  if ("ColumnRef" in node) {
    return {
      safe: isDataFixResultRowsAffected(node.ColumnRef, ctx),
      hasAggregate: false,
      hasDemosApp: false,
    };
  }
  if ("FuncCall" in node) {
    if (node.FuncCall.over !== undefined) {
      return { safe: false, hasAggregate: false, hasDemosApp: false };
    }
    if (isAggregateFuncCall(node.FuncCall)) {
      return { safe: true, hasAggregate: true, hasDemosApp: false };
    }
    return combineExprResults(node.FuncCall.args ?? [], ctx);
  }
  if ("SubLink" in node) {
    const { subLinkType, subselect } = node.SubLink;
    if (subLinkType !== "EXPR_SUBLINK" || subselect === undefined || !("SelectStmt" in subselect)) {
      return { safe: false, hasAggregate: false, hasDemosApp: false };
    }
    const sub = analyzeEvidenceSelect(subselect.SelectStmt);
    return {
      safe: sub.allTargetsSafe && sub.hasAggregate,
      hasAggregate: sub.hasAggregate,
      hasDemosApp: sub.hasDemosApp,
    };
  }
  if ("TypeCast" in node) {
    return node.TypeCast.arg ? inspectEvidenceExpr(node.TypeCast.arg, ctx) : { safe: false, hasAggregate: false, hasDemosApp: false };
  }
  if ("A_Expr" in node) {
    return combineExprResults([node.A_Expr.lexpr, node.A_Expr.rexpr], ctx);
  }
  if ("BoolExpr" in node) {
    return combineExprResults(node.BoolExpr.args ?? [], ctx);
  }
  if ("NullTest" in node) {
    return node.NullTest.arg ? inspectEvidenceExpr(node.NullTest.arg, ctx) : { safe: false, hasAggregate: false, hasDemosApp: false };
  }
  if ("BooleanTest" in node) {
    return node.BooleanTest.arg
      ? inspectEvidenceExpr(node.BooleanTest.arg, ctx)
      : { safe: false, hasAggregate: false, hasDemosApp: false };
  }
  if ("CoalesceExpr" in node) {
    return combineExprResults(node.CoalesceExpr.args ?? [], ctx);
  }
  if ("MinMaxExpr" in node) {
    return combineExprResults(node.MinMaxExpr.args ?? [], ctx);
  }
  if ("CaseExpr" in node) {
    const children: (Node | undefined)[] = [node.CaseExpr.arg, node.CaseExpr.defresult];
    for (const whenNode of node.CaseExpr.args ?? []) {
      if ("CaseWhen" in whenNode) {
        children.push(whenNode.CaseWhen.expr, whenNode.CaseWhen.result);
      } else {
        return { safe: false, hasAggregate: false, hasDemosApp: false };
      }
    }
    return combineExprResults(children, ctx);
  }
  return { safe: false, hasAggregate: false, hasDemosApp: false };
}

function analyzeEvidenceSelect(select: SelectStmt): EvidenceSelectAnalysis {
  if (select.larg !== undefined || select.rarg !== undefined) {
    if (select.larg === undefined || select.rarg === undefined) {
      return { hasDemosApp: false, hasAggregate: false, allTargetsSafe: false };
    }
    const left = analyzeEvidenceSelect(select.larg);
    const right = analyzeEvidenceSelect(select.rarg);
    return {
      hasDemosApp: left.hasDemosApp || right.hasDemosApp,
      hasAggregate: left.hasAggregate || right.hasAggregate,
      allTargetsSafe: left.allTargetsSafe && right.allTargetsSafe,
    };
  }
  if (select.valuesLists !== undefined && select.valuesLists.length > 0) {
    return { hasDemosApp: false, hasAggregate: false, allTargetsSafe: false };
  }

  const targets = select.targetList ?? [];
  if (targets.length === 0) {
    return { hasDemosApp: false, hasAggregate: false, allTargetsSafe: false };
  }

  const { dataFixResultAliases, hasDirectDemosAppFrom } = collectFromRelations(select.fromClause);
  const groupByKeys = new Set<string>();
  const groupByPositions = new Set<number>();
  for (const item of select.groupClause ?? []) {
    if ("A_Const" in item && item.A_Const.ival?.ival !== undefined) {
      groupByPositions.add(item.A_Const.ival.ival);
    } else {
      groupByKeys.add(canonicalAst(item));
    }
  }
  const ctx: EvidenceExprContext = { dataFixResultAliases, hasDirectDemosAppFrom, groupByKeys };

  let hasDemosApp = referencesDemosApp([select.fromClause, select.whereClause, select.withClause]);
  let hasAggregate = false;
  let allTargetsSafe = true;

  for (let index = 0; index < targets.length; index += 1) {
    const target = targets[index];
    if (!("ResTarget" in target) || target.ResTarget.val === undefined) {
      allTargetsSafe = false;
      continue;
    }
    if (groupByPositions.has(index + 1) && !containsStar(target.ResTarget.val)) {
      continue;
    }
    const res = inspectEvidenceExpr(target.ResTarget.val, ctx);
    allTargetsSafe &&= res.safe;
    hasAggregate ||= res.hasAggregate;
    hasDemosApp ||= res.hasDemosApp;
  }

  return { hasDemosApp, hasAggregate, allTargetsSafe };
}

function lintEvidenceSelect(select: SelectStmt): string[] {
  const analysis = analyzeEvidenceSelect(select);
  const problems: string[] = [];
  if (!analysis.hasDemosApp) {
    problems.push("aggregate evidence SELECT must query at least one demos_app table");
  }
  if (!analysis.hasAggregate) {
    problems.push("aggregate evidence SELECT must include at least one aggregate expression");
  }
  if (!analysis.allTargetsSafe) {
    problems.push("aggregate evidence SELECT must not return unaggregated columns");
  }
  return problems;
}

async function lintDemosdfxBody(sql: string): Promise<string[]> {
  let statements: Node[];
  try {
    statements = statementsOf(await parse(sql));
  } catch (error) {
    return [parseError(sql, error)];
  }

  const problems: string[] = [];
  const strings: string[] = [];
  for (const stmt of statements) {
    const rejected = rejectedStatement(stmt, TOP_LEVEL_STATEMENTS);
    if (rejected !== undefined && !isDataFixResultTable(stmt)) {
      problems.push(
        `top-level ${rejected} is not allowed; use only ${Object.values(TOP_LEVEL_STATEMENTS).join(", ")} and CREATE TEMPORARY TABLE data_fix_result`,
      );
    }
    if (!("DoStmt" in stmt)) {
      strings.push(...stringValues(stmt));
    } else if (!isPlpgsqlDo(stmt)) {
      problems.push("DO blocks must use PL/pgSQL to be linted");
    }
  }
  const doBodyLint = await lintDoBodies(sql);
  problems.push(...doBodyLint.problems);
  strings.push(...doBodyLint.strings);
  for (const label of findBannedStrings(strings)) {
    problems.push(`${label} is not allowed anywhere in the file`);
  }
  if (!statements.some(isDataFixResultTable)) {
    problems.push("missing CREATE TEMPORARY TABLE data_fix_result");
  }
  const lastStatement = statements.at(-1);
  if (lastStatement === undefined || !("SelectStmt" in lastStatement)) {
    problems.push("data fix body must end with an aggregate evidence SELECT");
  } else {
    problems.push(...lintEvidenceSelect(lastStatement.SelectStmt));
  }
  return [...new Set(problems)];
}

export async function lintFile(fileName: string, sql: string, dir: string[], migrations: string[]): Promise<string[]> {
  let header: DataFixHeader;
  try {
    header = parseHeader(sql);
  } catch (error) {
    return [(error as Error).message];
  }

  const problems: string[] = [];
  for (const [key, target] of [["reverse", header.reverse], ["reverses", header.reverses]]) {
    if (target === undefined) {
      continue;
    }
    if (target === fileName) {
      problems.push(`${key} must name a different file`);
    } else if (!dir.includes(target)) {
      problems.push(`${key} file ${target} not found`);
    }
  }
  if (header.runner === "demosdfx") {
    if (header.override !== undefined) {
      problems.push("override is not supported for runner: demosdfx files");
    }
    if (header.requiresMigration !== undefined && !migrations.includes(header.requiresMigration)) {
      problems.push(`requires_migration ${header.requiresMigration} is not a folder in server/src/model/migrations`);
    }
    problems.push(...(await lintDemosdfxBody(sql)));
  }
  return problems;
}
