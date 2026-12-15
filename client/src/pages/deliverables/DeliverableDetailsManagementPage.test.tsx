import React from "react";
import { Route, Routes } from "react-router-dom";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApolloError } from "@apollo/client";
import { DeliverableDetailsManagementPage } from "pages/deliverables/DeliverableDetailsManagementPage";
import {
  type DeliverableDetailsManagementDeliverable,
  useDeliverableDetails,
} from "pages/deliverables/useDeliverableDetails";
import { MOCK_DELIVERABLE_1 } from "mock-data/deliverableMocks";
import { TestProvider } from "test-utils/TestProvider";
import { ADD_COMMENT_BUTTON_NAME, COMMENT_BOX_NAME } from "pages/deliverables/sections/comment_box";
import {
  BACK_TO_DELIVERABLES_BUTTON_NAME,
  DELIVERABLE_INFO_FIELDS_NAME,
} from "pages/deliverables/sections/DeliverableInfoFields";
import {
  FILE_AND_HISTORY_ACTIONS_NAME,
  FILE_AND_HISTORY_TABS_NAME,
} from "pages/deliverables/fileAndHistoryTabs/FileAndHistoryTabs";
import { STATE_FILES_ADD_BUTTON_NAME } from "pages/deliverables/sections/StateFilesTab";
import { DialogProvider } from "components/dialog/DialogContext";
import { CurrentUser } from "components/user/UserContext";
import { developmentMockUser } from "mock-data/userMocks";

vi.mock("pages/deliverables/useDeliverableDetails", async (importOriginal) => {
  const actual = await importOriginal<typeof import("pages/deliverables/useDeliverableDetails")>();
  return { ...actual, useDeliverableDetails: vi.fn() };
});

const buildCurrentUser = (personType: CurrentUser["person"]["personType"]): CurrentUser => ({
  ...developmentMockUser,
  person: { ...developmentMockUser.person, personType },
});

const mockDeliverableDetails = (
  deliverable: DeliverableDetailsManagementDeliverable | null = MOCK_DELIVERABLE_1
) => {
  vi.mocked(useDeliverableDetails).mockReturnValue({
    data: { deliverable },
    loading: false,
    error: undefined,
  });
};

beforeEach(() => {
  mockDeliverableDetails();
});

const renderAtRoute = (
  deliverableId: string,
  personType: CurrentUser["person"]["personType"] = "demos-cms-user"
) =>
  render(
    <TestProvider
      currentUser={buildCurrentUser(personType)}
      routerEntries={[`/deliverables/${deliverableId}`]}
    >
      <DialogProvider>
        <Routes>
          <Route
            path="/deliverables/:deliverableId"
            element={<DeliverableDetailsManagementPage deliverableId={deliverableId} />}
          />
          <Route path="/demonstrations/:id" element={<div>Demonstration deliverables list</div>} />
          <Route path="/" element={<div>State home deliverables list</div>} />
        </Routes>
      </DialogProvider>
    </TestProvider>
  );

const renderWithDeliverable = (
  deliverable: DeliverableDetailsManagementDeliverable,
  personType: CurrentUser["person"]["personType"] = "demos-cms-user"
) => {
  mockDeliverableDetails(deliverable);
  return render(
    <TestProvider
      currentUser={buildCurrentUser(personType)}
      routerEntries={[`/deliverables/${deliverable.id}`]}
    >
      <DialogProvider>
        <Routes>
          <Route
            path="/deliverables/:deliverableId"
            element={<DeliverableDetailsManagementPage deliverableId={deliverable.id} />}
          />
          <Route path="/demonstrations/:id" element={<div>Demonstration deliverables list</div>} />
          <Route path="/" element={<div>State home deliverables list</div>} />
        </Routes>
      </DialogProvider>
    </TestProvider>
  );
};

