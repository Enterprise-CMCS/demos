import { sortTablesChildrenFirst } from "./schemaCatalog";
import type {
  AnalyzedDeleteStatement,
  AnalyzedInsertStatement,
  AnalyzedStatement,
  AnalyzedUpdateStatement,
  GenerateMeta,
  GenerationPlan,
  ResolvedGenerateMeta,
  ReversalStrategy,
  SchemaCatalog,
  TableSchema,
} from "./types";

const TICKET_PATTERN = /^DEMOS-\d+$/;
const SLUG_PATTERN = /^[a-z0-9_]+$/;
const DATE_PREFIX_PATTERN = /^\d{8}$/;
const FOLDER_NAME_PATTERN = /^[^/\\]+$/;
const PLACEHOLDER_PATTERN = /<[^>]*>/;

function todayUtcPrefix(): string {
  return new Date().toISOString().slice(0, 10).replaceAll("-", "");
}

function assertNonEmptyField(name: string, value: string | undefined): string {
  const trimmed = value?.trim() ?? "";
  if (trimmed === "") {
    throw new Error(`missing required metadata field: ${name}`);
  }
  if (PLACEHOLDER_PATTERN.test(trimmed)) {
    throw new Error(`metadata field ${name} must not contain angle-bracket placeholders`);
  }
  return trimmed;
}

export function resolveGenerateMeta(meta: GenerateMeta, defaultMigration?: string): ResolvedGenerateMeta {
  const ticket = assertNonEmptyField("ticket", meta.ticket);
  if (!TICKET_PATTERN.test(ticket)) {
    throw new Error(`ticket must match DEMOS-<number>, got: ${ticket}`);
  }

  const slug = assertNonEmptyField("slug", meta.slug);
  if (!SLUG_PATTERN.test(slug)) {
    throw new Error(`slug must match [a-z0-9_]+, got: ${slug}`);
  }

  const datePrefix = (meta.datePrefix?.trim() || todayUtcPrefix());
  if (!DATE_PREFIX_PATTERN.test(datePrefix)) {
    throw new Error(`date must match YYYYMMDD, got: ${datePrefix}`);
  }

  const author = assertNonEmptyField("author", meta.author);
  const dataOwner = assertNonEmptyField("data_owner", meta.dataOwner);
  const environmentsRaw = assertNonEmptyField("environments", meta.environments);
  const environments = environmentsRaw
    .split(",")
    .map((env) => env.trim())
    .filter((env) => env !== "");
  if (environments.length === 0) {
    throw new Error("environments must list at least one environment");
  }

  const source = assertNonEmptyField("source", meta.source);

  if (!Number.isSafeInteger(meta.expectedRows) || meta.expectedRows < 0) {
    throw new Error(`expected_rows must be a non-negative integer, got: ${meta.expectedRows}`);
  }

  const requiresMigration = (meta.requiresMigration?.trim() || defaultMigration?.trim() || "");
  if (requiresMigration === "") {
    throw new Error("requires_migration is required and no migrations were found to default to");
  }
  if (!FOLDER_NAME_PATTERN.test(requiresMigration) || PLACEHOLDER_PATTERN.test(requiresMigration)) {
    throw new Error(`requires_migration must be a valid migration folder name, got: ${requiresMigration}`);
  }

  return {
    ticket,
    slug,
    datePrefix,
    author,
    dataOwner,
    environments: environments.join(", "),
    source,
    expectedRows: meta.expectedRows,
    requiresMigration,
  };
}

function validateTableAndColumns(stmt: AnalyzedStatement, catalog: SchemaCatalog): TableSchema {
  if (stmt.schema !== "demos_app") {
    throw new Error(`unsupported schema "${stmt.schema}" on table "${stmt.table}"; only demos_app is supported`);
  }

  const tableSchema = catalog.tables.get(stmt.table);
  if (!tableSchema) {
    throw new Error(`unknown table "demos_app.${stmt.table}" (not found in Prisma schema)`);
  }

  const knownColumns = new Set(tableSchema.columns);
  const referencedColumns: string[] =
    stmt.operation === "update"
      ? [...stmt.setColumns, ...stmt.whereColumns]
      : stmt.operation === "delete"
        ? stmt.whereColumns
        : [...stmt.columns, ...stmt.onConflictColumns];

  for (const col of referencedColumns) {
    if (!knownColumns.has(col)) {
      throw new Error(`unknown column "${col}" on table "demos_app.${stmt.table}" (not found in Prisma schema)`);
    }
  }

  return tableSchema;
}

type BijectiveResult =
  | { ok: true; strategy: Extract<ReversalStrategy, { kind: "literal-update-swap" }> }
  | { ok: false; reason: string };

