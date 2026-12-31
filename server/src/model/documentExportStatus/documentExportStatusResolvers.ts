import { generateCustomSetScalar } from "../../customScalarResolvers.js";
import { DOCUMENT_EXPORT_STATUSES } from "../../constants.js";

export const documentExportStatusResolvers = {
  DocumentExportStatus: generateCustomSetScalar(
    DOCUMENT_EXPORT_STATUSES,
    "DocumentExportStatus",
    "A string representing the status of a document export."
  ),
};
