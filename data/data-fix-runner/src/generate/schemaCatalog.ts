import fs from "node:fs";
import path from "node:path";

import { REPO_ROOT, listEntries } from "../dataFixLint";
import type { ForeignKeyEdge, HistoryTableInfo, SchemaCatalog, TableSchema, TriggerEvent, TriggerInfo } from "./types";

export const DEFAULT_MODELS_DIR = path.join(REPO_ROOT, "server", "src", "model");
export const DEFAULT_HISTORY_TRIGGERS_PATH = path.join(
  REPO_ROOT,
  "server",
  "src",
  "sql",
  "history_triggers.sql",
);
export const DEFAULT_FUNCTIONS_SQL_PATH = path.join(
  REPO_ROOT,
  "server",
  "src",
  "sql",
  "functions.sql",
);

interface RawModelBlock {
  modelName: string;
  bodyLines: string[];
}

function collectPrismaFiles(dir: string): string[] {
  const entries = listEntries(dir);

  const files: string[] = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "migrations") {
        continue;
      }
      files.push(...collectPrismaFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith(".prisma")) {
      files.push(fullPath);
    }
  }
  return files;
}

function stripLineComment(line: string): string {
  let inDoubleQuote = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === "\\" && inDoubleQuote) {
      i += 1;
      continue;
    }
    if (ch === "\"") {
      inDoubleQuote = !inDoubleQuote;
      continue;
    }
    if (!inDoubleQuote && ch === "/" && line[i + 1] === "/") {
      return line.slice(0, i);
    }
  }
  return line;
}

function extractModelBlocks(source: string): RawModelBlock[] {
  const blocks: RawModelBlock[] = [];
  const lines = source.split(/\r?\n/);
  let currentModel: RawModelBlock | null = null;
  let braceDepth = 0;

  for (const rawLine of lines) {
    const cleaned = stripLineComment(rawLine).trim();
    if (!cleaned) {
      continue;
    }

    if (currentModel === null) {
      const startMatch = /^model\s+([A-Za-z_][A-Za-z0-9_]*)\s*\{/.exec(cleaned);
      if (startMatch) {
        currentModel = { modelName: startMatch[1], bodyLines: [] };
        braceDepth = 1;
        const remainder = cleaned.slice(startMatch[0].length);
        for (const ch of remainder) {
          if (ch === "{") braceDepth += 1;
          if (ch === "}") braceDepth -= 1;
        }
        if (braceDepth <= 0) {
          blocks.push(currentModel);
          currentModel = null;
          braceDepth = 0;
        }
      }
      continue;
    }

    for (const ch of cleaned) {
      if (ch === "{") braceDepth += 1;
      if (ch === "}") braceDepth -= 1;
    }

    if (braceDepth <= 0) {
      blocks.push(currentModel);
      currentModel = null;
      braceDepth = 0;
    } else {
      currentModel.bodyLines.push(cleaned);
    }
  }

  return blocks;
}

function extractTableName(block: RawModelBlock): string {
  for (const line of block.bodyLines) {
    if (line.startsWith("@@")) {
      const mapMatch = /@@map\(\s*"([^"]+)"\s*\)/.exec(line);
      if (mapMatch) {
        return mapMatch[1];
      }
    }
  }
  return block.modelName;
}

function extractModelFieldToColumn(block: RawModelBlock, modelNames: Set<string>): Map<string, string> {
  const fieldToColumn = new Map<string, string>();
  for (const line of block.bodyLines) {
    if (line.startsWith("@@")) {
      continue;
    }
    const fieldMatch = /^([A-Za-z_][A-Za-z0-9_]*)\s+([^\s]+)(.*)$/.exec(line);
    if (!fieldMatch) {
      continue;
    }
    const [, fieldName, rawType, rest] = fieldMatch;
    const baseType = rawType.replace(/[?[\]]+$/g, "");
    if (modelNames.has(baseType) || /@relation\b/.test(rest)) {
      continue;
    }
    const colMapMatch = /@map\(\s*"([^"]+)"\s*\)/.exec(rest);
    fieldToColumn.set(fieldName, colMapMatch ? colMapMatch[1] : fieldName);
  }
  return fieldToColumn;
}

