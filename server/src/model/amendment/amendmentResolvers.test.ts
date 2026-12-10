import { describe, it, expect, vi, beforeEach } from "vitest";
import { amendmentResolvers } from "./amendmentResolvers";
import {
  ApplicationStatus,
  ClearanceLevel,
  CreateAmendmentInput,
  PhaseName,
  SignatureLevel,
  UpdateAmendmentInput,
} from "../../types";
import {
  ApplicationTagSuggestion as PrismaApplicationTagSuggestion,
  Amendment as PrismaAmendment,
} from "@prisma/client";

// Mock imports
import { formatDateToPlainDate } from "../../dateUtilities";
import { ContextUser, GraphQLContext } from "../../auth";
import { getDemonstration } from "../demonstration";
import { getManyDocuments } from "../document";
import { selectManyApplicationTagAssignments } from "../applicationTagAssignment/queries";
import { ApplicationTagAssignmentQueryResult } from "../applicationTagAssignment/queries";
import { selectManyApplicationTagSuggestions } from "../applicationTagSuggestion/queries";
import { selectManyApplicationPhases } from "../applicationPhase/queries";
import { createAmendment, deleteAmendment, updateAmendment } from ".";
import { getAmendmentDataSource } from "./amendmentData";

vi.mock("../document", () => ({
  getManyDocuments: vi.fn(),
}));

vi.mock("../demonstration", () => ({
  getDemonstration: vi.fn(),
}));

vi.mock("../applicationPhase/queries", () => ({
  selectManyApplicationPhases: vi.fn(),
}));

vi.mock("../applicationTagAssignment/queries", () => ({
  selectManyApplicationTagAssignments: vi.fn(),
}));

vi.mock("../applicationTagSuggestion/queries", () => ({
  selectManyApplicationTagSuggestions: vi.fn(),
}));

vi.mock(".", () => ({
  createAmendment: vi.fn(),
  updateAmendment: vi.fn(),
  deleteAmendment: vi.fn(),
}));

vi.mock("../../dateUtilities", () => ({
  formatDateToPlainDate: vi.fn(),
}));

