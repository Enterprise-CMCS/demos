import React from "react";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MOCK_DELIVERABLE_1 } from "mock-data/deliverableMocks";
import { DeliverableInfoFields } from "./DeliverableInfoFields";

describe("DeliverableInfoFields", () => {
  it("renders the deliverable type", () => {
    render(<DeliverableInfoFields deliverable={MOCK_DELIVERABLE_1} />);
    expect(screen.getByTestId("deliverable-Deliverable Type")).toHaveTextContent(
      MOCK_DELIVERABLE_1.deliverableType
    );
  });

  it("renders the due date", () => {
    render(<DeliverableInfoFields deliverable={MOCK_DELIVERABLE_1} />);
    expect(screen.getByTestId("deliverable-Due Date")).toBeInTheDocument();
  });

  it("renders the status", () => {
    render(<DeliverableInfoFields deliverable={MOCK_DELIVERABLE_1} />);
    expect(screen.getByTestId("deliverable-Status")).toHaveTextContent(MOCK_DELIVERABLE_1.status);
  });

  it("renders the submission date placeholder when null", () => {
    render(
      <DeliverableInfoFields deliverable={{ ...MOCK_DELIVERABLE_1, latestSubmissionDate: null }} />
    );
    expect(screen.getByTestId("deliverable-Submission Date")).toHaveTextContent("—");
  });

  it("renders the submission date when available", () => {
    render(<DeliverableInfoFields deliverable={{ ...MOCK_DELIVERABLE_1 }} />);
    expect(screen.getByTestId("deliverable-Submission Date")).toHaveTextContent("01/01/2000");
  });

  it("hides additional details until the toggle is clicked", async () => {
    render(<DeliverableInfoFields deliverable={MOCK_DELIVERABLE_1} />);
    expect(screen.queryByTestId("deliverable-Extension")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /More Details/ }));
    expect(screen.getByTestId("deliverable-Extension")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /Less Details/ }));
    expect(screen.queryByTestId("deliverable-Extension")).not.toBeInTheDocument();
  });

  it("computes and renders the number of resubmissions requested", async () => {
    render(<DeliverableInfoFields deliverable={MOCK_DELIVERABLE_1} />);
    await userEvent.click(screen.getByRole("button", { name: /More Details/ }));
    expect(screen.getByTestId("deliverable-Resubmissions Requested")).toHaveTextContent("1");
  });

  it("renders the formatted latest submission date", () => {
    render(
      <DeliverableInfoFields
        deliverable={{ ...MOCK_DELIVERABLE_1, latestSubmissionDate: "2026-04-01" }}
      />
    );
    expect(screen.getByTestId("deliverable-Submission Date")).toHaveTextContent("04/01/2026");
  });

  it("renders the number of resubmissions requested", async () => {
    render(<DeliverableInfoFields deliverable={MOCK_DELIVERABLE_1} />);
    await userEvent.click(screen.getByRole("button", { name: /More Details/ }));
    expect(screen.getByTestId("deliverable-Resubmissions Requested")).toHaveTextContent("1");
  });

  it("renders Extension as N/A when there are no extensions", async () => {
    render(<DeliverableInfoFields deliverable={MOCK_DELIVERABLE_1} />);
    await userEvent.click(screen.getByRole("button", { name: /More Details/ }));
    expect(screen.getByTestId("deliverable-Extension")).toHaveTextContent("N/A");
  });

  it("renders Extension status from the most recent extension", async () => {
    const deliverable = {
      ...MOCK_DELIVERABLE_1,
      extensionRequests: [
        {
          id: "ext-old",
          status: "Approved" as const,
          reasonCode: "Other" as const,
          reasonDetails: "details" as const,
          initialDueDateAtRequest: new Date("2025-12-01"),
          originalDateRequested: new Date("2026-01-15"),
          createdAt: new Date("2026-01-01"),
        },
        {
          id: "ext-new",
          status: "Requested" as const,
          reasonCode: "Other" as const,
          reasonDetails: "details" as const,
          initialDueDateAtRequest: new Date("2026-02-01"),
          originalDateRequested: new Date("2026-04-15"),
          createdAt: new Date("2026-03-01"),
        },
      ],
    };
    render(<DeliverableInfoFields deliverable={deliverable} />);
    await userEvent.click(screen.getByRole("button", { name: /More Details/ }));
    expect(screen.getByTestId("deliverable-Extension")).toHaveTextContent("Requested");
  });
});
