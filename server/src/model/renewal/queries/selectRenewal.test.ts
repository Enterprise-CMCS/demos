import { Renewal as PrismaRenewal } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "../../../prismaClient";
import { selectRenewal } from "./selectRenewal";

vi.mock("../../../prismaClient", () => ({
  prisma: vi.fn(),
}));

describe("selectRenewal", () => {
  const regularMocks = {
    renewal: {
      findAtMostOne: vi.fn(),
    },
  };
  const mockPrismaClient = {
    renewal: {
      findAtMostOne: regularMocks.renewal.findAtMostOne,
    },
  };
  const transactionMocks = {
    renewal: {
      findAtMostOne: vi.fn(),
    },
  };
  const mockTransaction = {
    renewal: {
      findAtMostOne: transactionMocks.renewal.findAtMostOne,
    },
  } as any;

  const testRenewalId = "renewal-1";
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

  it("should get renewal from the database directly if no transaction is given", async () => {
    await selectRenewal(where);
    expect(regularMocks.renewal.findAtMostOne).toHaveBeenCalledExactlyOnceWith(expectedCall);
    expect(transactionMocks.renewal.findAtMostOne).not.toHaveBeenCalled();
  });

  it("should get renewal via a transaction if one is given", async () => {
    await selectRenewal(where, mockTransaction);
    expect(regularMocks.renewal.findAtMostOne).not.toHaveBeenCalled();
    expect(transactionMocks.renewal.findAtMostOne).toHaveBeenCalledExactlyOnceWith(expectedCall);
  });

  it("returns null when no renewal is found", async () => {
    regularMocks.renewal.findAtMostOne.mockResolvedValueOnce(null);
    const result = await selectRenewal(where);
    expect(regularMocks.renewal.findAtMostOne).toHaveBeenCalledExactlyOnceWith(expectedCall);
    expect(result).toBeNull();
  });

  it("returns renewal that is found", async () => {
    const renewal = { id: testRenewalId } as PrismaRenewal;
    regularMocks.renewal.findAtMostOne.mockResolvedValueOnce(renewal);

    const result = await selectRenewal(where);
    expect(regularMocks.renewal.findAtMostOne).toHaveBeenCalledExactlyOnceWith(expectedCall);
    expect(result).toBe(renewal);
  });
});
