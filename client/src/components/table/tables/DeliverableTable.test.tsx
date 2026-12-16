import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cmsMockUser, cmsReviewerMockUser, readonlyMockUser } from "mock-data/userMocks";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { DeliverableTable, formatDeliverableStatus } from "./DeliverableTable";
import { sortDeliverablesByDefault } from "util/sortDeliverables";
import type { DeliverableTableRow } from "./DeliverableTable";
import { MOCK_DELIVERABLE_1 } from "mock-data/deliverableMocks";
import { TestProvider } from "test-utils/TestProvider";
import { UserType } from "demos-server";

const showEditDeliverableDialog = vi.fn();
const showRemoveDeliverableDialog = vi.fn();
vi.mock("components/dialog/DialogContext", () => ({
  useDialog: () => ({ showEditDeliverableDialog, showRemoveDeliverableDialog }),
}));

const BASE_DELIVERABLE_ROW: DeliverableTableRow = {
  ...MOCK_DELIVERABLE_1,
  resubmissionCount: 0,
  demonstration: {
    id: MOCK_DELIVERABLE_1.demonstration.id,
    name: MOCK_DELIVERABLE_1.demonstration.name,
    state: MOCK_DELIVERABLE_1.demonstration.state,
  },
  extensionRequests: [],
};

const MOCK_DELIVERABLE_TABLE_ROWS = [
  BASE_DELIVERABLE_ROW,
  { ...BASE_DELIVERABLE_ROW, id: "2", name: "Another Deliverable" },
];

const sortedDeliverables = sortDeliverablesByDefault(MOCK_DELIVERABLE_TABLE_ROWS);
const sortedFirstPageIds = sortedDeliverables.slice(0, 10).map((deliverable) => deliverable.id);

const renderComponent = (
  currentUser = cmsMockUser,
  props: React.ComponentProps<typeof DeliverableTable> = {
    deliverables: MOCK_DELIVERABLE_TABLE_ROWS,
    viewMode: "demos-cms-user",
  }
) => {
  return render(
    <TestProvider currentUser={currentUser}>
      <DeliverableTable {...props} />
    </TestProvider>
  );
};

