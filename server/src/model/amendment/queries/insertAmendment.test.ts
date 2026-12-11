import { Amendment as PrismaAmendment } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "../../../prismaClient";
import { ApplicationStatus, ApplicationType, PhaseName } from "../../../types";
import { insertAmendment, InsertAmendmentInput } from "./insertAmendment";

vi.mock("../../../prismaClient", () => ({
  prisma: vi.fn(),
}));

describe("insertAmendment", () => {
  const testAmendmentId = "8167c039-9c08-4203-b7d2-9e35ec156993";
  const testAmendmentTypeId: ApplicationType = "Amendment";
  const testAmendmentStatusId: ApplicationStatus = "Pre-Submission";
  const testAmendmentPhaseId: PhaseName = "Concept";
  const testInput: InsertAmendmentInput = {
    demonstrationId: "518aa497-d547-422e-95a0-02076c7f7698",
    name: "The Amendment",
    description: "A description of an amendment",
    signatureLevelId: "OA",
  };
  const inserted = { id: testAmendmentId } as PrismaAmendment;

  const buildClient = () => ({
    application: {
      create: vi.fn().mockResolvedValue({
        id: testAmendmentId,
        applicationTypeId: testAmendmentTypeId,
      }),
    },
    amendment: { create: vi.fn().mockResolvedValue(inserted) },
  });

  const expectInsertedRows = (client: ReturnType<typeof buildClient>) => {
    expect(client.application.create).toHaveBeenCalledExactlyOnceWith({
      data: { applicationTypeId: testAmendmentTypeId },
    });
    expect(client.amendment.create).toHaveBeenCalledExactlyOnceWith({
      data: {
        ...testInput,
        id: testAmendmentId,
        applicationTypeId: testAmendmentTypeId,
        statusId: testAmendmentStatusId,
        currentPhaseId: testAmendmentPhaseId,
        demonstrationStatusId: "Approved" satisfies ApplicationStatus,
      },
    });
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should create the application and then the amendment using the given transaction", async () => {
    const mockTransaction = buildClient();

    const result = await insertAmendment(testInput, mockTransaction as any);

    expectInsertedRows(mockTransaction);
    expect(result).toBe(inserted);
    expect(prisma).not.toHaveBeenCalled();
  });

  it("should open its own transaction if none is given", async () => {
    const innerClient = buildClient();
    const mockPrismaClient = {
      $transaction: vi.fn((callback) => callback(innerClient)),
    };
    vi.mocked(prisma).mockReturnValue(mockPrismaClient as never);

    const result = await insertAmendment(testInput);

    expect(mockPrismaClient.$transaction).toHaveBeenCalledOnce();
    expectInsertedRows(innerClient);
    expect(result).toBe(inserted);
  });
});
