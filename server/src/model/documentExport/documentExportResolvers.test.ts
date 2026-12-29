import {
  Deliverable as PrismaDeliverable,
  DocumentExport as PrismaDocumentExport,
} from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getS3Adapter } from "../../adapters";
import { GraphQLContext } from "../../auth";
import { prisma } from "../../prismaClient";
import { selectManyDeliverables } from "../deliverable/queries/selectManyDeliverables";
import { documentExportResolvers } from "./documentExportResolvers";
import { startDocumentExport } from "./startDocumentExport";

vi.mock("../../prismaClient", () => ({
  prisma: vi.fn(),
}));
vi.mock("../../adapters", () => ({
  getS3Adapter: vi.fn(),
}));
vi.mock("../deliverable/queries/selectManyDeliverables", () => ({
  selectManyDeliverables: vi.fn(),
}));
vi.mock("./startDocumentExport", () => ({
  startDocumentExport: vi.fn(),
}));

const user = { id: "user-1", permissions: ["Export Documents"] };
const context = { user } as GraphQLContext;
const documentExportId = "00000000-0000-4000-8000-000000000001";
const pendingExport = { id: documentExportId, statusId: "Pending" } as PrismaDocumentExport;
const deliverable = { id: "deliverable-1", name: "Deliverable" } as PrismaDeliverable;
const mockS3Adapter = {
  getPresignedDownloadUrl: vi.fn(),
};
const mockPrismaClient = {
  documentExport: {
    findUniqueOrThrow: vi.fn(),
  },
};

const exportDocuments = documentExportResolvers.Mutation.exportDocuments;
const getDocumentExport = documentExportResolvers.Query.documentExport;
const getPresignedDownloadUrl = documentExportResolvers.DocumentExport.presignedDownloadUrl;

describe("exportDocuments", () => {
  const startResult = {
    documentExport: pendingExport,
    deliverablesWithoutSubmittedDocuments: [],
  };

  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(selectManyDeliverables).mockResolvedValue([deliverable]);
    vi.mocked(startDocumentExport).mockResolvedValue(startResult);
  });

  it("starts the export with the trimmed file name and the de-duplicated deliverables", async () => {
    const otherDeliverable = { ...deliverable, id: "deliverable-2" };
    vi.mocked(selectManyDeliverables).mockResolvedValue([deliverable, otherDeliverable]);

    const result = await exportDocuments(
      undefined,
      {
        fileName: "  export_2026-12-18T08-00-00-0500  ",
        deliverableIds: [deliverable.id, otherDeliverable.id, deliverable.id],
      },
      context
    );

    expect(result).toBe(startResult);
    expect(selectManyDeliverables).toHaveBeenCalledExactlyOnceWith({
      id: { in: [deliverable.id, otherDeliverable.id] },
    });
    expect(startDocumentExport).toHaveBeenCalledExactlyOnceWith(
      "export_2026-12-18T08-00-00-0500",
      user.id,
      [deliverable, otherDeliverable]
    );
  });

  it.each([
    { fileName: " \t ", deliverableIds: [deliverable.id] },
    { fileName: "Archive", deliverableIds: [] },
    { fileName: "Archive", deliverableIds: [deliverable.id, "unavailable-deliverable"] },
  ])("rejects invalid input without starting the export: %j", async (args) => {
    await expect(exportDocuments(undefined, args, context)).rejects.toMatchObject({
      extensions: { code: "EXPORT_DOCUMENTS_VALIDATION_FAILED" },
    });
    expect(startDocumentExport).not.toHaveBeenCalled();
  });

  it("does not apply authorization filters before exporting requested records", async () => {
    const contextWithoutPermissions = {
      user: { ...user, permissions: [] },
    } as unknown as GraphQLContext;

    await exportDocuments(
      undefined,
      { fileName: "Archive", deliverableIds: [deliverable.id] },
      contextWithoutPermissions
    );

    expect(selectManyDeliverables).toHaveBeenCalledExactlyOnceWith({
      id: { in: [deliverable.id] },
    });
    expect(startDocumentExport).toHaveBeenCalledTimes(1);
  });
});

describe("documentExport", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(prisma).mockReturnValue(mockPrismaClient as never);
    vi.mocked(getS3Adapter).mockReturnValue(mockS3Adapter as never);
    mockS3Adapter.getPresignedDownloadUrl.mockResolvedValue("https://presigned-download-url");
  });

  it("looks up an export by id", async () => {
    mockPrismaClient.documentExport.findUniqueOrThrow.mockResolvedValue(pendingExport);

    await expect(getDocumentExport(undefined, { id: documentExportId })).resolves.toBe(
      pendingExport
    );
    expect(mockPrismaClient.documentExport.findUniqueOrThrow).toHaveBeenCalledExactlyOnceWith({
      where: { id: documentExportId },
    });
  });

  it("does not generate a download URL when there is no S3 path", async () => {
    await expect(
      getPresignedDownloadUrl({ id: documentExportId, name: "Archive", s3Path: null })
    ).resolves.toBeNull();
    expect(getS3Adapter).not.toHaveBeenCalled();
  });

  it("generates an attachment URL for succeeded exports", async () => {
    await expect(
      getPresignedDownloadUrl({
        id: documentExportId,
        name: "Archive",
        s3Path: `exports/${documentExportId}`,
      })
    ).resolves.toBe("https://presigned-download-url");
    expect(mockS3Adapter.getPresignedDownloadUrl).toHaveBeenCalledExactlyOnceWith(
      `exports/${documentExportId}`,
      "Archive",
      { disposition: "attachment" }
    );
  });
});