describe("DeliverableTable", () => {
  beforeEach(async () => {
    showEditDeliverableDialog.mockClear();
    showRemoveDeliverableDialog.mockClear();
    renderComponent();
    await waitFor(() => {
      expect(screen.getByRole("table")).toBeInTheDocument();
    });
  });

  it("renders all deliverable names initially", () => {
    sortedDeliverables.slice(0, 10).forEach((deliverable) => {
      expect(screen.getByText(deliverable.name)).toBeInTheDocument();
    });
  });

  it("applies default deliverable ordering on first render", () => {
    const renderedRowIds = screen
      .getAllByTestId(/^select-row-/)
      .map((checkbox) => checkbox.getAttribute("data-testid")?.replace("select-row-", ""));

    expect(renderedRowIds).toEqual(sortedFirstPageIds);
  });

  it("shows empty state when no deliverables provided", async () => {
    renderComponent(cmsMockUser, { deliverables: [], viewMode: "demos-cms-user" });

    await waitFor(() => {
      expect(
        screen.getByText("There are no assigned Deliverables at this time")
      ).toBeInTheDocument();
    });
  });

  it("supports custom empty state message", async () => {
    renderComponent(cmsMockUser, {
      deliverables: [],
      emptyRowsMessage: "You have no assigned Deliverables at this time",
      viewMode: "demos-cms-user",
    });

    await waitFor(() => {
      expect(
        screen.getByText("You have no assigned Deliverables at this time")
      ).toBeInTheDocument();
    });
  });

  it("renders action button (edit)", () => {
    expect(screen.getByLabelText(/Edit Deliverable/i)).toBeInTheDocument();
  });

  it("renders action button for CMS Reviewer users", () => {
    renderComponent(cmsReviewerMockUser, {
      deliverables: MOCK_DELIVERABLE_TABLE_ROWS,
      viewMode: "demos-cms-reviewer-user",
    });

    expect(screen.getAllByLabelText(/Edit Deliverable/i)).toHaveLength(2);
  });

  it("disables Edit when nothing selected", () => {
    const editBtn = screen.getByTestId("edit-deliverable");

    expect(editBtn).toBeDisabled();
  });

  it("enables Edit for exactly one selected row", async () => {
    const user = userEvent.setup();

    await user.click(screen.getByTestId(`select-row-${sortedFirstPageIds[0]}`));

    const editBtn = screen.getByTestId("edit-deliverable");
    expect(editBtn).not.toBeDisabled();
  });

  it("disables Edit when multiple rows selected", async () => {
    const user = userEvent.setup();

    await user.click(screen.getByTestId(`select-row-${sortedFirstPageIds[0]}`));
    await user.click(screen.getByTestId(`select-row-${sortedFirstPageIds[1]}`));

    const editBtn = screen.getByTestId("edit-deliverable");
    expect(editBtn).toBeDisabled();
  });

  describe("Keyword Search functionality", () => {
    it("renders search input", () => {
      const searchInput = screen.getByLabelText(/search:/i);
      expect(searchInput).toBeInTheDocument();
    });

    it("filters deliverables by keyword", async () => {
      const user = userEvent.setup();
      const searchInput = screen.getByLabelText(/search:/i);

      await user.type(searchInput, MOCK_DELIVERABLE_TABLE_ROWS[0].name);

      await waitFor(() => {
        expect(screen.getByText(MOCK_DELIVERABLE_TABLE_ROWS[0].name)).toBeInTheDocument();
      });
    });

    it("shows no results message if nothing matches", async () => {
      const user = userEvent.setup();
      const searchInput = screen.getByLabelText(/search:/i);

      await user.type(searchInput, "notarealkeyword");

      await waitFor(() => {
        expect(screen.getByText(/No deliverables match your search\./i)).toBeInTheDocument();
      });
    });

    it("clears search and restores rows", async () => {
      const user = userEvent.setup();
      const searchInput = screen.getByLabelText(/search:/i);

      await user.type(searchInput, MOCK_DELIVERABLE_TABLE_ROWS[0].name);

      await waitFor(() => {
        expect(screen.getByText(MOCK_DELIVERABLE_TABLE_ROWS[0].name)).toBeInTheDocument();
      });

      const clearBtn = screen.getByRole("button", { name: /clear search/i });
      await user.click(clearBtn);

      expect(searchInput).toHaveValue("");

      sortedDeliverables.slice(0, 10).forEach((deliverable) => {
        expect(screen.getByText(deliverable.name)).toBeInTheDocument();
      });
    });
  });

  it("renders finalized statuses as-is", () => {
    expect(
      formatDeliverableStatus({
        status: "Accepted",
        resubmissionCount: 0,
        extensionRequests: [],
      })
    ).toBe("Accepted");

    expect(
      formatDeliverableStatus({
        status: "Approved",
        resubmissionCount: 0,
        extensionRequests: [
          {
            id: "1",
            status: "Requested",
          },
        ],
      })
    ).toBe("Approved");

    expect(
      formatDeliverableStatus({
        status: "Received and Filed",
        resubmissionCount: 1,
        extensionRequests: [
          {
            id: "1",
            status: "Requested",
          },
        ],
      })
    ).toBe("Received and Filed");
  });

  it("renders base status when there are no resubmissions or open extension requests", () => {
    expect(
      formatDeliverableStatus({
        status: "Submitted",
        resubmissionCount: 0,
        extensionRequests: [],
      })
    ).toBe("Submitted");
  });

  it("renders extension requested suffix when an extension request is open", () => {
    expect(
      formatDeliverableStatus({
        status: "Submitted",
        resubmissionCount: 0,
        extensionRequests: [
          {
            id: "1",
            status: "Requested",
          },
        ],
      })
    ).toBe("Submitted - Extension Requested");
  });

  it("renders resubmission count when resubmissions have been requested", () => {
    expect(
      formatDeliverableStatus({
        status: "Submitted",
        resubmissionCount: 2,
        extensionRequests: [],
      })
    ).toBe("Submitted (2)");
  });

  it("renders both resubmission count and extension requested suffix", () => {
    expect(
      formatDeliverableStatus({
        status: "Under CMS Review",
        resubmissionCount: 1,
        extensionRequests: [
          {
            id: "1",
            status: "Requested",
          },
        ],
      })
    ).toBe("Under CMS Review (1) - Extension Requested");
  });

  it("ignores non-requested extension request statuses", () => {
    expect(
      formatDeliverableStatus({
        status: "Submitted",
        resubmissionCount: 0,
        extensionRequests: [
          {
            id: "1",
            status: "Approved",
          },
        ],
      })
    ).toBe("Submitted");
  });

  it("renders column filter dropdown", () => {
    expect(screen.getByTestId("filter-by-column")).toBeInTheDocument();
  });

  it("uses multiselect filter inputs for configured categorical fields", async () => {
    const user = userEvent.setup();
    const columnSelect = screen.getByTestId("filter-by-column");

    await user.selectOptions(columnSelect, "Demonstration Name");
    await waitFor(() => {
      expect(screen.getByPlaceholderText("Select Demonstration Name")).toBeInTheDocument();
    });

    await user.selectOptions(columnSelect, "Deliverable Type");
    await waitFor(() => {
      expect(screen.getByPlaceholderText("Select Deliverable Type")).toBeInTheDocument();
    });

    await user.selectOptions(columnSelect, "CMS Owner");
    await waitFor(() => {
      expect(screen.getByPlaceholderText("Select CMS Owner")).toBeInTheDocument();
    });

    await user.selectOptions(columnSelect, "Status");
    await waitFor(() => {
      expect(screen.getByPlaceholderText("Select Status")).toBeInTheDocument();
    });
  });

  it("shows filter options aligned to visible CMS-user columns", () => {
    const filterByColumn = screen.getByTestId("filter-by-column") as HTMLSelectElement;
    const optionLabels = Array.from(filterByColumn.options).map((option) => option.text);

    expect(optionLabels).toEqual([
      "Select a Column...",
      "State/\u200BTerritory",
      "Demonstration Name",
      "Deliverable Type",
      "Deliverable Name",
      "CMS Owner",
      "Due Date",
      "Submission Date",
      "Status",
    ]);
  });

  it("keeps applied sorting after a column filter is cleared", async () => {
    const user = userEvent.setup();
    const getVisibleDeliverableOrder = () =>
      screen
        .getAllByRole("row")
        .slice(1)
        .flatMap((row) => {
          if (within(row).queryByText("Another Deliverable")) {
            return ["Another Deliverable"];
          }
          if (within(row).queryByText(MOCK_DELIVERABLE_1.name)) {
            return [MOCK_DELIVERABLE_1.name];
          }
          return [];
        });

    await user.click(screen.getByRole("columnheader", { name: /Deliverable Name/i }));

    let sortedOrderBeforeFiltering: string[] = [];
    await waitFor(() => {
      sortedOrderBeforeFiltering = getVisibleDeliverableOrder();
      expect(sortedOrderBeforeFiltering).toHaveLength(2);
    });

    const filterByColumn = screen.getByTestId("filter-by-column");
    await user.selectOptions(filterByColumn, "Deliverable Name");

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/Filter Deliverable Name/i)).toBeInTheDocument();
    });

    const nameFilter = screen.getByPlaceholderText(/Filter Deliverable Name/i);
    await user.type(nameFilter, "Another");

    await waitFor(() => {
      expect(screen.getByText("Another Deliverable")).toBeInTheDocument();
      expect(screen.queryByText(MOCK_DELIVERABLE_1.name)).not.toBeInTheDocument();
    });

    await user.clear(nameFilter);

    await waitFor(() => {
      expect(getVisibleDeliverableOrder()).toEqual(sortedOrderBeforeFiltering);
    });
  });

  it("renders pagination controls", () => {
    expect(screen.getByText(/Items per page/i)).toBeInTheDocument();
  });
});