describe("amendmentResolvers", () => {
  const mockUser: Partial<ContextUser> = {};
  const amendmentDataSource = getAmendmentDataSource(mockUser as ContextUser);
  const mockContext: Partial<GraphQLContext> = {
    user: mockUser as ContextUser,
    dataSources: { amendment: amendmentDataSource },
  };
  const testAmendmentId = "8167c039-9c08-4203-b7d2-9e35ec156993";

  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(amendmentDataSource, "getAmendment").mockResolvedValue({} as PrismaAmendment);
  });

  describe("Query.amendment", () => {
    it("delegates to amendmentData.getAmendment", async () => {
      await amendmentResolvers.Query.amendment(
        undefined,
        { id: "abc123" },
        mockContext as GraphQLContext
      );
      expect(amendmentDataSource.getAmendment).toHaveBeenCalledExactlyOnceWith({ id: "abc123" });
    });
  });

  describe("Amendment.documents", () => {
    it("delegates to documentData.getManyDocuments", async () => {
      const mockAmendment = { id: "abc123" } as PrismaAmendment;
      await amendmentResolvers.Amendment.documents(
        mockAmendment,
        undefined,
        mockContext as GraphQLContext
      );
      expect(getManyDocuments).toHaveBeenCalledExactlyOnceWith(
        { applicationId: "abc123" },
        mockUser
      );
    });
  });

  describe("Amendment.demonstration", () => {
    it("delegates to `Demonstration.getDemonstration`", async () => {
      await amendmentResolvers.Amendment.demonstration(
        { demonstrationId: "abc123" } as PrismaAmendment,
        {},
        mockContext as GraphQLContext
      );
      expect(getDemonstration).toHaveBeenCalledExactlyOnceWith({ id: "abc123" }, mockUser);
    });
  });

  describe("Amendment.effectivePlainDate", () => {
    it("defers to formatDateToPlainDate", () => {
      const amendment = {
        effectiveDate: new Date("2026-09-24 00:00:00.000 -0400"),
      } as Partial<PrismaAmendment>;

      amendmentResolvers.Amendment.effectivePlainDate(amendment as PrismaAmendment);
      expect(formatDateToPlainDate).toHaveBeenCalledWith(amendment.effectiveDate);
    });

    it("returns null when effectiveDate is null", () => {
      const amendment = {
        effectiveDate: null,
      } as Partial<PrismaAmendment>;
      const result = amendmentResolvers.Amendment.effectivePlainDate(amendment as PrismaAmendment);
      expect(result).toBeNull();
    });
  });

  describe("Amendment.phases", () => {
    it("delegates to `applicationPhaseData/queries.selectManyApplicationPhases`", async () => {
      await amendmentResolvers.Amendment.phases({ id: "amendmentId" } as PrismaAmendment);
      expect(selectManyApplicationPhases).toHaveBeenCalledExactlyOnceWith({
        applicationId: "amendmentId",
      });
    });
  });

  describe("Amendment.tags", () => {
    it("delegates to applicationTagAssignmentData/queries.selectManyApplicationTagAssignments and maps result", async () => {
      const mockAmendment = { id: "abc123" } as PrismaAmendment;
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

      const result = await amendmentResolvers.Amendment.tags(mockAmendment);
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

  describe("Amendment.applicationTagSuggestions", () => {
    it("delegates to applicationTagSuggestionData/queries.selectManyApplicationTagSuggestions and maps result", async () => {
      const mockAmendment = { id: "abc123" } as PrismaAmendment;
      vi.mocked(selectManyApplicationTagSuggestions).mockResolvedValueOnce([
        {
          value: "Suggestion1",
        },
        {
          value: "Suggestion2",
        },
      ] as PrismaApplicationTagSuggestion[]);

      const result = await amendmentResolvers.Amendment.suggestedApplicationTags(mockAmendment);
      expect(selectManyApplicationTagSuggestions).toHaveBeenCalledExactlyOnceWith({
        applicationId: "abc123",
        statusId: {
          in: ["Pending"],
        },
      });
      expect(result).toEqual(["Suggestion1", "Suggestion2"]);
    });
  });

  describe("Amendment.currentPhaseName", () => {
    it("returns currentPhaseId", () => {
      const amendment = {
        currentPhaseId: "Application Intake" satisfies PhaseName,
      } as PrismaAmendment;

      const result = amendmentResolvers.Amendment.currentPhaseName(amendment);
      expect(result).toBe(amendment.currentPhaseId);
    });
  });

  describe("Amendment.signatureLevel", () => {
    it("return signatureLevelId", () => {
      const amendment = {
        signatureLevelId: "OA" satisfies SignatureLevel,
      } as PrismaAmendment;

      const result = amendmentResolvers.Amendment.signatureLevel(amendment);
      expect(result).toBe(amendment.signatureLevelId);
    });
  });

  describe("Amendment.status", () => {
    it("returns statusId", () => {
      const amendment = {
        statusId: "Pre-Submission" satisfies ApplicationStatus,
      } as PrismaAmendment;

      const result = amendmentResolvers.Amendment.status(amendment);
      expect(result).toBe(amendment.statusId);
    });
  });

  describe("Amendment.clearanceLevel", () => {
    it("returns clearanceLevelId", () => {
      const amendment = {
        clearanceLevelId: "COMMs" satisfies ClearanceLevel,
      } as PrismaAmendment;

      const result = amendmentResolvers.Amendment.clearanceLevel(amendment);
      expect(result).toBe(amendment.clearanceLevelId);
    });
  });

  describe("Mutation.createAmendment", () => {
    const testDemonstrationId = "123e4567-e89b-12d3-a456-426614174000";
    const testName = "Test Amendment";
    const testDescription = "This is a test amendment.";
    const testSignatureLevel = "OA" satisfies SignatureLevel;
    it("should call the createAmendment function with the right arguments", async () => {
      const testInput: { input: CreateAmendmentInput } = {
        input: {
          demonstrationId: testDemonstrationId,
          name: testName,
          description: testDescription,
          signatureLevel: testSignatureLevel,
        },
      };

      await amendmentResolvers.Mutation.createAmendment(
        {},
        testInput,
        mockContext as GraphQLContext
      );
      expect(createAmendment).toHaveBeenCalledExactlyOnceWith(
        {
          demonstrationId: testDemonstrationId,
          name: testName,
          description: testDescription,
          signatureLevelId: testSignatureLevel,
        },
        mockUser
      );
    });
  });

  describe("Mutation.updateAmendment", () => {
    it("delegates to updateAmendment with the ID, input and user", async () => {
      const testInput: UpdateAmendmentInput = { name: "A new name" };
      const updatedAmendment = { id: testAmendmentId } as PrismaAmendment;
      vi.mocked(updateAmendment).mockResolvedValueOnce(updatedAmendment);

      const result = await amendmentResolvers.Mutation.updateAmendment(
        undefined,
        { id: testAmendmentId, input: testInput },
        mockContext as GraphQLContext
      );

      expect(updateAmendment).toHaveBeenCalledExactlyOnceWith(testAmendmentId, testInput, mockUser);
      expect(result).toBe(updatedAmendment);
    });
  });

  describe("Mutation.deleteAmendment", () => {
    it("delegates to deleteAmendment with the ID and user", async () => {
      const deletedAmendment = { id: testAmendmentId } as PrismaAmendment;
      vi.mocked(deleteAmendment).mockResolvedValueOnce(deletedAmendment);

      const result = await amendmentResolvers.Mutation.deleteAmendment(
        undefined,
        { id: testAmendmentId },
        mockContext as GraphQLContext
      );

      expect(deleteAmendment).toHaveBeenCalledExactlyOnceWith(testAmendmentId, mockUser);
      expect(result).toBe(deletedAmendment);
    });
  });
});