describe("DeliverableDetailsManagementPage", () => {
  it("renders the deliverable name heading", async () => {
    renderAtRoute("1");

    await waitFor(() => expect(screen.getByText(MOCK_DELIVERABLE_1.name)).toBeInTheDocument());
  });

  it("renders DeliverableInfoFields", async () => {
    renderAtRoute("1");

    await waitFor(() =>
      expect(screen.getByTestId(DELIVERABLE_INFO_FIELDS_NAME)).toBeInTheDocument()
    );
  });

  it("renders FileAndHistoryTabs", async () => {
    renderAtRoute("1");

    await waitFor(() => expect(screen.getByTestId(FILE_AND_HISTORY_TABS_NAME)).toBeInTheDocument());
  });

  it("renders CommentBox", async () => {
    renderAtRoute("1");

    await waitFor(() => expect(screen.getByTestId(COMMENT_BOX_NAME)).toBeInTheDocument());
  });

  it.each(["demos-cms-user", "demos-cms-reviewer-user", "demos-admin"] as const)(
    "navigates %s users back to the demonstration deliverables list",
    async (personType) => {
      const user = userEvent.setup();
      renderAtRoute("1", personType);

      await user.click(await screen.findByTestId(BACK_TO_DELIVERABLES_BUTTON_NAME));

      expect(screen.getByText("Demonstration deliverables list")).toBeInTheDocument();
    }
  );

  it("navigates state users back to their home deliverables list", async () => {
    const user = userEvent.setup();
    renderAtRoute("1", "demos-state-user");

    await user.click(await screen.findByTestId(BACK_TO_DELIVERABLES_BUTTON_NAME));

    expect(screen.getByText("State home deliverables list")).toBeInTheDocument();
  });

  it("toggles more details", async () => {
    const user = userEvent.setup();
    renderAtRoute("1");

    expect(await screen.findByText("More Details")).toBeInTheDocument();
    expect(screen.queryByTestId("deliverable-CMS Owner")).not.toBeInTheDocument();

    await user.click(screen.getByText("More Details"));

    expect(screen.getByText("Less Details")).toBeInTheDocument();
    expect(screen.getByTestId("deliverable-CMS Owner")).toHaveTextContent("Mock User");
  });

  describe("restricted CMS users", () => {
    const RESTRICTED_CMS_USER = "demos-restricted-cms-user" as const;

    it("renders the deliverable details", async () => {
      renderWithDeliverable(MOCK_DELIVERABLE_1, RESTRICTED_CMS_USER);

      expect(await screen.findByTestId(DELIVERABLE_INFO_FIELDS_NAME)).toBeInTheDocument();
      expect(screen.getByText(MOCK_DELIVERABLE_1.name)).toBeInTheDocument();
      expect(screen.getByTestId(FILE_AND_HISTORY_TABS_NAME)).toBeInTheDocument();
      expect(screen.getByTestId(COMMENT_BOX_NAME)).toBeInTheDocument();
    });

    it("hides the file action buttons and Add Comment", async () => {
      renderWithDeliverable(MOCK_DELIVERABLE_1, RESTRICTED_CMS_USER);

      await screen.findByTestId(COMMENT_BOX_NAME);
      expect(screen.queryByTestId(FILE_AND_HISTORY_ACTIONS_NAME)).not.toBeInTheDocument();
      expect(screen.queryByTestId(STATE_FILES_ADD_BUTTON_NAME)).not.toBeInTheDocument();
      expect(screen.queryByTestId(ADD_COMMENT_BUTTON_NAME)).not.toBeInTheDocument();
    });

    it("still exposes a View button for state and CMS files", async () => {
      const user = userEvent.setup();
      renderWithDeliverable(MOCK_DELIVERABLE_1, RESTRICTED_CMS_USER);

      expect(
        await screen.findByTestId(`view-file-${MOCK_DELIVERABLE_1.stateDocuments[0].id}`)
      ).toBeInTheDocument();

      await user.click(screen.getByTestId("button-cms_files"));

      expect(
        screen.getByTestId(`view-file-${MOCK_DELIVERABLE_1.cmsDocuments[0].id}`)
      ).toBeInTheDocument();
    });

    it("navigates back to the demonstration deliverables list", async () => {
      const user = userEvent.setup();
      renderAtRoute("1", RESTRICTED_CMS_USER);

      await user.click(await screen.findByTestId(BACK_TO_DELIVERABLES_BUTTON_NAME));

      expect(screen.getByText("Demonstration deliverables list")).toBeInTheDocument();
    });
  });

  it("shows not found state", async () => {
    mockDeliverableDetails(null);

    render(
      <TestProvider routerEntries={["/deliverables/1"]}>
        <DialogProvider>
          <Routes>
            <Route
              path="/deliverables/:deliverableId"
              element={<DeliverableDetailsManagementPage deliverableId="1" />}
            />
          </Routes>
        </DialogProvider>
      </TestProvider>
    );

    expect(screen.getByText(/deliverable not found/i)).toBeInTheDocument();
  });

  it("shows error state", async () => {
    vi.mocked(useDeliverableDetails).mockReturnValue({
      data: undefined,
      loading: false,
      error: new ApolloError({ errorMessage: "Something went wrong" }),
    });

    render(
      <TestProvider routerEntries={["/deliverables/1"]}>
        <DialogProvider>
          <Routes>
            <Route
              path="/deliverables/:deliverableId"
              element={<DeliverableDetailsManagementPage deliverableId="1" />}
            />
          </Routes>
        </DialogProvider>
      </TestProvider>
    );

    expect(screen.getByText(/error loading deliverable/i)).toBeInTheDocument();
  });
});
