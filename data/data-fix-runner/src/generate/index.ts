import fs from "node:fs";
import path from "node:path";

import { lintFile, lintReversePairs, parseHeader } from "../dataFixFile";
import type { DataFixHeader } from "../dataFixFile";
import { DEFAULT_FIX_DIR, DEFAULT_MIGRATIONS_DIR, listEntries } from "../dataFixLint";
import { buildGenerationPlan } from "./planBuilder";
import {
  DEFAULT_FUNCTIONS_SQL_PATH,
  DEFAULT_HISTORY_TRIGGERS_PATH,
  DEFAULT_MODELS_DIR,
  loadSchemaCatalog,
} from "./schemaCatalog";
import { analyzeCentralSql } from "./sqlAnalyzer";
import { emitSqlPair } from "./sqlEmitter";
import type { GenerateOptions, GenerateResult } from "./types";

export function listMigrations(migrationsDir: string = DEFAULT_MIGRATIONS_DIR): string[] {
  return listEntries(migrationsDir)
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort((left, right) => left.localeCompare(right));
}

export async function generateDataFix(options: GenerateOptions): Promise<GenerateResult> {
  const outDir = options.outDir ?? DEFAULT_FIX_DIR;
  const modelsDir = options.modelsDir ?? DEFAULT_MODELS_DIR;
  const historyTriggersPath = options.historyTriggersPath ?? DEFAULT_HISTORY_TRIGGERS_PATH;
  const functionsSqlPath = options.functionsSqlPath ?? DEFAULT_FUNCTIONS_SQL_PATH;
  const migrationsDir = options.migrationsDir ?? DEFAULT_MIGRATIONS_DIR;

  const migrations = listMigrations(migrationsDir);
  const latestMigration = migrations.at(-1);

  const catalog = loadSchemaCatalog(modelsDir, historyTriggersPath, functionsSqlPath);
  const analyzedStatements = await analyzeCentralSql(options.sql);
  const plan = buildGenerationPlan(analyzedStatements, options.meta, catalog, latestMigration);
  const { forwardSql, reverseSql } = emitSqlPair(plan);

  const dirFiles = [plan.forwardFileName, plan.reverseFileName];
  const problems: string[] = [
    ...(await lintFile(plan.forwardFileName, forwardSql, dirFiles, migrations)).map(
      (problem) => `${plan.forwardFileName}: ${problem}`,
    ),
    ...(await lintFile(plan.reverseFileName, reverseSql, dirFiles, migrations)).map(
      (problem) => `${plan.reverseFileName}: ${problem}`,
    ),
  ];

  const headers = new Map<string, DataFixHeader>([
    [plan.forwardFileName, parseHeader(forwardSql)],
    [plan.reverseFileName, parseHeader(reverseSql)],
  ]);
  for (const [file, pairProblems] of lintReversePairs(headers)) {
    problems.push(...pairProblems.map((problem) => `${file}: ${problem}`));
  }

  if (problems.length > 0) {
    throw new Error(`generated SQL failed static lint verification:\n${problems.join("\n")}`);
  }

  const folderPath = path.join(outDir, plan.folderName);
  const forwardPath = path.join(folderPath, plan.forwardFileName);
  const reversePath = path.join(folderPath, plan.reverseFileName);

  if (options.dryRun) {
    return {
      folderPath,
      forwardPath,
      reversePath,
      forwardFileName: plan.forwardFileName,
      reverseFileName: plan.reverseFileName,
      forwardSql,
      reverseSql,
      warnings: plan.warnings,
      written: false,
    };
  }

  const existing = [forwardPath, reversePath].filter((filePath) => fs.existsSync(filePath));
  if (existing.length > 0 && !options.force) {
    throw new Error(`refusing to overwrite existing file(s): ${existing.join(", ")}; pass --force to overwrite`);
  }

  fs.mkdirSync(folderPath, { recursive: true });
  fs.writeFileSync(forwardPath, forwardSql, "utf8");
  fs.writeFileSync(reversePath, reverseSql, "utf8");

  return {
    folderPath,
    forwardPath,
    reversePath,
    forwardFileName: plan.forwardFileName,
    reverseFileName: plan.reverseFileName,
    forwardSql,
    reverseSql,
    warnings: plan.warnings,
    written: true,
  };
}

export type { GenerateMeta, GenerateOptions, GenerateResult } from "./types";
