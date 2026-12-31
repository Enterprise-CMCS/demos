import { beforeEach, describe, expect, it, vi } from "vitest";
import { createRenewal } from "./createRenewal";
import { ApplicationStatus, ApplicationType, PhaseName } from "../../types";
import { Prisma } from "@prisma/client";

vi.mock("../../prismaClient", () => ({
  prisma: vi.fn(),
}));

vi.mock(".", () => ({
  validateCreateRenewalInput: vi.fn(),
}));

import { prisma } from "../../prismaClient";
import { validateCreateRenewalInput } from ".";

describe("createRenewal", () => {
  const testDemonstrationId = "518aa497-d547-422e-95a0-02076c7f7698";
  const testRenewalName = "The Renewal";
  const testRenewalTypeId: ApplicationType = "Renewal";
  const testRenewalStatusId: ApplicationStatus = "Pre-Submission";
  const testRenewalPhaseId: PhaseName = "Concept";

  const transactionMocks = {
    application: {
      create: vi.fn(),
    },
    renewal: {
      create: vi.fn(),
    },
  };

  const mockTransaction = {
    application: {
      create: transactionMocks.application.create,
    },
    renewal: {
      create: transactionMocks.renewal.create,
    },
  };

  const mockPrismaClient = {
    $transaction: vi.fn((callback) => callback(mockTransaction)),
  };

  const testRenewalId = "8167c039-9c08-4203-b7d2-9e35ec156993";
  const testRenewalDescription = "A description of a renewal";

  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(prisma).mockReturnValue(mockPrismaClient as any);
    // Note: this line is necessary because resetAllMocks() clears the implementation each time
    mockPrismaClient.$transaction.mockImplementation((callback) => callback(mockTransaction));
  });

  it("should validate and create an application and a renewal in a transaction", async () => {
    transactionMocks.application.create.mockResolvedValueOnce({
      id: testRenewalId,
      applicationTypeId: testRenewalTypeId,
    });
    const testInput: Pick<
      Prisma.RenewalUncheckedCreateInput,
      "demonstrationId" | "name" | "description" | "signatureLevelId"
    > = {
      demonstrationId: testDemonstrationId,
      name: testRenewalName,
      description: testRenewalDescription,
      signatureLevelId: "OA",
    };
    await createRenewal(testInput);
    expect(validateCreateRenewalInput).toHaveBeenCalledExactlyOnceWith(
      {
        demonstrationId: testDemonstrationId,
        name: testRenewalName,
        description: testRenewalDescription,
        signatureLevelId: "OA",
      },
      mockTransaction
    );
    expect(transactionMocks.application.create).toHaveBeenCalledExactlyOnceWith({
      data: {
        applicationTypeId: testRenewalTypeId,
      },
    });
    expect(transactionMocks.renewal.create).toHaveBeenCalledExactlyOnceWith({
      data: {
        id: testRenewalId,
        applicationTypeId: testRenewalTypeId,
        demonstrationId: testDemonstrationId,
        name: testRenewalName,
        description: testRenewalDescription,
        statusId: testRenewalStatusId,
        currentPhaseId: testRenewalPhaseId,
        demonstrationStatusId: "Approved" satisfies ApplicationStatus,
        signatureLevelId: "OA",
      },
    });
  });
});
