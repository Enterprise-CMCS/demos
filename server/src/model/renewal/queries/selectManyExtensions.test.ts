import { Renewal as PrismaExtension } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "../../../prismaClient";
import { selectManyExtensions } from "./selectManyExtensions";

vi.mock("../../../prismaClient", () => ({
  prisma: vi.fn(),
}));

describe("selectManyExtensions", () => {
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

  const testExtensionId = "extension-1";
  const testExtensionId2 = "extension-2";
  const where = {
    id: testExtensionId,
  };
  const expectedCall = {
    where: { id: testExtensionId },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma).mockReturnValue(mockPrismaClient as never);
  });

  it("should get extensions from the database directly if no transaction is given", async () => {
    await selectManyExtensions(where);
    expect(regularMocks.renewal.findMany).toHaveBeenCalledExactlyOnceWith(expectedCall);
    expect(transactionMocks.renewal.findMany).not.toHaveBeenCalled();
  });

  it("should get extensions via a transaction if one is given", async () => {
    await selectManyExtensions(where, mockTransaction);
    expect(regularMocks.renewal.findMany).not.toHaveBeenCalled();
    expect(transactionMocks.renewal.findMany).toHaveBeenCalledExactlyOnceWith(expectedCall);
  });

  it("returns an empty array when no extensions are found", async () => {
    regularMocks.renewal.findMany.mockResolvedValueOnce([]);
    const result = await selectManyExtensions(where);
    expect(regularMocks.renewal.findMany).toHaveBeenCalledExactlyOnceWith(expectedCall);
    expect(result).toEqual([]);
  });

  it("returns all extensions that are found", async () => {
    const extensions = [{ id: testExtensionId }, { id: testExtensionId2 }] as PrismaExtension[];
    regularMocks.renewal.findMany.mockResolvedValueOnce(extensions);

    const result = await selectManyExtensions(where);
    expect(regularMocks.renewal.findMany).toHaveBeenCalledExactlyOnceWith(expectedCall);
    expect(result).toBe(extensions);
  });
});
