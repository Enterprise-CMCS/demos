import { describe, it, expect, vi, beforeEach } from "vitest";
import { Document as PrismaDocument } from "@prisma/client";
import { handleDeleteDocument } from ".";
import { deleteDocument } from "./queries/deleteDocument";
import { BN_WORKBOOK_DOCUMENT_TYPE } from "../../constants";
import { deleteBudgetNeutralityWorkbook } from "../budgetNeutralityWorkbook/queries";
import { deleteDocumentExportsForDocument } from "../documentExport/deleteDocumentExportsForDocument";
import { PrismaTransactionClient } from "../../prismaClient";

vi.mock("./queries/deleteDocument", () => ({
  deleteDocument: vi.fn(),
}));

vi.mock("../budgetNeutralityWorkbook/queries", () => ({
  deleteBudgetNeutralityWorkbook: vi.fn(),
}));

vi.mock("../documentExport/deleteDocumentExportsForDocument", () => ({
  deleteDocumentExportsForDocument: vi.fn(),
}));

describe("handleDeleteDocument", () => {
  const mockTransaction = {} as PrismaTransactionClient;
  const testDocumentId = "doc-123-456";
  const testApplicationId = "app-123-456";
  const mockDeletedDocument: Partial<PrismaDocument> = {
    name: "Test Document",
    id: testDocumentId,
    description: "Test document description",
    s3Path: "s3/path/to/document.pdf",
    ownerUserId: "user-123",
    documentTypeId: "State Application",
    applicationId: testApplicationId,
    phaseId: "Concept",
    createdAt: new Date("2025-01-01T00:00:00.000Z"),
    updatedAt: new Date("2025-01-02T00:00:00.000Z"),
  };

  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(deleteDocumentExportsForDocument).mockResolvedValue([]);
  });

  it("deletes export records before the document and returns their archive keys", async () => {
    vi.mocked(deleteDocumentExportsForDocument).mockResolvedValue([
      "exports/export-1",
      "exports/export-2",
    ]);
    vi.mocked(deleteDocument).mockResolvedValue(mockDeletedDocument as PrismaDocument);

    const result = await handleDeleteDocument({ id: testDocumentId }, mockTransaction);

    expect(deleteDocumentExportsForDocument).toHaveBeenCalledExactlyOnceWith(
      { id: testDocumentId },
      mockTransaction
    );
    expect(vi.mocked(deleteDocumentExportsForDocument).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(deleteDocument).mock.invocationCallOrder[0]
    );
    expect(result).toEqual({
      document: mockDeletedDocument,
      archiveKeys: ["exports/export-1", "exports/export-2"],
    });
  });

  it("returns no archive keys when the document is in no export", async () => {
    vi.mocked(deleteDocument).mockResolvedValue(mockDeletedDocument as PrismaDocument);

    const result = await handleDeleteDocument({ id: testDocumentId }, mockTransaction);
    expect(deleteDocument).toHaveBeenCalledExactlyOnceWith({ id: testDocumentId }, mockTransaction);
    expect(result).toEqual({ document: mockDeletedDocument, archiveKeys: [] });
  });

  describe("BN Workbook", () => {
    it("should also delete the associated budget neutrality workbook if it is of type BN Workbook", async () => {
      const mockBNWorkbookDocument = {
        ...mockDeletedDocument,
        documentTypeId: BN_WORKBOOK_DOCUMENT_TYPE,
      } as PrismaDocument;
      vi.mocked(deleteDocument).mockResolvedValue(mockBNWorkbookDocument);
      await handleDeleteDocument({ id: testDocumentId }, mockTransaction);
      expect(deleteBudgetNeutralityWorkbook).toHaveBeenCalledExactlyOnceWith(
        { id: testDocumentId },
        mockTransaction
      );
    });

    it("should not attempt to delete a budget neutrality workbook if the document is not of type BN Workbook", async () => {
      const mockNonBNWorkbookDocument = {
        ...mockDeletedDocument,
        documentTypeId: "State Application",
      } as PrismaDocument;
      vi.mocked(deleteDocument).mockResolvedValue(mockNonBNWorkbookDocument);
      await handleDeleteDocument({ id: testDocumentId }, mockTransaction);
      expect(deleteBudgetNeutralityWorkbook).not.toHaveBeenCalled();
    });
  });
});
