import { parse } from "libpg-query";
import type {
  A_Const,
  A_Expr,
  BoolExpr,
  ColumnRef,
  DeleteStmt,
  InsertStmt,
  Node,
  NullTest,
  RawStmt,
  ResTarget,
  TypeCast,
  TypeName,
  UpdateStmt,
} from "@pgsql/types";

import { REJECTED_STATEMENTS, findBannedStrings, stringValues } from "../dataFixFile";
import type {
  AnalyzedDeleteStatement,
  AnalyzedInsertStatement,
  AnalyzedStatement,
  AnalyzedUpdateStatement,
} from "./types";

const REJECTED_STATEMENT_LABELS: Record<string, string> = {
  ...REJECTED_STATEMENTS,
  DoStmt: "DO",
  SelectStmt: "SELECT",
};

const PG_CATALOG_TYPE_ALIASES: Record<string, string> = {
  bool: "boolean",
  int2: "smallint",
  int4: "integer",
  int8: "bigint",
  float4: "real",
  float8: "double precision",
  varchar: "varchar",
  bpchar: "char",
  timestamptz: "timestamptz",
  timestamp: "timestamp",
  timetz: "timetz",
  time: "time",
  numeric: "numeric",
  text: "text",
  date: "date",
  uuid: "uuid",
  json: "json",
  jsonb: "jsonb",
};

function hasPsqlMetaCommand(sql: string): boolean {
  return sql.split(/\r?\n/).some((line) => /^\s*\\[a-zA-Z!?]/.test(line));
}

function sliceStatement(sqlBuffer: Buffer, rawStmt: RawStmt, prevEnd: number): { slice: string; nextStart: number } {
  const stmtStart = rawStmt.stmt_location ?? 0;
  const start = Math.min(prevEnd, stmtStart);
  const len = rawStmt.stmt_len;
  const end = len !== undefined && len > 0 ? stmtStart + len : sqlBuffer.length;
  const rawSlice = sqlBuffer.subarray(start, end).toString("utf8");
  const slice = rawSlice.trim().replace(/;\s*$/, "").trim();
  const nextStart = len !== undefined && len > 0 ? Math.min(end + 1, sqlBuffer.length) : sqlBuffer.length;
  return { slice, nextStart };
}

function renderTypeName(typeName: TypeName): string | null {
  const names = (typeName.names ?? [])
    .map((node) => ("String" in node ? node.String.sval : undefined))
    .filter((name): name is string => name !== undefined);
  if (names.length === 0) {
    return null;
  }

  let baseType: string;
  if (names.length === 2 && names[0] === "pg_catalog") {
    baseType = PG_CATALOG_TYPE_ALIASES[names[1]] ?? names[1];
  } else {
    baseType = names.join(".");
  }

  if (typeName.typmods && typeName.typmods.length > 0) {
    const mods = typeName.typmods.map((mod) => renderStaticLiteral(mod));
    if (mods.some((mod) => mod === null)) {
      return null;
    }
    baseType = `${baseType}(${mods.join(", ")})`;
  }

  if (typeName.arrayBounds && typeName.arrayBounds.length > 0) {
    baseType = `${baseType}${"[]".repeat(typeName.arrayBounds.length)}`;
  }

  return baseType;
}

