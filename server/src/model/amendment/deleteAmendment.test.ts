import { Amendment as PrismaAmendment } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ContextUser } from "../../auth";
import { deleteAmendment } from "./deleteAmendment";

const removeAmendment = vi.hoisted(() => vi.fn());

vi.mock("../../prismaClient", () => ({
  prisma: vi.fn(),
}));

vi.mock("./amendmentData", () => ({
  getAmendmentDataSource: vi.fn(() => ({ removeAmendment })),
}));

const testHandlePrismaError = new Error("Test handlePrismaError!");
vi.mock("../../errors/handlePrismaError", () => ({
  handlePrismaError: vi.fn(() => {
    throw testHandlePrismaError;
  }),
}));

import { prisma } from "../../prismaClient";
import { handlePrismaError } from "../../errors/handlePrismaError";
import { getAmendmentDataSource } from "./amendmentData";

describe("deleteAmendment", () => {
  const mockTransaction = {};
  const mockPrismaClient = {
    $transaction: vi.fn((callback) => callback(mockTransaction)),
  };
  const mockUser = {} as ContextUser;
  const testAmendmentId = "8167c039-9c08-4203-b7d2-9e35ec156993";

  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(prisma).mockReturnValue(mockPrismaClient as any);
    // Note: this line is necessary because resetAllMocks() clears the implementation each time
    mockPrismaClient.$transaction.mockImplementation((callback) => callback(mockTransaction));
  });

  it("should remove the amendment inside a single transaction", async () => {
    const removedAmendment = { id: testAmendmentId } as PrismaAmendment;
    vi.mocked(removeAmendment).mockResolvedValueOnce(removedAmendment);

    const result = await deleteAmendment(testAmendmentId, mockUser);

    expect(mockPrismaClient.$transaction).toHaveBeenCalledOnce();
    expect(getAmendmentDataSource).toHaveBeenCalledExactlyOnceWith(mockUser);
    expect(removeAmendment).toHaveBeenCalledExactlyOnceWith(testAmendmentId, mockTransaction);
    expect(result).toBe(removedAmendment);
    expect(handlePrismaError).not.toHaveBeenCalled();
  });

  it("should pass an error from removing the amendment to handlePrismaError", async () => {
    const removeError = new Error("Foreign key constraint failed");
    vi.mocked(removeAmendment).mockRejectedValueOnce(removeError);

    await expect(deleteAmendment(testAmendmentId, mockUser)).rejects.toThrow(testHandlePrismaError);

    expect(handlePrismaError).toHaveBeenCalledExactlyOnceWith(removeError);
  });
});
