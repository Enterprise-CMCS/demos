import { Deliverable, DocumentExport } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { throwCustomGQLError } from "../../errors/errorCodes";
import { log } from "../../log";
import { prisma } from "../../prismaClient";
import {
  DocumentExportQueueMessage,
  enqueueDocumentExport,
} from "../../services/documentExportQueue";
import { selectManyDocuments } from "../document/queries/selectManyDocuments";

// SQS rejects messages larger than 1 MiB
const MAX_EXPORT_MESSAGE_BYTES = 1_048_576;

export type StartDocumentExportResult = {
  documentExport: DocumentExport | null;
  deliverablesWithoutSubmittedDocuments: Deliverable[];
};

/**
 * Exports the submitted documents of already-validated deliverables. Deliverables with no
 * submitted documents are reported rather than treated as failures, and when none of them
 * have any, no export is created.
 */
export async function startDocumentExport(
  fileName: string,
  ownerUserId: string,
  deliverables: Deliverable[]
): Promise<StartDocumentExportResult> {
  const submittedDocuments = await selectManyDocuments({
    deliverableId: { in: deliverables.map(({ id }) => id) },
    deliverableIsCmsAttachedFile: false,
    deliverableSubmissionActionId: { not: null },
  });

  const deliverableIdsWithDocuments = new Set(
    submittedDocuments.map(({ deliverableId }) => deliverableId)
  );
  const deliverablesWithoutSubmittedDocuments = deliverables.filter(
    ({ id }) => !deliverableIdsWithDocuments.has(id)
  );
  if (submittedDocuments.length === 0) {
    return { documentExport: null, deliverablesWithoutSubmittedDocuments };
  }

  const documentExportId = randomUUID();
  const message: DocumentExportQueueMessage = {
    documentExportId,
    s3Path: `exports/${documentExportId}`,
    deliverables: deliverables
      .filter(({ id }) => deliverableIdsWithDocuments.has(id))
      .map(({ id, name }) => ({
        id,
        name,
        documents: submittedDocuments
          .filter(({ deliverableId }) => deliverableId === id)
          .map((document) => ({
            id: document.id,
            name: document.name,
            s3Path: document.s3Path,
          })),
      })),
  };
  if (Buffer.byteLength(JSON.stringify(message)) > MAX_EXPORT_MESSAGE_BYTES) {
    throwCustomGQLError(
      "Too many files to export at once. Select fewer deliverables and try again.",
      "DOCUMENT_EXPORT_TOO_LARGE_ERROR"
    );
  }

  const documentExport = await prisma().documentExport.create({
    data: { id: documentExportId, name: fileName, s3Path: null, ownerUserId, statusId: "Pending" },
  });

  try {
    await enqueueDocumentExport(message);
  } catch (error) {
    try {
      await prisma().documentExport.update({
        where: { id: documentExport.id },
        data: { statusId: "Failed" },
      });
    } catch (updateError) {
      log.error(
        { documentExportId: documentExport.id, error: updateError },
        "Failed to mark document export as failed after queue submission error."
      );
    }
    throw error;
  }

  return { documentExport, deliverablesWithoutSubmittedDocuments };
}
