import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect } from "vitest";
import { DialogProvider } from "components/dialog/DialogContext";
import { REVIEW_EXTENSION_DIALOG_TITLE } from "components/dialog/deliverable/ReviewExtensionDeliverableDialog";
import { TestProvider } from "test-utils/TestProvider";

import {
  EXTENSION_REQUESTED_NOTICE_NAME,
  ExtensionRequestedNotice,
  REVIEW_EXTENSION_REQUEST_BUTTON_NAME,
} from "./ExtensionRequestedNotice";
import { developmentMockUser } from "mock-data/userMocks";

describe("ExtensionRequestedNotice", () => {
  const extensionRequests = [
    {
      id: "extension-1",
      status: "Requested" as const,
      reasonCode: "Technical Difficulties" as const,
      reasonDetails: "Systems were down.",
      initialDueDateAtRequest: new Date("2024-08-15"),
      originalDateRequested: new Date("2024-09-15"),
    },
  ];

  const deliverableActions = [
    {
      actionType: "Requested Extension" as const,
      userFullName: "Florida State User",
    },
  ];

  const renderNotice = (
    personType: "demos-cms-user" | "demos-restricted-cms-user" = "demos-cms-user",
    requests = extensionRequests
  ) =>
    render(
      <TestProvider
        currentUser={{
          ...developmentMockUser,
          person: { ...developmentMockUser.person, personType },
        }}
      >
        <DialogProvider>
          <ExtensionRequestedNotice
            deliverableId="deliverable-1"
            extensionRequests={requests}
            deliverableActions={deliverableActions}
          />
        </DialogProvider>
      </TestProvider>
    );

  it("renders the title and requester message", () => {
    renderNotice();

    expect(screen.getByTestId(EXTENSION_REQUESTED_NOTICE_NAME)).toBeInTheDocument();
    expect(screen.getByText("Extension Requested")).toBeInTheDocument();
    expect(
      screen.getByText("Florida State User has requested an extension on this deliverable.")
    ).toBeInTheDocument();
  });

  it("opens the review dialog when the button is clicked", async () => {
    const user = userEvent.setup();
    renderNotice();

    await user.click(screen.getByTestId(REVIEW_EXTENSION_REQUEST_BUTTON_NAME));

    expect(await screen.findByText(REVIEW_EXTENSION_DIALOG_TITLE)).toBeInTheDocument();
  });

  it("does not render when the user cannot review extensions", () => {
    renderNotice("demos-restricted-cms-user");

    expect(screen.queryByTestId(EXTENSION_REQUESTED_NOTICE_NAME)).not.toBeInTheDocument();
  });

  it("does not render when there is no pending extension request", () => {
    renderNotice("demos-cms-user", []);

    expect(screen.queryByTestId(EXTENSION_REQUESTED_NOTICE_NAME)).not.toBeInTheDocument();
  });
});
