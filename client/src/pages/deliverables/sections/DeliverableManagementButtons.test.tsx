import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { DeliverableStatus } from "demos-server";

import {
  DELIVERABLE_CAN_BE_DELETED_QUERY,
  DeliverableManagementButtons,
  REQUEST_EXTENSION_BUTTON_NAME,
} from "./DeliverableManagementButtons";
import { MOCK_DELIVERABLE_1 } from "mock-data/deliverableMocks";
import { DeliverableDetailsManagementDeliverable } from "../DeliverableDetailsManagementPage";
import { TestProvider } from "test-utils/TestProvider";
import { DialogProvider } from "components/dialog/DialogContext";
import { CurrentUser } from "components/user/UserContext";
import { developmentMockUser } from "mock-data/userMocks";

const mockShowRequestExtensionDeliverableDialog = vi.fn();
const mockShowEditDeliverableDialog = vi.fn();
const mockShowRemoveDeliverableDialog = vi.fn();
vi.mock("components/dialog/DialogContext", async () => {
  const actual = await vi.importActual<typeof import("components/dialog/DialogContext")>(
    "components/dialog/DialogContext"
  );
  return {
    ...actual,
    useDialog: () => ({
      ...actual.useDialog,
      showRequestExtensionDeliverableDialog: mockShowRequestExtensionDeliverableDialog,
      showEditDeliverableDialog: mockShowEditDeliverableDialog,
      showRemoveDeliverableDialog: mockShowRemoveDeliverableDialog,
      closeDialog: vi.fn(),
    }),
  };
});

const buildDeliverable = (
  overrides?: Partial<DeliverableDetailsManagementDeliverable>
): DeliverableDetailsManagementDeliverable => ({
  ...MOCK_DELIVERABLE_1,
  ...overrides,
});

const buildCurrentUser = (personType: CurrentUser["person"]["personType"]): CurrentUser => ({
  ...developmentMockUser,
  person: {
    ...developmentMockUser.person,
    personType,
  },
});

const renderButtons = (
  deliverable: DeliverableDetailsManagementDeliverable,
  personType: CurrentUser["person"]["personType"] = "demos-state-user",
  canBeDeleted = true
) =>
  render(
    <TestProvider
      currentUser={buildCurrentUser(personType)}
      mocks={[
        {
          request: {
            query: DELIVERABLE_CAN_BE_DELETED_QUERY,
            variables: { id: deliverable.id },
          },
          result: { data: { deliverable: { id: deliverable.id, canBeDeleted } } },
        },
      ]}
    >
      <DialogProvider>
        <DeliverableManagementButtons
          deliverable={deliverable}
          onDeleted={vi.fn()}
        />
      </DialogProvider>
    </TestProvider>
  );

