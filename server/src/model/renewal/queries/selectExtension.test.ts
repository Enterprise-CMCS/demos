import { Renewal as PrismaExtension } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "../../../prismaClient";
import { selectExtension } from "./selectExtension";

vi.mock("../../../prismaClient", () => ({
  prisma: vi.fn(),
}));

describe("selectExtension", () => {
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

  const testExtensionId = "extension-1";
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

  it("should get extension from the database directly if no transaction is given", async () => {
    await selectExtension(where);
    expect(regularMocks.renewal.findAtMostOne).toHaveBeenCalledExactlyOnceWith(expectedCall);
    expect(transactionMocks.renewal.findAtMostOne).not.toHaveBeenCalled();
  });

  it("should get extension via a transaction if one is given", async () => {
    await selectExtension(where, mockTransaction);
    expect(regularMocks.renewal.findAtMostOne).not.toHaveBeenCalled();
    expect(transactionMocks.renewal.findAtMostOne).toHaveBeenCalledExactlyOnceWith(expectedCall);
  });

  it("returns null when no extension is found", async () => {
    regularMocks.renewal.findAtMostOne.mockResolvedValueOnce(null);
    const result = await selectExtension(where);
    expect(regularMocks.renewal.findAtMostOne).toHaveBeenCalledExactlyOnceWith(expectedCall);
    expect(result).toBeNull();
  });

  it("returns extension that is found", async () => {
    const extension = { id: testExtensionId } as PrismaExtension;
    regularMocks.renewal.findAtMostOne.mockResolvedValueOnce(extension);

    const result = await selectExtension(where);
    expect(regularMocks.renewal.findAtMostOne).toHaveBeenCalledExactlyOnceWith(expectedCall);
    expect(result).toBe(extension);
  });
});
