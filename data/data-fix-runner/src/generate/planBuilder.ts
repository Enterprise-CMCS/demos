import { FOLDER_NAME, PLACEHOLDER, parseGuardToken } from "../dataFixFile";
import type { DataFixGuardRecord } from "../dataFixFile";
import type {
  AnalyzedDeleteStatement,
  AnalyzedInsertStatement,
  AnalyzedStatement,
  AnalyzedUpdateStatement,
  ForwardGuardSpec,
  ForwardStatement,
  GenerateMeta,
  GenerationPlan,
  HistoryReversalStrategy,
  ResolvedGenerateMeta,
  ReversalStrategy,
  SchemaCatalog,
  TableSchema,
  TriggerEvent,
} from "./types";

const TICKET_PATTERN = /^DEMOS-\d+$/;
const SLUG_PATTERN = /^[a-z0-9_]+$/;
const DATE_PREFIX_PATTERN = /^\d{8}$/;

function todayUtcPrefix(): string {
  return new Date().toISOString().slice(0, 10).replaceAll("-", "");
}

function assertNonEmptyField(name: string, value: string | undefined): string {
  const trimmed = value?.trim() ?? "";
  if (trimmed === "") {
    throw new Error(`missing required metadata field: ${name}`);
  }
  if (PLACEHOLDER.test(trimmed)) {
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
  if (!FOLDER_NAME.test(requiresMigration) || PLACEHOLDER.test(requiresMigration)) {
    throw new Error(`requires_migration must be a valid migration folder name, got: ${requiresMigration}`);
  }

  const allowGuards: DataFixGuardRecord[] = [];
  if (meta.allowGuards && meta.allowGuards.length > 0) {
    const seen = new Set<string>();
    for (const raw of meta.allowGuards) {
      const record = parseGuardToken(raw);
      const key = `${record.code}:${record.table}(${record.target})`;
      if (seen.has(key)) {
        throw new Error(`duplicate allow_guards target: ${key}`);
      }
      seen.add(key);
      allowGuards.push(record);
    }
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
    allowGuards,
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

  if (stmt.operation === "update") {
    // Reject PK mutations up front: history-based reversal cannot trace OLD.<pk> -> NEW.<pk>,
    // and PK updates often require FK/trigger coordination via runner: psql.
    // Narrow static-literal bijective PK swaps could be supported in literal-update-swap later
    // if needed (by matching the new PK in reverse WHERE and forward evidence).
    const pkSet = new Set(tableSchema.primaryKey);
    const modifiedPk = stmt.setColumns.filter((col) => pkSet.has(col));
    if (modifiedPk.length > 0) {
      throw new Error(
        `UPDATE on demos_app.${stmt.table} modifies primary key column(s) (${modifiedPk.join(", ")}); ` +
          "PK changes are not supported by demosdfx generate — use runner: psql instead",
      );
    }
  }

  return tableSchema;
}

type StrategyAttempt<K extends ReversalStrategy["kind"]> =
  | { ok: true; strategy: Extract<ReversalStrategy, { kind: K }> }
  | { ok: false; reason: string };

function tryPlanBijectiveUpdate(
  stmt: AnalyzedUpdateStatement,
  tableSchema: TableSchema,
): StrategyAttempt<"literal-update-swap"> {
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

function assertHasPrimaryKey(tableSchema: TableSchema): void {
  if (tableSchema.primaryKey.length === 0) {
    throw new Error(`table "demos_app.${tableSchema.tableName}" has no primary key defined in Prisma schema`);
  }
}

function planUpdate(
  stmt: AnalyzedUpdateStatement,
  tableSchema: TableSchema,
  catalog: SchemaCatalog,
): ReversalStrategy {
  assertNoUpdateCascadeOnSetColumns("UPDATE", stmt.table, stmt.setColumns, catalog);
  const bijective = tryPlanBijectiveUpdate(stmt, tableSchema);
  if (bijective.ok) {
    return bijective.strategy;
  }

  if (tableSchema.historyTable) {
    assertHasPrimaryKey(tableSchema);
    const setColumns = [...new Set(stmt.setColumns)];
    const historyCols = new Set(tableSchema.historyTable.columns);
    const unloggedSetCols = setColumns.filter((col) => !historyCols.has(col));
    if (unloggedSetCols.length > 0) {
      throw new Error(
        `UPDATE on demos_app.${stmt.table} modifies column(s) not logged in demos_app.${tableSchema.historyTable.tableName}: ${unloggedSetCols.join(", ")}; use a bijective UPDATE or runner: psql instead`,
      );
    }
    return {
      kind: "history-restore-update",
      schema: stmt.schema,
      table: stmt.table,
      historyTable: tableSchema.historyTable.tableName,
      pkColumns: tableSchema.primaryKey,
      setColumns,
    };
  }

  throw new Error(
    `${bijective.reason}; and demos_app.${stmt.table} has no history trigger in history_triggers.sql for history-based reversal`,
  );
}

function tryPlanStaticPkInsert(
  stmt: AnalyzedInsertStatement,
  tableSchema: TableSchema,
): StrategyAttempt<"fk-ordered-delete"> {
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
    assertHasPrimaryKey(tableSchema);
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

function assertNoCascadingChildren(
  operationLabel: "DELETE" | "UPSERT",
  tableName: string,
  catalog: SchemaCatalog,
): void {
  const cascadingChildren: string[] = [];
  for (const candidate of catalog.tables.values()) {
    if (candidate.foreignKeys.some((fk) => fk.referencesTable === tableName && fk.onDeleteCascade)) {
      cascadingChildren.push(candidate.tableName);
    }
  }
  if (cascadingChildren.length > 0) {
    cascadingChildren.sort();
    throw new Error(
      `${operationLabel} on demos_app.${tableName} triggers ON DELETE CASCADE into ${cascadingChildren.join(", ")}, ` +
        "which demosdfx generate cannot restore; use runner: psql instead",
    );
  }
}

function assertNoUpdateCascadeOnSetColumns(
  operationLabel: "UPDATE" | "UPSERT",
  tableName: string,
  setColumns: string[],
  catalog: SchemaCatalog,
): void {
  const setColumnSet = new Set(setColumns);
  const affectedChildren = new Set<string>();
  const affectedColumns = new Set<string>();
  for (const candidate of catalog.tables.values()) {
    for (const fk of candidate.foreignKeys) {
      if (fk.referencesTable !== tableName || !fk.onUpdateCascade) {
        continue;
      }
      const hitCols = fk.referencesColumns.filter((col) => setColumnSet.has(col));
      if (hitCols.length > 0) {
        affectedChildren.add(candidate.tableName);
        for (const col of hitCols) {
          affectedColumns.add(col);
        }
      }
    }
  }
  if (affectedChildren.size > 0) {
    const sortedChildren = [...affectedChildren].sort();
    const sortedCols = [...affectedColumns].sort();
    throw new Error(
      `${operationLabel} on demos_app.${tableName} modifies column(s) (${sortedCols.join(", ")}) ` +
        `covered by ON UPDATE CASCADE into ${sortedChildren.join(", ")}, ` +
        "which demosdfx generate cannot safely reverse; use runner: psql instead",
    );
  }
}

function planUpsert(
  stmt: AnalyzedInsertStatement,
  tableSchema: TableSchema,
  catalog: SchemaCatalog,
): ReversalStrategy {
  if (!tableSchema.historyTable) {
    throw new Error(
      `UPSERT (INSERT ... ON CONFLICT DO UPDATE) on demos_app.${stmt.table} cannot be reversed deterministically because demos_app.${stmt.table} has no history trigger in history_triggers.sql`,
    );
  }
  assertHasPrimaryKey(tableSchema);
  assertNoCascadingChildren("UPSERT", stmt.table, catalog);
  const setColumns = [...new Set(stmt.onConflictSetColumns)];
  assertNoUpdateCascadeOnSetColumns("UPSERT", stmt.table, setColumns, catalog);
  const pkSet = new Set(tableSchema.primaryKey);
  const modifiedPk = setColumns.filter((col) => pkSet.has(col));
  if (modifiedPk.length > 0) {
    throw new Error(
      `UPSERT on demos_app.${stmt.table} modifies primary key column(s) (${modifiedPk.join(", ")}); ` +
        "PK changes are not supported by demosdfx generate — use runner: psql instead",
    );
  }
  const historyCols = new Set(tableSchema.historyTable.columns);
  const unloggedSetCols = setColumns.filter((col) => !historyCols.has(col));
  if (unloggedSetCols.length > 0) {
    throw new Error(
      `UPSERT on demos_app.${stmt.table} modifies column(s) not logged in demos_app.${tableSchema.historyTable.tableName}: ${unloggedSetCols.join(", ")}; use runner: psql instead`,
    );
  }
  return {
    kind: "history-restore-upsert",
    schema: stmt.schema,
    table: stmt.table,
    historyTable: tableSchema.historyTable.tableName,
    pkColumns: tableSchema.primaryKey,
    setColumns,
  };
}

function planDelete(
  stmt: AnalyzedDeleteStatement,
  tableSchema: TableSchema,
  catalog: SchemaCatalog,
): ReversalStrategy {
  if (!tableSchema.historyTable) {
    throw new Error(
      `DELETE on demos_app.${stmt.table} cannot be reversed deterministically because demos_app.${stmt.table} has no history trigger in history_triggers.sql`,
    );
  }
  const historyCols = new Set(tableSchema.historyTable.columns);
  const missingCols = tableSchema.columns.filter((col) => !historyCols.has(col));
  if (missingCols.length > 0) {
    throw new Error(
      `DELETE on demos_app.${stmt.table} cannot be reversed from demos_app.${tableSchema.historyTable.tableName} ` +
        `because history omits column(s): ${missingCols.join(", ")}; use runner: psql instead`,
    );
  }
  assertNoCascadingChildren("DELETE", stmt.table, catalog);
  return {
    kind: "history-restore-delete",
    schema: stmt.schema,
    table: stmt.table,
    historyTable: tableSchema.historyTable.tableName,
    columns: tableSchema.historyTable.columns,
  };
}

function isHistoryStrategy(strategy: ReversalStrategy): strategy is HistoryReversalStrategy {
  return (
    strategy.kind === "history-delete-inserted" ||
    strategy.kind === "history-restore-delete" ||
    strategy.kind === "history-restore-update" ||
    strategy.kind === "history-restore-upsert"
  );
}

function isDeleteStep(strategy: ReversalStrategy): boolean {
  return strategy.kind === "fk-ordered-delete" || strategy.kind === "history-delete-inserted";
}

function isInsertStep(strategy: ReversalStrategy): boolean {
  return strategy.kind === "history-restore-delete";
}

function getUpdateSetColumns(strategy: ReversalStrategy): Set<string> | null {
  if (strategy.kind === "history-restore-update") {
    return new Set(strategy.setColumns);
  }
  if (strategy.kind === "literal-update-swap") {
    return new Set(Object.keys(strategy.restoreSet));
  }
  return null;
}

function orderReversals(rawReversals: ReversalStrategy[], catalog: SchemaCatalog): ReversalStrategy[] {
  const steps: ReversalStrategy[] = [];
  const intraUpsertEdges: Array<[number, number]> = [];
  for (let i = rawReversals.length - 1; i >= 0; i -= 1) {
    const strategy = rawReversals[i];
    if (strategy.kind === "history-restore-upsert") {
      const deleteIdx = steps.length;
      const updateIdx = steps.length + 1;
      steps.push(
        {
          kind: "history-delete-inserted",
          schema: strategy.schema,
          table: strategy.table,
          historyTable: strategy.historyTable,
          pkColumns: strategy.pkColumns,
        },
        {
          kind: "history-restore-update",
          schema: strategy.schema,
          table: strategy.table,
          historyTable: strategy.historyTable,
          pkColumns: strategy.pkColumns,
          setColumns: strategy.setColumns,
        },
      );
      intraUpsertEdges.push([deleteIdx, updateIdx]);
    } else {
      steps.push(strategy);
    }
  }

  const edges: Array<Set<number>> = steps.map(() => new Set<number>());
  const inDegree: number[] = steps.map(() => 0);
  const addEdge = (from: number, to: number): void => {
    if (from !== to && !edges[from].has(to)) {
      edges[from].add(to);
      inDegree[to] += 1;
    }
  };

  for (const [deleteIdx, updateIdx] of intraUpsertEdges) {
    addEdge(deleteIdx, updateIdx);
  }

  for (let i = 0; i < steps.length; i += 1) {
    const childStep = steps[i];
    const childSchema = catalog.tables.get(childStep.table);
    if (!childSchema) {
      continue;
    }
    const childSetCols = getUpdateSetColumns(childStep);

    for (let j = 0; j < steps.length; j += 1) {
      if (i === j) {
        continue;
      }
      const parentStep = steps[j];
      if (childStep.table === parentStep.table) {
        // Preserve reverse-of-forward order for same-table steps.
        if (i < j) {
          addEdge(i, j);
        }
        continue;
      }
      const fksToJ = childSchema.foreignKeys.filter((fk) => fk.referencesTable === parentStep.table);
      if (fksToJ.length === 0) {
        continue;
      }

      if (isDeleteStep(childStep) && isDeleteStep(parentStep)) {
        addEdge(i, j);
      }
      if (isInsertStep(childStep) && isInsertStep(parentStep)) {
        addEdge(j, i);
      }

      if (childSetCols && fksToJ.some((fk) => fk.columns.some((col) => childSetCols.has(col)))) {
        if (isDeleteStep(parentStep)) {
          addEdge(i, j);
        }
        if (isInsertStep(parentStep)) {
          addEdge(j, i);
        }
      }

      const parentSetCols = getUpdateSetColumns(parentStep);
      if (
        parentSetCols &&
        fksToJ.some((fk) => fk.referencesColumns.some((col) => parentSetCols.has(col)))
      ) {
        if (isDeleteStep(childStep)) {
          addEdge(i, j);
        }
        if (isInsertStep(childStep)) {
          addEdge(j, i);
        }
      }
    }
  }

  const ready: number[] = [];
  for (let i = 0; i < steps.length; i += 1) {
    if (inDegree[i] === 0) {
      ready.push(i);
    }
  }

  const ordered: ReversalStrategy[] = [];
  while (ready.length > 0) {
    ready.sort((a, b) => a - b);
    const current = ready.shift()!;
    ordered.push(steps[current]);
    for (const next of edges[current]) {
      inDegree[next] -= 1;
      if (inDegree[next] === 0) {
        ready.push(next);
      }
    }
  }

  if (ordered.length !== steps.length) {
    throw new Error(
      "cannot determine a safe reversal order due to conflicting foreign-key and UPSERT dependencies; use runner: psql instead",
    );
  }

  return ordered;
}

function relevantTriggerEvents(operation: AnalyzedStatement["operation"]): TriggerEvent[] {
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
  const forwardStatements: ForwardStatement[] = [];
  const tableUsage = new Map<string, { count: number; hasHistory: boolean }>();
  const forwardGuards: ForwardGuardSpec[] = [];
  const seenGuardKeys = new Set<string>();
  const guardWarnings: string[] = [];
  let emitGuardTable = false;

  const addNeverPopulatedGuard = (
    schema: string,
    table: string,
    historyTable: string,
    pkColumns: string[],
    column: string,
  ): void => {
    const key = `never_populated_update:${schema}.${table}(${column})`;
    if (seenGuardKeys.has(key)) {
      return;
    }
    seenGuardKeys.add(key);
    forwardGuards.push({
      kind: "history-never-populated",
      schema,
      table,
      historyTable,
      pkColumns,
      column,
    });
  };

  for (const stmt of statements) {
    if (stmt.hasReturning) {
      throw new Error("central SQL must not include a RETURNING clause; the generator adds RETURNING automatically");
    }
    const tableSchema = validateTableAndColumns(stmt, catalog);

    let strategy: ReversalStrategy;
    if (stmt.operation === "update") {
      strategy = planUpdate(stmt, tableSchema, catalog);
    } else if (stmt.operation === "delete") {
      strategy = planDelete(stmt, tableSchema, catalog);
    } else if (stmt.operation === "upsert") {
      strategy = planUpsert(stmt, tableSchema, catalog);
    } else {
      strategy = planInsert(stmt, tableSchema);
    }

    const tableKey = `${strategy.schema}.${strategy.table}`;
    const usage = tableUsage.get(tableKey) ?? { count: 0, hasHistory: false };
    usage.count += 1;
    usage.hasHistory = usage.hasHistory || isHistoryStrategy(strategy);
    if (usage.hasHistory && usage.count > 1) {
      throw new Error(
        `multiple statements on ${tableKey} cannot be combined when any statement uses history-based reversal ` +
          "because history queries match all table revisions at CURRENT_TIMESTAMP; combine them into a single statement or use runner: psql instead",
      );
    }
    tableUsage.set(tableKey, usage);

    let historyGuardTable = isHistoryStrategy(strategy) ? strategy.historyTable : undefined;

    if (stmt.operation === "insert" || stmt.operation === "upsert") {
      emitGuardTable = true;
      const fkEdges = tableSchema.foreignKeys.filter((fk) => fk.referencesTable !== tableSchema.tableName);
      if (fkEdges.length === 0) {
        const key = `empty_parent_insert:${stmt.schema}.${stmt.table}(none)`;
        if (!seenGuardKeys.has(key)) {
          seenGuardKeys.add(key);
          forwardGuards.push({
            kind: "noop-empty-parent",
            schema: stmt.schema,
            table: stmt.table,
          });
        }
      } else {
        for (const fk of fkEdges) {
          const target = fk.columns.join("+");
          const key = `empty_parent_insert:${stmt.schema}.${stmt.table}(${target})`;
          if (tableSchema.historyTable) {
            if (!seenGuardKeys.has(key)) {
              seenGuardKeys.add(key);
              forwardGuards.push({
                kind: "history-empty-parent",
                schema: stmt.schema,
                table: stmt.table,
                historyTable: tableSchema.historyTable.tableName,
                fkColumns: fk.columns,
              });
            }
          } else {
            const fkValueTuples: Record<string, string>[] = [];
            for (const row of stmt.valuesRows ?? []) {
              const tuple: Record<string, string> = {};
              let allNonNull = true;
              for (const col of fk.columns) {
                const literal = row[col];
                if (!literal || literal === "NULL") {
                  allNonNull = false;
                  break;
                }
                tuple[col] = literal;
              }
              if (allNonNull) {
                fkValueTuples.push(tuple);
              }
            }
            if (fkValueTuples.length > 0) {
              const existing = forwardGuards.find(
                (g): g is Extract<ForwardGuardSpec, { kind: "static-empty-parent" }> =>
                  g.kind === "static-empty-parent" &&
                  g.schema === stmt.schema &&
                  g.table === stmt.table &&
                  g.fkColumns.join("+") === target,
              );
              if (existing) {
                existing.fkValueTuples.push(...fkValueTuples);
              } else {
                seenGuardKeys.add(key);
                forwardGuards.push({
                  kind: "static-empty-parent",
                  schema: stmt.schema,
                  table: stmt.table,
                  fkColumns: fk.columns,
                  fkValueTuples,
                });
              }
            } else if (!seenGuardKeys.has(key)) {
              seenGuardKeys.add(key);
              forwardGuards.push({
                kind: "noop-empty-parent",
                schema: stmt.schema,
                table: stmt.table,
              });
            }
          }
        }
      }
    }

    if (stmt.operation === "update" || stmt.operation === "upsert") {
      if (strategy.kind === "literal-update-swap") {
        const nullToValueCols = Object.keys(strategy.restoreSet).filter(
          (c) => c !== "updated_at" && strategy.restoreSet[c] === "NULL" && strategy.matchCurrent[c] !== "NULL",
        );
        if (nullToValueCols.length > 0) {
          if (!tableSchema.historyTable) {
            throw new Error(
              `UPDATE on demos_app.${stmt.table} populates NULL column(s) (${nullToValueCols.join(", ")}), ` +
                `but demos_app.${stmt.table} has no history trigger in history_triggers.sql to verify whether ` +
                "those column(s) were ever populated — use runner: psql instead",
            );
          }
          emitGuardTable = true;
          historyGuardTable = tableSchema.historyTable.tableName;
          for (const column of nullToValueCols) {
            addNeverPopulatedGuard(
              stmt.schema,
              stmt.table,
              tableSchema.historyTable.tableName,
              tableSchema.primaryKey,
              column,
            );
            guardWarnings.push(`UPDATE on demos_app.${stmt.table} populates NULL column "${column}"`);
          }
        }
      } else if (strategy.kind === "history-restore-update") {
        const targetCols = stmt.operation === "update" ? stmt.setColumns : [];
        for (const column of targetCols.filter((c) => c !== "updated_at")) {
          emitGuardTable = true;
          addNeverPopulatedGuard(
            stmt.schema,
            stmt.table,
            strategy.historyTable,
            strategy.pkColumns,
            column,
          );
        }
      } else if (strategy.kind === "history-restore-upsert") {
        emitGuardTable = true;
        for (const column of strategy.setColumns.filter((c) => c !== "updated_at")) {
          addNeverPopulatedGuard(
            stmt.schema,
            stmt.table,
            strategy.historyTable,
            strategy.pkColumns,
            column,
          );
        }
      }
    }

    forwardStatements.push({
      sql: stmt.rawSql,
      historyGuardTable,
    });
    rawReversals.push(strategy);
  }

  const reversals = orderReversals(rawReversals, catalog);
  const warnings = [...guardWarnings, ...collectTriggerWarnings(statements, catalog)];
  const baseName = `${resolvedMeta.datePrefix}_${resolvedMeta.ticket}_${resolvedMeta.slug}`;
  const forwardFileName = `${baseName}.sql`;
  const reverseFileName = `${resolvedMeta.datePrefix}_${resolvedMeta.ticket}_revert_${resolvedMeta.slug}.sql`;

  return {
    forwardFileName,
    reverseFileName,
    folderName: baseName,
    meta: resolvedMeta,
    forwardStatements,
    forwardGuards,
    emitGuardTable,
    reversals,
    warnings,
  };
}
