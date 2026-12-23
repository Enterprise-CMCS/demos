import fs from "node:fs";
import { parseArgs } from "node:util";

import { dataFix } from "./dataFix";
import { parseGuardToken } from "./dataFixFile";
import { dataFixLint } from "./dataFixLint";
import { generateDataFix } from "./generate";
import type { GenerateMeta } from "./generate";

const USAGE = "usage: demosdfx <lint [dir] | run <env> <file> [--apply] | generate --sql <path> [options]>";
const GENERATE_USAGE =
  "usage: demosdfx generate --sql <path> [--meta <json>] [--ticket <id>] [--slug <slug>] [--author <name>] " +
  "[--data-owner <name>] [--environments <list>] [--source <text>] [--expected-rows <n>] " +
  "[--requires-migration <name>] [--allow-guard <code:table(target)=count>] [--date <YYYYMMDD>] " +
  "[--out-dir <dir>] [--dry-run] [--force]";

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

const GENERATE_PARSE_OPTIONS = {
  sql: { type: "string" },
  meta: { type: "string" },
  ticket: { type: "string" },
  slug: { type: "string" },
  author: { type: "string" },
  "data-owner": { type: "string" },
  environments: { type: "string" },
  source: { type: "string" },
  "expected-rows": { type: "string" },
  "requires-migration": { type: "string" },
  "allow-guard": { type: "string", multiple: true },
  date: { type: "string" },
  "out-dir": { type: "string" },
  "dry-run": { type: "boolean", default: false },
  force: { type: "boolean", default: false },
} as const;

function parseGenerateArgs(args: string[]): ParsedGenerateArgs {
  const { values } = parseArgs({
    args,
    options: GENERATE_PARSE_OPTIONS,
    strict: true,
    allowPositionals: false,
  });

  if (!values.sql) {
    throw new Error("--sql <path> is required");
  }

  const allowGuards = values["allow-guard"];
  if (allowGuards) {
    for (const token of allowGuards) {
      parseGuardToken(token);
    }
  }

  const overrides: Partial<GenerateMeta> = {
    ticket: values.ticket,
    slug: values.slug,
    author: values.author,
    dataOwner: values["data-owner"],
    environments: values.environments,
    source: values.source,
    expectedRows: values["expected-rows"] !== undefined ? parseExpectedRows(values["expected-rows"]) : undefined,
    requiresMigration: values["requires-migration"],
    allowGuards,
    datePrefix: values.date,
  };

  return {
    sqlPath: values.sql,
    metaPath: values.meta,
    outDir: values["out-dir"],
    dryRun: values["dry-run"],
    force: values.force,
    overrides,
  };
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

  const allowGuardsRaw = obj.allowGuards ?? obj.allow_guards;
  let allowGuards: string[] | undefined;
  if (allowGuardsRaw !== undefined && allowGuardsRaw !== null) {
    if (Array.isArray(allowGuardsRaw)) {
      if (!allowGuardsRaw.every((item) => typeof item === "string")) {
        throw new Error("meta field allow_guards must be a string or string array");
      }
      allowGuards = allowGuardsRaw;
    } else if (typeof allowGuardsRaw === "string") {
      allowGuards = allowGuardsRaw.split(",").map((item) => item.trim());
    } else {
      throw new Error("meta field allow_guards must be a string or string array");
    }
    for (const token of allowGuards) {
      parseGuardToken(token);
    }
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
    allowGuards,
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
      allowGuards: parsed.overrides.allowGuards ?? fileMeta.allowGuards,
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
