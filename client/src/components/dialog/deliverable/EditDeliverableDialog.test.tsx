import React from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach } from "vitest";

import {
  EDIT_DELIVERABLE_DIALOG_QUERY,
  EDIT_DELIVERABLE_DIALOG_TITLE,
  EDIT_DELIVERABLE_REASON_FIELD_NAME,
  EDIT_DELIVERABLE_SAVE_BUTTON_NAME,
  EditDeliverableDialog,
  EditDeliverableDialogDeliverable,
  buildInitialFormData,
  formHasChanges,
  formIsValid,
  isDeliverableEditable,
  NON_EDITABLE_DELIVERABLE_STATUSES,
} from "./EditDeliverableDialog";
import { DELIVERABLE_NAME_FIELD_ID } from "./fields/DeliverableNameField";
import { SINGLE_DELIVERABLE_DUE_DATE_NAME } from "./fields/schedule-type/SingleDeliverableScheduleType";
import { DELIVERABLE_TYPE_SELECT_NAME } from "./fields/DeliverableTypeField";
import { TestProvider } from "test-utils/TestProvider";
import { personMocks } from "mock-data/personMocks";
import { Tag } from "demos-server";
import type { MockedResponse } from "@apollo/client/testing";

const mockMutation = vi.fn();

vi.mock("@apollo/client", async () => {
  const actual = await vi.importActual("@apollo/client");

  return {
    ...actual,
    useMutation: () => [mockMutation, { loading: false }],
  };
});

const TEST_DELIVERABLE: EditDeliverableDialogDeliverable = {
  id: "deliverable-1",
  name: "Quarterly Report",
  deliverableType: "Implementation Plan",
  dueDate: new Date(2026, 5, 15),
  cmsOwner: { id: "ashokatano" },
  demonstrationTypes: [],
};

const FUTURE_DUE_DATE = "2222-06-30";

const MOCK_TAGS: Tag[] = [
  { tagName: "Aggregate Cap", approvalStatus: "Approved" },
  { tagName: "Annual Limits", approvalStatus: "Approved" },
];

const buildEditDeliverableMock = (): MockedResponse => ({
  request: {
    query: EDIT_DELIVERABLE_DIALOG_QUERY,
    variables: { id: TEST_DELIVERABLE.id },
  },
  result: {
    data: {
      deliverable: {
        ...TEST_DELIVERABLE,
        cmsOwner: { id: TEST_DELIVERABLE.cmsOwner.id },
        demonstration: {
          demonstrationTypes: MOCK_TAGS.map((tag) => ({
            demonstrationTypeName: tag.tagName,
            approvalStatus: tag.approvalStatus,
          })),
        },
      },
    },
  },
});

const setup = async (overrides?: {
  mocks?: React.ComponentProps<typeof TestProvider>["mocks"];
}) => {
  const onClose = vi.fn();

  render(
    <TestProvider mocks={overrides?.mocks ?? [...personMocks, buildEditDeliverableMock()]}>
      <EditDeliverableDialog deliverableId={TEST_DELIVERABLE.id} onClose={onClose} />
    </TestProvider>
  );

  await screen.findByText(EDIT_DELIVERABLE_DIALOG_TITLE);
  return { onClose };
};

