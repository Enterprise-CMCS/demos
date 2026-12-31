import { Demonstration, Amendment, Renewal, ClearanceLevel } from "../../types.js";
import { gql } from "graphql-tag";

export const applicationSchema = gql`
  union Application = Demonstration | Amendment | Renewal

  input SetApplicationClearanceLevelInput {
    applicationId: ID!
    clearanceLevel: ClearanceLevel!
  }

  type Mutation {
    setApplicationClearanceLevel(input: SetApplicationClearanceLevelInput!): Application!
      @auth(requires: ["Modify Applications"])
  }
`;

export type Application = Demonstration | Amendment | Renewal;

export interface SetApplicationClearanceLevelInput {
  applicationId: string;
  clearanceLevel: ClearanceLevel;
}