function parseModelBlock(
  block: RawModelBlock,
  modelNames: Set<string>,
  modelToTable: Map<string, string>,
  modelFieldToColumn: Map<string, Map<string, string>>,
): TableSchema {
  const tableName = modelToTable.get(block.modelName) ?? block.modelName;
  const columns: string[] = [];
  const fieldToColumn = modelFieldToColumn.get(block.modelName) ?? new Map<string, string>();
  const singleFieldPk: string[] = [];
  let compositePkFields: string[] = [];
  const rawRelationEdges: {
    fields: string[];
    references: string[];
    targetModel: string;
    onDeleteCascade: boolean;
    onUpdateCascade: boolean;
  }[] = [];

  for (const line of block.bodyLines) {
    if (line.startsWith("@@")) {
      const idMatch = /@@id\(\s*\[([^\]]+)\]/.exec(line);
      if (idMatch) {
        compositePkFields = idMatch[1]
          .split(",")
          .map((field) => field.trim().replace(/\(.*\)$/, "").trim())
          .filter((field) => field !== "");
      }
      continue;
    }

    const fieldMatch = /^([A-Za-z_][A-Za-z0-9_]*)\s+([^\s]+)(.*)$/.exec(line);
    if (!fieldMatch) {
      continue;
    }

    const [, fieldName, rawType, rest] = fieldMatch;
    const baseType = rawType.replace(/[?[\]]+$/g, "");
    const isRelation = modelNames.has(baseType) || /@relation\b/.test(rest);
    if (isRelation) {
      const relationMatch = /@relation\s*\(([^)]*)\)/.exec(rest);
      if (relationMatch) {
        const onDeleteCascade = /\bonDelete\s*:\s*Cascade\b/.test(relationMatch[1]);
        const onUpdateMatch = /\bonUpdate\s*:\s*([A-Za-z]+)/.exec(relationMatch[1]);
        // Prisma's PostgreSQL default for @relation is ON UPDATE CASCADE when omitted.
        const onUpdateCascade = onUpdateMatch ? onUpdateMatch[1] === "Cascade" : true;
        const fieldsMatch = /\bfields\s*:\s*\[([^\]]+)\]/.exec(relationMatch[1]);
        const referencesMatch = /\breferences\s*:\s*\[([^\]]+)\]/.exec(relationMatch[1]);
        const refFields = referencesMatch
          ? referencesMatch[1]
            .split(",")
            .map((field) => field.trim())
            .filter((field) => field !== "")
          : [];
        if (fieldsMatch) {
          const fkFields = fieldsMatch[1]
            .split(",")
            .map((field) => field.trim())
            .filter((field) => field !== "");
          if (fkFields.length > 0) {
            rawRelationEdges.push({
              fields: fkFields,
              references: refFields,
              targetModel: baseType,
              onDeleteCascade,
              onUpdateCascade,
            });
          }
        }
      }
      continue;
    }

    const columnName = fieldToColumn.get(fieldName) ?? fieldName;
    columns.push(columnName);

    if (/@id\b/.test(rest)) {
      singleFieldPk.push(columnName);
    }
  }

  const primaryKey =
    compositePkFields.length > 0
      ? compositePkFields.map((field) => fieldToColumn.get(field) ?? field)
      : singleFieldPk;

  const foreignKeys: ForeignKeyEdge[] = rawRelationEdges.map((edge) => {
    const targetFieldToColumn = modelFieldToColumn.get(edge.targetModel);
    return {
      columns: edge.fields.map((field) => fieldToColumn.get(field) ?? field),
      referencesTable: modelToTable.get(edge.targetModel) ?? edge.targetModel,
      referencesColumns: edge.references.map((field) => targetFieldToColumn?.get(field) ?? field),
      onDeleteCascade: edge.onDeleteCascade,
      onUpdateCascade: edge.onUpdateCascade,
    };
  });

  return {
    tableName,
    columns,
    primaryKey,
    foreignKeys,
  };
}