export function formatSqlString(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

function renderAConst(aConst: A_Const): string | null {
  if (aConst.isnull) {
    return "NULL";
  }
  if (aConst.sval !== undefined) {
    return formatSqlString(aConst.sval.sval ?? "");
  }
  if (aConst.ival !== undefined) {
    return String(aConst.ival.ival ?? 0);
  }
  if (aConst.fval !== undefined) {
    return aConst.fval.fval ?? null;
  }
  if (aConst.boolval !== undefined) {
    return aConst.boolval.boolval ? "true" : "false";
  }
  return null;
}

export function renderStaticLiteral(node: Node | undefined): string | null {
  if (!node) {
    return null;
  }
  if ("A_Const" in node) {
    return renderAConst(node.A_Const);
  }
  if ("TypeCast" in node) {
    const cast: TypeCast = node.TypeCast;
    const argSql = renderStaticLiteral(cast.arg);
    if (argSql === null || !cast.typeName) {
      return null;
    }
    const typeSql = renderTypeName(cast.typeName);
    if (typeSql === null) {
      return null;
    }
    return `${argSql}::${typeSql}`;
  }
  if ("A_Expr" in node) {
    const expr: A_Expr = node.A_Expr;
    if (expr.kind === "AEXPR_OP" && !expr.lexpr && expr.rexpr && expr.name?.length === 1) {
      const opNode = expr.name[0];
      const op = "String" in opNode ? opNode.String.sval : undefined;
      if (op === "-" || op === "+") {
        const inner = renderStaticLiteral(expr.rexpr);
        if (inner !== null && /^\d+(\.\d+)?$/.test(inner)) {
          return op === "-" ? `-${inner}` : inner;
        }
      }
    }
  }
  return null;
}

function extractColumnRefName(colRef: ColumnRef, tableName: string, aliasName?: string): string | null {
  const fields = colRef.fields ?? [];
  const parts: string[] = [];
  for (const field of fields) {
    if ("String" in field && field.String.sval !== undefined) {
      parts.push(field.String.sval);
    } else {
      return null;
    }
  }
  if (parts.length === 1) {
    return parts[0];
  }
  if (parts.length === 2 && (parts[0] === tableName || (aliasName !== undefined && parts[0] === aliasName))) {
    return parts[1];
  }
  return null;
}

function collectColumnRefs(node: unknown, tableName: string, aliasName: string | undefined, out: Set<string>): void {
  if (node === null || typeof node !== "object") {
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      collectColumnRefs(item, tableName, aliasName, out);
    }
    return;
  }
  if ("SelectStmt" in node) {
    return;
  }
  if ("ColumnRef" in node) {
    const colName = extractColumnRefName((node as { ColumnRef: ColumnRef }).ColumnRef, tableName, aliasName);
    if (colName !== null) {
      out.add(colName);
    }
    return;
  }
  for (const value of Object.values(node)) {
    collectColumnRefs(value, tableName, aliasName, out);
  }
}

interface WhereAnalysis {
  predicates: Record<string, string>;
  hasComplexWhere: boolean;
}

function analyzeWhereClause(whereClause: Node | undefined, tableName: string, aliasName?: string): WhereAnalysis {
  if (!whereClause) {
    return { predicates: {}, hasComplexWhere: true };
  }

  const predicates: Record<string, string> = {};
  let hasComplexWhere = false;

  const visit = (node: Node): void => {
    if ("BoolExpr" in node) {
      const boolExpr: BoolExpr = node.BoolExpr;
      if (boolExpr.boolop === "AND_EXPR" && boolExpr.args && boolExpr.args.length > 0) {
        for (const arg of boolExpr.args) {
          visit(arg);
        }
        return;
      }
      hasComplexWhere = true;
      return;
    }

    if ("NullTest" in node) {
      const nullTest: NullTest = node.NullTest;
      if (nullTest.nulltesttype === "IS_NULL" && nullTest.arg && "ColumnRef" in nullTest.arg) {
        const colName = extractColumnRefName(nullTest.arg.ColumnRef, tableName, aliasName);
        if (colName !== null) {
          if (colName in predicates && predicates[colName] !== "NULL") {
            hasComplexWhere = true;
          } else {
            predicates[colName] = "NULL";
          }
          return;
        }
      }
      hasComplexWhere = true;
      return;
    }

    if ("A_Expr" in node) {
      const expr: A_Expr = node.A_Expr;
      const opNode = expr.name?.length === 1 ? expr.name[0] : undefined;
      const op = opNode && "String" in opNode ? opNode.String.sval : undefined;
      if (expr.kind === "AEXPR_OP" && op === "=" && expr.lexpr && expr.rexpr) {
        let colName: string | null = null;
        let literal: string | null = null;

        if ("ColumnRef" in expr.lexpr) {
          colName = extractColumnRefName(expr.lexpr.ColumnRef, tableName, aliasName);
          literal = renderStaticLiteral(expr.rexpr);
        } else if ("ColumnRef" in expr.rexpr) {
          colName = extractColumnRefName(expr.rexpr.ColumnRef, tableName, aliasName);
          literal = renderStaticLiteral(expr.lexpr);
        }

        if (colName !== null && literal !== null) {
          if (colName in predicates && predicates[colName] !== literal) {
            hasComplexWhere = true;
          } else {
            predicates[colName] = literal;
          }
          return;
        }
      }
      hasComplexWhere = true;
      return;
    }

    hasComplexWhere = true;
  };

  visit(whereClause);
  return { predicates, hasComplexWhere };
}

const DATA_MODIFYING_STMT_KEYS: Record<string, true> = {
  InsertStmt: true,
  UpdateStmt: true,
  DeleteStmt: true,
  MergeStmt: true,
};

