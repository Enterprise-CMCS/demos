import { Kind } from "graphql";
import type {
  DocumentNode,
  FragmentDefinitionNode,
  OperationDefinitionNode,
  SelectionNode,
} from "graphql";
import { describe, expect, it } from "vitest";

import { STATE_USER_DELIVERABLES_PAGE_QUERY } from "./useDeliverables";

const SERVER_MAX_QUERY_DEPTH = 8;

const getQueryDepth = (
  node: OperationDefinitionNode | FragmentDefinitionNode | SelectionNode,
  parentDepth: number,
  fragments: Map<string, FragmentDefinitionNode>
): number => {
  if (node.kind === Kind.FRAGMENT_SPREAD) {
    const fragment = fragments.get(node.name.value);
    return fragment ? getQueryDepth(fragment, parentDepth + 1, fragments) : parentDepth;
  }

  if ("selectionSet" in node && node.selectionSet) {
    return node.selectionSet.selections.reduce(
      (depth, selection) => Math.max(depth, getQueryDepth(selection, parentDepth + 1, fragments)),
      parentDepth
    );
  }

  return parentDepth;
};

const getOperationDepth = (document: DocumentNode, operationName: string): number => {
  const fragments = new Map<string, FragmentDefinitionNode>();
  let operation: OperationDefinitionNode | undefined;

  for (const definition of document.definitions) {
    if (definition.kind === Kind.FRAGMENT_DEFINITION) {
      fragments.set(definition.name.value, definition);
    } else if (
      definition.kind === Kind.OPERATION_DEFINITION &&
      definition.name?.value === operationName
    ) {
      operation = definition;
    }
  }

  if (!operation) {
    throw new Error(`Operation ${operationName} was not found.`);
  }

  return getQueryDepth(operation, 0, fragments);
};
// this was actually an issue. Tests pass ui fails
describe("deliverables query depth", () => {
  it("keeps the state-user operation within the server depth limit", () => {
    expect(
      getOperationDepth(STATE_USER_DELIVERABLES_PAGE_QUERY, "GetStateUserDeliverablesPage")
    ).toBeLessThanOrEqual(SERVER_MAX_QUERY_DEPTH);
  });
});
