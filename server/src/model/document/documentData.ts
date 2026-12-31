import { Prisma, Document as PrismaDocument } from "@prisma/client";
import { buildAuthorizationFilter, PermissionFilters, ContextUser } from "../../auth";
import { selectDocument, selectManyDocuments, updateDocument } from "./queries";
import { prisma, PrismaTransactionClient } from "../../prismaClient";
import { log } from "../../log";
import { getS3Adapter } from "../../adapters/s3/S3Adapter";
import { isAStatePointOfContactAssociatedWithDeliverable } from "../deliverable/deliverableData";
import { DeletedDocument, handleDeleteDocument } from "./handleDeleteDocument";
import { validateDocumentCanBeDeleted } from "./validateDocumentCanBeDeleted";
import { validateDocumentCanBeUpdated } from "./validateDocumentCanBeUpdated";
import { insertApplicationAction } from "../applicationAction/queries";
import { DocumentType } from "../../types";

const getViewPermissionFilters = (userId: string) =>
  ({
    "View All Documents": {
      NOT: {
        id: {
          in: [],
        },
      },
    },
    "View Documents on Assigned Deliverables": {
      deliverable: isAStatePointOfContactAssociatedWithDeliverable(userId),
    },
  }) satisfies PermissionFilters<Prisma.DocumentWhereInput>;

const getEditPermissionFilters = (userId: string) =>
  ({
    "Edit All Documents": {
      NOT: {
        id: {
          in: [],
        },
      },
    },
    "Edit Documents on Assigned Deliverables": {
      deliverable: isAStatePointOfContactAssociatedWithDeliverable(userId),
    },
  }) satisfies PermissionFilters<Prisma.DocumentWhereInput>;

const getDeletePermissionFilters = (userId: string) =>
  ({
    "Delete All Documents": {
      NOT: {
        id: {
          in: [],
        },
      },
    },
    "Delete Documents on Assigned Deliverables": {
      deliverable: isAStatePointOfContactAssociatedWithDeliverable(userId),
    },
  }) satisfies PermissionFilters<Prisma.DocumentWhereInput>;

export async function getDocument(
  where: Prisma.DocumentWhereInput,
  user: ContextUser,
  tx?: PrismaTransactionClient
): Promise<PrismaDocument> {
  const authFilter = buildAuthorizationFilter<Prisma.DocumentWhereInput>(
    user,
    getViewPermissionFilters
  );

  if (authFilter !== null) {
    const authorizedDocument = await selectDocument(
      {
        AND: [where, authFilter],
      },
      tx
    );

    if (authorizedDocument) {
      return authorizedDocument;
    }
  }

  const document = await selectDocument(where, tx);
  if (document) {
    log.warn(
      `User ${user.id} attempted to access Document ${document.id} without sufficient permissions.`
    );
  }

  throw new Error("Requested Document not found or User does not have Permission to view it.");
}

export async function getManyDocuments(
  where: Prisma.DocumentWhereInput,
  user: ContextUser,
  tx?: PrismaTransactionClient
): Promise<PrismaDocument[]> {
  const authFilter = buildAuthorizationFilter<Prisma.DocumentWhereInput>(
    user,
    getViewPermissionFilters
  );

  if (authFilter === null) {
    return [];
  }
  return await selectManyDocuments(
    {
      AND: [where, authFilter],
    },
    tx
  );
}

export async function editDocument(
  where: Prisma.DocumentWhereUniqueInput,
  data: Prisma.DocumentUncheckedUpdateInput,
  user: ContextUser,
  tx?: PrismaTransactionClient
): Promise<PrismaDocument> {
  const authFilter = buildAuthorizationFilter<Prisma.DocumentWhereInput>(
    user,
    getEditPermissionFilters
  );

  if (authFilter !== null) {
    const authorizedDocument = await selectDocument(
      {
        AND: [where, authFilter],
      },
      tx
    );

    if (authorizedDocument) {
      await validateDocumentCanBeUpdated(authorizedDocument.id);
      return await updateDocument(where, data, tx);
    }
  }

  const document = await selectDocument(where, tx);
  if (document) {
    log.warn(
      `User ${user.id} attempted to edit Document ${document.id} without sufficient permissions.`
    );
  }

  throw new Error("Requested Document not found or User does not have Permission to edit it.");
}

export async function removeDocuments(
  documents: Prisma.DocumentWhereUniqueInput[],
  user: ContextUser
): Promise<number> {
  const deletedDocuments = await prisma().$transaction(async (tx) => {
    const deleted = [];
    for (const where of documents) {
      deleted.push(await removeDocument(where, user, tx));
    }
    return deleted;
  });

  for (const { document, archiveKeys } of deletedDocuments) {
    const key = `${document.applicationId}/${document.id}`;
    try {
      await getS3Adapter().moveDocumentFromCleanToDeleted(key);
    } catch (error) {
      log.error(
        { documentId: document.id, key, error: error instanceof Error ? error.stack : error },
        "Failed to move deleted document to the deleted bucket after database commit."
      );
    }
    for (const archiveKey of archiveKeys) {
      try {
        await getS3Adapter().deleteFromCleanBucket(archiveKey);
      } catch (error) {
        log.error(
          {
            documentId: document.id,
            key: archiveKey,
            error: error instanceof Error ? error.stack : error,
          },
          "Failed to delete document export from the clean bucket after database commit."
        );
      }
    }
  }
  return deletedDocuments.length;
}

async function removeDocument(
  where: Prisma.DocumentWhereUniqueInput,
  user: ContextUser,
  tx: PrismaTransactionClient
): Promise<DeletedDocument> {
  const authFilter = buildAuthorizationFilter<Prisma.DocumentWhereInput>(
    user,
    getDeletePermissionFilters
  );

  if (authFilter !== null) {
    const authorizedDocument = await selectDocument(
      {
        AND: [where, authFilter],
      },
      tx
    );

    if (authorizedDocument) {
      await validateDocumentCanBeDeleted(authorizedDocument.id, tx);
      if (!authorizedDocument.deliverableId) {
        await insertApplicationAction(
          {
            applicationId: authorizedDocument.applicationId,
            actionType: "Deleted Application Document",
            documentType: authorizedDocument.documentTypeId as DocumentType,
            userId: user.id,
          },
          tx
        );
      }
      return await handleDeleteDocument(where, tx);
    }
  }

  const document = await selectDocument(where, tx);
  if (document) {
    log.warn(
      `User ${user.id} attempted to delete Document ${document.id} without sufficient permissions.`
    );
  }

  throw new Error("Requested Document not found or User does not have Permission to delete it.");
}
