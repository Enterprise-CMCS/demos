import type {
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

  for (const stmt of statements) {
    if (stmt.hasReturning) {
      throw new Error("central SQL must not include a RETURNING clause; the generator adds RETURNING automatically");
    }
    validateTableAndColumns(stmt, catalog);
  }

  if (statements.length !== 1) {
    throw new Error("multi-statement central SQL is not yet supported; provide a single bijective UPDATE statement");
  }

  const stmt = statements[0];
  if (stmt.operation !== "update") {
    throw new Error(
      `${stmt.operation.toUpperCase()} statements are not yet supported; provide a single bijective UPDATE statement`,
    );
  }

  const tableSchema = catalog.tables.get(stmt.table)!;
  const reversal = planBijectiveUpdate(stmt, tableSchema);

  const baseName = `${resolvedMeta.datePrefix}_${resolvedMeta.ticket}_${resolvedMeta.slug}`;
  const forwardFileName = `${baseName}.sql`;
  const reverseFileName = `${resolvedMeta.datePrefix}_${resolvedMeta.ticket}_revert_${resolvedMeta.slug}.sql`;

  return {
    forwardFileName,
    reverseFileName,
    folderName: baseName,
    meta: resolvedMeta,
    forwardSlices: [stmt.rawSql],
    historyGuardTables: [],
    reversals: [reversal],
    warnings: [],
  };
}
