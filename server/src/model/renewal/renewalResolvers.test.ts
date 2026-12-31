import { describe, it, expect, vi, beforeEach } from "vitest";
import { __updateRenewal, deleteRenewal, renewalResolvers } from "./renewalResolvers";
import {
  ApplicationStatus,
  ClearanceLevel,
  CreateRenewalInput,
  PhaseName,
  SignatureLevel,
  UpdateRenewalInput,
} from "../../types";
import {
  ApplicationTagSuggestion as PrismaApplicationTagSuggestion,
  Renewal as PrismaRenewal,
} from "@prisma/client";
import { TZDate } from "@date-fns/tz";

// Mock imports
import { prisma } from "../../prismaClient";
import {
  deleteApplication,
  // None of these are tested but need to be exported to avoid mocking issues
} from "../application";
import { checkOptionalNotNullFields } from "../../errors/checkOptionalNotNullFields";
import { handlePrismaError } from "../../errors/handlePrismaError";
import {
  checkInputDateIsStartOfDay,
  checkInputDateIsEndOfDay,
} from "../applicationDate/checkInputDateFunctions";
import {
  EasternTZDate,
  formatDateToPlainDate,
  parseLocalDateToEasternTZDate,
} from "../../dateUtilities";
import { ContextUser, GraphQLContext } from "../../auth";
import { getDemonstration } from "../demonstration";
import { getRenewal } from "./renewalData";
import { getManyDocuments } from "../document";
import { selectManyApplicationPhases } from "../applicationPhase/queries";
import { selectManyApplicationTagAssignments } from "../applicationTagAssignment/queries";
import { ApplicationTagAssignmentQueryResult } from "../applicationTagAssignment/queries";
import { selectManyApplicationTagSuggestions } from "../applicationTagSuggestion/queries";
import { createRenewal } from ".";

vi.mock("../../prismaClient", () => ({
  prisma: vi.fn(),
}));

vi.mock("./renewalData", () => ({
  getRenewal: vi.fn(),
}));

vi.mock("../document", () => ({
  getManyDocuments: vi.fn(),
}));

vi.mock("../applicationPhase/queries", () => ({
  selectManyApplicationPhases: vi.fn(),
}));

vi.mock("../demonstration", () => ({
  getDemonstration: vi.fn(),
}));

vi.mock("../applicationTagAssignment/queries", () => ({
  selectManyApplicationTagAssignments: vi.fn(),
}));

vi.mock("../applicationTagSuggestion/queries", () => ({
  selectManyApplicationTagSuggestions: vi.fn(),
}));

vi.mock("../application", () => ({
  getApplication: vi.fn(),
  getManyApplications: vi.fn(),
  deleteApplication: vi.fn(),
}));

vi.mock("../../errors/checkOptionalNotNullFields", () => ({
  checkOptionalNotNullFields: vi.fn(),
}));

const testHandlePrismaError = new Error("Test handlePrismaError!");
vi.mock("../../errors/handlePrismaError", () => ({
  handlePrismaError: vi.fn(() => {
    throw testHandlePrismaError;
  }),
}));

vi.mock("../applicationDate/checkInputDateFunctions", () => ({
  checkInputDateIsStartOfDay: vi.fn(),
  checkInputDateIsEndOfDay: vi.fn(),
}));

vi.mock("../../dateUtilities", () => ({
  parseLocalDateToEasternTZDate: vi.fn(),
  formatDateToPlainDate: vi.fn(),
}));

vi.mock(".", () => ({
  createRenewal: vi.fn(),
}));