describe("DeliverableManagementButtons", () => {
  beforeEach(() => {
    mockShowRequestExtensionDeliverableDialog.mockClear();
    mockShowEditDeliverableDialog.mockClear();
    mockShowRemoveDeliverableDialog.mockClear();
  });

  it.each(["demos-cms-user", "demos-cms-reviewer-user"] as const)(
    "renders Edit and Delete controls for %s",
    async (personType) => {
      renderButtons(buildDeliverable({ status: "Submitted" }), personType);

      expect(await screen.findByTestId("edit-deliverable-button")).toBeInTheDocument();
      expect(screen.getByTestId("delete-deliverable-button")).toBeInTheDocument();
      expect(screen.queryByTestId(REQUEST_EXTENSION_BUTTON_NAME)).not.toBeInTheDocument();
    }
  );

  it("renders the Request Extension button alongside Edit and Delete for admin users", async () => {
    renderButtons(buildDeliverable(), "demos-admin");

    expect(await screen.findByTestId(REQUEST_EXTENSION_BUTTON_NAME)).toBeInTheDocument();
    expect(screen.getByTestId("edit-deliverable-button")).toBeInTheDocument();
    expect(screen.getByTestId("delete-deliverable-button")).toBeInTheDocument();
  });

  it("shows only the Request Extension button for state users", async () => {
    renderButtons(buildDeliverable(), "demos-state-user");

    expect(await screen.findByTestId(REQUEST_EXTENSION_BUTTON_NAME)).toBeInTheDocument();
    expect(screen.queryByTestId("edit-deliverable-button")).not.toBeInTheDocument();
    expect(screen.queryByTestId("delete-deliverable-button")).not.toBeInTheDocument();
  });

  it("hides management controls for restricted CMS users", () => {
    renderButtons(buildDeliverable(), "demos-restricted-cms-user");

    expect(screen.queryByTestId(REQUEST_EXTENSION_BUTTON_NAME)).not.toBeInTheDocument();
    expect(screen.queryByTestId("edit-deliverable-button")).not.toBeInTheDocument();
    expect(screen.queryByTestId("delete-deliverable-button")).not.toBeInTheDocument();
    expect(screen.queryByTestId("Toggle deliverable options")).not.toBeInTheDocument();
  });

  it("disables the Edit and Delete buttons when the deliverable is finalized", async () => {
    renderButtons(buildDeliverable({ status: "Approved" }), "demos-cms-user");

    expect(await screen.findByTestId("edit-deliverable-button")).toBeDisabled();
    expect(screen.getByTestId("delete-deliverable-button")).toBeDisabled();
  });

  it("disables only Delete when the server reports the deliverable cannot be deleted", async () => {
    renderButtons(buildDeliverable({ status: "Upcoming" }), "demos-cms-user", false);

    expect(await screen.findByTestId("edit-deliverable-button")).toBeEnabled();
    await waitFor(() => expect(screen.getByTestId("delete-deliverable-button")).toBeDisabled());
  });

  it("keeps Edit and Delete enabled for an editable, deletable deliverable", async () => {
    renderButtons(buildDeliverable({ status: "Upcoming" }), "demos-cms-user");

    expect(await screen.findByTestId("edit-deliverable-button")).toBeEnabled();
    await waitFor(() => expect(screen.getByTestId("delete-deliverable-button")).toBeEnabled());
  });

  it("opens the edit dialog from the Edit button", async () => {
    const user = userEvent.setup();
    const deliverable = buildDeliverable({ status: "Upcoming" });
    renderButtons(deliverable, "demos-admin");

    await user.click(await screen.findByTestId("edit-deliverable-button"));

    expect(mockShowEditDeliverableDialog).toHaveBeenCalledWith(deliverable);
  });

  it("opens the remove dialog from the Delete button", async () => {
    const user = userEvent.setup();
    const deliverable = buildDeliverable({ status: "Upcoming" });
    renderButtons(deliverable, "demos-cms-user");

    await waitFor(() => expect(screen.getByTestId("delete-deliverable-button")).toBeEnabled());
    await user.click(screen.getByTestId("delete-deliverable-button"));

    expect(mockShowRemoveDeliverableDialog).toHaveBeenCalledWith(
      [deliverable.id],
      expect.any(Function)
    );
  });

  it("renders the Request Extension button for state users", () => {
    renderButtons(buildDeliverable(), "demos-state-user");
    expect(screen.getByTestId(REQUEST_EXTENSION_BUTTON_NAME)).toHaveTextContent(
      "Request Extension"
    );
  });

  it("renders the Request Extension button for admin users", () => {
    renderButtons(buildDeliverable(), "demos-admin");
    expect(screen.getByTestId(REQUEST_EXTENSION_BUTTON_NAME)).toHaveTextContent(
      "Request Extension"
    );
  });

  it("does not render the Request Extension button for CMS users", () => {
    renderButtons(buildDeliverable(), "demos-cms-user");
    expect(screen.queryByTestId(REQUEST_EXTENSION_BUTTON_NAME)).not.toBeInTheDocument();
  });

  it("renders the Request Extension button enabled for Upcoming deliverables", () => {
    renderButtons(buildDeliverable({ status: "Upcoming" }));
    const button = screen.getByTestId(REQUEST_EXTENSION_BUTTON_NAME);
    expect(button).toHaveTextContent("Request Extension");
    expect(button).toBeEnabled();
  });

  it("renders the Request Extension button enabled for Past Due deliverables", () => {
    renderButtons(buildDeliverable({ status: "Past Due" }));
    expect(screen.getByTestId(REQUEST_EXTENSION_BUTTON_NAME)).toBeEnabled();
  });

  it.each<DeliverableStatus>([
    "Submitted",
    "Under CMS Review",
    "Accepted",
    "Approved",
    "Received and Filed",
  ])("disables the Request Extension button when status is %s", (status) => {
    renderButtons(buildDeliverable({ status }));
    const button = screen.getByTestId(REQUEST_EXTENSION_BUTTON_NAME);
    expect(button).toBeInTheDocument();
    expect(button).toBeDisabled();
  });

  it("disables the Request Extension button when an extension is already Requested", () => {
    renderButtons(
      buildDeliverable({
        status: "Upcoming",
        extensionRequests: [
          {
            id: "ext-1",
            status: "Requested",
            reasonCode: "Other",
            reasonDetails: "details",
            initialDueDateAtRequest: new Date("2026-03-01"),
            originalDateRequested: new Date("2026-04-15"),
            createdAt: new Date("2026-04-01"),
          },
        ],
      })
    );
    expect(screen.getByTestId(REQUEST_EXTENSION_BUTTON_NAME)).toBeDisabled();
  });

  it("opens the Request Extension dialog when clicked", async () => {
    const user = userEvent.setup();
    renderButtons(buildDeliverable({ status: "Upcoming" }));

    await user.click(screen.getByTestId(REQUEST_EXTENSION_BUTTON_NAME));

    expect(mockShowRequestExtensionDeliverableDialog).toHaveBeenCalledWith({
      id: MOCK_DELIVERABLE_1.id,
      dueDate: MOCK_DELIVERABLE_1.dueDate,
    });
  });

  it("does not open the Request Extension dialog when the button is disabled", async () => {
    const user = userEvent.setup();
    renderButtons(buildDeliverable({ status: "Approved" }));

    await user.click(screen.getByTestId(REQUEST_EXTENSION_BUTTON_NAME));

    expect(mockShowRequestExtensionDeliverableDialog).not.toHaveBeenCalled();
  });

  it("toggles the edit and delete controls", async () => {
    const user = userEvent.setup();
    renderButtons(buildDeliverable(), "demos-cms-user");

    await user.click(screen.getByTestId("Toggle deliverable options"));
    expect(screen.queryByTestId("edit-deliverable-button")).not.toBeInTheDocument();
    expect(screen.queryByTestId("delete-deliverable-button")).not.toBeInTheDocument();

    await user.click(screen.getByTestId("Toggle deliverable options"));
    expect(screen.getByTestId("edit-deliverable-button")).toBeInTheDocument();
    expect(screen.getByTestId("delete-deliverable-button")).toBeInTheDocument();
  });
});
