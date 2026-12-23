import type { DataFixGuardRecord } from "../dataFixFile";

export interface GenerateMeta {
  ticket: string;
  slug: string;
  datePrefix?: string;
  author: string;
  dataOwner: string;
  environments: string;
  source: string;
  expectedRows: number;
  requiresMigration?: string;
  allowGuards?: string[];
}

export type ResolvedGenerateMeta = Omit<Required<GenerateMeta>, "allowGuards"> & {
  allowGuards: DataFixGuardRecord[];
};

export interface ForeignKeyEdge {
  columns: string[];
  referencesTable: string;
  referencesColumns: string[];
  onDeleteCascade: boolean;
  onUpdateCascade: boolean;
}

export interface HistoryTableInfo {
  tableName: string;
  columns: string[];
}

export interface TableSchema {
  tableName: string;
  columns: string[];
  primaryKey: string[];
  foreignKeys: ForeignKeyEdge[];
  historyTable?: HistoryTableInfo;
}

export type TriggerEvent = "INSERT" | "UPDATE" | "DELETE" | "TRUNCATE";

export interface TriggerInfo {
  triggerName: string;
  tableName: string;
  timing: "BEFORE" | "AFTER" | "INSTEAD OF";
  events: TriggerEvent[];
}

export interface SchemaCatalog {
  tables: Map<string, TableSchema>;
  triggersByTable: Map<string, TriggerInfo[]>;
}

export interface AnalyzedUpdateStatement {
  operation: "update";
  schema: string;
  table: string;
  rawSql: string;
  setColumns: string[];
  setAssignments: Record<string, string>;
  whereColumns: string[];
  whereEqualityPredicates: Record<string, string>;
  hasComplexWhere: boolean;
  hasNonLiteralSet: boolean;
  hasFromClause: boolean;
  hasWithClause: boolean;
  hasReturning: boolean;
}

export interface AnalyzedInsertStatement {
  operation: "insert" | "upsert";
  schema: string;
  table: string;
  rawSql: string;
  columns: string[];
  onConflictColumns: string[];
  onConflictSetColumns: string[];
  valuesRows: Record<string, string | null>[] | null;
  hasOnConflictNothing: boolean;
  hasReturning: boolean;
}

export interface AnalyzedDeleteStatement {
  operation: "delete";
  schema: string;
  table: string;
  rawSql: string;
  whereColumns: string[];
  hasReturning: boolean;
}

export type AnalyzedStatement =
  | AnalyzedUpdateStatement
  | AnalyzedInsertStatement
  | AnalyzedDeleteStatement;

export type ReversalStrategy =
  | { kind: "fk-ordered-delete"; schema: string; table: string; pkTuples: Record<string, string>[] }
  | {
    kind: "literal-update-swap";
    schema: string;
    table: string;
    pkPredicates: Record<string, string>;
    restoreSet: Record<string, string>;
    matchCurrent: Record<string, string>;
  }
  | { kind: "history-delete-inserted"; schema: string; table: string; historyTable: string; pkColumns: string[] }
  | { kind: "history-restore-delete"; schema: string; table: string; historyTable: string; columns: string[] }
  | { kind: "history-restore-update"; schema: string; table: string; historyTable: string; pkColumns: string[]; setColumns: string[] }
  | { kind: "history-restore-upsert"; schema: string; table: string; historyTable: string; pkColumns: string[]; setColumns: string[] };

export type HistoryReversalStrategy = Extract<
  ReversalStrategy,
  {
    kind:
      | "history-delete-inserted"
      | "history-restore-delete"
      | "history-restore-update"
      | "history-restore-upsert";
  }
>;

export interface ForwardStatement {
  sql: string;
  historyGuardTable?: string;
}

export type ForwardGuardSpec =
  | {
    kind: "history-empty-parent";
    schema: string;
    table: string;
    historyTable: string;
    fkColumns: string[];
  }
  | {
    kind: "static-empty-parent";
    schema: string;
    table: string;
    fkColumns: string[];
    fkValueTuples: Record<string, string>[];
  }
  | {
    kind: "noop-empty-parent";
    schema: string;
    table: string;
  }
  | {
    kind: "history-never-populated";
    schema: string;
    table: string;
    historyTable: string;
    pkColumns: string[];
    column: string;
  };

export interface GenerationPlan {
  forwardFileName: string;
  reverseFileName: string;
  folderName: string;
  meta: ResolvedGenerateMeta;
  forwardStatements: ForwardStatement[];
  forwardGuards: ForwardGuardSpec[];
  emitGuardTable: boolean;
  reversals: ReversalStrategy[];
  warnings: string[];
}

export interface EmittedSqlPair {
  forwardSql: string;
  reverseSql: string;
}

export interface GenerateOptions {
  sql: string;
  meta: GenerateMeta;
  outDir?: string;
  modelsDir?: string;
  historyTriggersPath?: string;
  functionsSqlPath?: string;
  migrationsDir?: string;
  dryRun?: boolean;
  force?: boolean;
}

export interface GenerateResult {
  folderPath: string;
  forwardPath: string;
  reversePath: string;
  forwardFileName: string;
  reverseFileName: string;
  forwardSql: string;
  reverseSql: string;
  warnings: string[];
  written: boolean;
}
