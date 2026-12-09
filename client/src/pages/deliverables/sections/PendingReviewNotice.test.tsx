import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MockedResponse } from "@apollo/client/testing";
import { describe, it, expect, vi } from "vitest";

import {
  DELIVERABLE_REVIEW_NOTICE_NAME,
  PendingReviewNotice,
  START_DELIVERABLE_REVIEW_MUTATION,
  START_REVIEW_BUTTON_NAME,
} from "./PendingReviewNotice";
import { TestProvider } from "test-utils/TestProvider";

const DELIVERABLE_ID = "deliverable-1";

const renderNotice = (mocks: MockedResponse[]) =>
  render(
    <TestProvider mocks={mocks}>
      <PendingReviewNotice deliverableId={DELIVERABLE_ID} submitterName="Jane Doe" />
    </TestProvider>
  );

describe("PendingReviewNotice", () => {
  it("renders the title and submitter-specific message", () => {
    renderNotice([]);

    expect(screen.getByTestId(DELIVERABLE_REVIEW_NOTICE_NAME)).toBeInTheDocument();
    expect(screen.getByText("Submission pending review")).toBeInTheDocument();
    expect(
      screen.getByText("Jane Doe has submitted deliverable(s) for review")
    ).toBeInTheDocument();
  });

  it("runs the start review mutation when clicked", async () => {
    const user = userEvent.setup();
    const mutationResult = vi.fn(() => ({
      data: { startDeliverableReview: { id: DELIVERABLE_ID, status: "Under CMS Review" } },
    }));
    renderNotice([
      {
        request: { query: START_DELIVERABLE_REVIEW_MUTATION, variables: { id: DELIVERABLE_ID } },
        result: mutationResult,
      },
    ]);

    await user.click(screen.getByTestId(START_REVIEW_BUTTON_NAME));

    await waitFor(() => expect(mutationResult).toHaveBeenCalledTimes(1));
  });

  it("re-enables the Start Review button when the mutation fails", async () => {
    const user = userEvent.setup();
    renderNotice([
      {
        request: { query: START_DELIVERABLE_REVIEW_MUTATION, variables: { id: DELIVERABLE_ID } },
        error: new Error("Server error"),
      },
    ]);

    await user.click(screen.getByTestId(START_REVIEW_BUTTON_NAME));

    await waitFor(() => expect(screen.getByTestId(START_REVIEW_BUTTON_NAME)).toBeEnabled());
  });
});
