import { Deliverable } from "@prisma/client";
import { cleanErrorsAndThrow } from "../../errors/cleanErrorsAndThrow";

export function validateExportDocumentsInput(
  fileName: string,
  deliverableIds: string[],
  deliverables: Pick<Deliverable, "id">[]
): void {
  const foundIds = new Set(deliverables.map(({ id }) => id));
  const missingIds = deliverableIds.filter((id) => !foundIds.has(id));

  cleanErrorsAndThrow(
    [
      fileName ? undefined : "File name must not be empty or only whitespace.",
      deliverableIds.length > 0
        ? undefined
        : "At least one deliverable is required to generate a document export.",
      missingIds.length > 0
        ? `Deliverables not found or deleted: ${missingIds.join(", ")}.`
        : undefined,
    ],
    "exportDocuments",
    "EXPORT_DOCUMENTS_VALIDATION_FAILED"
  );
}
