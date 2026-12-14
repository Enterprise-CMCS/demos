import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MockedResponse } from "@apollo/client/testing";
import { describe, it, expect, vi } from "vitest";
import type { CurrentUser } from "components/user/UserContext";

import {
  DELIVERABLE_REVIEW_NOTICE_NAME,
  PendingReviewNotice,
  START_DELIVERABLE_REVIEW_MUTATION,
  START_REVIEW_BUTTON_NAME,
} from "./PendingReviewNotice";
import { TestProvider } from "test-utils/TestProvider";
import { developmentMockUser } from "mock-data/userMocks";

const DELIVERABLE_ID = "deliverable-1";
const DELIVERABLE_ACTIONS = [
  {
    actionType: "Submitted Deliverable" as const,
    actionTimestamp: new Date("2025-04-01T10:00:00Z"),
    userFullName: "Earlier Submitter",
  },
  {
    actionType: "Submitted Deliverable" as const,
    actionTimestamp: new Date("2026-04-01T10:00:00Z"),
    userFullName: "Jane Doe",
  },
];

const renderNotice = (
  mocks: MockedResponse[],
  personType: CurrentUser["person"]["personType"] = "demos-cms-user",
  status: "Submitted" | "Upcoming" = "Submitted",
  deliverableActions = DELIVERABLE_ACTIONS
) =>
  render(
    <TestProvider
      mocks={mocks}
      currentUser={{
        ...developmentMockUser,
        person: { ...developmentMockUser.person, personType },
      }}
    >
      <PendingReviewNotice
        deliverableId={DELIVERABLE_ID}
        status={status}
        deliverableActions={deliverableActions}
      />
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

  it.each(["demos-admin", "demos-cms-reviewer-user"] as const)(
    "renders for %s users",
    (personType) => {
      renderNotice([], personType);

      expect(screen.getByTestId(DELIVERABLE_REVIEW_NOTICE_NAME)).toBeInTheDocument();
    }
  );

  it.each(["demos-state-user", "demos-restricted-cms-user"] as const)(
    "does not render for %s users",
    (personType) => {
      renderNotice([], personType);

      expect(screen.queryByTestId(DELIVERABLE_REVIEW_NOTICE_NAME)).not.toBeInTheDocument();
    }
  );

  it("does not render when the deliverable is not submitted", () => {
    renderNotice([], "demos-cms-user", "Upcoming");

    expect(screen.queryByTestId(DELIVERABLE_REVIEW_NOTICE_NAME)).not.toBeInTheDocument();
  });
});
