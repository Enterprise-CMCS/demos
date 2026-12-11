import fs from "node:fs";
import path from "node:path";

import type { ForeignKeyEdge, SchemaCatalog, TableSchema } from "./types";

const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..", "..", "..");
export const DEFAULT_MODELS_DIR = path.join(REPO_ROOT, "server", "src", "model");

interface RawModelBlock {
  modelName: string;
  bodyLines: string[];
}

function collectPrismaFiles(dir: string): string[] {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }
    throw error;
  }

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

function parseModelBlock(
  block: RawModelBlock,
  modelNames: Set<string>,
  modelToTable: Map<string, string>,
): TableSchema {
  let tableName = block.modelName;
  const columns: string[] = [];
  const fieldToColumn = new Map<string, string>();
  const singleFieldPk: string[] = [];
  let compositePkFields: string[] = [];
  const rawRelationEdges: { fields: string[]; targetModel: string }[] = [];

  for (const line of block.bodyLines) {
    if (line.startsWith("@@")) {
      const mapMatch = /@@map\(\s*"([^"]+)"\s*\)/.exec(line);
      if (mapMatch) {
        tableName = mapMatch[1];
      }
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
        const fieldsMatch = /\bfields\s*:\s*\[([^\]]+)\]/.exec(relationMatch[1]);
        if (fieldsMatch) {
          const fkFields = fieldsMatch[1]
            .split(",")
            .map((field) => field.trim())
            .filter((field) => field !== "");
          if (fkFields.length > 0) {
            rawRelationEdges.push({ fields: fkFields, targetModel: baseType });
          }
        }
      }
      continue;
    }

    const colMapMatch = /@map\(\s*"([^"]+)"\s*\)/.exec(rest);
    const columnName = colMapMatch ? colMapMatch[1] : fieldName;
    fieldToColumn.set(fieldName, columnName);
    columns.push(columnName);

    if (/@id\b/.test(rest)) {
      singleFieldPk.push(columnName);
    }
  }

  const primaryKey =
    compositePkFields.length > 0
      ? compositePkFields.map((field) => fieldToColumn.get(field) ?? field)
      : singleFieldPk;

  const foreignKeys: ForeignKeyEdge[] = rawRelationEdges.map((edge) => ({
    columns: edge.fields.map((field) => fieldToColumn.get(field) ?? field),
    referencesTable: modelToTable.get(edge.targetModel) ?? edge.targetModel,
  }));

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

export function loadSchemaCatalog(modelsDir: string = DEFAULT_MODELS_DIR): SchemaCatalog {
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
  const tables = new Map<string, TableSchema>();

  for (const block of rawBlocks) {
    const schema = parseModelBlock(block, modelNames, modelToTable);
    tables.set(schema.tableName, schema);
  }

  return {
    tables,
    triggersByTable: new Map(),
  };
}
