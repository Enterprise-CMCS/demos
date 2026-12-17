import { gql } from "graphql-tag";

export const documentExportSchema = gql`
  type Mutation {
    generateDocumentExport(name: NonEmptyString!, deliverableIds: [ID!]!): ID!
      @auth(requires: ["Read Deliverables"])
  }
`;
