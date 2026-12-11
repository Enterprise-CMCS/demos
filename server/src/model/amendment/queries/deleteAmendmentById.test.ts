import { Amendment as PrismaAmendment } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "../../../prismaClient";
import { deleteAmendmentById } from "./deleteAmendmentById";

vi.mock("../../../prismaClient", () => ({
  prisma: vi.fn(),
}));

describe("deleteAmendmentById", () => {
  const testAmendmentId = "amendment-1";
  const expectedCall = { where: { id: testAmendmentId } };
  const deleted = { id: testAmendmentId } as PrismaAmendment;

  const buildClient = () => ({
    application: { delete: vi.fn() },
    amendment: { delete: vi.fn().mockResolvedValue(deleted) },
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should delete the application and then the amendment using the given transaction", async () => {
    const mockTransaction = buildClient();
    const callOrder: string[] = [];
    mockTransaction.application.delete.mockImplementation(async () => {
      callOrder.push("application");
    });
    mockTransaction.amendment.delete.mockImplementation(async () => {
      callOrder.push("amendment");
      return deleted;
    });

    const result = await deleteAmendmentById(testAmendmentId, mockTransaction as any);

    expect(mockTransaction.application.delete).toHaveBeenCalledExactlyOnceWith(expectedCall);
    expect(mockTransaction.amendment.delete).toHaveBeenCalledExactlyOnceWith(expectedCall);
    expect(callOrder).toEqual(["application", "amendment"]);
    expect(result).toBe(deleted);
    expect(prisma).not.toHaveBeenCalled();
  });

  it("should open its own transaction if none is given", async () => {
    const innerClient = buildClient();
    const mockPrismaClient = {
      $transaction: vi.fn((callback) => callback(innerClient)),
    };
    vi.mocked(prisma).mockReturnValue(mockPrismaClient as never);

    const result = await deleteAmendmentById(testAmendmentId);

    expect(mockPrismaClient.$transaction).toHaveBeenCalledOnce();
    expect(innerClient.application.delete).toHaveBeenCalledExactlyOnceWith(expectedCall);
    expect(innerClient.amendment.delete).toHaveBeenCalledExactlyOnceWith(expectedCall);
    expect(result).toBe(deleted);
  });
});