function containsDataModifyingStmt(node: unknown): boolean {
  if (Array.isArray(node)) {
    return node.some((item) => containsDataModifyingStmt(item));
  }
  if (!node || typeof node !== "object") {
    return false;
  }
  for (const key in node) {
    if (!Object.hasOwn(node, key)) {
      continue;
    }
    if (Object.hasOwn(DATA_MODIFYING_STMT_KEYS, key)) {
      return true;
    }
    const value = (node as Record<string, unknown>)[key];
    if (value !== null && typeof value === "object" && containsDataModifyingStmt(value)) {
      return true;
    }
  }
  return false;
}

function assertNoDataModifyingCte(withClause: unknown): void {
  if (withClause && containsDataModifyingStmt(withClause)) {
    throw new Error(
      "data-modifying CTEs (INSERT, UPDATE, DELETE, or MERGE inside WITH) are not supported by demosdfx generate; split into separate top-level statements or use runner: psql",
    );
  }
}

function analyzeUpdate(stmt: UpdateStmt, rawSql: string): AnalyzedUpdateStatement {
  assertNoDataModifyingCte(stmt.withClause);
  const relation = stmt.relation;
  if (!relation?.relname) {
    throw new Error("UPDATE statement is missing a target table");
  }
  const schema = relation.schemaname ?? "demos_app";
  const table = relation.relname;
  const aliasName = relation.alias?.aliasname;

  const setColumns: string[] = [];
  const setAssignments: Record<string, string> = {};
  let hasNonLiteralSet = false;

  for (const target of stmt.targetList ?? []) {
    if (!("ResTarget" in target)) {
      hasNonLiteralSet = true;
      continue;
    }
    const resTarget: ResTarget = target.ResTarget;
    if (!resTarget.name) {
      hasNonLiteralSet = true;
      continue;
    }
    if (resTarget.indirection && resTarget.indirection.length > 0) {
      hasNonLiteralSet = true;
    }
    if (resTarget.name in setAssignments) {
      hasNonLiteralSet = true;
    }
    setColumns.push(resTarget.name);
    const literal = renderStaticLiteral(resTarget.val);
    if (literal === null) {
      hasNonLiteralSet = true;
    } else {
      setAssignments[resTarget.name] = literal;
    }
  }

  const whereColumnSet = new Set<string>();
  collectColumnRefs(stmt.whereClause, table, aliasName, whereColumnSet);
  const whereAnalysis = analyzeWhereClause(stmt.whereClause, table, aliasName);

  return {
    operation: "update",
    schema,
    table,
    rawSql,
    setColumns,
    setAssignments,
    whereColumns: [...whereColumnSet],
    whereEqualityPredicates: whereAnalysis.predicates,
    hasComplexWhere: whereAnalysis.hasComplexWhere,
    hasNonLiteralSet,
    hasFromClause: Boolean(stmt.fromClause && stmt.fromClause.length > 0),
    hasWithClause: Boolean(stmt.withClause),
    hasReturning: Boolean(stmt.returningClause),
  };
}

function extractInsertValuesRows(
  stmt: InsertStmt,
  columns: string[],
): Record<string, string | null>[] | null {
  if (columns.length === 0 || !stmt.selectStmt || !("SelectStmt" in stmt.selectStmt)) {
    return null;
  }
  const valuesLists = stmt.selectStmt.SelectStmt.valuesLists;
  if (!valuesLists || valuesLists.length === 0) {
    return null;
  }

  const rows: Record<string, string | null>[] = [];
  for (const rowNode of valuesLists) {
    if (!("List" in rowNode) || !Array.isArray(rowNode.List.items)) {
      return null;
    }
    const items = rowNode.List.items;
    if (items.length !== columns.length) {
      return null;
    }
    const row: Record<string, string | null> = {};
    for (let i = 0; i < columns.length; i += 1) {
      row[columns[i]] = renderStaticLiteral(items[i]);
    }
    rows.push(row);
  }
  return rows;
}

function extractOnConflictSetColumns(stmt: InsertStmt): string[] {
  const cols = new Set<string>();
  for (const target of stmt.onConflictClause?.targetList ?? []) {
    if ("ResTarget" in target && target.ResTarget.name) {
      cols.add(target.ResTarget.name);
    }
  }
  return [...cols];
}

