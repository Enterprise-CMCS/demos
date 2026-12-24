import { Deliverable as PrismaDeliverable, Document as PrismaDocument } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getS3Adapter } from "../../adapters";
import { ContextUser, GraphQLContext } from "../../auth";
import { createLoaders } from "../../loaders";
import { prisma } from "../../prismaClient";
import { enqueueDocumentExport } from "../../services/documentExportQueue";
import { selectManyDeliverables } from "../deliverable/queries/selectManyDeliverables";
import { selectManyDocuments } from "../document/queries/selectManyDocuments";
import { documentExportResolvers } from "./documentExportResolvers";

vi.mock("../../prismaClient", () => ({
  prisma: vi.fn(),
}));
vi.mock("../../adapters", () => ({
  getS3Adapter: vi.fn(),
}));
vi.mock("../deliverable/queries/selectManyDeliverables", () => ({
  selectManyDeliverables: vi.fn(),
}));
vi.mock("../document/queries/selectManyDocuments", () => ({
  selectManyDocuments: vi.fn(),
}));
vi.mock("../../services/documentExportQueue", () => ({
  enqueueDocumentExport: vi.fn(),
}));

const user: ContextUser = {
  id: "user-1",
  cognitoSubject: "subject-1",
  personTypeId: "demos-state-user",
  permissions: [
    "Read Deliverables",
    "View Deliverables on Assigned Demonstrations",
    "View Documents on Assigned Deliverables",
  ],
};

const context: GraphQLContext = { user, loaders: createLoaders(user) };
const timestamp = new Date("2026-12-17T00:00:00Z");
const documentExportId = "00000000-0000-4000-8000-000000000001";
const mockS3Adapter = {
  getPresignedDownloadUrl: vi.fn(),
};
const mockPrismaClient = {
  documentExport: {
    create: vi.fn(),
    update: vi.fn(),
    findUniqueOrThrow: vi.fn(),
  },
};
const deliverable: PrismaDeliverable = {
  id: "deliverable-1",
  name: "Deliverable",
  deliverableTypeId: "Other",
  demonstrationId: "demonstration-1",
  demonstrationStatusId: "Approved",
  statusId: "Submitted",
  cmsOwnerUserId: "cms-user-1",
  cmsOwnerPersonTypeId: "demos-cms-user",
  dueDate: timestamp,
  dueDateTypeId: "Standard",
  expectedToBeSubmitted: true,
  createdAt: timestamp,
  updatedAt: timestamp,
};
const document: PrismaDocument = {
  id: "document-1",
  name: "Document",
  description: null,
  s3Path: "documents/document-1",
  ownerUserId: "user-1",
  documentTypeId: "Other",
  applicationId: "demonstration-1",
  phaseId: null,
  deliverableId: deliverable.id,
  deliverableTypeId: deliverable.deliverableTypeId,
  deliverableIsCmsAttachedFile: false,
  deliverableSubmissionActionId: null,
  deliverableSubmissionActionTypeId: null,
  createdAt: timestamp,
  updatedAt: timestamp,
  isMigratedFromPmda: false,
};

const exportDocuments = documentExportResolvers.Mutation.exportDocuments;
const getDocumentExport = documentExportResolvers.Query.documentExport;
const getPresignedDownloadUrl =
  documentExportResolvers.DocumentExport.presignedDownloadUrl;