describe("EditDeliverableDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockMutation.mockResolvedValue({});
  });

  it("renders with the correct title", async () => {
    await setup();
    expect(screen.getByText(EDIT_DELIVERABLE_DIALOG_TITLE)).toBeInTheDocument();
  });

  it("disables the deliverable type field", async () => {
    await setup();
    expect(screen.getByTestId(DELIVERABLE_TYPE_SELECT_NAME)).toBeDisabled();
  });

  it("pre-fills the existing deliverable name and due date", async () => {
    await setup();
    expect(screen.getByTestId(DELIVERABLE_NAME_FIELD_ID)).toHaveValue("Quarterly Report");
    expect(screen.getByTestId(SINGLE_DELIVERABLE_DUE_DATE_NAME)).toHaveValue("2026-06-15");
  });

  it("does not show the Reason for Change field by default", async () => {
    await setup();
    expect(screen.queryByTestId(EDIT_DELIVERABLE_REASON_FIELD_NAME)).not.toBeInTheDocument();
  });

  it("shows the Reason for Change field when due date is modified", async () => {
    await setup();
    fireEvent.change(screen.getByTestId(SINGLE_DELIVERABLE_DUE_DATE_NAME), {
      target: { value: FUTURE_DUE_DATE },
    });
    expect(screen.getByTestId(EDIT_DELIVERABLE_REASON_FIELD_NAME)).toBeInTheDocument();
  });

  it("disables Save until required fields are present", async () => {
    const user = userEvent.setup();
    await setup();

    expect(screen.getByTestId(EDIT_DELIVERABLE_SAVE_BUTTON_NAME)).toBeDisabled();

    await waitFor(() =>
      expect(screen.getByTestId("select-demonstration-type")).toBeInTheDocument()
    );
    await user.click(screen.getByTestId("select-demonstration-type"));
    await user.click(screen.getByText("Aggregate Cap"));

    await waitFor(() =>
      expect(screen.getByTestId(EDIT_DELIVERABLE_SAVE_BUTTON_NAME)).not.toBeDisabled()
    );
  });

  it("requires Reason for Change to enable Save when due date is modified", async () => {
    const user = userEvent.setup();
    await setup();

    await waitFor(() =>
      expect(screen.getByTestId("select-demonstration-type")).toBeInTheDocument()
    );
    await user.click(screen.getByTestId("select-demonstration-type"));
    await user.click(screen.getByText("Aggregate Cap"));

    fireEvent.change(screen.getByTestId(SINGLE_DELIVERABLE_DUE_DATE_NAME), {
      target: { value: FUTURE_DUE_DATE },
    });

    expect(screen.getByTestId(EDIT_DELIVERABLE_SAVE_BUTTON_NAME)).toBeDisabled();

    await user.type(
      screen.getByTestId(EDIT_DELIVERABLE_REASON_FIELD_NAME),
      "Schedule slip due to vendor delay"
    );

    await waitFor(() =>
      expect(screen.getByTestId(EDIT_DELIVERABLE_SAVE_BUTTON_NAME)).not.toBeDisabled()
    );
  });

  it("persists a due date change with the reason for change", async () => {
    const user = userEvent.setup();
    const { onClose } = await setup();

    await waitFor(() =>
      expect(screen.getByTestId("select-demonstration-type")).toBeInTheDocument()
    );
    await user.click(screen.getByTestId("select-demonstration-type"));
    await user.click(screen.getByText("Aggregate Cap"));

    fireEvent.change(screen.getByTestId(SINGLE_DELIVERABLE_DUE_DATE_NAME), {
      target: { value: FUTURE_DUE_DATE },
    });
    await user.type(screen.getByTestId(EDIT_DELIVERABLE_REASON_FIELD_NAME), "Schedule slip");
    await user.click(screen.getByTestId(EDIT_DELIVERABLE_SAVE_BUTTON_NAME));

    await waitFor(() => expect(mockMutation).toHaveBeenCalledTimes(1));
    expect(mockMutation.mock.calls[0][0].variables.input).toEqual(
      expect.objectContaining({
        demonstrationTypes: ["Aggregate Cap"],
        dueDate: { newDueDate: expect.any(String), dateChangeNote: "Schedule slip" },
      })
    );
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("persists changes with the updateDeliverable mutation", async () => {
    const user = userEvent.setup();
    const { onClose } = await setup();

    await waitFor(() =>
      expect(screen.getByTestId("select-demonstration-type")).toBeInTheDocument()
    );
    await user.clear(screen.getByTestId(DELIVERABLE_NAME_FIELD_ID));
    await user.type(screen.getByTestId(DELIVERABLE_NAME_FIELD_ID), "Updated Quarterly Report");
    await user.click(screen.getByTestId("select-demonstration-type"));
    await user.click(screen.getByText("Aggregate Cap"));

    await user.click(screen.getByTestId(EDIT_DELIVERABLE_SAVE_BUTTON_NAME));

    await waitFor(() => expect(mockMutation).toHaveBeenCalledTimes(1));
    expect(mockMutation).toHaveBeenCalledWith({
      variables: {
        id: "deliverable-1",
        input: {
          name: "Updated Quarterly Report",
          cmsOwnerUserId: "ashokatano",
          demonstrationTypes: ["Aggregate Cap"],
        },
      },
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("keeps the modal open and shows an error when updateDeliverable fails", async () => {
    const user = userEvent.setup();
    mockMutation.mockRejectedValueOnce(new Error("Update failed"));
    const { onClose } = await setup();

    await waitFor(() =>
      expect(screen.getByTestId("select-demonstration-type")).toBeInTheDocument()
    );
    await user.clear(screen.getByTestId(DELIVERABLE_NAME_FIELD_ID));
    await user.type(screen.getByTestId(DELIVERABLE_NAME_FIELD_ID), "Updated Quarterly Report");
    await user.click(screen.getByTestId("select-demonstration-type"));
    await user.click(screen.getByText("Aggregate Cap"));

    await user.click(screen.getByTestId(EDIT_DELIVERABLE_SAVE_BUTTON_NAME));

    await waitFor(() => expect(mockMutation).toHaveBeenCalledTimes(1));
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("isDeliverableEditable", () => {
  it.each(["Upcoming", "Past Due", "Submitted", "Under CMS Review"] as const)(
    "returns true for %s",
    (status) => {
      expect(isDeliverableEditable(status)).toBe(true);
    }
  );

  it.each(["Accepted", "Approved", "Received and Filed"] as const)(
    "returns false for %s",
    (status) => {
      expect(isDeliverableEditable(status)).toBe(false);
      expect(NON_EDITABLE_DELIVERABLE_STATUSES.has(status)).toBe(true);
    }
  );
});

describe("formIsValid / formHasChanges / buildInitialFormData", () => {
  const initial = buildInitialFormData(TEST_DELIVERABLE);
  const TODAY = "2026-04-28";
  const TYPE_REQUIRES_DEMO = "Implementation Plan";
  const TYPE_DEMO_OPTIONAL = "Annual Budget Neutrality Report";

  it("buildInitialFormData converts the due date to ISO YYYY-MM-DD", () => {
    expect(initial.dueDate).toBe("2026-06-15");
    expect(initial.name).toBe("Quarterly Report");
    expect(initial.cmsOwnerUserId).toBe("ashokatano");
  });

  it("formIsValid is false when name is blank", () => {
    expect(
      formIsValid(
        initial,
        { ...initial, name: "  ", demonstrationTypes: ["x"] },
        TODAY,
        TYPE_REQUIRES_DEMO
      )
    ).toBe(false);
  });

  it("formIsValid is false when demonstration types empty for Implementation Plan / Monitoring Protocol", () => {
    expect(
      formIsValid(initial, { ...initial, demonstrationTypes: [] }, TODAY, TYPE_REQUIRES_DEMO)
    ).toBe(false);
  });

  it("formIsValid is true when demonstration types empty for other deliverable types", () => {
    expect(
      formIsValid(initial, { ...initial, demonstrationTypes: [] }, TODAY, TYPE_DEMO_OPTIONAL)
    ).toBe(true);
  });

  it("formIsValid requires reason when due date changes", () => {
    expect(
      formIsValid(
        initial,
        {
          ...initial,
          dueDate: "2026-08-01",
          demonstrationTypes: ["x"],
          reasonForChange: "",
        },
        TODAY,
        TYPE_REQUIRES_DEMO
      )
    ).toBe(false);
    expect(
      formIsValid(
        initial,
        {
          ...initial,
          dueDate: "2026-08-01",
          demonstrationTypes: ["x"],
          reasonForChange: "valid reason",
        },
        TODAY,
        TYPE_REQUIRES_DEMO
      )
    ).toBe(true);
  });

  it("formIsValid is false when the due date is changed to a past date", () => {
    expect(
      formIsValid(
        initial,
        {
          ...initial,
          dueDate: "2026-04-01",
          demonstrationTypes: ["x"],
          reasonForChange: "valid reason",
        },
        TODAY,
        TYPE_REQUIRES_DEMO
      )
    ).toBe(false);
  });

  it("formHasChanges detects modifications", () => {
    expect(formHasChanges(initial, initial)).toBe(false);
    expect(formHasChanges(initial, { ...initial, name: "Renamed" })).toBe(true);
    expect(formHasChanges(initial, { ...initial, demonstrationTypes: ["x"] })).toBe(true);
  });
});
