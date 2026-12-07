import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  __setApplicationDates,
  __setApplicationDate,
  applicationDateResolvers,
} from "./applicationDateResolvers";
import type { ApplicationDate as PrismaApplicationDate } from "@prisma/client";
import type { DateType, SetApplicationDateInput, SetApplicationDatesInput } from "../../types";
import { __DEMOS_VERSION__ } from "../../flags";
import type { GraphQLContext } from "../../auth";

// Mock imports
vi.mock("../../prismaClient", () => ({
  prisma: vi.fn(),
}));

vi.mock("../applicationAction/queries", () => ({
  insertApplicationAction: vi.fn(),
}));

const testHandlePrismaError = new Error("Test handlePrismaError!");
vi.mock("../../errors/handlePrismaError", () => ({
  handlePrismaError: vi.fn(() => {
    throw testHandlePrismaError;
  }),
}));

vi.mock("../application", () => ({
  getApplication: vi.fn(),
}));

vi.mock(".", () => ({
  getApplicationDates: vi.fn(),
  validateAndUpdateDates: vi.fn(),
}));

vi.mock("../applicationPhase", () => ({
  startPhasesByDates: vi.fn(),
}));

vi.mock("../../dateUtilities", () => ({
  getEasternNow: vi.fn(),
  formatDateToPlainDate: vi.fn(),
}));

import { prisma } from "../../prismaClient";
import { handlePrismaError } from "../../errors/handlePrismaError";
import { getApplication } from "../application";
import { getApplicationDates, validateAndUpdateDates } from ".";
import { startPhasesByDates } from "../applicationPhase";
import { formatDateToPlainDate, getEasternNow } from "../../dateUtilities";
import { insertApplicationAction } from "../applicationAction/queries";

