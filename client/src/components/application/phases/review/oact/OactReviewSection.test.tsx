import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { OactReviewSection } from "./OactReviewSection";
import { TestProvider } from "test-utils/TestProvider";

const renderSection = (props: React.ComponentProps<typeof OactReviewSection>) =>
  render(
    <TestProvider>
      <OactReviewSection {...props} />
    </TestProvider>
  );

describe("OactReviewSection", () => {
  const defaultProps = {
    sectionFormData: { dates: {} },
    setSectionFormData: vi.fn(),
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
      screen.getByText("Complete the assignment and certification steps below.")
    ).toBeInTheDocument();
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

  it("shows the certification date from form data and reports changes", () => {
    const setSectionFormData = vi.fn();
    renderSection({
      ...defaultProps,
      sectionFormData: { dates: { "OACT Certification Date": "2027-01-05" } },
      setSectionFormData,
    });
    const dateInput = screen.getByTestId("datepicker-oact-certification-date");
    expect(dateInput).toHaveValue("2027-01-05");

    fireEvent.change(dateInput, { target: { value: "2027-02-10" } });
    expect(setSectionFormData).toHaveBeenCalledWith({
      dates: { "OACT Certification Date": "2027-02-10" },
    });
  });
});