describe("exportDocuments", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(prisma).mockReturnValue(mockPrismaClient as never);
    vi.mocked(getS3Adapter).mockReturnValue(mockS3Adapter as never);
    mockS3Adapter.getPresignedDownloadUrl.mockResolvedValue("https://presigned-download-url");
    mockPrismaClient.documentExport.create.mockResolvedValue(
      { id: documentExportId, statusId: "Pending" } as never
    );
    mockPrismaClient.documentExport.update.mockResolvedValue({ id: documentExportId } as never);
    vi.mocked(selectManyDeliverables).mockResolvedValue([deliverable]);
    vi.mocked(selectManyDocuments).mockResolvedValue([document]);
    vi.mocked(enqueueDocumentExport).mockResolvedValue("message-1");
  });

  it("creates a pending export, queues accessible documents, and returns its initial result", async () => {
    vi.mocked(selectManyDeliverables).mockResolvedValue([
      deliverable,
      { ...deliverable, id: "deliverable-2" },
    ]);
    vi.mocked(selectManyDocuments).mockResolvedValue([
      document,
      {
        ...document,
        id: "cms-document",
        s3Path: "documents/cms-document",
        deliverableIsCmsAttachedFile: true,
      },
      {
        ...document,
        id: "prior-submission-document",
        s3Path: "documents/prior-submission-document",
        deliverableId: "deliverable-2",
        deliverableSubmissionActionId: "prior-submission",
      },
      document,
    ]);

    const result = await exportDocuments(
      undefined,
      {
        fileName: "  export_2026-12-18T08-00-00-0500.zip  ",
        deliverableIds: [deliverable.id, "deliverable-2", deliverable.id],
      },
      context
    );

    const fileName = "export_2026-12-18T08-00-00-0500.zip";
    expect(result).toEqual({
      id: documentExportId,
      presignedDownloadUrl: null,
      statusId: "Pending",
    });
    expect(mockPrismaClient.documentExport.create).toHaveBeenCalledExactlyOnceWith({
      data: {
        name: fileName,
        s3Path: null,
        ownerUserId: user.id,
        statusId: "Pending",
      },
    });
    expect(enqueueDocumentExport).toHaveBeenCalledExactlyOnceWith({
      documentExportId: result.id,
      s3Path: `exports/${result.id}`,
      documents: [
        { id: "document-1", s3Path: "documents/document-1" },
        { id: "cms-document", s3Path: "documents/cms-document" },
        {
          id: "prior-submission-document",
          s3Path: "documents/prior-submission-document",
        },
      ],
    });
    expect(mockPrismaClient.documentExport.create.mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(enqueueDocumentExport).mock.invocationCallOrder[0]
    );
    expect(selectManyDeliverables).toHaveBeenCalledExactlyOnceWith(
      { id: { in: [deliverable.id, "deliverable-2"] } }
    );
    expect(selectManyDocuments).toHaveBeenCalledExactlyOnceWith(
      { deliverableId: { in: [deliverable.id, "deliverable-2"] } }
    );
  });

  it.each([
    { fileName: " \t ", deliverableIds: [deliverable.id] },
    { fileName: "Archive.zip", deliverableIds: [] },
  ])("rejects empty input before looking up documents: %j", async (args) => {
    await expect(exportDocuments(undefined, args, context)).rejects.toThrow();
    expect(selectManyDeliverables).not.toHaveBeenCalled();
    expect(selectManyDocuments).not.toHaveBeenCalled();
    expect(mockPrismaClient.documentExport.create).not.toHaveBeenCalled();
    expect(enqueueDocumentExport).not.toHaveBeenCalled();
  });

  it("rejects the entire request when any deliverable is missing or deleted", async () => {
    await expect(
      exportDocuments(
        undefined,
        {
          fileName: "Archive.zip",
          deliverableIds: [deliverable.id, "unavailable-deliverable"],
        },
        context
      )
    ).rejects.toThrow("Requested Deliverable not found");
    expect(selectManyDocuments).not.toHaveBeenCalled();
    expect(mockPrismaClient.documentExport.create).not.toHaveBeenCalled();
    expect(enqueueDocumentExport).not.toHaveBeenCalled();
  });

  it("rejects a documentless deliverable list", async () => {
    vi.mocked(selectManyDocuments).mockResolvedValue([]);
    await expect(
      exportDocuments(
        undefined,
        { fileName: "Archive.zip", deliverableIds: [deliverable.id] },
        context
      )
    ).rejects.toThrow("No documents were found");
    expect(mockPrismaClient.documentExport.create).not.toHaveBeenCalled();
    expect(enqueueDocumentExport).not.toHaveBeenCalled();
  });

  it("does not apply authorization filters before exporting requested records", async () => {
    const contextWithoutPermissions = {
      ...context,
      user: { ...user, permissions: [] },
    };

    await exportDocuments(
      undefined,
      { fileName: "Archive.zip", deliverableIds: [deliverable.id] },
      contextWithoutPermissions
    );

    expect(selectManyDeliverables).toHaveBeenCalledExactlyOnceWith({
      id: { in: [deliverable.id] },
    });
    expect(selectManyDocuments).toHaveBeenCalledExactlyOnceWith({
      deliverableId: { in: [deliverable.id] },
    });
    expect(enqueueDocumentExport).toHaveBeenCalledTimes(1);
  });

  it("marks the export failed and propagates queue failures", async () => {
    vi.mocked(enqueueDocumentExport).mockRejectedValue(new Error("Queue unavailable"));
    await expect(
      exportDocuments(
        undefined,
        { fileName: "Archive.zip", deliverableIds: [deliverable.id] },
        context
      )
    ).rejects.toThrow("Queue unavailable");
    const [[queueMessage]] = vi.mocked(enqueueDocumentExport).mock.calls;
    expect(mockPrismaClient.documentExport.update).toHaveBeenCalledExactlyOnceWith({
      where: { id: queueMessage.documentExportId },
      data: { statusId: "Failed" },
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
      const documentExport = {
        id: documentExportId,
        statusId: "Pending",
        name: "Archive.zip",
        s3Path: null,
      };
      mockPrismaClient.documentExport.findUniqueOrThrow.mockResolvedValue(documentExport as never);

      await expect(getDocumentExport(undefined, { id: documentExportId })).resolves.toBe(
        documentExport
      );
      expect(mockPrismaClient.documentExport.findUniqueOrThrow).toHaveBeenCalledExactlyOnceWith({
        where: { id: documentExportId },
      });
    });

    it("does not generate a download URL when there is no S3 path", async () => {
      await expect(
        getPresignedDownloadUrl({ id: documentExportId, s3Path: null }, undefined, context)
      ).resolves.toBeNull();
      expect(getS3Adapter).not.toHaveBeenCalled();
    });

    it("generates an attachment URL for succeeded exports", async () => {
      await expect(
        getPresignedDownloadUrl(
          {
            id: documentExportId,
            name: "Archive.zip",
            s3Path: `exports/${documentExportId}`,
          },
          undefined,
          context
        )
      ).resolves.toBe("https://presigned-download-url");
      expect(mockS3Adapter.getPresignedDownloadUrl).toHaveBeenCalledExactlyOnceWith(
        `exports/${documentExportId}`,
        "Archive.zip",
        { disposition: "attachment" }
      );
    });

    it("generates a URL whenever an S3 path exists, without requiring status or name", async () => {
      await expect(
        getPresignedDownloadUrl(
          { id: documentExportId, s3Path: `exports/${documentExportId}` },
          undefined,
          context
        )
      ).resolves.toBe("https://presigned-download-url");
      expect(mockS3Adapter.getPresignedDownloadUrl).toHaveBeenCalledExactlyOnceWith(
        `exports/${documentExportId}`,
        undefined,
        { disposition: "attachment" }
      );
    });
  });
});
