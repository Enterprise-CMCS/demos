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
    expect(screen.getByText("OACT Review")).toBeInTheDocument();
  });

  it("displays the description text", () => {
    render(<OactReviewSection {...defaultProps} />);
    expect(
      screen.getByText("Review OACT certification assignment and status.")
    ).toBeInTheDocument();
  });

  it("sets the OACT Certification Date on the section form data when changed", () => {
    render(<OactReviewSection {...defaultProps} />);

    fireEvent.change(screen.getByTestId("datepicker-oact-certification-date"), {
      target: { value: "2027-01-05" },
    });

    expect(mockSetSectionFormData).toHaveBeenCalledWith({
      dates: {
        "OACT Certification Date": "2027-01-05",
      },
    });
  });

  it("displays completeness badge based on isComplete prop", () => {
    const { rerender } = render(<OactReviewSection {...defaultProps} />);
    expect(screen.getByText("Incomplete")).toBeInTheDocument();

    rerender(<OactReviewSection {...defaultProps} isComplete={true} />);
    expect(screen.getByText("Complete")).toBeInTheDocument();
  });
});