export function sortTablesChildrenFirst(tableNames: string[], catalog: SchemaCatalog): string[] {
  const uniqueTables: string[] = [];
  const seen = new Set<string>();
  for (const name of tableNames) {
    if (!seen.has(name)) {
      seen.add(name);
      uniqueTables.push(name);
    }
  }
  if (uniqueTables.length <= 1) {
    return uniqueTables;
  }

  const indexByTable = new Map<string, number>(uniqueTables.map((name, idx) => [name, idx]));
  const inDegree = new Map<string, number>(uniqueTables.map((name) => [name, 0]));
  const parentsByChild = new Map<string, Set<string>>(uniqueTables.map((name) => [name, new Set()]));

  for (const child of uniqueTables) {
    const schema = catalog.tables.get(child);
    if (!schema) {
      continue;
    }
    const parents = parentsByChild.get(child)!;
    for (const fk of schema.foreignKeys) {
      const parent = fk.referencesTable;
      if (parent !== child && seen.has(parent) && !parents.has(parent)) {
        parents.add(parent);
        inDegree.set(parent, (inDegree.get(parent) ?? 0) + 1);
      }
    }
  }

  const ready: string[] = uniqueTables.filter((name) => (inDegree.get(name) ?? 0) === 0);
  const sorted: string[] = [];
  const emitted = new Set<string>();

  while (ready.length > 0) {
    ready.sort((a, b) => (indexByTable.get(a) ?? 0) - (indexByTable.get(b) ?? 0));
    const current = ready.shift()!;
    sorted.push(current);
    emitted.add(current);

    for (const parent of parentsByChild.get(current) ?? []) {
      const nextDegree = (inDegree.get(parent) ?? 0) - 1;
      inDegree.set(parent, nextDegree);
      if (nextDegree === 0) {
        ready.push(parent);
      }
    }
  }

  // Fallback for any cyclic references: preserve input order for remaining tables.
  for (const name of uniqueTables) {
    if (!emitted.has(name)) {
      sorted.push(name);
    }
  }

  return sorted;
}

function unquoteIdentifier(identifier: string): string {
  const trimmed = identifier.trim();
  if (trimmed.startsWith("\"") && trimmed.endsWith("\"") && trimmed.length >= 2) {
    return trimmed.slice(1, -1).replaceAll("\"\"", "\"");
  }
  return trimmed;
}

