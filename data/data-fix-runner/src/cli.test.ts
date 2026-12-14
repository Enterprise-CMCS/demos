import { dataFix } from "./dataFix";
import { dataFixLint } from "./dataFixLint";
import { main } from "./cli";

vi.mock("./dataFix");
vi.mock("./dataFixLint");

describe("demosdfx CLI", () => {
  let originalArgv: string[];

  beforeEach(() => {
    originalArgv = process.argv;
    vi.resetAllMocks();
  });

  afterEach(() => {
    process.argv = originalArgv;
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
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
    expect(console.error).toHaveBeenCalledWith("usage: demosdfx <lint [dir] | run <env> <file> [--apply]>");
  });

  test("should handle an unknown command", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    process.argv = ["", "", "fake-command"];

    expect(await main()).toEqual(1);
    expect(console.error).toHaveBeenCalledWith("Unknown command: fake-command");
  });
});
