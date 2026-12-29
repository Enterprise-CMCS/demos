import { gql } from "graphql-tag";

import {
  PhaseName,
  ApplicationStatus,
  ApplicationPhase,
  Demonstration,
  Document,
  NonEmptyString,
  ClearanceLevel,
  Tag,
  TagName,
  RenewalSignatureLevel,
} from "../../types.js";

export const extensionSchema = gql`
  type Renewal {
    id: ID!
    demonstration: Demonstration!
    name: NonEmptyString!
    description: String
    effectivePlainDate: LocalDate
    status: ApplicationStatus!
    currentPhaseName: PhaseName! @auth(requires: ["Access CMS Field"])
    phases: [ApplicationPhase!]! @auth(requires: ["Access CMS Field"])
    documents: [Document!]! @auth(requires: ["Access CMS Field"])
    clearanceLevel: ClearanceLevel! @auth(requires: ["Access CMS Field"])
    tags: [Tag!]! @auth(requires: ["Access CMS Field"])
    signatureLevel: RenewalSignatureLevel
    suggestedApplicationTags: [TagName!]! @auth(requires: ["Access CMS Field"])
    createdAt: DateTime!
    updatedAt: DateTime!
  }

  input CreateRenewalInput {
    demonstrationId: ID!
    name: NonEmptyString!
    description: String
    signatureLevel: RenewalSignatureLevel
  }

  input UpdateRenewalInput {
    demonstrationId: ID
    name: NonEmptyString
    description: String
    effectivePlainDate: LocalDate
    signatureLevel: RenewalSignatureLevel
  }

  type Mutation {
    createRenewal(input: CreateRenewalInput!): Renewal! @auth(requires: ["Modify Applications"])
    updateRenewal(id: ID!, input: UpdateRenewalInput!): Renewal!
      @auth(requires: ["Modify Applications"])
    deleteRenewal(id: ID!): Renewal! @auth(requires: ["Modify Applications"])
  }

  type Query {
    renewal(id: ID!): Renewal! @auth(requires: ["Access CMS Query"])
  }
`;

export interface Renewal {
  id: string;
  demonstration: Demonstration;
  name: NonEmptyString;
  description?: string;
  effectivePlainDate?: string;
  status: ApplicationStatus;
  currentPhaseName: PhaseName;
  phases: ApplicationPhase[];
  documents: Document[];
  clearanceLevel: ClearanceLevel;
  tags: Tag[];
  signatureLevel?: RenewalSignatureLevel;
  suggestedApplicationTags: TagName[];
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateRenewalInput {
  demonstrationId: string;
  name: NonEmptyString;
  description: string | null;
  signatureLevel?: RenewalSignatureLevel;
}

export interface UpdateRenewalInput {
  demonstrationId?: string;
  name?: NonEmptyString;
  description?: string | null;
  effectivePlainDate?: string | null;
  signatureLevel?: RenewalSignatureLevel | null;
}
