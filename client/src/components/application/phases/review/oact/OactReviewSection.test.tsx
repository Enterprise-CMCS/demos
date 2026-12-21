import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { OactReviewSection } from "./OactReviewSection";

describe("OactReviewSection", () => {
  const mockSetSectionFormData = vi.fn();

  const defaultProps = {
    sectionFormData: {
      dates: {
        "OACT Certification Date": "",
      },
    },
    setSectionFormData: mockSetSectionFormData,
    isComplete: false,
    isRequired: true,
    isReadonly: false,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders the section with correct title", () => {
    render(<OactReviewSection {...defaultProps} />);
    expect(screen.getByText("OACT Certification")).toBeInTheDocument();
  });

  it("displays the description text", () => {
    render(<OactReviewSection {...defaultProps} />);
    expect(
      screen.getByText("Review OACT certification assignment and status.")
    ).toBeInTheDocument();
  });

  it("renders the OACT Certification Date picker", () => {
    render(<OactReviewSection {...defaultProps} />);
    expect(screen.getByText("OACT Certification Date")).toBeInTheDocument();
    expect(screen.getByTestId("datepicker-oact-certification-date")).toBeInTheDocument();
  });

  it("marks the date as required when isRequired is true", () => {
    render(<OactReviewSection {...defaultProps} />);
    expect(screen.getByTestId("datepicker-oact-certification-date")).toBeRequired();
  });

  it("marks the date as optional when isRequired is false", () => {
    render(<OactReviewSection {...defaultProps} isRequired={false} />);
    expect(screen.getByTestId("datepicker-oact-certification-date")).not.toBeRequired();
  });

  it("calls setSectionFormData when the date is updated", () => {
    render(<OactReviewSection {...defaultProps} />);
    const datepicker = screen.getByTestId("datepicker-oact-certification-date");

    fireEvent.change(datepicker, { target: { value: "2027-01-05" } });

    expect(mockSetSectionFormData).toHaveBeenCalledWith({
      dates: {
        "OACT Certification Date": "2027-01-05",
      },
    });
  });

  it("displays an existing date", () => {
    render(
      <OactReviewSection
        {...defaultProps}
        sectionFormData={{ dates: { "OACT Certification Date": "2027-01-05" } }}
      />
    );
    expect(screen.getByTestId("datepicker-oact-certification-date")).toHaveValue("2027-01-05");
  });

  it("displays completeness badge based on isComplete prop", () => {
    const { rerender } = render(<OactReviewSection {...defaultProps} />);
    expect(screen.getByText("Incomplete")).toBeInTheDocument();

    rerender(<OactReviewSection {...defaultProps} isComplete={true} />);
    expect(screen.getByText("Complete")).toBeInTheDocument();
  });

  it("disables the date when isReadonly is true", () => {
    render(<OactReviewSection {...defaultProps} isReadonly={true} />);
    expect(screen.getByTestId("datepicker-oact-certification-date")).toBeDisabled();
  });
});
