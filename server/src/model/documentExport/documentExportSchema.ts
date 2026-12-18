import { gql } from "graphql-tag";

export const documentExportSchema = gql`
  type DocumentExport {
    id: ID!
    presignedDownloadUrl: String
    statusId: DocumentExportStatus!
  }

  type Mutation {
    exportDocuments(
      fileName: NonEmptyString!
      deliverableIds: [ID!]!
    ): DocumentExport!
  }

  type Query {
    documentExport(id: ID!): DocumentExport!
  }
`;