export function parseHistoryTriggersSql(source: string): Map<string, HistoryTableInfo> {
  const functionToHistory = new Map<string, HistoryTableInfo>();

  const fnPattern =
    /CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+(?:demos_app\.)?([A-Za-z0-9_]+)\s*\(\)\s*RETURNS\s+TRIGGER\s+AS\s+\$\$([\s\S]*?)\$\$\s+LANGUAGE\s+plpgsql\s*;/gi;
  for (const match of source.matchAll(fnPattern)) {
    const fnName = match[1];
    const fnBody = match[2];
    const insertMatch = /INSERT\s+INTO\s+(?:demos_app\.)?("?[^"\s(]+"?)\s*\(([^)]+)\)/i.exec(fnBody);
    if (!insertMatch) {
      continue;
    }
    const historyTableName = unquoteIdentifier(insertMatch[1]);
    const columns = insertMatch[2]
      .split(",")
      .map((col) => unquoteIdentifier(col))
      .filter((col) => col !== "" && col !== "revision_type");
    if (columns.length > 0) {
      functionToHistory.set(fnName, { tableName: historyTableName, columns });
    }
  }

  const historyByTable = new Map<string, HistoryTableInfo>();
  const triggerPattern =
    /CREATE\s+TRIGGER\s+[A-Za-z0-9_]+\s+AFTER\s+INSERT\s+OR\s+UPDATE\s+OR\s+DELETE\s+ON\s+(?:demos_app\.)?("?[^"\s]+"?)\s+FOR\s+EACH\s+ROW\s+EXECUTE\s+(?:FUNCTION|PROCEDURE)\s+(?:demos_app\.)?([A-Za-z0-9_]+)\s*\(\)\s*;/gi;
  for (const match of source.matchAll(triggerPattern)) {
    const tableName = unquoteIdentifier(match[1]);
    const fnName = match[2];
    const historyInfo = functionToHistory.get(fnName);
    if (historyInfo) {
      historyByTable.set(tableName, historyInfo);
    }
  }

  return historyByTable;
}

function readOptionalFile(filePath: string): string | undefined {
  try {
    return fs.readFileSync(filePath, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return undefined;
    }
    throw error;
  }
}

function loadHistoryTriggers(historyTriggersPath: string): Map<string, HistoryTableInfo> {
  const source = readOptionalFile(historyTriggersPath);
  return source === undefined ? new Map() : parseHistoryTriggersSql(source);
}

export function parseFunctionsSqlTriggers(source: string): Map<string, TriggerInfo[]> {
  // Strip dollar-quoted function bodies and SQL line comments so we only scan top-level trigger DDL.
  const stripped = source
    .replace(/\$\$[\s\S]*?\$\$/g, "$$$$")
    .replace(/--[^\n]*/g, "");

  const triggersByTable = new Map<string, TriggerInfo[]>();
  const seen = new Set<string>();
  const triggerPattern =
    /CREATE\s+(?:OR\s+REPLACE\s+)?(?:CONSTRAINT\s+)?TRIGGER\s+("(?:[^"]|"")+"|[^"\s]+)\s+(BEFORE|AFTER|INSTEAD\s+OF)\s+([\s\S]*?)\s+ON\s+(?:(?:"demos_app"|demos_app)\.)?("(?:[^"]|"")+"|[^"\s;]+)(?=\s|;|$)/gi;

  for (const match of stripped.matchAll(triggerPattern)) {
    const triggerName = unquoteIdentifier(match[1]);
    const timing = match[2].replace(/\s+/g, " ").toUpperCase() as TriggerInfo["timing"];
    const rawEvents = match[3];
    const tableName = unquoteIdentifier(match[4]);

    const events: TriggerEvent[] = [];
    for (const part of rawEvents.split(/\s+OR\s+/i)) {
      const eventMatch = /^\s*(INSERT|UPDATE|DELETE|TRUNCATE)\b/i.exec(part);
      if (eventMatch) {
        const eventName = eventMatch[1].toUpperCase() as TriggerEvent;
        if (!events.includes(eventName)) {
          events.push(eventName);
        }
      }
    }

    if (events.length === 0) {
      continue;
    }

    const dedupeKey = `${tableName}:${triggerName}:${timing}:${events.join(",")}`;
    if (seen.has(dedupeKey)) {
      continue;
    }
    seen.add(dedupeKey);

    const list = triggersByTable.get(tableName) ?? [];
    list.push({ triggerName, tableName, timing, events });
    triggersByTable.set(tableName, list);
  }

  return triggersByTable;
}

function loadFunctionsTriggers(functionsSqlPath: string): Map<string, TriggerInfo[]> {
  const source = readOptionalFile(functionsSqlPath);
  return source === undefined ? new Map() : parseFunctionsSqlTriggers(source);
}

export function loadSchemaCatalog(
  modelsDir: string = DEFAULT_MODELS_DIR,
  historyTriggersPath: string = DEFAULT_HISTORY_TRIGGERS_PATH,
  functionsSqlPath: string = DEFAULT_FUNCTIONS_SQL_PATH,
): SchemaCatalog {
  const prismaFiles = collectPrismaFiles(modelsDir);
  const rawBlocks: RawModelBlock[] = [];

  for (const file of prismaFiles) {
    const source = fs.readFileSync(file, "utf8");
    rawBlocks.push(...extractModelBlocks(source));
  }

  const modelNames = new Set(rawBlocks.map((block) => block.modelName));
  const modelToTable = new Map<string, string>(
    rawBlocks.map((block) => [block.modelName, extractTableName(block)]),
  );
  const modelFieldToColumn = new Map<string, Map<string, string>>(
    rawBlocks.map((block) => [block.modelName, extractModelFieldToColumn(block, modelNames)]),
  );
  const historyByTable = loadHistoryTriggers(historyTriggersPath);
  const triggersByTable = loadFunctionsTriggers(functionsSqlPath);
  const tables = new Map<string, TableSchema>();

  for (const block of rawBlocks) {
    const schema = parseModelBlock(block, modelNames, modelToTable, modelFieldToColumn);
    const historyTable = historyByTable.get(schema.tableName);
    if (historyTable) {
      schema.historyTable = historyTable;
    }
    tables.set(schema.tableName, schema);
  }

  return {
    tables,
    triggersByTable,
  };
}
