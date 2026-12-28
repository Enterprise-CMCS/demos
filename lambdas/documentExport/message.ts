export type ExportDocument = {
  id: string;
  s3Path: string;
};

export type DocumentExportMessage = {
  documentExportId: string;
  s3Path: string;
  documents: ExportDocument[];
};

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseMessage(body: string): DocumentExportMessage {
  const value: unknown = JSON.parse(body);
  if (
    !isObject(value) ||
    !isNonEmptyString(value.documentExportId) ||
    !isNonEmptyString(value.s3Path) ||
    !Array.isArray(value.documents) ||
    value.documents.length === 0
  ) {
    throw new Error("Invalid document export message.");
  }

  const documents: ExportDocument[] = [];
  const documentIds = new Set<string>();
  for (const document of value.documents) {
    if (
      !isObject(document) ||
      typeof document.id !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(document.id) ||
      !isNonEmptyString(document.s3Path)
    ) {
      throw new Error("Invalid document in export message.");
    }
    if (document.s3Path === value.s3Path) {
      throw new Error("An export cannot overwrite a source document.");
    }
    const id = document.id.toLowerCase();
    if (documentIds.has(id)) {
      throw new Error("Document export contains duplicate document IDs.");
    }
    documentIds.add(id);
    documents.push({ id: document.id, s3Path: document.s3Path });
  }

  return { documentExportId: value.documentExportId, s3Path: value.s3Path, documents };
}
