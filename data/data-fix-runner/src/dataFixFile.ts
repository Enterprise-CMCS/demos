import { hasSqlDetails, parse, parsePlPgSQL, parseSync } from "libpg-query";
import type { ColumnRef, FuncCall, InsertStmt, Node, ParseResult, RangeVar, SelectStmt, UpdateStmt } from "@pgsql/types";

export type DataFixRunner = "demosdfx" | "psql";

export type DataFixGuardCode = "empty_parent_insert" | "never_populated_update";

export interface DataFixGuardRecord {
  code: DataFixGuardCode;
  table: string;
  target: string;
  count: number;
}

const GUARD_TOKEN_REGEX =
  /^(empty_parent_insert|never_populated_update):(demos_app\.[a-z_][a-z0-9_]*)\(([a-z_][a-z0-9_]*(?:\+[a-z_][a-z0-9_]*)*)\)=(\d+)$/;

export function formatGuardToken(record: DataFixGuardRecord): string {
  return `${record.code}:${record.table}(${record.target})=${record.count}`;
}

export function parseGuardToken(raw: string): DataFixGuardRecord {
  const trimmed = raw.trim();
  const match = GUARD_TOKEN_REGEX.exec(trimmed);
  if (!match) {
    throw new Error(`allow_guards entry is invalid: ${trimmed || "<empty>"}`);
  }
  const [, code, table, target, countRaw] = match;
  const count = Number(countRaw);
  if (!Number.isSafeInteger(count) || count <= 0) {
    throw new Error(`allow_guards entry is invalid: ${trimmed}`);
  }
  return {
    code: code as DataFixGuardCode,
    table,
    target,
    count,
  };
}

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
  allowGuards: DataFixGuardRecord[];
};

const HEADER_LINE = /^--\s*([a-z][a-z0-9_]*)\s*:\s*(.*?)\s*$/;
export const PLACEHOLDER = /<[^>]*>/;
const SQL_FILE_NAME = /^[^/\\]+\.sql$/;
export const FOLDER_NAME = /^[^/\\]+$/;

const REQUIRED_KEYS = ["ticket", "author", "data_owner", "environments", "expected_rows", "source", "reverse"];
const HEADER_KEYS = [
  ...REQUIRED_KEYS,
  "override",
  "mapping_sha256",
  "reverses",
  "runner",
  "requires_migration",
  "allow_guards",
];

const LEGACY_UNGUARDED_FIXES = new Set([
  "20261112_DEMOS-3173_reference_material_insert.sql",
]);

const DO_BODY_STATEMENTS: Record<string, string> = {
  SelectStmt: "SELECT",
  InsertStmt: "INSERT",
  UpdateStmt: "UPDATE",
  DeleteStmt: "DELETE",
};
// Besides these, only CREATE TEMPORARY TABLE data_fix_result is allowed at the top level
const TOP_LEVEL_STATEMENTS: Record<string, string> = { DoStmt: "DO", ...DO_BODY_STATEMENTS };

