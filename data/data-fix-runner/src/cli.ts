import fs from "node:fs";

import { dataFix } from "./dataFix";
import { dataFixLint } from "./dataFixLint";
import { generateDataFix } from "./generate";
import type { GenerateMeta } from "./generate";

const USAGE = "usage: demosdfx <lint [dir] | run <env> <file> [--apply] | generate --sql <path> [options]>";
const GENERATE_USAGE =
  "usage: demosdfx generate --sql <path> [--meta <json>] [--ticket <id>] [--slug <slug>] [--author <name>] " +
  "[--data-owner <name>] [--environments <list>] [--source <text>] [--expected-rows <n>] " +
  "[--requires-migration <name>] [--date <YYYYMMDD>] [--out-dir <dir>] [--dry-run] [--force]";

interface ParsedGenerateArgs {
  sqlPath: string;
  metaPath?: string;
  outDir?: string;
  dryRun: boolean;
  force: boolean;
  overrides: Partial<GenerateMeta>;
}

function parseExpectedRows(raw: string): number {
  if (!/^\d+$/.test(raw.trim())) {
    throw new Error(`--expected-rows must be a non-negative integer, got: ${raw}`);
  }
  const value = Number(raw.trim());
  if (!Number.isSafeInteger(value)) {
    throw new Error(`--expected-rows must be a safe integer, got: ${raw}`);
  }
  return value;
}

function parseGenerateArgs(args: string[]): ParsedGenerateArgs {
  let sqlPath: string | undefined;
  let metaPath: string | undefined;
  let outDir: string | undefined;
  let dryRun = false;
  let force = false;
  const overrides: Partial<GenerateMeta> = {};

  for (let i = 0; i < args.length; i += 1) {
    const token = args[i];
    if (token === "--dry-run") {
      dryRun = true;
      continue;
    }
    if (token === "--force") {
      force = true;
      continue;
    }

    let flag = token;
    let value: string | undefined;
    const eqIdx = token.indexOf("=");
    if (token.startsWith("--") && eqIdx !== -1) {
      flag = token.slice(0, eqIdx);
      value = token.slice(eqIdx + 1);
    } else if (token.startsWith("--")) {
      value = args.at(i + 1);
      if (value === undefined || value.startsWith("--")) {
        throw new Error(`missing value for ${flag}`);
      }
      i += 1;
    } else {
      throw new Error(`unexpected positional argument: ${token}`);
    }

    switch (flag) {
      case "--sql":
        sqlPath = value;
        break;
      case "--meta":
        metaPath = value;
        break;
      case "--ticket":
        overrides.ticket = value;
        break;
      case "--slug":
        overrides.slug = value;
        break;
      case "--author":
        overrides.author = value;
        break;
      case "--data-owner":
        overrides.dataOwner = value;
        break;
      case "--environments":
        overrides.environments = value;
        break;
      case "--source":
        overrides.source = value;
        break;
      case "--expected-rows":
        overrides.expectedRows = parseExpectedRows(value);
        break;
      case "--requires-migration":
        overrides.requiresMigration = value;
        break;
      case "--date":
        overrides.datePrefix = value;
        break;
      case "--out-dir":
        outDir = value;
        break;
      default:
        throw new Error(`unknown option: ${flag}`);
    }
  }

  if (!sqlPath) {
    throw new Error("--sql <path> is required");
  }

  return { sqlPath, metaPath, outDir, dryRun, force, overrides };
}