function tryPlanBijectiveUpdate(stmt: AnalyzedUpdateStatement, tableSchema: TableSchema): BijectiveResult {
  if (stmt.hasWithClause || stmt.hasFromClause) {
    return {
      ok: false,
      reason: `UPDATE on demos_app.${stmt.table} uses a WITH or FROM clause and is not bijective for literal value swap`,
    };
  }
  if (stmt.hasNonLiteralSet) {
    return {
      ok: false,
      reason: `UPDATE on demos_app.${stmt.table} must assign static literal values in SET for literal value swap`,
    };
  }
  if (stmt.hasComplexWhere) {
    return {
      ok: false,
      reason: `UPDATE on demos_app.${stmt.table} must use simple AND equality predicates in WHERE for literal value swap`,
    };
  }
  if (tableSchema.primaryKey.length === 0) {
    return {
      ok: false,
      reason: `table "demos_app.${stmt.table}" has no primary key defined in Prisma schema`,
    };
  }

  const missingPk = tableSchema.primaryKey.filter(
    (pk) => !(pk in stmt.whereEqualityPredicates) || stmt.whereEqualityPredicates[pk] === "NULL",
  );
  if (missingPk.length > 0) {
    return {
      ok: false,
      reason: `UPDATE on demos_app.${stmt.table} is not bijective: WHERE must pin primary key column(s): ${missingPk.join(", ")}`,
    };
  }

  const missingPrior = stmt.setColumns.filter((col) => !(col in stmt.whereEqualityPredicates));
  if (missingPrior.length > 0) {
    return {
      ok: false,
      reason: `UPDATE on demos_app.${stmt.table} is not bijective: WHERE must pin prior value(s) for modified column(s): ${missingPrior.join(", ")}`,
    };
  }

  const pkPredicates: Record<string, string> = {};
  for (const pk of tableSchema.primaryKey) {
    pkPredicates[pk] = stmt.whereEqualityPredicates[pk];
  }

  const restoreSet: Record<string, string> = {};
  const matchCurrent: Record<string, string> = {};
  for (const col of stmt.setColumns) {
    restoreSet[col] = stmt.whereEqualityPredicates[col];
    matchCurrent[col] = stmt.setAssignments[col];
  }

  return {
    ok: true,
    strategy: {
      kind: "literal-update-swap",
      schema: stmt.schema,
      table: stmt.table,
      pkPredicates,
      restoreSet,
      matchCurrent,
    },
  };
}

function planUpdate(stmt: AnalyzedUpdateStatement, tableSchema: TableSchema): ReversalStrategy {
  const bijective = tryPlanBijectiveUpdate(stmt, tableSchema);
  if (bijective.ok) {
    return bijective.strategy;
  }

  if (tableSchema.historyTable) {
    if (tableSchema.primaryKey.length === 0) {
      throw new Error(`table "demos_app.${stmt.table}" has no primary key defined in Prisma schema`);
    }
    return {
      kind: "history-restore-update",
      schema: stmt.schema,
      table: stmt.table,
      historyTable: tableSchema.historyTable.tableName,
      pkColumns: tableSchema.primaryKey,
      columns: tableSchema.historyTable.columns,
    };
  }

  throw new Error(
    `${bijective.reason}; and demos_app.${stmt.table} has no history trigger in history_triggers.sql for history-based reversal`,
  );
}

type StaticPkInsertResult =
  | { ok: true; strategy: Extract<ReversalStrategy, { kind: "fk-ordered-delete" }> }
  | { ok: false; reason: string };

function tryPlanStaticPkInsert(stmt: AnalyzedInsertStatement, tableSchema: TableSchema): StaticPkInsertResult {
  if (stmt.hasOnConflictNothing) {
    return {
      ok: false,
      reason: `INSERT ... ON CONFLICT DO NOTHING on demos_app.${stmt.table} cannot be reversed by static PK DELETE because pre-existing rows may be skipped`,
    };
  }
  if (tableSchema.primaryKey.length === 0) {
    return {
      ok: false,
      reason: `table "demos_app.${stmt.table}" has no primary key defined in Prisma schema`,
    };
  }
  if (!stmt.valuesRows || stmt.valuesRows.length === 0) {
    return {
      ok: false,
      reason: `INSERT on demos_app.${stmt.table} must specify explicit columns and static VALUES rows to extract primary keys`,
    };
  }

  const pkTuples: Record<string, string>[] = [];
  for (let rowIndex = 0; rowIndex < stmt.valuesRows.length; rowIndex += 1) {
    const row = stmt.valuesRows[rowIndex];
    const pkTuple: Record<string, string> = {};
    for (const pk of tableSchema.primaryKey) {
      const literal = row[pk];
      if (!literal || literal === "NULL") {
        return {
          ok: false,
          reason: `INSERT on demos_app.${stmt.table} (row ${rowIndex + 1}) is missing a static literal for primary key column "${pk}"`,
        };
      }
      pkTuple[pk] = literal;
    }
    pkTuples.push(pkTuple);
  }

  return {
    ok: true,
    strategy: {
      kind: "fk-ordered-delete",
      schema: stmt.schema,
      table: stmt.table,
      pkTuples,
    },
  };
}

