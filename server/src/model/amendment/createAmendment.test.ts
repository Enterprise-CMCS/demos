import { Amendment as PrismaAmendment } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ContextUser } from "../../auth";
import { createAmendment } from "./createAmendment";
import { InsertAmendmentInput } from "./queries";

const addAmendment = vi.hoisted(() => vi.fn());

vi.mock("../../prismaClient", () => ({
  prisma: vi.fn(),
}));

vi.mock("./amendmentData", () => ({
  getAmendmentDataSource: vi.fn(() => ({ addAmendment })),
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

describe("createAmendment", () => {
  const mockTransaction = {};
  const mockPrismaClient = {
    $transaction: vi.fn((callback) => callback(mockTransaction)),
  };
  const mockUser = {} as ContextUser;

  const testInput: InsertAmendmentInput = {
    demonstrationId: "518aa497-d547-422e-95a0-02076c7f7698",
    name: "The Amendment",
    description: "A description of an amendment",
    signatureLevelId: "OA",
  };

  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(prisma).mockReturnValue(mockPrismaClient as any);
    // Note: this line is necessary because resetAllMocks() clears the implementation each time
    mockPrismaClient.$transaction.mockImplementation((callback) => callback(mockTransaction));
  });

  it("should add the amendment inside a single transaction", async () => {
    const createdAmendment = { id: "amendment-1" } as PrismaAmendment;
    vi.mocked(addAmendment).mockResolvedValueOnce(createdAmendment);

    const result = await createAmendment(testInput, mockUser);

    expect(mockPrismaClient.$transaction).toHaveBeenCalledOnce();
    expect(getAmendmentDataSource).toHaveBeenCalledExactlyOnceWith(mockUser);
    expect(addAmendment).toHaveBeenCalledExactlyOnceWith(testInput, mockTransaction);
    expect(result).toBe(createdAmendment);
    expect(handlePrismaError).not.toHaveBeenCalled();
  });

  it("should pass an error from adding the amendment to handlePrismaError", async () => {
    const addError = new Error("Database connection failed");
    vi.mocked(addAmendment).mockRejectedValueOnce(addError);

    await expect(createAmendment(testInput, mockUser)).rejects.toThrow(testHandlePrismaError);

    expect(handlePrismaError).toHaveBeenCalledExactlyOnceWith(addError);
  });
});
