// Vitest and other helpers
import { describe, it, expect, vi, beforeEach } from "vitest";

// Types
import { ApplicationStatus } from "../../types";
import { Demonstration as PrismaDemonstration } from "@prisma/client";
import { GraphQLError } from "graphql";
import { ContextUser } from "../../auth";

// Functions under test
import { validateCreateAmendmentInput } from "./validateAmendmentInputs";

// Mock imports
vi.mock("../demonstration", () => ({
  checkDemonstrationStatus: vi.fn(),
  getDemonstration: vi.fn(),
}));

import { checkDemonstrationStatus, getDemonstration } from "../demonstration";

describe("validateAmendmentInputs", () => {
  const mockDemonstration: Partial<PrismaDemonstration> = {
    id: "791b5e55-680d-47f3-bfba-9f242b69b8b2",
    statusId: "Approved" satisfies ApplicationStatus,
  };

  const mockUser = {} as ContextUser;
  const mockTransaction: any = "Test!";

  describe("validateCreateAmendmentInput", () => {
    const testInput: { demonstrationId: string } = {
      demonstrationId: mockDemonstration.id!,
    };

    beforeEach(() => {
      vi.resetAllMocks();
      vi.mocked(getDemonstration).mockResolvedValue(mockDemonstration as PrismaDemonstration);
    });

    it("should not throw if none of the rules are violated", async () => {
      // Note: don't need to set returns to undefined, as this is what vi.fn() does already
      await expect(
        validateCreateAmendmentInput(testInput, mockUser, mockTransaction)
      ).resolves.toBeUndefined();
    });

    it("should load the demonstration through the data layer as the given user", async () => {
      await validateCreateAmendmentInput(testInput, mockUser, mockTransaction);
      expect(getDemonstration).toHaveBeenCalledExactlyOnceWith(
        { id: testInput.demonstrationId },
        mockUser,
        mockTransaction
      );
    });

    it("should not check any rules if the user cannot access the demonstration", async () => {
      const accessError = new Error("Demonstration not accessible");
      vi.mocked(getDemonstration).mockRejectedValueOnce(accessError);

      await expect(
        validateCreateAmendmentInput(testInput, mockUser, mockTransaction)
      ).rejects.toThrow(accessError);
      expect(checkDemonstrationStatus).not.toHaveBeenCalled();
    });

    it("should call the checking functions with the demonstration it found", async () => {
      await validateCreateAmendmentInput(testInput, mockUser, mockTransaction);
      expect(checkDemonstrationStatus).toHaveBeenCalledExactlyOnceWith(
        mockDemonstration,
        "amendment"
      );
    });

    it("should throw if the demonstration status check fails", async () => {
      vi.mocked(checkDemonstrationStatus).mockReturnValue("The demo status check failed");

      try {
        await validateCreateAmendmentInput(testInput, mockUser, mockTransaction);
        throw new Error("Expected validateCreateAmendmentInput to throw, but it did not.");
      } catch (e) {
        expect(e).toBeInstanceOf(GraphQLError);
        const error = e as GraphQLError;
        expect(error.message).toBe(
          "One or more validation checks for createAmendment have failed."
        );
        expect(error.extensions.code).toBe("CREATE_AMENDMENT_VALIDATION_FAILED");
        expect(error.extensions.originalMessages).toStrictEqual(["The demo status check failed"]);
      }
    });
  });
});
