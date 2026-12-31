import { Renewal as PrismaRenewal } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "../../../prismaClient";
import { selectManyRenewals } from "./selectManyRenewals";

vi.mock("../../../prismaClient", () => ({
  prisma: vi.fn(),
}));

describe("selectManyRenewals", () => {
  const regularMocks = {
    renewal: {
      findMany: vi.fn(),
    },
  };
  const mockPrismaClient = {
    renewal: {
      findMany: regularMocks.renewal.findMany,
    },
  };
  const transactionMocks = {
    renewal: {
      findMany: vi.fn(),
    },
  };
  const mockTransaction = {
    renewal: {
      findMany: transactionMocks.renewal.findMany,
    },
  } as any;

  const testRenewalId = "renewal-1";
  const testRenewalId2 = "renewal-2";
  const where = {
    id: testRenewalId,
  };
  const expectedCall = {
    where: { id: testRenewalId },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma).mockReturnValue(mockPrismaClient as never);
  });

  it("should get renewals from the database directly if no transaction is given", async () => {
    await selectManyRenewals(where);
    expect(regularMocks.renewal.findMany).toHaveBeenCalledExactlyOnceWith(expectedCall);
    expect(transactionMocks.renewal.findMany).not.toHaveBeenCalled();
  });

  it("should get renewals via a transaction if one is given", async () => {
    await selectManyRenewals(where, mockTransaction);
    expect(regularMocks.renewal.findMany).not.toHaveBeenCalled();
    expect(transactionMocks.renewal.findMany).toHaveBeenCalledExactlyOnceWith(expectedCall);
  });

  it("returns an empty array when no renewals are found", async () => {
    regularMocks.renewal.findMany.mockResolvedValueOnce([]);
    const result = await selectManyRenewals(where);
    expect(regularMocks.renewal.findMany).toHaveBeenCalledExactlyOnceWith(expectedCall);
    expect(result).toEqual([]);
  });

  it("returns all renewals that are found", async () => {
    const renewals = [{ id: testRenewalId }, { id: testRenewalId2 }] as PrismaRenewal[];
    regularMocks.renewal.findMany.mockResolvedValueOnce(renewals);

    const result = await selectManyRenewals(where);
    expect(regularMocks.renewal.findMany).toHaveBeenCalledExactlyOnceWith(expectedCall);
    expect(result).toBe(renewals);
  });
});