describe("DeliverableTable demos-state-user view mode", () => {
  it("renders the state-user column set and hides state/CMS owner", async () => {
    renderComponent(cmsMockUser, {
      deliverables: MOCK_DELIVERABLE_TABLE_ROWS,
      viewMode: "demos-state-user",
    });
    await waitFor(() => {
      expect(screen.getByRole("table")).toBeInTheDocument();
    });

    expect(screen.getByRole("columnheader", { name: /Demonstration Name/i })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /Deliverable Type/i })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /Deliverable Name/i })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /Due Date/i })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /Status/i })).toBeInTheDocument();

    expect(
      screen.queryByRole("columnheader", { name: /State\/Territory/i })
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: /CMS Owner/i })).not.toBeInTheDocument();
  });

  it("hides row action buttons in state-user mode", () => {
    renderComponent(cmsMockUser, {
      deliverables: MOCK_DELIVERABLE_TABLE_ROWS,
      viewMode: "demos-state-user",
    });

    expect(screen.queryByLabelText(/Edit Deliverable/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Remove Deliverable/i)).not.toBeInTheDocument();
  });

  it("shows filter options aligned to visible state-user columns", async () => {
    renderComponent(cmsMockUser, {
      deliverables: MOCK_DELIVERABLE_TABLE_ROWS,
      viewMode: "demos-state-user",
    });

    await waitFor(() => {
      expect(screen.getByRole("table")).toBeInTheDocument();
    });

    const filterByColumn = screen.getByTestId("filter-by-column") as HTMLSelectElement;
    const optionLabels = Array.from(filterByColumn.options).map((option) => option.text);

    expect(optionLabels).toEqual([
      "Select a Column...",
      "Demonstration Name",
      "Deliverable Type",
      "Deliverable Name",
      "Due Date",
      "Submission Date",
      "Status",
    ]);
  });
});

