import { sortTablesChildrenFirst } from "./schemaCatalog";
import type {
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
        : stmt.columns;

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

function planBijectiveUpdate(stmt: AnalyzedUpdateStatement, tableSchema: TableSchema): ReversalStrategy {
  if (stmt.hasWithClause || stmt.hasFromClause) {
    throw new Error(
      `UPDATE on demos_app.${stmt.table} uses a WITH or FROM clause and is not bijective for literal value swap`,
    );
  }
  if (stmt.hasNonLiteralSet) {
    throw new Error(
      `UPDATE on demos_app.${stmt.table} must assign static literal values in SET for literal value swap`,
    );
  }
  if (stmt.hasComplexWhere) {
    throw new Error(
      `UPDATE on demos_app.${stmt.table} must use simple AND equality predicates in WHERE for literal value swap`,
    );
  }
  if (tableSchema.primaryKey.length === 0) {
    throw new Error(`table "demos_app.${stmt.table}" has no primary key defined in Prisma schema`);
  }

  const missingPk = tableSchema.primaryKey.filter(
    (pk) => !(pk in stmt.whereEqualityPredicates) || stmt.whereEqualityPredicates[pk] === "NULL",
  );
  if (missingPk.length > 0) {
    throw new Error(
      `UPDATE on demos_app.${stmt.table} is not bijective: WHERE must pin primary key column(s): ${missingPk.join(", ")}`,
    );
  }

  const missingPrior = stmt.setColumns.filter((col) => !(col in stmt.whereEqualityPredicates));
  if (missingPrior.length > 0) {
    throw new Error(
      `UPDATE on demos_app.${stmt.table} is not bijective: WHERE must pin prior value(s) for modified column(s): ${missingPrior.join(", ")}`,
    );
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
    kind: "literal-update-swap",
    schema: stmt.schema,
    table: stmt.table,
    pkPredicates,
    restoreSet,
    matchCurrent,
  };
}

function planStaticPkInsert(stmt: AnalyzedInsertStatement, tableSchema: TableSchema): ReversalStrategy {
  if (stmt.hasOnConflictNothing) {
    throw new Error(
      `INSERT ... ON CONFLICT DO NOTHING on demos_app.${stmt.table} cannot be reversed by static PK DELETE because pre-existing rows may be skipped`,
    );
  }
  if (tableSchema.primaryKey.length === 0) {
    throw new Error(`table "demos_app.${stmt.table}" has no primary key defined in Prisma schema`);
  }
  if (!stmt.valuesRows || stmt.valuesRows.length === 0) {
    throw new Error(
      `INSERT on demos_app.${stmt.table} must specify explicit columns and static VALUES rows to extract primary keys`,
    );
  }

  const pkTuples: Record<string, string>[] = [];
  for (let rowIndex = 0; rowIndex < stmt.valuesRows.length; rowIndex += 1) {
    const row = stmt.valuesRows[rowIndex];
    const pkTuple: Record<string, string> = {};
    for (const pk of tableSchema.primaryKey) {
      const literal = row[pk];
      if (!literal || literal === "NULL") {
        throw new Error(
          `INSERT on demos_app.${stmt.table} (row ${rowIndex + 1}) is missing a static literal for primary key column "${pk}"`,
        );
      }
      pkTuple[pk] = literal;
    }
    pkTuples.push(pkTuple);
  }

  return {
    kind: "fk-ordered-delete",
    schema: stmt.schema,
    table: stmt.table,
    pkTuples,
  };
}

function orderReversals(rawReversals: ReversalStrategy[], catalog: SchemaCatalog): ReversalStrategy[] {
  const reversed = [...rawReversals].reverse();
  const deleteSlots: number[] = [];
  const deleteStrategies: Extract<ReversalStrategy, { kind: "fk-ordered-delete" }>[] = [];

  for (let i = 0; i < reversed.length; i += 1) {
    const strategy = reversed[i];
    if (strategy.kind === "fk-ordered-delete") {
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

  return reversed;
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

  for (const stmt of statements) {
    if (stmt.hasReturning) {
      throw new Error("central SQL must not include a RETURNING clause; the generator adds RETURNING automatically");
    }
    const tableSchema = validateTableAndColumns(stmt, catalog);
    forwardSlices.push(stmt.rawSql);

    if (stmt.operation === "update") {
      rawReversals.push(planBijectiveUpdate(stmt, tableSchema));
    } else if (stmt.operation === "insert") {
      rawReversals.push(planStaticPkInsert(stmt, tableSchema));
    } else {
      throw new Error(
        `${stmt.operation.toUpperCase()} statements are not yet supported; provide bijective UPDATE or static-PK INSERT statements`,
      );
    }
  }

  const reversals = orderReversals(rawReversals, catalog);
  const baseName = `${resolvedMeta.datePrefix}_${resolvedMeta.ticket}_${resolvedMeta.slug}`;
  const forwardFileName = `${baseName}.sql`;
  const reverseFileName = `${resolvedMeta.datePrefix}_${resolvedMeta.ticket}_revert_${resolvedMeta.slug}.sql`;

  return {
    forwardFileName,
    reverseFileName,
    folderName: baseName,
    meta: resolvedMeta,
    forwardSlices,
    historyGuardTables: [],
    reversals,
    warnings: [],
  };
}
