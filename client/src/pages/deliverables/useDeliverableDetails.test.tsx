import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TestProvider } from "test-utils/TestProvider";
import { MOCK_DELIVERABLE_1 } from "mock-data/deliverableMocks";
import {
  DELIVERABLE_DETAILS_QUERY,
  useDeliverableDetails,
} from "pages/deliverables/useDeliverableDetails";

const DeliverableDetailsProbe = ({ deliverableId }: { deliverableId: string }) => {
  const { data, loading, error } = useDeliverableDetails(deliverableId);

  if (loading) {
    return <div>Loading deliverable details</div>;
  }
  if (error) {
    return <div>{error.message}</div>;
  }

  return <div>{data?.deliverable?.name ?? "Deliverable unavailable"}</div>;
};

describe("useDeliverableDetails", () => {
  it("loads the requested deliverable", async () => {
    render(
      <TestProvider
        mocks={[
          {
            request: {
              query: DELIVERABLE_DETAILS_QUERY,
              variables: { id: "deliverable-id" },
            },
            result: { data: { deliverable: MOCK_DELIVERABLE_1 } },
          },
        ]}
      >
        <DeliverableDetailsProbe deliverableId="deliverable-id" />
      </TestProvider>
    );

    expect(await screen.findByText(MOCK_DELIVERABLE_1.name)).toBeInTheDocument();
  });
});