describe("DeliverableTable default sorting behavior", () => {
  it("sorts filtered deliverables chronologically by submission date", async () => {
    const createDeliverable = (
      id: string,
      name: string,
      submissionDate: string
    ): DeliverableTableRow => ({
      ...BASE_DELIVERABLE_ROW,
      id,
      name,
      latestSubmissionDate: submissionDate,
    });
    const deliverables = [
      createDeliverable("january-2025", "January 2025 Report", "2025-01-15"),
      createDeliverable("december-2024", "December 2024 Report", "2024-12-31"),
      createDeliverable("february-2025", "February 2025 Report", "2025-02-01"),
      createDeliverable("excluded", "Excluded Summary", "2023-01-01"),
    ];
    const user = userEvent.setup();

    renderComponent(cmsMockUser, { deliverables, viewMode: "demos-cms-user" });

    await user.selectOptions(screen.getByTestId("filter-by-column"), "Deliverable Name");
    await user.type(screen.getByPlaceholderText("Filter Deliverable Name"), "Report");
    await user.click(screen.getByRole("columnheader", { name: /Submission Date/i }));

    const renderedRowIds = screen
      .getAllByTestId(/^select-row-/)
      .map((checkbox) => checkbox.getAttribute("data-testid")?.replace("select-row-", ""));

    expect(renderedRowIds).toEqual(["december-2024", "january-2025", "february-2025"]);
  });

  it("reapplies default sort order when the table data is reloaded", async () => {
    const base = MOCK_DELIVERABLE_TABLE_ROWS[0] as DeliverableTableRow;
    const createDeliverable = (
      id: string,
      name: string,
      status: DeliverableTableRow["status"],
      dueDate: string
    ): DeliverableTableRow => ({
      ...base,
      id,
      name,
      status,
      dueDate: new Date(dueDate),
    });

    const pastDue = createDeliverable("past-due", "Past Due", "Past Due", "2026-05-03");
    const upcoming = createDeliverable("upcoming", "Upcoming", "Upcoming", "2026-05-02");
    const submitted = createDeliverable("submitted", "Submitted", "Submitted", "2026-05-01");

    const getRenderedRowIds = () =>
      screen
        .getAllByTestId(/^select-row-/)
        .map((checkbox) => checkbox.getAttribute("data-testid")?.replace("select-row-", ""));

    const { rerender } = renderComponent(cmsMockUser, {
      deliverables: [submitted, pastDue, upcoming],
      viewMode: "demos-cms-user",
    });

    await waitFor(() => {
      expect(screen.getByRole("table")).toBeInTheDocument();
    });

    expect(getRenderedRowIds()).toEqual(["past-due", "upcoming", "submitted"]);

    rerender(
      <TestProvider currentUser={cmsMockUser}>
        <DeliverableTable deliverables={[upcoming, submitted, pastDue]} viewMode="demos-cms-user" />
      </TestProvider>
    );

    expect(getRenderedRowIds()).toEqual(["past-due", "upcoming", "submitted"]);
  });
});

describe("DeliverableTable status filtering", () => {
  it("matches Upcoming separately from Upcoming - Extension Requested", async () => {
    const user = userEvent.setup();
    const deliverables: DeliverableTableRow[] = [
      {
        ...BASE_DELIVERABLE_ROW,
        id: "upcoming",
        name: "Upcoming Deliverable",
      },
      {
        ...BASE_DELIVERABLE_ROW,
        id: "upcoming-extension-requested",
        name: "Upcoming Extension Requested Deliverable",
        extensionRequests: [{ id: "extension-request", status: "Requested" }],
      },
    ];

    renderComponent(cmsMockUser, { deliverables, viewMode: "demos-cms-user" });

    await user.selectOptions(screen.getByTestId("filter-by-column"), "Status");
    await user.click(screen.getByPlaceholderText("Select Status"));
    await user.click(screen.getByLabelText("Upcoming", { selector: "input" }));

    expect(screen.getByText("Upcoming Deliverable")).toBeInTheDocument();
    expect(screen.queryByText("Upcoming Extension Requested Deliverable")).not.toBeInTheDocument();
  });
});

describe("Readonly view mode", () => {
  it("renders the table in readonly mode when viewMode is 'demos-restricted-cms-user'", async () => {
    renderComponent(readonlyMockUser, {
      deliverables: MOCK_DELIVERABLE_TABLE_ROWS,
      viewMode: "demos-restricted-cms-user" satisfies UserType,
    });

    await waitFor(() => {
      expect(screen.getByRole("table")).toBeInTheDocument();
    });

    expect(screen.queryByLabelText(/Edit Deliverable/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Remove Deliverable/i)).not.toBeInTheDocument();
  });
});
