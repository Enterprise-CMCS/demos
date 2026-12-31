import { Document as PrismaDocument, Prisma } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildAuthorizationFilter, ContextUser } from "../../auth";
import { editDocument, getDocument, getManyDocuments, removeDocuments } from "./documentData";
import { selectDocument, selectManyDocuments, updateDocument } from "./queries";
import { log } from "../../log";
import { prisma, PrismaTransactionClient } from "../../prismaClient";
import { getS3Adapter, S3Adapter } from "../../adapters/s3/S3Adapter";
import { handleDeleteDocument } from "./handleDeleteDocument";
import { validateDocumentCanBeDeleted } from "./validateDocumentCanBeDeleted";
import { validateDocumentCanBeUpdated } from "./validateDocumentCanBeUpdated";
import { insertApplicationAction } from "../applicationAction/queries";

vi.mock("../../auth", () => ({
  buildAuthorizationFilter: vi.fn(),
}));

vi.mock("../../log", () => ({
  log: {
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock("../../prismaClient", () => ({
  prisma: vi.fn(),
}));

vi.mock("../../adapters/s3/S3Adapter", () => ({
  getS3Adapter: vi.fn(),
}));

vi.mock("./queries", () => ({
  selectDocument: vi.fn(),
  selectManyDocuments: vi.fn(),
  updateDocument: vi.fn(),
}));

vi.mock("./handleDeleteDocument", () => ({
  handleDeleteDocument: vi.fn(),
}));

vi.mock("./validateDocumentCanBeDeleted", () => ({
  validateDocumentCanBeDeleted: vi.fn(),
}));

vi.mock("./validateDocumentCanBeUpdated", () => ({
  validateDocumentCanBeUpdated: vi.fn(),
}));

vi.mock("../applicationAction/queries", () => ({
  insertApplicationAction: vi.fn(),
}));

describe("documentData", () => {
  const user: ContextUser = {
    id: "user-1",
    cognitoSubject: "sub-1",
    personTypeId: "demos-state-user",
    permissions: [],
  };

  const authorizedWhereClause: Prisma.DocumentWhereInput = {
    id: "abc123",
  };

  const authFilter = {
    OR: [authorizedWhereClause],
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getDocument", () => {
    const where: Prisma.DocumentWhereInput = {
      id: "document-1",
    };
    it("throws not found error when authorization filter returns null", async () => {
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(null);
      vi.mocked(selectDocument).mockResolvedValueOnce(null);

      await expect(getDocument(where, user)).rejects.toThrow(
        "Requested Document not found or User does not have Permission to view it."
      );

      expect(buildAuthorizationFilter).toHaveBeenCalledOnce();
      expect(selectDocument).toHaveBeenCalledExactlyOnceWith(where, undefined);
    });

    it("throws not found error when document is not found even if auth filter is applied", async () => {
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(authFilter);
      vi.mocked(selectDocument).mockResolvedValueOnce(null).mockResolvedValueOnce(null);

      await expect(getDocument(where, user)).rejects.toThrow(
        "Requested Document not found or User does not have Permission to view it."
      );

      expect(buildAuthorizationFilter).toHaveBeenCalledExactlyOnceWith(user, expect.any(Function));

      expect(selectDocument).toHaveBeenNthCalledWith(
        1,
        {
          AND: [where, authFilter],
        },
        undefined
      );
      expect(selectDocument).toHaveBeenNthCalledWith(2, where, undefined);
    });

    it("logs a warning and throws not found error when document is found but user does not have permission to view it", async () => {
      const document = { id: "document-1" } as PrismaDocument;
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(authFilter);
      vi.mocked(selectDocument).mockResolvedValueOnce(null).mockResolvedValueOnce(document);

      await expect(getDocument(where, user)).rejects.toThrow(
        "Requested Document not found or User does not have Permission to view it."
      );

      expect(buildAuthorizationFilter).toHaveBeenCalledOnce();
      expect(buildAuthorizationFilter).toHaveBeenCalledWith(user, expect.any(Function));
      expect(selectDocument).toHaveBeenNthCalledWith(
        1,
        {
          AND: [where, authFilter],
        },
        undefined
      );
      expect(selectDocument).toHaveBeenNthCalledWith(2, where, undefined);
      expect(log.warn).toHaveBeenCalledExactlyOnceWith(
        `User ${user.id} attempted to access Document ${document.id} without sufficient permissions.`
      );
    });

    it("returns the document when found and user has permission to view it", async () => {
      const document = { id: "document-1" } as PrismaDocument;
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(authFilter);
      vi.mocked(selectDocument).mockResolvedValueOnce(document);

      const result = await getDocument(where, user);

      expect(buildAuthorizationFilter).toHaveBeenCalledOnce();
      expect(buildAuthorizationFilter).toHaveBeenCalledWith(user, expect.any(Function));
      expect(selectDocument).toHaveBeenCalledExactlyOnceWith(
        {
          AND: [where, authFilter],
        },
        undefined
      );
      expect(result).toBe(document);
    });

    it("passes transaction client to selectDocument if provided", async () => {
      const mockTransactionClient = {} as any;
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(authFilter);
      const document = { id: "document-1" } as PrismaDocument;
      vi.mocked(selectDocument).mockResolvedValueOnce(document);

      await getDocument(where, user, mockTransactionClient);
      expect(buildAuthorizationFilter).toHaveBeenCalledOnce();
      expect(selectDocument).toHaveBeenCalledExactlyOnceWith(
        {
          AND: [where, authFilter],
        },
        mockTransactionClient
      );
    });
  });

  describe("getManyDocuments", () => {
    const where: Prisma.DocumentWhereInput = {
      id: "document-1",
    };
    it("returns an empty array when authorization filter returns null", async () => {
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(null);

      const result = await getManyDocuments(where, user);

      expect(buildAuthorizationFilter).toHaveBeenCalledOnce();
      expect(selectManyDocuments).not.toHaveBeenCalled();
      expect(result).toEqual([]);
    });

    it("queries for many documents with the authorization filter applied", async () => {
      const documents = [{ id: "document-1" }, { id: "document-2" }] as PrismaDocument[];
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(authFilter);
      vi.mocked(selectManyDocuments).mockResolvedValueOnce(documents);

      const result = await getManyDocuments(where, user);

      expect(buildAuthorizationFilter).toHaveBeenCalledOnce();
      expect(buildAuthorizationFilter).toHaveBeenCalledWith(user, expect.any(Function));
      expect(selectManyDocuments).toHaveBeenCalledExactlyOnceWith(
        {
          AND: [where, authFilter],
        },
        undefined
      );
      expect(result).toBe(documents);
    });

    it("passes transaction client to selectManyDemonstrations if provided", async () => {
      const mockTransactionClient = {} as any;
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(authFilter);

      await getManyDocuments(where, user, mockTransactionClient);
      expect(buildAuthorizationFilter).toHaveBeenCalledOnce();
      expect(selectManyDocuments).toHaveBeenCalledExactlyOnceWith(
        {
          AND: [where, authFilter],
        },
        mockTransactionClient
      );
    });
  });

  describe("editDocument", () => {
    const where: Prisma.DocumentWhereUniqueInput = {
      id: "document-1",
    };

    it("throws not found error when authorization filter returns null", async () => {
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(null);
      vi.mocked(selectDocument).mockResolvedValueOnce(null);

      await expect(editDocument(where, { name: "Updated Name" }, user)).rejects.toThrow(
        "Requested Document not found or User does not have Permission to edit it."
      );

      expect(buildAuthorizationFilter).toHaveBeenCalledOnce();
      expect(selectDocument).toHaveBeenCalledExactlyOnceWith(where, undefined);
    });

    it("throws not found error when document is not found even if auth filter is applied", async () => {
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(authFilter);
      vi.mocked(selectDocument).mockResolvedValueOnce(null).mockResolvedValueOnce(null);

      await expect(editDocument(where, { name: "Updated Name" }, user)).rejects.toThrow(
        "Requested Document not found or User does not have Permission to edit it."
      );

      expect(buildAuthorizationFilter).toHaveBeenCalledExactlyOnceWith(user, expect.any(Function));

      expect(selectDocument).toHaveBeenNthCalledWith(
        1,
        {
          AND: [where, authFilter],
        },
        undefined
      );
      expect(selectDocument).toHaveBeenNthCalledWith(2, where, undefined);
    });

    it("logs a warning and throws not found error when document is found but user does not have permission to edit it", async () => {
      const document = { id: "document-1" } as PrismaDocument;
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(authFilter);
      vi.mocked(selectDocument).mockResolvedValueOnce(null).mockResolvedValueOnce(document);

      await expect(editDocument(where, { name: "Updated Name" }, user)).rejects.toThrow(
        "Requested Document not found or User does not have Permission to edit it."
      );

      expect(buildAuthorizationFilter).toHaveBeenCalledOnce();
      expect(buildAuthorizationFilter).toHaveBeenCalledWith(user, expect.any(Function));
      expect(selectDocument).toHaveBeenNthCalledWith(
        1,
        {
          AND: [where, authFilter],
        },
        undefined
      );
      expect(selectDocument).toHaveBeenNthCalledWith(2, where, undefined);
      expect(log.warn).toHaveBeenCalledExactlyOnceWith(
        `User ${user.id} attempted to edit Document ${document.id} without sufficient permissions.`
      );
    });

    it("edits and returns the document when found and user has permission to edit it", async () => {
      const document = { id: "document-1" } as PrismaDocument;
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(authFilter);
      vi.mocked(selectDocument).mockResolvedValueOnce(document);
      vi.mocked(updateDocument).mockResolvedValueOnce({ ...document, name: "Updated Name" });

      const result = await editDocument(where, { name: "Updated Name" }, user);

      expect(buildAuthorizationFilter).toHaveBeenCalledOnce();
      expect(buildAuthorizationFilter).toHaveBeenCalledWith(user, expect.any(Function));
      expect(updateDocument).toHaveBeenCalledExactlyOnceWith(
        where,
        { name: "Updated Name" },
        undefined
      );
      expect(result).toStrictEqual({ ...document, name: "Updated Name" });
    });

    it("validates that the document can be updated before updating", async () => {
      const document = { id: "document-1" } as PrismaDocument;
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(authFilter);
      vi.mocked(selectDocument).mockResolvedValueOnce(document);

      await editDocument(where, { name: "Updated Name" }, user);
      expect(validateDocumentCanBeUpdated).toHaveBeenCalledExactlyOnceWith(document.id);
    });

    it("passes transaction client to updateDocument if provided", async () => {
      const mockTransactionClient = {} as any;
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(authFilter);
      const document = { id: "document-1" } as PrismaDocument;
      vi.mocked(selectDocument).mockResolvedValueOnce(document);

      await editDocument(where, { name: "Updated Name" }, user, mockTransactionClient);
      expect(buildAuthorizationFilter).toHaveBeenCalledOnce();
      expect(updateDocument).toHaveBeenCalledExactlyOnceWith(
        where,
        {
          name: "Updated Name",
        },
        mockTransactionClient
      );
    });
  });

  describe("removeDocuments", () => {
    const mockTransaction = {} as PrismaTransactionClient;
    const mockPrismaClient = {
      $transaction: vi.fn(async (callback: (tx: PrismaTransactionClient) => Promise<unknown>) =>
        callback(mockTransaction)
      ),
    };
    const mockS3Adapter: Partial<S3Adapter> = {
      moveDocumentFromCleanToDeleted: vi.fn(),
      deleteFromCleanBucket: vi.fn(),
    };

    beforeEach(() => {
      vi.resetAllMocks();
      vi.mocked(prisma).mockReturnValue(mockPrismaClient as never);
      vi.mocked(getS3Adapter).mockReturnValue(mockS3Adapter as S3Adapter);
    });

    const where: Prisma.DocumentWhereUniqueInput = {
      id: "document-1",
    };

    it("throws not found error when authorization filter returns null", async () => {
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(null);
      vi.mocked(selectDocument).mockResolvedValueOnce(null);

      await expect(removeDocuments([where], user)).rejects.toThrow(
        "Requested Document not found or User does not have Permission to delete it."
      );

      expect(buildAuthorizationFilter).toHaveBeenCalledOnce();
      expect(selectDocument).toHaveBeenCalledExactlyOnceWith(where, mockTransaction);
      expect(insertApplicationAction).not.toHaveBeenCalled();
    });

    it("throws not found error when document is not found even if auth filter is applied", async () => {
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(authFilter);
      vi.mocked(selectDocument).mockResolvedValueOnce(null).mockResolvedValueOnce(null);

      await expect(removeDocuments([where], user)).rejects.toThrow(
        "Requested Document not found or User does not have Permission to delete it."
      );

      expect(buildAuthorizationFilter).toHaveBeenCalledExactlyOnceWith(user, expect.any(Function));

      expect(selectDocument).toHaveBeenNthCalledWith(
        1,
        {
          AND: [where, authFilter],
        },
        mockTransaction
      );
      expect(selectDocument).toHaveBeenNthCalledWith(2, where, mockTransaction);
      expect(insertApplicationAction).not.toHaveBeenCalled();
    });

    it("logs a warning and throws not found error when document is found but user does not have permission to delete it", async () => {
      const document = { id: "document-1" } as PrismaDocument;
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(authFilter);
      vi.mocked(selectDocument).mockResolvedValueOnce(null).mockResolvedValueOnce(document);

      await expect(removeDocuments([where], user)).rejects.toThrow(
        "Requested Document not found or User does not have Permission to delete it."
      );

      expect(buildAuthorizationFilter).toHaveBeenCalledOnce();
      expect(buildAuthorizationFilter).toHaveBeenCalledWith(user, expect.any(Function));
      expect(selectDocument).toHaveBeenNthCalledWith(
        1,
        {
          AND: [where, authFilter],
        },
        mockTransaction
      );
      expect(selectDocument).toHaveBeenNthCalledWith(2, where, mockTransaction);
      expect(log.warn).toHaveBeenCalledExactlyOnceWith(
        `User ${user.id} attempted to delete Document ${document.id} without sufficient permissions.`
      );
      expect(insertApplicationAction).not.toHaveBeenCalled();
    });

    it("deletes the document when found and the user has permission", async () => {
      const document = {
        id: "document-1",
        applicationId: "application-1",
        documentTypeId: "State Application",
      } as PrismaDocument;
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(authFilter);
      vi.mocked(selectDocument).mockResolvedValueOnce(document);
      vi.mocked(handleDeleteDocument).mockResolvedValueOnce({ document, archiveKeys: [] });

      const result = await removeDocuments([where], user);

      expect(buildAuthorizationFilter).toHaveBeenCalledOnce();
      expect(buildAuthorizationFilter).toHaveBeenCalledWith(user, expect.any(Function));
      expect(validateDocumentCanBeDeleted).toHaveBeenCalledExactlyOnceWith(
        document.id,
        mockTransaction
      );
      expect(insertApplicationAction).toHaveBeenCalledExactlyOnceWith(
        {
          applicationId: document.applicationId,
          actionType: "Deleted Application Document",
          documentType: document.documentTypeId,
          userId: user.id,
        },
        mockTransaction
      );
      expect(handleDeleteDocument).toHaveBeenCalledExactlyOnceWith(where, mockTransaction);
      expect(result).toBe(1);
    });

    it("does not log an application action when deleting a deliverable document", async () => {
      const document = {
        id: "document-1",
        applicationId: "application-1",
        deliverableId: "deliverable-1",
        documentTypeId: "State Application",
      } as PrismaDocument;
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(authFilter);
      vi.mocked(selectDocument).mockResolvedValueOnce(document);
      vi.mocked(handleDeleteDocument).mockResolvedValueOnce({ document, archiveKeys: [] });

      const result = await removeDocuments([where], user);

      expect(validateDocumentCanBeDeleted).toHaveBeenCalledExactlyOnceWith(
        document.id,
        mockTransaction
      );
      expect(insertApplicationAction).not.toHaveBeenCalled();
      expect(handleDeleteDocument).toHaveBeenCalledExactlyOnceWith(where, mockTransaction);
      expect(result).toBe(1);
    });

    it("cleans up all document and export objects only after the transaction commits", async () => {
      const first = { id: "document-1", applicationId: "application-1" } as PrismaDocument;
      const second = { id: "document-2", applicationId: "application-2" } as PrismaDocument;
      vi.mocked(buildAuthorizationFilter).mockReturnValue(authFilter);
      vi.mocked(selectDocument).mockResolvedValueOnce(first).mockResolvedValueOnce(second);
      vi.mocked(handleDeleteDocument)
        .mockResolvedValueOnce({ document: first, archiveKeys: ["exports/export-1"] })
        .mockResolvedValueOnce({ document: second, archiveKeys: ["exports/export-2"] });
      mockPrismaClient.$transaction.mockImplementationOnce(async (callback) => {
        const result = await callback(mockTransaction);
        expect(getS3Adapter).not.toHaveBeenCalled();
        return result;
      });

      await expect(removeDocuments([{ id: first.id }, { id: second.id }], user)).resolves.toBe(2);
      expect(mockPrismaClient.$transaction).toHaveBeenCalledOnce();
      expect(mockS3Adapter.moveDocumentFromCleanToDeleted).toHaveBeenCalledTimes(2);
      expect(mockS3Adapter.moveDocumentFromCleanToDeleted).toHaveBeenCalledWith(
        "application-1/document-1"
      );
      expect(mockS3Adapter.moveDocumentFromCleanToDeleted).toHaveBeenCalledWith(
        "application-2/document-2"
      );
      expect(mockS3Adapter.deleteFromCleanBucket).toHaveBeenCalledWith("exports/export-1");
      expect(mockS3Adapter.deleteFromCleanBucket).toHaveBeenCalledWith("exports/export-2");
    });

    it("does not clean up S3 if a later document deletion fails", async () => {
      const document = { id: "document-1", applicationId: "application-1" } as PrismaDocument;
      const error = new Error("deletion failed");
      vi.mocked(buildAuthorizationFilter).mockReturnValue(authFilter);
      vi.mocked(selectDocument).mockResolvedValue(document);
      vi.mocked(handleDeleteDocument)
        .mockResolvedValueOnce({ document, archiveKeys: ["exports/export-1"] })
        .mockRejectedValueOnce(error);

      await expect(removeDocuments([where, { id: "document-2" }], user)).rejects.toBe(error);
      expect(getS3Adapter).not.toHaveBeenCalled();
    });

    it("does not clean up S3 when a later document is unauthorized", async () => {
      const first = { id: "document-1", applicationId: "application-1" } as PrismaDocument;
      const second = { id: "document-2", applicationId: "application-2" } as PrismaDocument;
      vi.mocked(buildAuthorizationFilter).mockReturnValue(authFilter);
      vi.mocked(selectDocument)
        .mockResolvedValueOnce(first)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(second);
      vi.mocked(handleDeleteDocument).mockResolvedValueOnce({
        document: first,
        archiveKeys: ["exports/export-1"],
      });

      await expect(removeDocuments([{ id: first.id }, { id: second.id }], user)).rejects.toThrow(
        "Requested Document not found or User does not have Permission to delete it."
      );
      expect(handleDeleteDocument).toHaveBeenCalledOnce();
      expect(getS3Adapter).not.toHaveBeenCalled();
    });

    it("does not clean up S3 if the transaction fails to commit", async () => {
      const document = { id: "document-1", applicationId: "application-1" } as PrismaDocument;
      const error = new Error("commit failed");
      vi.mocked(buildAuthorizationFilter).mockReturnValue(authFilter);
      vi.mocked(selectDocument).mockResolvedValue(document);
      vi.mocked(handleDeleteDocument).mockResolvedValue({
        document,
        archiveKeys: ["exports/export-1"],
      });
      mockPrismaClient.$transaction.mockImplementationOnce(async (callback) => {
        await callback(mockTransaction);
        throw error;
      });

      await expect(removeDocuments([where], user)).rejects.toBe(error);
      expect(getS3Adapter).not.toHaveBeenCalled();
    });

    it("logs cleanup failures and continues with remaining objects and documents", async () => {
      const first = { id: "document-1", applicationId: "application-1" } as PrismaDocument;
      const second = { id: "document-2", applicationId: "application-2" } as PrismaDocument;
      const moveError = new Error("move failed");
      const archiveError = new Error("archive deletion failed");
      vi.mocked(buildAuthorizationFilter).mockReturnValue(authFilter);
      vi.mocked(selectDocument).mockResolvedValueOnce(first).mockResolvedValueOnce(second);
      vi.mocked(handleDeleteDocument)
        .mockResolvedValueOnce({
          document: first,
          archiveKeys: ["exports/export-1", "exports/export-2"],
        })
        .mockResolvedValueOnce({ document: second, archiveKeys: [] });
      vi.mocked(mockS3Adapter.moveDocumentFromCleanToDeleted!).mockRejectedValueOnce(moveError);
      vi.mocked(mockS3Adapter.deleteFromCleanBucket!).mockRejectedValueOnce(archiveError);

      await expect(removeDocuments([{ id: first.id }, { id: second.id }], user)).resolves.toBe(2);
      expect(mockS3Adapter.moveDocumentFromCleanToDeleted).toHaveBeenCalledTimes(2);
      expect(mockS3Adapter.deleteFromCleanBucket).toHaveBeenCalledTimes(2);
      expect(mockS3Adapter.deleteFromCleanBucket).toHaveBeenCalledWith("exports/export-2");
      expect(log.error).toHaveBeenCalledTimes(2);
      expect(log.error).toHaveBeenCalledWith(
        { documentId: first.id, key: "application-1/document-1", error: moveError.stack },
        expect.any(String)
      );
      expect(log.error).toHaveBeenCalledWith(
        { documentId: first.id, key: "exports/export-1", error: archiveError.stack },
        expect.any(String)
      );
    });
  });
});
