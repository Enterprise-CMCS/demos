import { describe, expect, it, vi } from "vitest";
import { PrismaTransactionClient } from "../../prismaClient";
import { deleteDocumentExportsForDocument } from "./deleteDocumentExportsForDocument";

const mockTransaction = {
  documentExport: { findMany: vi.fn(), deleteMany: vi.fn() },
  documentExportDocument: { deleteMany: vi.fn() },
};
const tx = mockTransaction as unknown as PrismaTransactionClient;

describe("deleteDocumentExportsForDocument", () => {
  it("deletes each export's document records and then the exports, returning their archive paths", async () => {
    mockTransaction.documentExport.findMany.mockResolvedValue([
      { id: "export-1", s3Path: "exports/export-1" },
      { id: "export-2", s3Path: "exports/export-2" },
    ]);

    const result = await deleteDocumentExportsForDocument({ id: "document-1" }, tx);

    expect(result).toEqual(["exports/export-1", "exports/export-2"]);
    expect(mockTransaction.documentExport.findMany).toHaveBeenCalledExactlyOnceWith({
      where: { documents: { some: { document: { id: "document-1" } } } },
      select: { id: true, s3Path: true },
    });
    expect(mockTransaction.documentExportDocument.deleteMany).toHaveBeenCalledExactlyOnceWith({
      where: { documentExportId: { in: ["export-1", "export-2"] } },
    });
    expect(mockTransaction.documentExport.deleteMany).toHaveBeenCalledExactlyOnceWith({
      where: { id: { in: ["export-1", "export-2"] } },
    });
    expect(
      mockTransaction.documentExportDocument.deleteMany.mock.invocationCallOrder[0]
    ).toBeLessThan(mockTransaction.documentExport.deleteMany.mock.invocationCallOrder[0]);
  });
});
