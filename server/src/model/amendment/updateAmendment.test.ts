import { describe, it, expect, vi, beforeEach } from "vitest";
import { TZDate } from "@date-fns/tz";
import { Amendment as PrismaAmendment } from "@prisma/client";
import { ContextUser } from "../../auth";
import { UpdateAmendmentInput } from "../../types";
import { EasternTZDate, parseLocalDateToEasternTZDate } from "../../dateUtilities";
import { updateAmendment } from "./updateAmendment";

// Mock imports
import { prisma } from "../../prismaClient";
import { getAmendmentDataSource } from "./amendmentData";
import { checkOptionalNotNullFields } from "../../errors/checkOptionalNotNullFields";
import { handlePrismaError } from "../../errors/handlePrismaError";
import {
  checkInputDateIsStartOfDay,
  checkInputDateIsEndOfDay,
} from "../applicationDate/checkInputDateFunctions";

vi.mock("../../prismaClient", () => ({
  prisma: vi.fn(),
}));

const editAmendment = vi.hoisted(() => vi.fn());

vi.mock("./amendmentData", () => ({
  getAmendmentDataSource: vi.fn(() => ({ editAmendment })),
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

describe("updateAmendment", () => {
  const mockTransaction = {};
  const mockPrismaClient = {
    $transaction: vi.fn((callback) => callback(mockTransaction)),
  };
  const mockUser = {} as ContextUser;
  const testAmendmentId = "8167c039-9c08-4203-b7d2-9e35ec156993";
  const testAmendmentDescription = "A description of an amendment";
  const testInput: UpdateAmendmentInput = {
    description: testAmendmentDescription,
  };
  const expectedCheckOptionalNotNullFieldList = ["name"];
  const testEasternTZDate: EasternTZDate = {
    isEasternTZDate: true,
    easternTZDate: new TZDate(2025, 1, 1, 0, 0, 0, 0, "America/New_York"),
  };
  const testPlainDate = "2025-01-01";

  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(prisma).mockReturnValue(mockPrismaClient as any);
    // Note: this line is necessary because resetAllMocks() clears the implementation each time
    mockPrismaClient.$transaction.mockImplementation((callback) => callback(mockTransaction));
  });

  it("should pass the ID, data and user to editAmendment and return the result", async () => {
    const updatedAmendment = { id: testAmendmentId } as PrismaAmendment;
    vi.mocked(editAmendment).mockResolvedValueOnce(updatedAmendment);

    const result = await updateAmendment(testAmendmentId, testInput, mockUser);

    expect(mockPrismaClient.$transaction).toHaveBeenCalledOnce();
    expect(getAmendmentDataSource).toHaveBeenCalledExactlyOnceWith(mockUser);
    expect(editAmendment).toHaveBeenCalledExactlyOnceWith(
      testAmendmentId,
      { description: testAmendmentDescription },
      mockTransaction
    );
    expect(checkOptionalNotNullFields).toHaveBeenCalledExactlyOnceWith(
      expectedCheckOptionalNotNullFieldList,
      testInput
    );
    expect(result).toBe(updatedAmendment);
    expect(handlePrismaError).not.toHaveBeenCalled();
  });

  it("should not parse or check input dates if they don't exist", async () => {
    await updateAmendment(testAmendmentId, testInput, mockUser);

    expect(parseLocalDateToEasternTZDate).not.toHaveBeenCalled();
    expect(checkInputDateIsStartOfDay).not.toHaveBeenCalled();
    expect(checkInputDateIsEndOfDay).not.toHaveBeenCalled();
  });

  it("should not parse or check input dates if they are null, but should pass them through", async () => {
    const nullDateInput: UpdateAmendmentInput = {
      name: testAmendmentDescription,
      effectivePlainDate: null,
    };

    await updateAmendment(testAmendmentId, nullDateInput, mockUser);

    expect(checkOptionalNotNullFields).toHaveBeenCalledExactlyOnceWith(
      expectedCheckOptionalNotNullFieldList,
      nullDateInput
    );
    expect(editAmendment).toHaveBeenCalledExactlyOnceWith(
      testAmendmentId,
      { name: testAmendmentDescription, effectiveDate: null },
      mockTransaction
    );
    expect(parseLocalDateToEasternTZDate).not.toHaveBeenCalled();
    expect(checkInputDateIsStartOfDay).not.toHaveBeenCalled();
    expect(checkInputDateIsEndOfDay).not.toHaveBeenCalled();
    expect(handlePrismaError).not.toHaveBeenCalled();
  });

  it("should parse and check effective date if it is provided", async () => {
    vi.mocked(parseLocalDateToEasternTZDate).mockReturnValueOnce(testEasternTZDate);

    await updateAmendment(testAmendmentId, { effectivePlainDate: testPlainDate }, mockUser);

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
    vi.mocked(editAmendment).mockRejectedValueOnce(testError);

    await expect(updateAmendment(testAmendmentId, testInput, mockUser)).rejects.toThrowError(
      testHandlePrismaError
    );

    expect(handlePrismaError).toHaveBeenCalledExactlyOnceWith(testError);
  });
});