describe("applicationDateResolvers", () => {
  const mockTransaction: any = "Test";
  const mockPrismaClient = {
    $transaction: vi.fn((callback) => callback(mockTransaction)),
  };

  const testPlainDate = "2025-01-01";
  const testApplicationId = "f036a1a4-039f-464a-b73c-f806b0ff17b6";
  const testUserId = "2dbf034d-a525-4578-a648-c412544a7932";
  const testContext = { user: { id: testUserId } } as GraphQLContext;
  const testError = new Error("Database connection failed");

  const mockEasternNow = {
    "Start of Day": {
      easternTZDate: new Date("2025-01-01T05:00:00.000Z"),
      easternTZString: "2025-01-01T00:00:00-05:00",
    },
    "End of Day": {
      easternTZDate: new Date("2025-01-02T04:59:59.999Z"),
      easternTZString: "2025-01-01T23:59:59.999-05:00",
    },
  };

  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(prisma).mockReturnValue(mockPrismaClient as any);
    mockPrismaClient.$transaction.mockImplementation((callback) => callback(mockTransaction));
    vi.mocked(getEasternNow).mockReturnValue(mockEasternNow as any);
    vi.mocked(startPhasesByDates).mockResolvedValue([]);
    vi.mocked(getApplicationDates).mockResolvedValue([]);
    vi.mocked(formatDateToPlainDate).mockImplementation((d) => d.toISOString().slice(0, 10));
  });

  const existingDate = (dateType: DateType, plainDate: string) => ({
    dateType,
    dateValue: { easternTZDate: new Date(`${plainDate}T12:00:00.000Z`) },
  });

  describe("ApplicationDate.dateType", () => {
    it("returns dateTypeId", () => {
      const applicationDate = {
        dateTypeId: "Approval Package Completion Date" satisfies DateType,
      } as PrismaApplicationDate;

      const result = applicationDateResolvers.ApplicationDate.dateType(applicationDate);
      expect(result).toBe(applicationDate.dateTypeId);
    });
  });

  describe("ApplicationDate.plainDate", () => {
    it("defers to formatDateToPlainDate", () => {
      const applicationDate = {
        dateValue: new Date("2026-09-24 08:58:17.847 -0400"),
      } as PrismaApplicationDate;

      applicationDateResolvers.ApplicationDate.plainDate(applicationDate);
      expect(formatDateToPlainDate).toHaveBeenCalledWith(applicationDate.dateValue);
    });
  });

  describe("__setApplicationDates", () => {
    const testInput: SetApplicationDatesInput = {
      applicationId: testApplicationId,
      applicationDates: [
        {
          dateType: "Concept Start Date",
          plainDate: testPlainDate,
        },
        {
          dateType: "Federal Comment Period End Date",
          plainDate: testPlainDate,
        },
      ],
    };

    it("should do nothing if an empty list of dates is passed", async () => {
      const testInput: SetApplicationDatesInput = {
        applicationId: testApplicationId,
        applicationDates: [],
      };
      await __setApplicationDates(undefined, { input: testInput }, testContext);
      expect(getApplication).toHaveBeenCalledExactlyOnceWith(testApplicationId);
      expect(prisma).not.toHaveBeenCalled();
      expect(insertApplicationAction).not.toHaveBeenCalled();
    });

    it("should validate and update based on the input if it is present", async () => {
      await __setApplicationDates(undefined, { input: testInput }, testContext);
      expect(validateAndUpdateDates).toHaveBeenCalledExactlyOnceWith(
        testInput,
        mockTransaction,
        __DEMOS_VERSION__
      );
      expect(getApplication).toHaveBeenCalledExactlyOnceWith(testApplicationId);
    });

    describe("application action logging", () => {
      const actionFor = (
        actionType: "Set Application Date" | "Deleted Application Date",
        dateType: DateType
      ) => [
        { applicationId: testApplicationId, actionType, dateType, userId: testUserId },
        mockTransaction,
      ];

      it("should fetch existing dates using the transaction", async () => {
        await __setApplicationDates(undefined, { input: testInput }, testContext);
        expect(getApplicationDates).toHaveBeenCalledExactlyOnceWith(
          testApplicationId,
          mockTransaction
        );
      });

      it("should log Set Application Date for new dates and Deleted Application Date for cleared existing dates", async () => {
        vi.mocked(getApplicationDates).mockResolvedValue([
          existingDate("Federal Comment Period End Date", testPlainDate),
        ] as any);
        const input: SetApplicationDatesInput = {
          applicationId: testApplicationId,
          applicationDates: [
            { dateType: "Concept Start Date", plainDate: testPlainDate },
            { dateType: "Federal Comment Period End Date", plainDate: null },
          ],
        };
        await __setApplicationDates(undefined, { input }, testContext);
        expect(insertApplicationAction).toHaveBeenCalledTimes(2);
        expect(insertApplicationAction).toHaveBeenNthCalledWith(
          1,
          ...actionFor("Set Application Date", "Concept Start Date")
        );
        expect(insertApplicationAction).toHaveBeenNthCalledWith(
          2,
          ...actionFor("Deleted Application Date", "Federal Comment Period End Date")
        );
      });

      it("should log Set Application Date when the value changes", async () => {
        vi.mocked(getApplicationDates).mockResolvedValue([
          existingDate("Concept Start Date", "2024-12-31"),
        ] as any);
        const input: SetApplicationDatesInput = {
          applicationId: testApplicationId,
          applicationDates: [{ dateType: "Concept Start Date", plainDate: testPlainDate }],
        };
        await __setApplicationDates(undefined, { input }, testContext);
        expect(insertApplicationAction).toHaveBeenCalledExactlyOnceWith(
          ...actionFor("Set Application Date", "Concept Start Date")
        );
      });

      it("should not log when the incoming value equals the existing value", async () => {
        vi.mocked(getApplicationDates).mockResolvedValue([
          existingDate("Concept Start Date", testPlainDate),
        ] as any);
        const input: SetApplicationDatesInput = {
          applicationId: testApplicationId,
          applicationDates: [{ dateType: "Concept Start Date", plainDate: testPlainDate }],
        };
        await __setApplicationDates(undefined, { input }, testContext);
        expect(insertApplicationAction).not.toHaveBeenCalled();
        expect(validateAndUpdateDates).toHaveBeenCalledOnce();
      });

      it("should not log when clearing a date that does not exist", async () => {
        const input: SetApplicationDatesInput = {
          applicationId: testApplicationId,
          applicationDates: [{ dateType: "Concept Start Date", plainDate: null }],
        };
        await __setApplicationDates(undefined, { input }, testContext);
        expect(insertApplicationAction).not.toHaveBeenCalled();
        expect(validateAndUpdateDates).toHaveBeenCalledOnce();
      });

      it("should only log the dates that actually changed in a mixed input", async () => {
        vi.mocked(getApplicationDates).mockResolvedValue([
          existingDate("Concept Start Date", testPlainDate),
          existingDate("Concept Completion Date", testPlainDate),
        ] as any);
        const input: SetApplicationDatesInput = {
          applicationId: testApplicationId,
          applicationDates: [
            { dateType: "Concept Start Date", plainDate: testPlainDate },
            { dateType: "Concept Completion Date", plainDate: null },
            { dateType: "Federal Comment Period End Date", plainDate: null },
            { dateType: "Application Intake Start Date", plainDate: testPlainDate },
          ],
        };
        await __setApplicationDates(undefined, { input }, testContext);
        expect(insertApplicationAction).toHaveBeenCalledTimes(2);
        expect(insertApplicationAction).toHaveBeenNthCalledWith(
          1,
          ...actionFor("Deleted Application Date", "Concept Completion Date")
        );
        expect(insertApplicationAction).toHaveBeenNthCalledWith(
          2,
          ...actionFor("Set Application Date", "Application Intake Start Date")
        );
      });
    });

    it("should handle an error appropriately if it occurs", async () => {
      mockPrismaClient.$transaction.mockRejectedValueOnce(testError);
      await expect(
        __setApplicationDates(undefined, { input: testInput }, testContext)
      ).rejects.toThrowError(testHandlePrismaError);
      expect(handlePrismaError).toHaveBeenCalledExactlyOnceWith(testError);
      expect(getApplication).not.toHaveBeenCalled();
    });

    it("should throw an error if you pass in the same dateType more than once", async () => {
      const testInput: SetApplicationDatesInput = {
        applicationId: testApplicationId,
        applicationDates: [
          {
            dateType: "Concept Start Date",
            plainDate: testPlainDate,
          },
          {
            dateType: "Concept Start Date",
            plainDate: testPlainDate,
          },
          {
            dateType: "Concept Completion Date",
            plainDate: testPlainDate,
          },
          {
            dateType: "Concept Completion Date",
            plainDate: null,
          },
          {
            dateType: "Federal Comment Period End Date",
            plainDate: testPlainDate,
          },
        ],
      };

      await expect(
        __setApplicationDates(undefined, { input: testInput }, testContext)
      ).rejects.toThrowError(testHandlePrismaError);
      expect(handlePrismaError).toHaveBeenCalledExactlyOnceWith(
        new Error(
          "The input contained the same dateType more than once for " +
            "these dateTypes: Concept Start Date, Concept Completion Date."
        )
      );
      expect(getApplication).not.toHaveBeenCalled();
      expect(insertApplicationAction).not.toHaveBeenCalled();
    });

    it("should call startPhasesByDates with correct arguments", async () => {
      await __setApplicationDates(undefined, { input: testInput }, testContext);

      expect(getEasternNow).toHaveBeenCalledExactlyOnceWith();
      expect(startPhasesByDates).toHaveBeenCalledExactlyOnceWith(
        mockTransaction,
        testApplicationId,
        testInput.applicationDates,
        mockEasternNow,
        testContext.user.id
      );
    });

    it("should merge phase start dates with input dates before validation", async () => {
      const phaseStartDates = [
        {
          dateType: "Application Intake Start Date",
          dateValue: new Date("2025-01-15T00:00:00.000Z"),
        },
      ];
      vi.mocked(startPhasesByDates).mockResolvedValueOnce(phaseStartDates as any);

      await __setApplicationDates(undefined, { input: testInput }, testContext);

      expect(validateAndUpdateDates).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          applicationId: testApplicationId,
          applicationDates: expect.arrayContaining([
            ...testInput.applicationDates,
            ...phaseStartDates,
          ]),
        }),
        mockTransaction,
        __DEMOS_VERSION__
      );
    });
  });

  describe("__setApplicationDate", () => {
    const testInput: SetApplicationDateInput = {
      applicationId: testApplicationId,
      dateType: "BNPMT Initial Meeting Date",
      plainDate: testPlainDate,
    };
    const transformedTestInput: SetApplicationDatesInput = {
      applicationId: testApplicationId,
      applicationDates: [
        {
          dateType: "BNPMT Initial Meeting Date",
          plainDate: testPlainDate,
        },
      ],
    };

    describe("invokes __setApplicationDates with a single item", () => {
      it("should validate and update based on the input if it is present", async () => {
        await __setApplicationDate(undefined, { input: testInput }, testContext);
        expect(validateAndUpdateDates).toHaveBeenCalledExactlyOnceWith(
          transformedTestInput,
          mockTransaction,
          __DEMOS_VERSION__
        );
        expect(getApplication).toHaveBeenCalledExactlyOnceWith(testApplicationId);
      });
    });
  });
});