describe("renewalResolvers", () => {
  const regularMocks = {
    renewal: {
      update: vi.fn(),
    },
  };

  const mockTransaction = {};
  const mockPrismaClient = {
    $transaction: vi.fn((callback) => callback(mockTransaction)),
    renewal: {
      update: regularMocks.renewal.update,
    },
  };

  const mockUser: Partial<ContextUser> = {
    id: "user-123",
  };
  const mockContext: Partial<GraphQLContext> = {
    user: mockUser as ContextUser,
  };

  const testRenewalId = "8167c039-9c08-4203-b7d2-9e35ec156993";
  const testRenewalDescription = "A description of a renewal";

  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(prisma).mockReturnValue(mockPrismaClient as any);
    // Note: this line is necessary because resetAllMocks() clears the implementation each time
    mockPrismaClient.$transaction.mockImplementation((callback) => callback(mockTransaction));
  });

  describe("Query.renewal", () => {
    it("delegates to `renewalData.getRenewal`", async () => {
      await renewalResolvers.Query.renewal(
        undefined,
        { id: "abc123" },
        mockContext as GraphQLContext
      );
      expect(getRenewal).toHaveBeenCalledExactlyOnceWith({ id: "abc123" }, mockUser);
    });
  });

  describe("Renewal.documents", () => {
    it("delegates to `documentData.getManyDocuments`", async () => {
      const mockRenewal = { id: "abc123" } as PrismaRenewal;
      await renewalResolvers.Renewal.documents(
        mockRenewal,
        undefined,
        mockContext as GraphQLContext
      );
      expect(getManyDocuments).toHaveBeenCalledExactlyOnceWith(
        { applicationId: "abc123" },
        mockUser
      );
    });
  });

  describe("Renewal.phases", () => {
    it("delegates to `applicationPhaseData/queries.selectManyApplicationPhases`", async () => {
      await renewalResolvers.Renewal.phases({ id: "renewalId" } as PrismaRenewal);
      expect(selectManyApplicationPhases).toHaveBeenCalledExactlyOnceWith({
        applicationId: "renewalId",
      });
    });
  });

  describe("Renewal.effectivePlainDate", () => {
    it("defers to formatDateToPlainDate", () => {
      const renewal = {
        effectiveDate: new Date("2026-09-24 00:00:00.000 -0400"),
      } as Partial<PrismaRenewal>;

      renewalResolvers.Renewal.effectivePlainDate(renewal as PrismaRenewal);
      expect(formatDateToPlainDate).toHaveBeenCalledWith(renewal.effectiveDate);
    });

    it("returns null when effectiveDate is null", () => {
      const renewal = {
        effectiveDate: null,
      } as Partial<PrismaRenewal>;
      const result = renewalResolvers.Renewal.effectivePlainDate(renewal as PrismaRenewal);
      expect(result).toBeNull();
    });
  });

  describe("Renewal.tags", () => {
    it("delegates to applicationTagAssignmentData/queries.selectManyApplicationTagAssignments and maps result", async () => {
      const mockRenewal = { id: "abc123" } as PrismaRenewal;
      vi.mocked(selectManyApplicationTagAssignments).mockResolvedValueOnce([
        {
          tag: {
            tagNameId: "Tag1",
            statusId: "Approved",
          },
        },
        {
          tag: {
            tagNameId: "Tag2",
            statusId: "Unapproved",
          },
        },
      ] as ApplicationTagAssignmentQueryResult[]);

      const result = await renewalResolvers.Renewal.tags(mockRenewal);
      expect(selectManyApplicationTagAssignments).toHaveBeenCalledExactlyOnceWith({
        applicationId: "abc123",
      });
      expect(result).toEqual([
        {
          tagName: "Tag1",
          approvalStatus: "Approved",
        },
        {
          tagName: "Tag2",
          approvalStatus: "Unapproved",
        },
      ]);
    });
  });

  describe("Renewal.applicationTagSuggestions", () => {
    it("delegates to applicationTagSuggestionData/queries.selectManyApplicationTagSuggestions and maps result", async () => {
      const mockRenewal = { id: "abc123" } as PrismaRenewal;
      vi.mocked(selectManyApplicationTagSuggestions).mockResolvedValueOnce([
        {
          value: "Suggestion1",
        },
        {
          value: "Suggestion2",
        },
      ] as PrismaApplicationTagSuggestion[]);

      const result = await renewalResolvers.Renewal.suggestedApplicationTags(mockRenewal);
      expect(selectManyApplicationTagSuggestions).toHaveBeenCalledExactlyOnceWith({
        applicationId: "abc123",
        statusId: {
          in: ["Pending"],
        },
      });
      expect(result).toEqual(["Suggestion1", "Suggestion2"]);
    });
  });

  describe("Renewal.currentPhaseName", () => {
    it("returns currentPhaseId", () => {
      const renewal = {
        currentPhaseId: "Application Intake" satisfies PhaseName,
      } as PrismaRenewal;

      const result = renewalResolvers.Renewal.currentPhaseName(renewal);
      expect(result).toBe(renewal.currentPhaseId);
    });
  });

  describe("Renewal.signatureLevel", () => {
    it("returns signatureLevelId", () => {
      const renewal = {
        signatureLevelId: "OA" satisfies SignatureLevel,
      } as PrismaRenewal;

      const result = renewalResolvers.Renewal.signatureLevel(renewal);
      expect(result).toBe(renewal.signatureLevelId);
    });
  });

  describe("Renewal.status", () => {
    it("returns statusId", () => {
      const renewal = {
        statusId: "Pre-Submission" satisfies ApplicationStatus,
      } as PrismaRenewal;

      const result = renewalResolvers.Renewal.status(renewal);
      expect(result).toBe(renewal.statusId);
    });
  });

  describe("Renewal.clearanceLevel", () => {
    it("returns clearanceLevelId", () => {
      const renewal = {
        clearanceLevelId: "COMMs" satisfies ClearanceLevel,
      } as PrismaRenewal;

      const result = renewalResolvers.Renewal.clearanceLevel(renewal);
      expect(result).toBe(renewal.clearanceLevelId);
    });
  });

  describe("Renewal.demonstrations", () => {
    it("delegates to `Demonstration.getDemonstration`", async () => {
      await renewalResolvers.Renewal.demonstration(
        { demonstrationId: "abc123" } as PrismaRenewal,
        {},
        mockContext as GraphQLContext
      );
      expect(getDemonstration).toHaveBeenCalledExactlyOnceWith({ id: "abc123" }, mockUser);
    });
  });

  describe("Mutation.createRenewal", () => {
    const testDemonstrationId = "123e4567-e89b-12d3-a456-426614174000";
    const testName = "Test Renewal";
    const testDescription = "This is a test renewal.";
    const testSignatureLevel = "OA" satisfies SignatureLevel;
    it("should call the createRenewal function with the right arguments", async () => {
      const testInput: { input: CreateRenewalInput } = {
        input: {
          demonstrationId: testDemonstrationId,
          name: testName,
          description: testDescription,
          signatureLevel: testSignatureLevel,
        },
      };

      await renewalResolvers.Mutation.createRenewal({}, testInput);
      expect(createRenewal).toHaveBeenCalledExactlyOnceWith({
        demonstrationId: testDemonstrationId,
        name: testName,
        description: testDescription,
        signatureLevelId: testSignatureLevel,
      });
    });
  });

  describe("__updateRenewal", () => {
    const testInput: { id: string; input: UpdateRenewalInput } = {
      id: testRenewalId,
      input: {
        description: testRenewalDescription,
      },
    };
    const expectedCheckOptionalNotNullFieldList = ["demonstrationId", "name"];
    const testEasternTZDate: EasternTZDate = {
      isEasternTZDate: true,
      easternTZDate: new TZDate(2025, 1, 1, 0, 0, 0, 0, "America/New_York"),
    };
    const testPlainDate = "2025-01-01";

    it("should call update on the renewal", async () => {
      const expectedCall = {
        where: {
          id: testRenewalId,
        },
        data: {
          description: testRenewalDescription,
        },
      };

      await __updateRenewal(undefined, testInput);

      expect(regularMocks.renewal.update).toHaveBeenCalledExactlyOnceWith(expectedCall);
      expect(checkOptionalNotNullFields).toHaveBeenCalledExactlyOnceWith(
        expectedCheckOptionalNotNullFieldList,
        testInput.input
      );
      expect(handlePrismaError).not.toHaveBeenCalled();
    });

    it("should not parse or check input dates if they don't exist", async () => {
      await __updateRenewal(undefined, testInput);

      expect(parseLocalDateToEasternTZDate).not.toHaveBeenCalled();
      expect(checkInputDateIsStartOfDay).not.toHaveBeenCalled();
      expect(checkInputDateIsEndOfDay).not.toHaveBeenCalled();
    });

    it("should not parse or check input dates if they are null, but should pass them through", async () => {
      const testInput: { id: string; input: UpdateRenewalInput } = {
        id: testRenewalId,
        input: {
          name: testRenewalDescription,
          effectivePlainDate: null,
        },
      };
      const expectedCall = {
        where: {
          id: testRenewalId,
        },
        data: {
          name: testRenewalDescription,
          effectiveDate: null,
        },
      };

      await __updateRenewal(undefined, testInput);
      expect(checkOptionalNotNullFields).toHaveBeenCalledExactlyOnceWith(
        expectedCheckOptionalNotNullFieldList,
        testInput.input
      );
      expect(regularMocks.renewal.update).toHaveBeenCalledExactlyOnceWith(expectedCall);
      expect(parseLocalDateToEasternTZDate).not.toHaveBeenCalled();
      expect(checkInputDateIsStartOfDay).not.toHaveBeenCalled();
      expect(checkInputDateIsEndOfDay).not.toHaveBeenCalled();
      expect(handlePrismaError).not.toHaveBeenCalled();
    });

    it("should parse and check effective date if it is provided", async () => {
      const testInput: { id: string; input: UpdateRenewalInput } = {
        id: testRenewalId,
        input: {
          effectivePlainDate: testPlainDate,
        },
      };
      vi.mocked(parseLocalDateToEasternTZDate).mockReturnValueOnce(testEasternTZDate);

      await __updateRenewal(undefined, testInput);

      expect(parseLocalDateToEasternTZDate).toHaveBeenCalledExactlyOnceWith(
        testPlainDate,
        "Start of Day"
      );
      expect(checkInputDateIsStartOfDay).toHaveBeenCalledExactlyOnceWith(
        "effectiveDate",
        testEasternTZDate
      );
      expect(checkInputDateIsEndOfDay).not.toHaveBeenCalled();
    });

    it("should properly handle an error if it occurs", async () => {
      const testError = new Error("Database connection failed");
      regularMocks.renewal.update.mockRejectedValueOnce(testError);

      await expect(__updateRenewal(undefined, testInput)).rejects.toThrowError(
        testHandlePrismaError
      );

      expect(handlePrismaError).toHaveBeenCalledExactlyOnceWith(testError);
    });
  });

  describe("deleteRenewal", () => {
    const testInput = {
      id: testRenewalId,
    };

    it("should call the delete function on the correct ID", async () => {
      await deleteRenewal(undefined, testInput);
      expect(deleteApplication).toHaveBeenCalledExactlyOnceWith(
        testRenewalId,
        "Renewal",
        mockTransaction
      );
    });
  });
});