function extractOnConflictColumns(stmt: InsertStmt, tableName: string, aliasName?: string): string[] {
  const clause = stmt.onConflictClause;
  if (!clause) {
    return [];
  }
  const cols = new Set<string>();
  for (const elem of clause.infer?.indexElems ?? []) {
    if ("IndexElem" in elem) {
      if (elem.IndexElem.name) {
        cols.add(elem.IndexElem.name);
      }
      if (elem.IndexElem.expr) {
        collectColumnRefs(elem.IndexElem.expr, tableName, aliasName, cols);
      }
    }
  }
  collectColumnRefs(clause.infer?.whereClause, tableName, aliasName, cols);
  collectColumnRefs(clause.whereClause, tableName, aliasName, cols);
  for (const col of extractOnConflictSetColumns(stmt)) {
    cols.add(col);
  }
  return [...cols];
}

function analyzeInsert(stmt: InsertStmt, rawSql: string): AnalyzedInsertStatement {
  assertNoDataModifyingCte(stmt.withClause);
  const relation = stmt.relation;
  if (!relation?.relname) {
    throw new Error("INSERT statement is missing a target table");
  }
  const columns = (stmt.cols ?? [])
    .filter((col): col is { ResTarget: ResTarget } => "ResTarget" in col)
    .map((col) => col.ResTarget.name)
    .filter((name): name is string => Boolean(name));

  const operation = stmt.onConflictClause?.action === "ONCONFLICT_UPDATE" ? "upsert" : "insert";
  const hasOnConflictNothing = stmt.onConflictClause?.action === "ONCONFLICT_NOTHING";

  return {
    operation,
    schema: relation.schemaname ?? "demos_app",
    table: relation.relname,
    rawSql,
    columns,
    onConflictColumns: extractOnConflictColumns(stmt, relation.relname, relation.alias?.aliasname),
    onConflictSetColumns: extractOnConflictSetColumns(stmt),
    valuesRows: extractInsertValuesRows(stmt, columns),
    hasOnConflictNothing,
    hasReturning: Boolean(stmt.returningClause),
  };
}

function analyzeDelete(stmt: DeleteStmt, rawSql: string): AnalyzedDeleteStatement {
  assertNoDataModifyingCte(stmt.withClause);
  const relation = stmt.relation;
  if (!relation?.relname) {
    throw new Error("DELETE statement is missing a target table");
  }
  const table = relation.relname;
  const aliasName = relation.alias?.aliasname;
  const whereColumnSet = new Set<string>();
  collectColumnRefs(stmt.whereClause, table, aliasName, whereColumnSet);

  return {
    operation: "delete",
    schema: relation.schemaname ?? "demos_app",
    table,
    rawSql,
    whereColumns: [...whereColumnSet],
    hasReturning: Boolean(stmt.returningClause),
  };
}

export async function analyzeCentralSql(sql: string): Promise<AnalyzedStatement[]> {
  if (sql.trim() === "") {
    throw new Error("central SQL input is empty");
  }
  if (hasPsqlMetaCommand(sql)) {
    throw new Error("psql meta-commands are not allowed in central SQL");
  }

  let parsed;
  try {
    parsed = await parse(sql);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`failed to parse central SQL: ${message}`);
  }

  const rawStmts = parsed.stmts ?? [];
  if (rawStmts.length === 0) {
    throw new Error("central SQL contains no statements");
  }

  const banned = findBannedStrings(stringValues(parsed));
  if (banned.length > 0) {
    throw new Error(`disallowed SQL pattern in central SQL: ${banned.join(", ")}`);
  }

  const sqlBuffer = Buffer.from(sql, "utf8");
  const analyzed: AnalyzedStatement[] = [];
  let prevEnd = 0;

  for (const rawStmt of rawStmts) {
    const stmt = rawStmt.stmt;
    if (!stmt) {
      continue;
    }

    const { slice, nextStart } = sliceStatement(sqlBuffer, rawStmt, prevEnd);
    prevEnd = nextStart;
    if ("UpdateStmt" in stmt) {
      analyzed.push(analyzeUpdate(stmt.UpdateStmt, slice));
    } else if ("InsertStmt" in stmt) {
      analyzed.push(analyzeInsert(stmt.InsertStmt, slice));
    } else if ("DeleteStmt" in stmt) {
      analyzed.push(analyzeDelete(stmt.DeleteStmt, slice));
    } else if ("SelectStmt" in stmt && stmt.SelectStmt.intoClause) {
      throw new Error("disallowed statement in central SQL: SELECT INTO");
    } else {
      const nodeType = Object.keys(stmt)[0] ?? "unknown";
      const label = REJECTED_STATEMENT_LABELS[nodeType] ?? nodeType;
      throw new Error(`disallowed statement in central SQL: ${label}; only INSERT, UPDATE, and DELETE are allowed`);
    }
  }

  if (analyzed.length === 0) {
    throw new Error("central SQL contains no statements");
  }

  return analyzed;
}
