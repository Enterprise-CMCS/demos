import { describe, it, expect, vi, beforeEach } from "vitest";
import { __setApplicationNotes, applicationNoteResolvers } from "./applicationNoteResolvers";
import { ApplicationNote as PrismaApplicationNote } from "@prisma/client";
import { prisma } from "../../prismaClient";
import { handlePrismaError } from "../../errors/handlePrismaError";
import { getApplication } from "../application";
import { parseSetApplicationNotesInput, upsertApplicationNotes, deleteApplicationNotes } from ".";
import { NoteType, SetApplicationNotesInput } from "../../types";
import { validateAllowedNoteChangeByPhase } from "./validateAllowedNoteChangeByPhase";
import { selectManyApplicationNotes } from "./queries/selectManyApplicationNotes";
import { insertApplicationAction } from "../applicationAction/queries";
import { GraphQLContext } from "../../auth";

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

vi.mock("./parseSetApplicationNotesInput", () => ({
  parseSetApplicationNotesInput: vi.fn((input) => input),
}));

vi.mock("./queries/upsertApplicationNotes", () => ({
  upsertApplicationNotes: vi.fn(),
}));

vi.mock("./queries/deleteApplicationNotes", () => ({
  deleteApplicationNotes: vi.fn(),
}));

vi.mock("./queries/selectManyApplicationNotes", () => ({
  selectManyApplicationNotes: vi.fn(),
}));

vi.mock("./validateAllowedNoteChangeByPhase", () => ({
  validateAllowedNoteChangeByPhase: vi.fn(),
}));

