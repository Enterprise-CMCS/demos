import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { OactCertificationDate } from "./OactCertificationDate";

describe("OactCertificationDate", () => {
  const mockSetCertificationDate = vi.fn();

  const defaultProps = {
    certificationDate: "",
    setCertificationDate: mockSetCertificationDate,
    isRequired: true,
    isReadonly: false,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders the OACT Certification Date picker", () => {
    render(<OactCertificationDate {...defaultProps} />);
    expect(screen.getByText("OACT Certification Date")).toBeInTheDocument();
    expect(screen.getByTestId("datepicker-oact-certification-date")).toBeInTheDocument();
  });

  it("marks the date as required when isRequired is true", () => {
    render(<OactCertificationDate {...defaultProps} />);
    expect(screen.getByTestId("datepicker-oact-certification-date")).toBeRequired();
  });

  it("marks the date as optional when isRequired is false", () => {
    render(<OactCertificationDate {...defaultProps} isRequired={false} />);
    expect(screen.getByTestId("datepicker-oact-certification-date")).not.toBeRequired();
  });

  it("displays an existing date", () => {
    render(<OactCertificationDate {...defaultProps} certificationDate="2027-01-05" />);
    expect(screen.getByTestId("datepicker-oact-certification-date")).toHaveValue("2027-01-05");
  });

  it("calls setCertificationDate with the new date when changed", () => {
    render(<OactCertificationDate {...defaultProps} />);

    fireEvent.change(screen.getByTestId("datepicker-oact-certification-date"), {
      target: { value: "2027-01-05" },
    });

    expect(mockSetCertificationDate).toHaveBeenCalledWith("2027-01-05");
  });

  it("disables the date when isReadonly is true", () => {
    render(<OactCertificationDate {...defaultProps} isReadonly={true} />);
    expect(screen.getByTestId("datepicker-oact-certification-date")).toBeDisabled();
  });
});