// Readable names for rejected parser node types; any other type is reported by its node name
export const REJECTED_STATEMENTS: Record<string, string> = {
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

  const allowGuards: DataFixGuardRecord[] = [];
  const allowGuardsRaw = values.get("allow_guards");
  if (allowGuardsRaw !== undefined) {
    const seen = new Set<string>();
    for (const part of allowGuardsRaw.split(",")) {
      const record = parseGuardToken(part);
      const key = `${record.code}:${record.table}(${record.target})`;
      ensure(!seen.has(key), `duplicate allow_guards target: ${key}`);
      seen.add(key);
      allowGuards.push(record);
    }
  }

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
    allowGuards,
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
export function stringValues(node: unknown): string[] {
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

type DoBodyLintResult = { problems: string[]; strings: string[]; stmts: Node[] };

async function lintDoBodies(sql: string): Promise<DoBodyLintResult> {
  const problems: string[] = [];
  const strings: string[] = [];
  const stmts: Node[] = [];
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
          stmts.push(stmt);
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
    return { problems: [parseError(sql, error)], strings, stmts };
  }
  return { problems, strings, stmts };
}

function isDataFixResultTable(node: Node): boolean {
  if (!("CreateStmt" in node)) {
    return false;
  }
  const { relation } = node.CreateStmt;
  return relation?.relname === "data_fix_result" && relation.relpersistence === "t";
}

function isDataFixGuardTable(node: Node): boolean {
  if (!("CreateStmt" in node)) {
    return false;
  }
  const { relation } = node.CreateStmt;
  return relation?.relname === "data_fix_guard" && relation.relpersistence === "t";
}

const REQUIRED_GUARD_COLUMNS = ["code", "table_name", "target", "affected_rows"];

function hasValidDataFixGuardTable(statements: Node[]): boolean {
  return statements.some((stmt) => {
    if (!isDataFixGuardTable(stmt) || !("CreateStmt" in stmt)) {
      return false;
    }
    const cols = new Set<string>();
    for (const elt of stmt.CreateStmt.tableElts ?? []) {
      if ("ColumnDef" in elt && elt.ColumnDef.colname !== undefined) {
        cols.add(elt.ColumnDef.colname);
      }
    }
    return REQUIRED_GUARD_COLUMNS.every((col) => cols.has(col));
  });
}

function isTempContractTarget(rel: RangeVar | undefined, name: "data_fix_result" | "data_fix_guard"): boolean {
  return rel?.relname === name && (rel.schemaname === undefined || rel.schemaname === "pg_temp");
}

function isColumnRefNamed(node: Node | undefined, colName: string): boolean {
  if (node === undefined || !("ColumnRef" in node)) {
    return false;
  }
  const fields = node.ColumnRef.fields ?? [];
  if (fields.length === 0) {
    return false;
  }
  const last = fields.at(-1)!;
  return "String" in last && last.String.sval === colName;
}

function isNullConst(node: Node | undefined): boolean {
  return node !== undefined && "A_Const" in node && node.A_Const.isnull === true;
}

function collectAndConjuncts(whereClause: Node | undefined): Node[] {
  if (whereClause === undefined) {
    return [];
  }
  if ("BoolExpr" in whereClause && whereClause.BoolExpr.boolop === "AND_EXPR") {
    return (whereClause.BoolExpr.args ?? []).flatMap((arg) => collectAndConjuncts(arg));
  }
  return [whereClause];
}

function isColumnPinnedNonNull(whereClause: Node | undefined, colName: string): boolean {
  for (const conjunct of collectAndConjuncts(whereClause)) {
    if (
      "NullTest" in conjunct &&
      conjunct.NullTest.nulltesttype === "IS_NOT_NULL" &&
      isColumnRefNamed(conjunct.NullTest.arg, colName)
    ) {
      return true;
    }
    if ("A_Expr" in conjunct) {
      const expr = conjunct.A_Expr;
      if (expr.kind === "AEXPR_OP") {
        const op = (expr.name ?? []).map((n) => ("String" in n ? n.String.sval : undefined)).at(-1);
        if (op === "=") {
          if (isColumnRefNamed(expr.lexpr, colName) && expr.rexpr !== undefined && !isNullConst(expr.rexpr)) {
            return true;
          }
          if (isColumnRefNamed(expr.rexpr, colName) && expr.lexpr !== undefined && !isNullConst(expr.lexpr)) {
            return true;
          }
        }
      } else if (expr.kind === "AEXPR_IN" && isColumnRefNamed(expr.lexpr, colName)) {
        const items =
          expr.rexpr !== undefined && "List" in expr.rexpr ? (expr.rexpr.List.items ?? []) : [];
        if (items.length > 0 && !items.some((item) => isNullConst(item))) {
          return true;
        }
      }
    }
  }
  return false;
}

function lintGuardContract(statements: Node[], doStmts: Node[]): string[] {
  const allStatements = [...statements, ...doStmts];
  const insertStmts: InsertStmt[] = [];
  const updateStmts: UpdateStmt[] = [];
  walk(allStatements, (key, value) => {
    if (key === "InsertStmt" && value !== null && typeof value === "object") {
      insertStmts.push(value as InsertStmt);
    } else if (key === "UpdateStmt" && value !== null && typeof value === "object") {
      updateStmts.push(value as UpdateStmt);
    }
  });

  let requiresEmptyParentGuard = false;
  let requiresNeverPopulatedGuard = false;
  const guardInsertCodes = new Set<string>();

  for (const ins of insertStmts) {
    if (isTempContractTarget(ins.relation, "data_fix_guard")) {
      for (const s of stringValues(ins)) {
        guardInsertCodes.add(s);
      }
      continue;
    }
    if (isTempContractTarget(ins.relation, "data_fix_result")) {
      continue;
    }
    requiresEmptyParentGuard = true;
    if (ins.onConflictClause?.action === "ONCONFLICT_UPDATE") {
      requiresNeverPopulatedGuard = true;
    }
  }

  for (const upd of updateStmts) {
    const modifiedCols = (upd.targetList ?? [])
      .map((target) => ("ResTarget" in target ? target.ResTarget.name : undefined))
      .filter((name): name is string => name !== undefined && name !== "updated_at");
    if (modifiedCols.some((col) => !isColumnPinnedNonNull(upd.whereClause, col))) {
      requiresNeverPopulatedGuard = true;
    }
  }

  const problems: string[] = [];
  if (!requiresEmptyParentGuard && !requiresNeverPopulatedGuard) {
    return problems;
  }

  const hasGuardTable = hasValidDataFixGuardTable(statements);
  if (requiresEmptyParentGuard && (!hasGuardTable || !guardInsertCodes.has("empty_parent_insert"))) {
    problems.push(
      "INSERT/UPSERT fix must declare data_fix_guard and record empty_parent_insert checks (use demosdfx generate or runner: psql)",
    );
  }
  if (requiresNeverPopulatedGuard && (!hasGuardTable || !guardInsertCodes.has("never_populated_update"))) {
    problems.push(
      "UPDATE/UPSERT with unpinned columns must declare data_fix_guard and record never_populated_update checks (use demosdfx generate or runner: psql)",
    );
  }
  return problems;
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

const UNSAFE_EXPR: EvidenceExprResult = { safe: false, hasAggregate: false, hasDemosApp: false };
const SAFE_LITERAL_EXPR: EvidenceExprResult = { safe: true, hasAggregate: false, hasDemosApp: false };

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
  if (ctx.groupByKeys.size > 0 && ctx.groupByKeys.has(canonicalAst(node)) && !containsStar(node)) {
    return SAFE_LITERAL_EXPR;
  }
  if ("A_Const" in node || "ParamRef" in node || "SQLValueFunction" in node) {
    return SAFE_LITERAL_EXPR;
  }
  if ("ColumnRef" in node) {
    return isDataFixResultRowsAffected(node.ColumnRef, ctx) ? SAFE_LITERAL_EXPR : UNSAFE_EXPR;
  }
  if ("FuncCall" in node) {
    if (node.FuncCall.over !== undefined) {
      return UNSAFE_EXPR;
    }
    if (isAggregateFuncCall(node.FuncCall)) {
      return { safe: true, hasAggregate: true, hasDemosApp: false };
    }
    return combineExprResults(node.FuncCall.args ?? [], ctx);
  }
  if ("SubLink" in node) {
    const { subLinkType, subselect } = node.SubLink;
    if (subLinkType !== "EXPR_SUBLINK" || subselect === undefined || !("SelectStmt" in subselect)) {
      return UNSAFE_EXPR;
    }
    const sub = analyzeEvidenceSelect(subselect.SelectStmt);
    return {
      safe: sub.allTargetsSafe && sub.hasAggregate,
      hasAggregate: sub.hasAggregate,
      hasDemosApp: sub.hasDemosApp,
    };
  }
  if ("TypeCast" in node || "NullTest" in node || "BooleanTest" in node) {
    const arg = "TypeCast" in node
      ? node.TypeCast.arg
      : "NullTest" in node
        ? node.NullTest.arg
        : node.BooleanTest.arg;
    return arg ? inspectEvidenceExpr(arg, ctx) : UNSAFE_EXPR;
  }
  if ("A_Expr" in node) {
    return combineExprResults([node.A_Expr.lexpr, node.A_Expr.rexpr], ctx);
  }
  if ("BoolExpr" in node || "CoalesceExpr" in node || "MinMaxExpr" in node) {
    const args = "BoolExpr" in node
      ? node.BoolExpr.args
      : "CoalesceExpr" in node
        ? node.CoalesceExpr.args
        : node.MinMaxExpr.args;
    return combineExprResults(args ?? [], ctx);
  }
  if ("CaseExpr" in node) {
    const children: (Node | undefined)[] = [node.CaseExpr.arg, node.CaseExpr.defresult];
    for (const whenNode of node.CaseExpr.args ?? []) {
      if ("CaseWhen" in whenNode) {
        children.push(whenNode.CaseWhen.expr, whenNode.CaseWhen.result);
      } else {
        return UNSAFE_EXPR;
      }
    }
    return combineExprResults(children, ctx);
  }
  return UNSAFE_EXPR;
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

  let hasDemosApp =
    hasDirectDemosAppFrom ||
    referencesDemosApp([select.fromClause, select.whereClause, select.withClause]);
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

async function lintDemosdfxBody(
  sql: string,
  opts: { fileName: string; isReversal: boolean },
): Promise<string[]> {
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
    if (rejected !== undefined && !isDataFixResultTable(stmt) && !isDataFixGuardTable(stmt)) {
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
  if (!opts.isReversal && !LEGACY_UNGUARDED_FIXES.has(opts.fileName)) {
    problems.push(...lintGuardContract(statements, doBodyLint.stmts));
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
    problems.push(...(await lintDemosdfxBody(sql, { fileName, isReversal: header.reverses !== undefined })));
  }
  return problems;
}
