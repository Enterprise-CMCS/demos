import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  release: vi.fn(),
  exportArchive: vi.fn(),
}));

vi.mock("../database/pool", () => ({
  getDbPool: vi.fn(async () => ({
    connect: async () => ({ query: mocks.query, release: mocks.release }),
  })),
}));
vi.mock("./exportArchive", () => ({ exportArchive: mocks.exportArchive }));

import { processExport } from "./processExport";

const message = {
  documentExportId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  s3Path: "exports/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  documents: [
    { id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", s3Path: "documents/one" },
    { id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", s3Path: "documents/two" },
  ],
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.query.mockImplementation(async (sql: string) => {
    if (sql.includes("SELECT status_id")) {
      return { rows: [{ status_id: "Pending" }], rowCount: 1 };
    }
    return { rows: [], rowCount: 1 };
  });
});

afterEach(() => vi.restoreAllMocks());

describe("processExport", () => {
  it("uploads before starting the transaction, then commits the export and document links", async () => {
    await processExport(message);

    expect(mocks.exportArchive).toHaveBeenCalledExactlyOnceWith(message);
    expect(mocks.query.mock.calls.map(([sql]) => sql.trim().split(/\s+/)[0])).toEqual([
      "SELECT", "BEGIN", "UPDATE", "INSERT", "COMMIT",
    ]);
    expect(mocks.exportArchive.mock.invocationCallOrder[0])
      .toBeLessThan(mocks.query.mock.invocationCallOrder[1]);
    expect(mocks.query.mock.calls[2][1]).toEqual([message.documentExportId, message.s3Path]);
    expect(mocks.query.mock.calls[3][1]).toEqual([
      message.documentExportId,
      message.documents.map((document) => document.id),
    ]);
    expect(mocks.release).toHaveBeenCalledOnce();
  });

  it.each(["Succeeded", "Failed"])("does not reprocess a %s export", async (status) => {
    mocks.query.mockImplementation(async (sql: string) => {
      if (sql.includes("SELECT status_id")) return { rows: [{ status_id: status }] };
      return { rows: [], rowCount: 1 };
    });

    await processExport(message);

    expect(mocks.exportArchive).not.toHaveBeenCalled();
    expect(mocks.query.mock.calls.map(([sql]) => sql.trim().split(/\s+/)[0])).toEqual([
      "SELECT",
    ]);
  });

  it("marks an archive failure Failed and acknowledges it", async () => {
    mocks.exportArchive.mockRejectedValueOnce(new Error("S3 unavailable"));

    await expect(processExport(message)).resolves.toBeUndefined();

    expect(mocks.query.mock.calls.map(([sql]) => sql.trim().split(/\s+/)[0])).toEqual([
      "SELECT", "UPDATE",
    ]);
    expect(mocks.query.mock.calls[1][0]).toContain("status_id = 'Failed'");
    expect(console.error).toHaveBeenCalledOnce();
  });

  it("rolls back a document link failure before marking the export Failed", async () => {
    mocks.query.mockImplementation(async (sql: string) => {
      if (sql.includes("SELECT status_id")) return { rows: [{ status_id: "Pending" }] };
      if (sql.includes("INSERT INTO")) throw new Error("Document no longer exists");
      return { rows: [], rowCount: 1 };
    });

    await expect(processExport(message)).resolves.toBeUndefined();

    expect(mocks.query.mock.calls.map(([sql]) => sql.trim().split(/\s+/)[0])).toEqual([
      "SELECT", "BEGIN", "UPDATE", "INSERT", "ROLLBACK", "UPDATE",
    ]);
    expect(mocks.query.mock.calls[5][0]).toContain("status_id = 'Failed'");
  });

  it("propagates an error if it cannot save the Failed status", async () => {
    mocks.exportArchive.mockRejectedValueOnce(new Error("S3 unavailable"));
    mocks.query.mockImplementation(async (sql: string) => {
      if (sql.includes("SELECT status_id")) return { rows: [{ status_id: "Pending" }] };
      if (sql.includes("status_id = 'Failed'")) throw new Error("Database unavailable");
      return { rows: [], rowCount: 1 };
    });

    const error = await processExport(message).catch((failure: unknown) => failure);
    expect(error).toBeInstanceOf(AggregateError);
    if (!(error instanceof AggregateError)) throw new Error("Expected an AggregateError");
    expect(error.errors.map((cause: Error) => cause.message)).toEqual([
      "S3 unavailable", "Database unavailable",
    ]);
    expect(mocks.query.mock.calls.some(([sql]) => sql === "BEGIN")).toBe(false);
    expect(mocks.release).toHaveBeenCalledWith(true);
  });

  it("discards the database connection if rollback fails", async () => {
    mocks.query.mockImplementation(async (sql: string) => {
      if (sql.includes("SELECT status_id")) return { rows: [{ status_id: "Pending" }] };
      if (sql.includes("INSERT INTO")) throw new Error("Insert failed");
      if (sql === "ROLLBACK") throw new Error("Rollback failed");
      return { rows: [], rowCount: 1 };
    });

    const error = await processExport(message).catch((failure: unknown) => failure);
    expect(error).toBeInstanceOf(AggregateError);
    if (!(error instanceof AggregateError)) throw new Error("Expected an AggregateError");
    expect(error.errors.map((cause: Error) => cause.message)).toEqual([
      "Insert failed", "Rollback failed",
    ]);
    expect(mocks.release).toHaveBeenCalledWith(true);
  });

  it("does not overwrite a successful export if commit outcome is unknown", async () => {
    mocks.query.mockImplementation(async (sql: string) => {
      if (sql.includes("SELECT status_id")) return { rows: [{ status_id: "Pending" }] };
      if (sql === "COMMIT") throw new Error("Commit outcome unknown");
      return { rows: [], rowCount: 1 };
    });

    await expect(processExport(message)).rejects.toThrow("Commit outcome unknown");
    expect(mocks.query.mock.calls.some(([sql]) => sql.includes("status_id = 'Failed'"))).toBe(false);
  });

  it("rejects a missing export without creating an archive", async () => {
    mocks.query.mockResolvedValueOnce({ rows: [] });

    await expect(processExport(message)).rejects.toThrow("Document export not found");
    expect(mocks.exportArchive).not.toHaveBeenCalled();
    expect(mocks.query.mock.calls.some(([sql]) => sql === "BEGIN")).toBe(false);
    expect(mocks.release).toHaveBeenCalledWith(true);
  });

});