function planInsert(stmt: AnalyzedInsertStatement, tableSchema: TableSchema): ReversalStrategy {
  const staticPk = tryPlanStaticPkInsert(stmt, tableSchema);
  if (staticPk.ok) {
    return staticPk.strategy;
  }

  if (tableSchema.historyTable) {
    if (tableSchema.primaryKey.length === 0) {
      throw new Error(`table "demos_app.${stmt.table}" has no primary key defined in Prisma schema`);
    }
    return {
      kind: "history-delete-inserted",
      schema: stmt.schema,
      table: stmt.table,
      historyTable: tableSchema.historyTable.tableName,
      pkColumns: tableSchema.primaryKey,
    };
  }

  throw new Error(
    `${staticPk.reason}; and demos_app.${stmt.table} has no history trigger in history_triggers.sql for history-based reversal`,
  );
}

function planUpsert(stmt: AnalyzedInsertStatement, tableSchema: TableSchema): ReversalStrategy {
  if (!tableSchema.historyTable) {
    throw new Error(
      `UPSERT (INSERT ... ON CONFLICT DO UPDATE) on demos_app.${stmt.table} cannot be reversed deterministically because demos_app.${stmt.table} has no history trigger in history_triggers.sql`,
    );
  }
  if (tableSchema.primaryKey.length === 0) {
    throw new Error(`table "demos_app.${stmt.table}" has no primary key defined in Prisma schema`);
  }
  return {
    kind: "history-restore-upsert",
    schema: stmt.schema,
    table: stmt.table,
    historyTable: tableSchema.historyTable.tableName,
    pkColumns: tableSchema.primaryKey,
    columns: tableSchema.historyTable.columns,
  };
}

function planDelete(stmt: AnalyzedDeleteStatement, tableSchema: TableSchema): ReversalStrategy {
  if (!tableSchema.historyTable) {
    throw new Error(
      `DELETE on demos_app.${stmt.table} cannot be reversed deterministically because demos_app.${stmt.table} has no history trigger in history_triggers.sql`,
    );
  }
  return {
    kind: "history-restore-delete",
    schema: stmt.schema,
    table: stmt.table,
    historyTable: tableSchema.historyTable.tableName,
    columns: tableSchema.historyTable.columns,
  };
}

function isHistoryStrategy(
  strategy: ReversalStrategy,
): strategy is Extract<
  ReversalStrategy,
  {
    kind:
      | "history-delete-inserted"
      | "history-restore-delete"
      | "history-restore-update"
      | "history-restore-upsert";
  }
> {
  return strategy.kind.startsWith("history-");
}

function orderReversals(rawReversals: ReversalStrategy[], catalog: SchemaCatalog): ReversalStrategy[] {
  const reversed: ReversalStrategy[] = [];
  const seenHistoryKeys = new Set<string>();

  for (const strategy of [...rawReversals].reverse()) {
    if (isHistoryStrategy(strategy)) {
      const key = `${strategy.kind}:${strategy.schema}.${strategy.table}`;
      if (seenHistoryKeys.has(key)) {
        continue;
      }
      seenHistoryKeys.add(key);
    }
    reversed.push(strategy);
  }

  // Ensure DELETE-based reversals run children-before-parents.
  const deleteSlots: number[] = [];
  const deleteStrategies: ReversalStrategy[] = [];
  for (let i = 0; i < reversed.length; i += 1) {
    const strategy = reversed[i];
    if (
      strategy.kind === "fk-ordered-delete"
      || strategy.kind === "history-delete-inserted"
      || strategy.kind === "history-restore-upsert"
    ) {
      deleteSlots.push(i);
      deleteStrategies.push(strategy);
    }
  }

  if (deleteStrategies.length > 1) {
    const orderedTables = sortTablesChildrenFirst(
      deleteStrategies.map((strategy) => strategy.table),
      catalog,
    );
    const tableRank = new Map<string, number>(orderedTables.map((table, idx) => [table, idx]));
    const sortedDeletes = deleteStrategies
      .map((strategy, originalIdx) => ({ strategy, originalIdx }))
      .sort((a, b) => {
        const rankDiff = (tableRank.get(a.strategy.table) ?? 0) - (tableRank.get(b.strategy.table) ?? 0);
        return rankDiff !== 0 ? rankDiff : a.originalIdx - b.originalIdx;
      })
      .map((entry) => entry.strategy);

    for (let i = 0; i < deleteSlots.length; i += 1) {
      reversed[deleteSlots[i]] = sortedDeletes[i];
    }
  }

  // Ensure INSERT-based restorations run parents-before-children.
  const restoreInsertSlots: number[] = [];
  const restoreInsertStrategies: ReversalStrategy[] = [];
  for (let i = 0; i < reversed.length; i += 1) {
    const strategy = reversed[i];
    if (strategy.kind === "history-restore-delete") {
      restoreInsertSlots.push(i);
      restoreInsertStrategies.push(strategy);
    }
  }

  if (restoreInsertStrategies.length > 1) {
    const orderedParentsFirst = sortTablesChildrenFirst(
      restoreInsertStrategies.map((strategy) => strategy.table),
      catalog,
    ).reverse();
    const tableRank = new Map<string, number>(orderedParentsFirst.map((table, idx) => [table, idx]));
    const sortedInserts = restoreInsertStrategies
      .map((strategy, originalIdx) => ({ strategy, originalIdx }))
      .sort((a, b) => {
        const rankDiff = (tableRank.get(a.strategy.table) ?? 0) - (tableRank.get(b.strategy.table) ?? 0);
        return rankDiff !== 0 ? rankDiff : a.originalIdx - b.originalIdx;
      })
      .map((entry) => entry.strategy);

    for (let i = 0; i < restoreInsertSlots.length; i += 1) {
      reversed[restoreInsertSlots[i]] = sortedInserts[i];
    }
  }

  return reversed;
}

