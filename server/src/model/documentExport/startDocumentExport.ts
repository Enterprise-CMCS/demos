import { Deliverable, DocumentExport } from "@prisma/client";
import { log } from "../../log";
import { prisma } from "../../prismaClient";
import { enqueueDocumentExport } from "../../services/documentExportQueue";
import { selectManyDocuments } from "../document/queries/selectManyDocuments";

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

  const documentExport = await prisma().documentExport.create({
    data: { name: fileName, s3Path: null, ownerUserId, statusId: "Pending" },
  });

  try {
    await enqueueDocumentExport({
      documentExportId: documentExport.id,
      s3Path: `exports/${documentExport.id}`,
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
    });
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