function loadMetaJson(metaPath: string): Partial<GenerateMeta> {
  const raw = fs.readFileSync(metaPath, "utf8");
  const parsed: unknown = JSON.parse(raw);
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("--meta file must contain a JSON object");
  }
  const obj = parsed as Record<string, unknown>;
  const asString = (key: string, altKey?: string): string | undefined => {
    const value = obj[key] ?? (altKey ? obj[altKey] : undefined);
    if (value === undefined || value === null) return undefined;
    if (typeof value !== "string") {
      throw new Error(`meta field ${key} must be a string`);
    }
    return value;
  };

  const expectedRaw = obj.expectedRows ?? obj.expected_rows;
  let expectedRows: number | undefined;
  if (expectedRaw !== undefined && expectedRaw !== null) {
    if (typeof expectedRaw === "number") {
      expectedRows = expectedRaw;
    } else if (typeof expectedRaw === "string") {
      expectedRows = parseExpectedRows(expectedRaw);
    } else {
      throw new Error("meta field expected_rows must be an integer");
    }
  }

  const environmentsRaw = obj.environments;
  let environments: string | undefined;
  if (Array.isArray(environmentsRaw)) {
    if (!environmentsRaw.every((item) => typeof item === "string")) {
      throw new Error("meta field environments must be a string or string array");
    }
    environments = environmentsRaw.join(", ");
  } else {
    environments = asString("environments");
  }

  return {
    ticket: asString("ticket"),
    slug: asString("slug"),
    datePrefix: asString("datePrefix", "date_prefix") ?? asString("date"),
    author: asString("author"),
    dataOwner: asString("dataOwner", "data_owner"),
    environments,
    source: asString("source"),
    expectedRows,
    requiresMigration: asString("requiresMigration", "requires_migration"),
  };
}

async function runGenerateCommand(args: string[]): Promise<number> {
  let parsed: ParsedGenerateArgs;
  try {
    parsed = parseGenerateArgs(args);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    console.error(GENERATE_USAGE);
    return 1;
  }

  try {
    const sql = fs.readFileSync(parsed.sqlPath, "utf8");
    const fileMeta = parsed.metaPath ? loadMetaJson(parsed.metaPath) : {};
    const merged: GenerateMeta = {
      ticket: parsed.overrides.ticket ?? fileMeta.ticket ?? "",
      slug: parsed.overrides.slug ?? fileMeta.slug ?? "",
      datePrefix: parsed.overrides.datePrefix ?? fileMeta.datePrefix,
      author: parsed.overrides.author ?? fileMeta.author ?? "",
      dataOwner: parsed.overrides.dataOwner ?? fileMeta.dataOwner ?? "",
      environments: parsed.overrides.environments ?? fileMeta.environments ?? "",
      source: parsed.overrides.source ?? fileMeta.source ?? "",
      expectedRows: parsed.overrides.expectedRows ?? fileMeta.expectedRows ?? Number.NaN,
      requiresMigration: parsed.overrides.requiresMigration ?? fileMeta.requiresMigration,
    };

    const result = await generateDataFix({
      sql,
      meta: merged,
      outDir: parsed.outDir,
      dryRun: parsed.dryRun,
      force: parsed.force,
    });

    for (const warning of result.warnings) {
      console.error(`warning: ${warning}`);
    }

    if (parsed.dryRun) {
      console.log(`=== DRY RUN: ${result.forwardPath} ===`);
      console.log(result.forwardSql);
      console.log(`=== DRY RUN: ${result.reversePath} ===`);
      console.log(result.reverseSql);
    } else {
      console.log(`wrote ${result.forwardPath}`);
      console.log(`wrote ${result.reversePath}`);
    }
    return 0;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 1;
  }
}

export async function main(args: string[] = process.argv.slice(2)): Promise<number> {
  const command = args[0];
  if (!command) {
    console.error(USAGE);
    return 1;
  }

  switch (command) {
    case "lint": {
      const dir = args.at(1);
      if (args.length > 2 || dir?.startsWith("--")) {
        console.error("usage: demosdfx lint [dir]");
        return 1;
      }
      return await dataFixLint(dir);
    }
    case "run": {
      const environment = args.at(1);
      const file = args.at(2);
      const flag = args.at(3);
      if (
        !environment ||
        environment.startsWith("--") ||
        !file ||
        file.startsWith("--") ||
        args.length > 4 ||
        (flag !== undefined && flag !== "--apply")
      ) {
        console.error("usage: demosdfx run <env> <file> [--apply]");
        return 1;
      }
      return await dataFix(environment, file, {
        apply: flag === "--apply",
        approvedBy: process.env.APPROVED_BY,
        appliedBy: process.env.APPLIED_BY,
        gitCommit: process.env.GIT_COMMIT,
        buildUrl: process.env.BUILD_URL,
        ...(process.env.DATA_FIX_RESULT_FILE ? { ciResultFile: process.env.DATA_FIX_RESULT_FILE } : {}),
      });
    }
    case "generate":
      return await runGenerateCommand(args.slice(1));
    default:
      console.error(`Unknown command: ${command}`);
      return 1;
  }
}
