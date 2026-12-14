import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { dataFix } from "./dataFix";
import { dataFixLint } from "./dataFixLint";
import { main } from "./cli";

vi.mock("./dataFix");
vi.mock("./dataFixLint", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./dataFixLint")>()),
  dataFixLint: vi.fn(),
}));

describe("demosdfx CLI", () => {
  let originalArgv: string[];
  const tempDirs: string[] = [];

  function makeTempDir(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "demosdfx-cli-"));
    tempDirs.push(dir);
    return dir;
  }

  beforeEach(() => {
    originalArgv = process.argv;
    vi.resetAllMocks();
  });

  afterEach(() => {
    process.argv = originalArgv;
    vi.unstubAllEnvs();
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test.each([0, 1] as const)("should return lint exit code %s", async (exitCode) => {
    vi.mocked(dataFixLint).mockResolvedValueOnce(exitCode);
    process.argv = ["", "", "lint"];

    expect(await main()).toEqual(exitCode);
    expect(dataFixLint).toHaveBeenCalledExactlyOnceWith(undefined);
    expect(dataFix).not.toHaveBeenCalled();
  });

  test("should pass an optional folder to lint", async () => {
    vi.mocked(dataFixLint).mockResolvedValueOnce(0);
    process.argv = ["", "", "lint", "some/dir"];

    expect(await main()).toEqual(0);
    expect(dataFixLint).toHaveBeenCalledExactlyOnceWith("some/dir");
    expect(dataFix).not.toHaveBeenCalled();
  });

  test.each([["--unknown"], ["some/dir", "extra"]])("should reject invalid lint arguments %j", async (...args) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    process.argv = ["", "", "lint", ...args];

    expect(await main()).toEqual(1);
    expect(console.error).toHaveBeenCalledWith("usage: demosdfx lint [dir]");
    expect(dataFixLint).not.toHaveBeenCalled();
    expect(dataFix).not.toHaveBeenCalled();
  });

  test.each([
    { mode: "dry run", apply: false, exitCode: 0, ciResultFile: undefined },
    { mode: "apply", apply: true, exitCode: 1, ciResultFile: "/workspace/.data-fix-result.json" },
  ])("should pass Jenkins metadata with apply=$apply and return exit code $exitCode", async ({ apply, exitCode, ciResultFile }) => {
    vi.stubEnv("DATA_FIX_RESULT_FILE", ciResultFile);
    vi.stubEnv("APPROVED_BY", "test-approver");
    vi.stubEnv("APPLIED_BY", "test-user");
    vi.stubEnv("GIT_COMMIT", "test-commit");
    vi.stubEnv("BUILD_URL", "https://example.invalid/build/1");
    vi.mocked(dataFix).mockResolvedValueOnce(exitCode);
    process.argv = ["", "", "run", "dev", "example.sql", ...(apply ? ["--apply"] : [])];

    expect(await main()).toEqual(exitCode);
    expect(dataFix).toHaveBeenCalledExactlyOnceWith("dev", "example.sql", {
      apply,
      approvedBy: "test-approver",
      appliedBy: "test-user",
      gitCommit: "test-commit",
      buildUrl: "https://example.invalid/build/1",
      ...(ciResultFile ? { ciResultFile } : {}),
    });
    expect(dataFixLint).not.toHaveBeenCalled();
  });

  test.each([
    [],
    ["dev"],
    ["--apply", "example.sql"],
    ["dev", "--apply"],
    ["dev", "example.sql", "--unknown"],
    ["dev", "example.sql", "--apply", "extra"],
  ])("should reject invalid run arguments %j", async (...args) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    process.argv = ["", "", "run", ...args];

    expect(await main()).toEqual(1);
    expect(console.error).toHaveBeenCalledWith("usage: demosdfx run <env> <file> [--apply]");
    expect(dataFix).not.toHaveBeenCalled();
    expect(dataFixLint).not.toHaveBeenCalled();
  });

  test("should require a command", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    process.argv = ["", ""];

    expect(await main()).toEqual(1);
    expect(console.error).toHaveBeenCalledWith(
      "usage: demosdfx <lint [dir] | run <env> <file> [--apply] | generate --sql <path> [options]>",
    );
  });

  test("should handle an unknown command", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    process.argv = ["", "", "fake-command"];

    expect(await main()).toEqual(1);
    expect(console.error).toHaveBeenCalledWith("Unknown command: fake-command");
  });

  test("should write files to --out-dir using --meta JSON and CLI flag overrides", async () => {
    const tmpDir = makeTempDir();
    const outDir = path.join(tmpDir, "out");
    const sqlPath = path.join(tmpDir, "central.sql");
    const metaPath = path.join(tmpDir, "meta.json");
    fs.writeFileSync(
      sqlPath,
      "UPDATE demos_app.application SET is_migrated_from_pmda = true WHERE id = '00000000-0000-4000-8000-000000000001' AND is_migrated_from_pmda = false;",
    );
    fs.writeFileSync(
      metaPath,
      JSON.stringify({
        ticket: "DEMOS-1000",
        slug: "from_json",
        author: "JSON Author",
        data_owner: "JSON Owner",
        environments: ["dev", "test"],
        source: "JSON source",
        expected_rows: 1,
      }),
    );

    vi.spyOn(console, "log").mockImplementation(() => {});
    process.argv = [
      "", "", "generate",
      "--sql", sqlPath,
      "--meta", metaPath,
      "--ticket", "DEMOS-3152",
      "--date", "20261203",
      "--out-dir", outDir,
    ];

    expect(await main()).toEqual(0);

    const folderPath = path.join(outDir, "20261203_DEMOS-3152_from_json");
    const forwardSql = fs.readFileSync(path.join(folderPath, "20261203_DEMOS-3152_from_json.sql"), "utf8");
    const reverseSql = fs.readFileSync(path.join(folderPath, "20261203_DEMOS-3152_revert_from_json.sql"), "utf8");
    expect(forwardSql).toMatch(/-- ticket:\s+DEMOS-3152/);
    expect(forwardSql).toMatch(/-- environments:\s+dev, test/);
    expect(reverseSql).toContain("SET is_migrated_from_pmda = false");
  });

  test("should print SQL without writing files in generate --dry-run mode", async () => {
    const tmpDir = makeTempDir();
    const outDir = path.join(tmpDir, "out");
    const sqlPath = path.join(tmpDir, "central.sql");
    fs.writeFileSync(
      sqlPath,
      "UPDATE demos_app.application SET is_migrated_from_pmda = true WHERE id = '00000000-0000-4000-8000-000000000001' AND is_migrated_from_pmda = false;",
    );

    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    process.argv = [
      "", "", "generate",
      "--sql", sqlPath,
      "--ticket", "DEMOS-3152",
      "--slug", "flag_fix",
      "--date", "20261203",
      "--author", "Author",
      "--data-owner", "Owner",
      "--environments", "dev",
      "--source", "Jira",
      "--expected-rows", "1",
      "--out-dir", outDir,
      "--dry-run",
    ];

    expect(await main()).toEqual(0);
    expect(fs.existsSync(outDir)).toBe(false);
    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining("=== DRY RUN:"));
    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining("WITH affected AS ("));
  });

  test("should accept --flag=value syntax in generate", async () => {
    const tmpDir = makeTempDir();
    const outDir = path.join(tmpDir, "out");
    const sqlPath = path.join(tmpDir, "central.sql");
    fs.writeFileSync(
      sqlPath,
      "UPDATE demos_app.application SET is_migrated_from_pmda = true WHERE id = '00000000-0000-4000-8000-000000000001' AND is_migrated_from_pmda = false;",
    );

    vi.spyOn(console, "log").mockImplementation(() => {});
    process.argv = [
      "", "", "generate",
      `--sql=${sqlPath}`,
      "--ticket=DEMOS-3152",
      "--slug=eq_syntax",
      "--date=20261203",
      "--author=Author",
      "--data-owner=Owner",
      "--environments=dev",
      "--source=Jira",
      "--expected-rows=1",
      `--out-dir=${outDir}`,
      "--dry-run",
    ];

    expect(await main()).toEqual(0);
    expect(fs.existsSync(outDir)).toBe(false);
  });

  test("should write trigger warnings to stderr and exit 0 in generate --dry-run mode", async () => {
    const tmpDir = makeTempDir();
    const sqlPath = path.join(tmpDir, "central.sql");
    fs.writeFileSync(
      sqlPath,
      "UPDATE demos_app.demonstration SET name = 'Demo Updated' WHERE id = '00000000-0000-4000-8000-000000000001' AND name = 'Demo';",
    );

    vi.spyOn(console, "log").mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    process.argv = [
      "", "", "generate",
      "--sql", sqlPath,
      "--ticket", "DEMOS-3152",
      "--slug", "demo_fix",
      "--date", "20261203",
      "--author", "Author",
      "--data-owner", "Owner",
      "--environments", "dev",
      "--source", "Jira",
      "--expected-rows", "1",
      "--dry-run",
    ];

    expect(await main()).toEqual(0);
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringMatching(/^warning:.*prevent_changing_immutable_demonstration_fields/),
    );
  });

  test.for([
    { name: "missing --sql", args: () => [], expectedError: /--sql <path> is required/ },
    {
      name: "missing required metadata",
      args: (sqlPath: string) => ["--sql", sqlPath],
      expectedError: /missing required metadata field/,
    },
    {
      name: "invalid --expected-rows",
      args: (sqlPath: string) => ["--sql", sqlPath, "--expected-rows", "abc"],
      expectedError: /--expected-rows must be a non-negative integer/,
    },
    {
      name: "unknown option",
      args: (sqlPath: string) => ["--sql", sqlPath, "--bogus"],
      expectedError: /Unknown option '--bogus'/,
    },
    {
      name: "unexpected positional argument",
      args: (sqlPath: string) => ["--sql", sqlPath, "extra.sql"],
      expectedError: /Unexpected argument 'extra\.sql'/,
    },
  ])("should reject generate with $name", async ({ args, expectedError }) => {
    const tmpDir = makeTempDir();
    const sqlPath = path.join(tmpDir, "central.sql");
    fs.writeFileSync(
      sqlPath,
      "UPDATE demos_app.application SET is_migrated_from_pmda = true WHERE id = '00000000-0000-4000-8000-000000000001' AND is_migrated_from_pmda = false;",
    );
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    process.argv = ["", "", "generate", ...args(sqlPath)];

    expect(await main()).toEqual(1);
    expect(errorSpy).toHaveBeenCalledWith(expect.stringMatching(expectedError));
  });
});
