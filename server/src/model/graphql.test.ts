import { describe, expect, it } from "vitest";
import { ApolloServer } from "@apollo/server";
import {
  buildASTSchema,
  getDirectiveValues,
  graphql,
  GraphQLObjectType,
  GraphQLUnionType,
  parse,
  validate,
} from "graphql";
import { mergeTypeDefs } from "@graphql-tools/merge";
import { applicationResolvers } from "./application/applicationResolvers.js";
import { typeDefs, resolvers } from "./graphql.js";

describe("graphql", () => {
  it("exports non-empty typeDefs and resolvers", () => {
    expect(Array.isArray(typeDefs)).toBe(true);
    expect(Array.isArray(resolvers)).toBe(true);
    expect(typeDefs.length).toBeGreaterThan(0);
    expect(resolvers.length).toBeGreaterThan(0);
  });

  it("starts Apollo with the renewal schema and resolver map", async () => {
    const server = new ApolloServer({ typeDefs, resolvers });
    try {
      const response = await server.executeOperation({
        query: '{ __type(name: "Renewal") { name } }',
      });
      expect(response.body.kind).toBe("single");
      if (response.body.kind === "single") {
        expect(response.body.singleResult.errors).toBeUndefined();
        expect(response.body.singleResult.data?.__type).toEqual({ name: "Renewal" });
      }
    } finally {
      await server.stop();
    }
  });

  it("exposes authorized renewal operations and resolves existing extensions", async () => {
    const schema = buildASTSchema(mergeTypeDefs(typeDefs));
    (schema.getType("Application") as GraphQLUnionType).resolveType = (value) =>
      applicationResolvers.Application.__resolveType(value);
    schema.getMutationType()!.getFields().setApplicationClearanceLevel.resolve = () => ({
      id: "renewal-1",
      name: "Renewal",
      applicationTypeId: "Extension",
    });
    const auth = schema.getDirective("auth")!;
    const queryFields = schema.getQueryType()!.getFields();
    const mutationFields = schema.getMutationType()!.getFields();
    const demonstrationFields = (schema.getType("Demonstration") as GraphQLObjectType).getFields();

    expect(schema.getType("Renewal")).toBeDefined();
    expect(schema.getType("Extension")).toBeUndefined();
    expect(queryFields.extension).toBeUndefined();
    expect(mutationFields.createExtension).toBeUndefined();
    expect(mutationFields.updateExtension).toBeUndefined();
    expect(mutationFields.deleteExtension).toBeUndefined();
    expect(getDirectiveValues(auth, queryFields.renewal.astNode!)).toEqual({
      requires: ["Access CMS Query"],
    });
    expect(getDirectiveValues(auth, mutationFields.createRenewal.astNode!)).toEqual({
      requires: ["Modify Applications"],
    });
    expect(getDirectiveValues(auth, mutationFields.updateRenewal.astNode!)).toEqual({
      requires: ["Modify Applications"],
    });
    expect(getDirectiveValues(auth, mutationFields.deleteRenewal.astNode!)).toEqual({
      requires: ["Modify Applications"],
    });
    expect(getDirectiveValues(auth, demonstrationFields.renewals.astNode!)).toEqual({
      requires: ["Access CMS Field"],
    });

    const operations = [
      "query ($id: ID!) { renewal(id: $id) { id name } demonstration(id: $id) { renewals { id } } }",
      "mutation ($input: CreateRenewalInput!) { createRenewal(input: $input) { id } }",
      "mutation ($id: ID!, $input: UpdateRenewalInput!) { updateRenewal(id: $id, input: $input) { id } }",
      "mutation ($id: ID!) { deleteRenewal(id: $id) { id } }",
    ];
    for (const operation of operations) {
      expect(validate(schema, parse(operation))).toEqual([]);
    }

    const result = await graphql({
      schema,
      source: `mutation {
        setApplicationClearanceLevel(input: { applicationId: "renewal-1", clearanceLevel: "CMS (OSORA)" }) {
          __typename
          ... on Renewal { id name }
        }
      }`,
    });
    expect(result.errors).toBeUndefined();
    expect(result.data?.setApplicationClearanceLevel).toEqual({
      __typename: "Renewal",
      id: "renewal-1",
      name: "Renewal",
    });
  });
});
