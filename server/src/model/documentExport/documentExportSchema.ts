import { gql } from "graphql-tag";
import { Deliverable, DocumentExportStatus } from "../../types";

export const documentExportSchema = gql`
  type DocumentExport {
    id: ID!
    presignedDownloadUrl: String
    statusId: DocumentExportStatus!
  }

  type ExportDocumentsResult {
    documentExport: DocumentExport
    deliverablesWithoutSubmittedDocuments: [Deliverable!]!
  }

  type Mutation {
    exportDocuments(fileName: NonEmptyString!, deliverableIds: [ID!]!): ExportDocumentsResult!
      @auth(requires: ["Export Documents"])
  }

  type Query {
    documentExport(id: ID!): DocumentExport! @auth(requires: ["Export Documents"])
  }
`;

export interface DocumentExport {
  id: string;
  presignedDownloadUrl: string | null;
  statusId: DocumentExportStatus;
}

export interface ExportDocumentsResult {
  documentExport: DocumentExport | null;
  deliverablesWithoutSubmittedDocuments: Deliverable[];
}
