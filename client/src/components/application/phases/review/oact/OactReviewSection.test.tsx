import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { OactReviewSection } from "./OactReviewSection";
import { TestProvider } from "test-utils/TestProvider";
import { developmentMockUser } from "mock-data/userMocks";

const renderSection = (props: React.ComponentProps<typeof OactReviewSection>) =>
  render(
    <TestProvider>
      <OactReviewSection {...props} />
    </TestProvider>
  );

describe("OactReviewSection", () => {
  const defaultProps = {
    isComplete: false,
    isRequired: true,
    isReadonly: false,
  };

  it("renders the section with correct title", () => {
    renderSection(defaultProps);
    expect(screen.getByText("OACT Review")).toBeInTheDocument();
  });

  it("displays the description text", () => {
    renderSection(defaultProps);
    expect(
      screen.getByText("Review OACT certification assignment and status.")
    ).toBeInTheDocument();
  });

  it("preselects the logged-in user as the assignee", () => {
    renderSection(defaultProps);
    expect(screen.getByTestId("oact-assignee-select")).toHaveValue(developmentMockUser.person.id);
  });

  it("disables the assignee controls and Manage Certification when readonly", () => {
    renderSection({ ...defaultProps, isReadonly: true });
    expect(screen.getByTestId("oact-assignee-select")).toBeDisabled();
    expect(screen.getByTestId("oact-assign-button")).toBeDisabled();
    expect(screen.getByTestId("oact-manage-certification-button")).toBeDisabled();
  });

  it("displays completeness badge based on isComplete prop", () => {
    const { rerender } = renderSection(defaultProps);
    expect(screen.getByText("Incomplete")).toBeInTheDocument();

    rerender(
      <TestProvider>
        <OactReviewSection {...defaultProps} isComplete={true} />
      </TestProvider>
    );
    expect(screen.getByText("Complete")).toBeInTheDocument();
  });
});
