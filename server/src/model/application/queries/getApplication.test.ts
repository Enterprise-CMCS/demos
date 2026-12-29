import { describe, it, expect, vi, beforeEach } from "vitest";
import { getApplication } from "./getApplication";
import { ApplicationType } from "../../../types.js";

// Mock imports
import { prisma } from "../../../prismaClient.js";

vi.mock("../../../prismaClient.js", () => ({
  prisma: vi.fn(),
}));

describe("getApplication", () => {
  const regularMocks = {
    application: {
      findUnique: vi.fn(),
    },
  };
  const transactionMocks = {
    application: {
      findUnique: vi.fn(),
    },
  };
  const mockTransaction = {
    application: {
      findUnique: transactionMocks.application.findUnique,
    },
  } as any;
  const mockPrismaClient = {
    application: {
      findUnique: regularMocks.application.findUnique,
    },
  };
  const testApplicationId = "8167c039-9c08-4203-b7d2-9e35ec156993";
  const testDemonstrationApplicationTypeId: ApplicationType = "Demonstration";

  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(prisma).mockReturnValue(mockPrismaClient as any);
  });

  it("should find the requested application without a transaction passed in", async () => {
    mockPrismaClient.application.findUnique.mockResolvedValue("Just a non-null response");
    const expectedCall = {
      where: {
        id: testApplicationId,
        applicationTypeId: testDemonstrationApplicationTypeId,
      },
      include: {
        demonstration: true,
        amendment: true,
        renewal: true,
      },
    };
    await getApplication(testApplicationId, {
      applicationTypeId: testDemonstrationApplicationTypeId,
    });
    expect(regularMocks.application.findUnique).toHaveBeenCalledExactlyOnceWith(expectedCall);
  });

  it("should find the requested application when a transaction is passed in", async () => {
    mockTransaction.application.findUnique.mockResolvedValue("Just a non-null response");
    const expectedCall = {
      where: {
        id: testApplicationId,
        applicationTypeId: testDemonstrationApplicationTypeId,
      },
      include: {
        demonstration: true,
        amendment: true,
        renewal: true,
      },
    };
    await getApplication(testApplicationId, {
      applicationTypeId: testDemonstrationApplicationTypeId,
      tx: mockTransaction,
    });
    expect(transactionMocks.application.findUnique).toHaveBeenCalledExactlyOnceWith(expectedCall);
  });

  it("returns the renewal for an extension application", async () => {
    const renewal = { id: testApplicationId, applicationTypeId: "Extension" };
    regularMocks.application.findUnique.mockResolvedValueOnce({
      demonstration: null,
      amendment: null,
      renewal,
    });

    await expect(
      getApplication(testApplicationId, { applicationTypeId: "Extension" })
    ).resolves.toEqual(renewal);
  });

  it("should throw if nothing is returned, and specify the type if available", async () => {
    mockPrismaClient.application.findUnique.mockResolvedValue(null);
    const expectedCall = {
      where: {
        id: testApplicationId,
        applicationTypeId: testDemonstrationApplicationTypeId,
      },
      include: {
        demonstration: true,
        amendment: true,
        renewal: true,
      },
    };
    await expect(
      getApplication(testApplicationId, { applicationTypeId: testDemonstrationApplicationTypeId })
    ).rejects.toThrowError(
      `Application of type ${testDemonstrationApplicationTypeId} with ID ${testApplicationId} not found`
    );
    expect(regularMocks.application.findUnique).toHaveBeenCalledExactlyOnceWith(expectedCall);
  });

  it("should throw if nothing is returned with a simple message if the type is not available", async () => {
    mockPrismaClient.application.findUnique.mockResolvedValue(null);
    const expectedCall = {
      where: {
        id: testApplicationId,
        applicationTypeId: undefined,
      },
      include: {
        demonstration: true,
        amendment: true,
        renewal: true,
      },
    };
    await expect(getApplication(testApplicationId)).rejects.toThrowError(
      `Application with ID ${testApplicationId} not found`
    );
    expect(regularMocks.application.findUnique).toHaveBeenCalledExactlyOnceWith(expectedCall);
  });
});