describe("applicationNoteResolvers", () => {
  const mockTransaction: any = "Test";
  const mockPrismaClient = {
    $transaction: vi.fn((callback) => callback(mockTransaction)),
  };

  const testNoteContent = "Test Note Content";
  const testApplicationId = "f036a1a4-039f-464a-b73c-f806b0ff17b6";
  const testUserId = "2dbf034d-a525-4578-a648-c412544a7932";
  const testContext = { user: { id: testUserId } } as GraphQLContext;
  const testError = new Error("Database connection failed");

  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(prisma).mockReturnValue(mockPrismaClient as any);
    mockPrismaClient.$transaction.mockImplementation((callback) => callback(mockTransaction));
    vi.mocked(selectManyApplicationNotes).mockResolvedValue([]);
  });

  const existingNote = (noteType: NoteType, content: string) =>
    ({ noteTypeId: noteType, content }) as PrismaApplicationNote;

  describe("ApplicationNote.noteType", () => {
    it("returns noteTypeId", () => {
      const applicationNote = {
        noteTypeId: "COMMs Clearance" satisfies NoteType,
      } as PrismaApplicationNote;

      const result = applicationNoteResolvers.ApplicationNote.noteType(applicationNote);
      expect(result).toBe(applicationNote.noteTypeId);
    });
  });

  describe("__setApplicationNotes", () => {
    const testInput: SetApplicationNotesInput = {
      applicationId: testApplicationId,
      applicationNotes: [
        {
          noteType: "PO and OGD",
          content: testNoteContent,
        },
        {
          noteType: "OGC and OMB",
          content: testNoteContent,
        },
      ],
    };

    it("should do nothing if an empty list of notes is passed", async () => {
      const testInput: SetApplicationNotesInput = {
        applicationId: testApplicationId,
        applicationNotes: [],
      };
      await __setApplicationNotes(undefined, { input: testInput }, testContext);
      expect(getApplication).toHaveBeenCalledExactlyOnceWith(testApplicationId);
      expect(prisma).not.toHaveBeenCalled();
      expect(insertApplicationAction).not.toHaveBeenCalled();
    });

    it("should validate and update based on the input if it is present", async () => {
      await __setApplicationNotes(undefined, { input: testInput }, testContext);
      expect(parseSetApplicationNotesInput).toHaveBeenCalledExactlyOnceWith(testInput);
      expect(upsertApplicationNotes).toHaveBeenCalledExactlyOnceWith(testInput, mockTransaction);
      expect(deleteApplicationNotes).toHaveBeenCalledExactlyOnceWith(testInput, mockTransaction);
      expect(getApplication).toHaveBeenCalledExactlyOnceWith(testApplicationId);
    });

    describe("application action logging", () => {
      const actionFor = (
        actionType: "Set Application Note" | "Deleted Application Note",
        noteType: NoteType
      ) => [
        { applicationId: testApplicationId, actionType, noteType, userId: testUserId },
        mockTransaction,
      ];

      it("should fetch existing notes using the transaction", async () => {
        await __setApplicationNotes(undefined, { input: testInput }, testContext);
        expect(selectManyApplicationNotes).toHaveBeenCalledExactlyOnceWith(
          { applicationId: testApplicationId },
          mockTransaction
        );
      });

      it("should log Set Application Note for new notes and Deleted Application Note for cleared existing notes", async () => {
        vi.mocked(selectManyApplicationNotes).mockResolvedValue([
          existingNote("OGC and OMB", testNoteContent),
        ]);
        const input: SetApplicationNotesInput = {
          applicationId: testApplicationId,
          applicationNotes: [
            { noteType: "PO and OGD", content: testNoteContent },
            { noteType: "OGC and OMB", content: null },
          ],
        };
        await __setApplicationNotes(undefined, { input }, testContext);
        expect(insertApplicationAction).toHaveBeenCalledTimes(2);
        expect(insertApplicationAction).toHaveBeenNthCalledWith(
          1,
          ...actionFor("Set Application Note", "PO and OGD")
        );
        expect(insertApplicationAction).toHaveBeenNthCalledWith(
          2,
          ...actionFor("Deleted Application Note", "OGC and OMB")
        );
      });

      it("should log Set Application Note when the content changes", async () => {
        vi.mocked(selectManyApplicationNotes).mockResolvedValue([
          existingNote("PO and OGD", "Old content"),
        ]);
        const input: SetApplicationNotesInput = {
          applicationId: testApplicationId,
          applicationNotes: [{ noteType: "PO and OGD", content: testNoteContent }],
        };
        await __setApplicationNotes(undefined, { input }, testContext);
        expect(insertApplicationAction).toHaveBeenCalledExactlyOnceWith(
          ...actionFor("Set Application Note", "PO and OGD")
        );
      });

      it("should not log when the incoming content equals the existing content", async () => {
        vi.mocked(selectManyApplicationNotes).mockResolvedValue([
          existingNote("PO and OGD", testNoteContent),
        ]);
        const input: SetApplicationNotesInput = {
          applicationId: testApplicationId,
          applicationNotes: [{ noteType: "PO and OGD", content: testNoteContent }],
        };
        await __setApplicationNotes(undefined, { input }, testContext);
        expect(insertApplicationAction).not.toHaveBeenCalled();
        expect(upsertApplicationNotes).toHaveBeenCalledOnce();
      });

      it("should not log when clearing a note that does not exist", async () => {
        const input: SetApplicationNotesInput = {
          applicationId: testApplicationId,
          applicationNotes: [{ noteType: "PO and OGD", content: null }],
        };
        await __setApplicationNotes(undefined, { input }, testContext);
        expect(insertApplicationAction).not.toHaveBeenCalled();
        expect(deleteApplicationNotes).toHaveBeenCalledOnce();
      });

      it("should only log the notes that actually changed in a mixed input", async () => {
        vi.mocked(selectManyApplicationNotes).mockResolvedValue([
          existingNote("PO and OGD", testNoteContent),
          existingNote("OGC and OMB", testNoteContent),
        ]);
        const input: SetApplicationNotesInput = {
          applicationId: testApplicationId,
          applicationNotes: [
            { noteType: "PO and OGD", content: testNoteContent },
            { noteType: "OGC and OMB", content: null },
            { noteType: "COMMs Clearance", content: null },
            { noteType: "CMS (OSORA) Clearance", content: testNoteContent },
          ],
        };
        await __setApplicationNotes(undefined, { input }, testContext);
        expect(insertApplicationAction).toHaveBeenCalledTimes(2);
        expect(insertApplicationAction).toHaveBeenNthCalledWith(
          1,
          ...actionFor("Deleted Application Note", "OGC and OMB")
        );
        expect(insertApplicationAction).toHaveBeenNthCalledWith(
          2,
          ...actionFor("Set Application Note", "CMS (OSORA) Clearance")
        );
      });
    });

    it("should handle an error appropriately if it occurs", async () => {
      mockPrismaClient.$transaction.mockRejectedValueOnce(testError);
      await expect(
        __setApplicationNotes(undefined, { input: testInput }, testContext)
      ).rejects.toThrowError(testHandlePrismaError);
      expect(handlePrismaError).toHaveBeenCalledExactlyOnceWith(testError);
      expect(getApplication).not.toHaveBeenCalled();
    });

    it("should throw an error if you pass in the same noteType more than once", async () => {
      const testInput: SetApplicationNotesInput = {
        applicationId: testApplicationId,
        applicationNotes: [
          {
            noteType: "PO and OGD",
            content: testNoteContent,
          },
          {
            noteType: "OGC and OMB",
            content: testNoteContent,
          },
          {
            noteType: "COMMs Clearance",
            content: testNoteContent,
          },
          {
            noteType: "PO and OGD",
            content: testNoteContent,
          },
          {
            noteType: "OGC and OMB",
            content: testNoteContent,
          },
        ],
      };

      await expect(
        __setApplicationNotes(undefined, { input: testInput }, testContext)
      ).rejects.toThrowError(testHandlePrismaError);
      expect(handlePrismaError).toHaveBeenCalledExactlyOnceWith(
        new Error(
          "The input contained the same noteType more than once for " +
            "these noteTypes: PO and OGD, OGC and OMB."
        )
      );
      expect(getApplication).not.toHaveBeenCalled();
      expect(insertApplicationAction).not.toHaveBeenCalled();
    });

    it("should call validateAllowedNoteChangeByPhase with the correct parameters", async () => {
      await __setApplicationNotes(undefined, { input: testInput }, testContext);
      expect(validateAllowedNoteChangeByPhase).toHaveBeenCalledExactlyOnceWith(
        mockTransaction,
        testInput
      );
    });
  });
});
