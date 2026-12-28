import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getDatabaseConfig: vi.fn(),
}));

vi.mock("demos-shared-library/database", () => ({
  getDatabaseConfig: mocks.getDatabaseConfig,
}));
vi.mock("pg", () => ({
  Pool: vi.fn(class Pool {}),
}));

describe("getDbPool", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it("shares a pool across concurrent calls", async () => {
    mocks.getDatabaseConfig.mockResolvedValue({ max: 2 });
    const { getDbPool } = await import("./pool");
    const [first, second] = await Promise.all([getDbPool(), getDbPool()]);

    expect(first).toBe(second);
    expect(mocks.getDatabaseConfig).toHaveBeenCalledOnce();
    expect(mocks.getDatabaseConfig).toHaveBeenCalledWith(
      process.env.DATABASE_SECRET_ARN,
      { max: 2 }
    );
  });

  it("propagates configuration errors and retries on a later call", async () => {
    mocks.getDatabaseConfig.mockRejectedValueOnce(new Error("Secret unavailable"));
    mocks.getDatabaseConfig.mockResolvedValueOnce({ max: 2 });
    const { getDbPool } = await import("./pool");

    await expect(getDbPool()).rejects.toThrow("Secret unavailable");
    await expect(getDbPool()).resolves.toBeDefined();
    expect(mocks.getDatabaseConfig).toHaveBeenCalledTimes(2);
  });
});
