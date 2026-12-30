import { Amendment as PrismaAmendment } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "../../../prismaClient";
import { updateAmendmentById } from "./updateAmendmentById";

vi.mock("../../../prismaClient", () => ({
  prisma: vi.fn(),
}));

describe("updateAmendmentById", () => {
  const regularUpdate = vi.fn();
  const transactionUpdate = vi.fn();
  const mockTransaction = { amendment: { update: transactionUpdate } } as any;

  const testAmendmentId = "amendment-1";
  const data = { name: "A new name" };
  const expectedCall = { where: { id: testAmendmentId }, data };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma).mockReturnValue({ amendment: { update: regularUpdate } } as never);
  });

  it("should update the amendment using the database directly if no transaction is given", async () => {
    const updated = { id: testAmendmentId } as PrismaAmendment;
    regularUpdate.mockResolvedValueOnce(updated);

    const result = await updateAmendmentById(testAmendmentId, data);

    expect(regularUpdate).toHaveBeenCalledExactlyOnceWith(expectedCall);
    expect(transactionUpdate).not.toHaveBeenCalled();
    expect(result).toBe(updated);
  });

  it("should update the amendment via a transaction if one is given", async () => {
    await updateAmendmentById(testAmendmentId, data, mockTransaction);

    expect(transactionUpdate).toHaveBeenCalledExactlyOnceWith(expectedCall);
    expect(regularUpdate).not.toHaveBeenCalled();
  });
});
