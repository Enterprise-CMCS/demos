import fs from "node:fs";
import path from "node:path";

import { lintFile, lintReversePairs, parseHeader } from "./dataFixFile";
import type { DataFixHeader } from "./dataFixFile";

export const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..", "..");
export const DEFAULT_FIX_DIR = path.join(REPO_ROOT, "server", "src", "data_fixes");
export const DEFAULT_MIGRATIONS_DIR = path.join(REPO_ROOT, "server", "src", "model", "migrations");

export function listEntries(dir: string): fs.Dirent[] {
  try {
    return fs.readdirSync(dir, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }
    throw error;
  }
}

export function listMigrations(migrationsDir: string = DEFAULT_MIGRATIONS_DIR): string[] {
  return listEntries(migrationsDir)
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort((left, right) => left.localeCompare(right));
}

export async function dataFixLint(dir: string = DEFAULT_FIX_DIR, migrationsDir: string = DEFAULT_MIGRATIONS_DIR) {
  const entries = listEntries(dir);
  const directories = [
    { path: dir, relativePath: "", entries },
    ...entries
      .filter((entry) => entry.isDirectory())
      .sort((left, right) => left.name.localeCompare(right.name))
      .map((entry) => ({
        path: path.join(dir, entry.name),
        relativePath: entry.name,
        entries: listEntries(path.join(dir, entry.name)),
      })),
  ];
  const migrations = listMigrations(migrationsDir);
  const problems: string[] = [];
  let sqlFileCount = 0;

  for (const directory of directories) {
    const files = directory.entries.filter((entry) => entry.isFile()).map((entry) => entry.name).sort();
    const allSqlFiles = files.filter((file) => file.toLowerCase().endsWith(".sql"));
    const sqlFiles = allSqlFiles.filter((file) => file.endsWith(".sql"));
    const displayName = (file: string) => path.join(directory.relativePath, file);

    sqlFileCount += sqlFiles.length;
    problems.push(
      ...allSqlFiles
        .filter((file) => !file.endsWith(".sql"))
        .map((file) => `${displayName(file)}: SQL file names must use the lowercase .sql extension`),
      ...files
        .filter((file) => file.toLowerCase().endsWith(".csv"))
        .map((file) => `${displayName(file)}: CSV files must not be committed to the data fix folder`),
    );

    const headers = new Map<string, DataFixHeader>();
    for (const file of sqlFiles) {
      const sql = fs.readFileSync(path.join(directory.path, file), "utf8");
      try {
        headers.set(file, parseHeader(sql));
      } catch {
        // lintFile reports malformed headers; only parsed headers can be checked as pairs.
      }
      problems.push(...(await lintFile(file, sql, files, migrations)).map((problem) => `${displayName(file)}: ${problem}`));
    }
    for (const [file, pairProblems] of lintReversePairs(headers)) {
      problems.push(...pairProblems.map((problem) => `${displayName(file)}: ${problem}`));
    }
  }

  if (sqlFileCount === 0 && problems.length === 0) {
    console.log(`no fix files in ${dir}`);
    return 0;
  }

  if (problems.length > 0) {
    problems.forEach((problem) => console.error(problem));
    console.error(`data fix lint failed with ${problems.length} problem(s)`);
    return 1;
  }
  console.log(`data fix lint passed for ${sqlFileCount} file(s)`);
  return 0;
}
