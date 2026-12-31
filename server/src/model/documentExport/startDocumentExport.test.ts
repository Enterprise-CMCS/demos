import {
  Deliverable as PrismaDeliverable,
  Document as PrismaDocument,
  DocumentExport as PrismaDocumentExport,
} from "@prisma/client";
import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "../../prismaClient";
import { enqueueDocumentExport } from "../../services/documentExportQueue";
import { selectManyDocuments } from "../document/queries/selectManyDocuments";
import { startDocumentExport } from "./startDocumentExport";

vi.mock("node:crypto", () => ({
  randomUUID: vi.fn(() => "export-1"),
}));
vi.mock("../../prismaClient", () => ({
  prisma: vi.fn(),
}));
vi.mock("../document/queries/selectManyDocuments", () => ({
  selectManyDocuments: vi.fn(),
}));
vi.mock("../../services/documentExportQueue", () => ({
  enqueueDocumentExport: vi.fn(),
}));

const ownerUserId = "user-1";
const fileName = "Archive";
const pendingExport = { id: "export-1", statusId: "Pending" } as PrismaDocumentExport;
const deliverables = [
  { id: "deliverable-1", name: "First" },
  { id: "deliverable-2", name: "Second" },
  { id: "deliverable-3", name: "Without documents" },
] as PrismaDeliverable[];
const documents = [
  { id: "document-1", name: "One", s3Path: "documents/1", deliverableId: "deliverable-1" },
  { id: "document-2", name: "Two", s3Path: "documents/2", deliverableId: "deliverable-2" },
] as PrismaDocument[];
const mockPrismaClient = {
  documentExport: {
    create: vi.fn(),
    update: vi.fn(),
  },
};

describe("startDocumentExport", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(randomUUID).mockReturnValue(pendingExport.id as ReturnType<typeof randomUUID>);
    vi.mocked(prisma).mockReturnValue(mockPrismaClient as never);
    mockPrismaClient.documentExport.create.mockResolvedValue(pendingExport);
    vi.mocked(selectManyDocuments).mockResolvedValue(documents);
    vi.mocked(enqueueDocumentExport).mockResolvedValue("message-1");
  });

  it("queues submitted documents grouped by deliverable and reports deliverables without any", async () => {
    const result = await startDocumentExport(fileName, ownerUserId, deliverables);

    expect(result).toEqual({
      documentExport: pendingExport,
      deliverablesWithoutSubmittedDocuments: [deliverables[2]],
    });
    expect(selectManyDocuments).toHaveBeenCalledExactlyOnceWith({
      deliverableId: { in: deliverables.map(({ id }) => id) },
      deliverableIsCmsAttachedFile: false,
      deliverableSubmissionActionId: { not: null },
    });
    expect(mockPrismaClient.documentExport.create).toHaveBeenCalledExactlyOnceWith({
      data: {
        id: pendingExport.id,
        name: fileName,
        s3Path: null,
        ownerUserId,
        statusId: "Pending",
      },
    });
    expect(enqueueDocumentExport).toHaveBeenCalledExactlyOnceWith({
      documentExportId: pendingExport.id,
      s3Path: `exports/${pendingExport.id}`,
      deliverables: [
        {
          id: "deliverable-1",
          name: "First",
          documents: [{ id: "document-1", name: "One", s3Path: "documents/1" }],
        },
        {
          id: "deliverable-2",
          name: "Second",
          documents: [{ id: "document-2", name: "Two", s3Path: "documents/2" }],
        },
      ],
    });
  });

  it("succeeds without creating an export when no submitted documents are found", async () => {
    vi.mocked(selectManyDocuments).mockResolvedValue([]);

    await expect(startDocumentExport(fileName, ownerUserId, deliverables)).resolves.toEqual({
      documentExport: null,
      deliverablesWithoutSubmittedDocuments: deliverables,
    });
    expect(mockPrismaClient.documentExport.create).not.toHaveBeenCalled();
    expect(enqueueDocumentExport).not.toHaveBeenCalled();
  });

  it("rejects a message over the byte limit without creating or queueing an export", async () => {
    const name = "é".repeat(600_000);
    vi.mocked(selectManyDocuments).mockResolvedValue([{ ...documents[0], name }]);

    await expect(startDocumentExport(fileName, ownerUserId, deliverables)).rejects.toMatchObject({
      message: "Too many files to export at once. Select fewer deliverables and try again.",
      extensions: { code: "DOCUMENT_EXPORT_TOO_LARGE_ERROR" },
    });
    expect(mockPrismaClient.documentExport.create).not.toHaveBeenCalled();
    expect(enqueueDocumentExport).not.toHaveBeenCalled();
  });

  it("marks the export failed and propagates queue failures", async () => {
    vi.mocked(enqueueDocumentExport).mockRejectedValue(new Error("Queue unavailable"));

    await expect(startDocumentExport(fileName, ownerUserId, deliverables)).rejects.toThrow(
      "Queue unavailable"
    );
    expect(mockPrismaClient.documentExport.update).toHaveBeenCalledExactlyOnceWith({
      where: { id: pendingExport.id },
      data: { statusId: "Failed" },
    });
  });

  it("still propagates the queue failure when marking the export failed also fails", async () => {
    vi.mocked(enqueueDocumentExport).mockRejectedValue(new Error("Queue unavailable"));
    mockPrismaClient.documentExport.update.mockRejectedValue(new Error("Database unavailable"));

    await expect(startDocumentExport(fileName, ownerUserId, deliverables)).rejects.toThrow(
      "Queue unavailable"
    );
  });
});