function relevantTriggerEvents(operation: AnalyzedStatement["operation"]): string[] {
  switch (operation) {
    case "update":
      return ["UPDATE"];
    case "insert":
      return ["INSERT", "DELETE"];
    case "delete":
      return ["DELETE", "INSERT"];
    case "upsert":
      return ["INSERT", "UPDATE", "DELETE"];
  }
}

function collectTriggerWarnings(statements: AnalyzedStatement[], catalog: SchemaCatalog): string[] {
  const warnings: string[] = [];
  const seen = new Set<string>();

  for (const stmt of statements) {
    const triggers = catalog.triggersByTable.get(stmt.table);
    if (!triggers || triggers.length === 0) {
      continue;
    }
    const events = relevantTriggerEvents(stmt.operation);
    for (const trigger of triggers) {
      if (!trigger.events.some((event) => events.includes(event))) {
        continue;
      }
      const key = `${trigger.tableName}:${trigger.triggerName}:${trigger.timing}:${trigger.events.join(",")}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      warnings.push(
        `table demos_app.${trigger.tableName} has trigger "${trigger.triggerName}" (${trigger.timing} ${trigger.events.join(" OR ")}) in functions.sql; verify whether runner: psql with override: is required`,
      );
    }
  }

  return warnings;
}

export function buildGenerationPlan(
  statements: AnalyzedStatement[],
  meta: GenerateMeta,
  catalog: SchemaCatalog,
  defaultMigration?: string,
): GenerationPlan {
  if (statements.length === 0) {
    throw new Error("central SQL contains no statements");
  }

  const resolvedMeta = resolveGenerateMeta(meta, defaultMigration);
  const rawReversals: ReversalStrategy[] = [];
  const forwardSlices: string[] = [];
  const historyGuardTables: string[] = [];
  const seenHistoryGuards = new Set<string>();

  for (const stmt of statements) {
    if (stmt.hasReturning) {
      throw new Error("central SQL must not include a RETURNING clause; the generator adds RETURNING automatically");
    }
    const tableSchema = validateTableAndColumns(stmt, catalog);
    forwardSlices.push(stmt.rawSql);

    let strategy: ReversalStrategy;
    if (stmt.operation === "update") {
      strategy = planUpdate(stmt, tableSchema);
    } else if (stmt.operation === "delete") {
      strategy = planDelete(stmt, tableSchema);
    } else if (stmt.operation === "upsert") {
      strategy = planUpsert(stmt, tableSchema);
    } else {
      strategy = planInsert(stmt, tableSchema);
    }

    if (isHistoryStrategy(strategy) && !seenHistoryGuards.has(strategy.historyTable)) {
      seenHistoryGuards.add(strategy.historyTable);
      historyGuardTables.push(strategy.historyTable);
    }

    rawReversals.push(strategy);
  }

  const reversals = orderReversals(rawReversals, catalog);
  const warnings = collectTriggerWarnings(statements, catalog);
  const baseName = `${resolvedMeta.datePrefix}_${resolvedMeta.ticket}_${resolvedMeta.slug}`;
  const forwardFileName = `${baseName}.sql`;
  const reverseFileName = `${resolvedMeta.datePrefix}_${resolvedMeta.ticket}_revert_${resolvedMeta.slug}.sql`;

  return {
    forwardFileName,
    reverseFileName,
    folderName: baseName,
    meta: resolvedMeta,
    forwardSlices,
    historyGuardTables,
    reversals,
    warnings,
  };
}
