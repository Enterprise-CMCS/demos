import { describe, expect, it } from "vitest";
import { validateExportDocumentsInput } from "./validateExportDocumentsInput";

const failsWith = (...originalMessages: string[]) =>
  expect.objectContaining({
    extensions: { code: "EXPORT_DOCUMENTS_VALIDATION_FAILED", originalMessages },
  });

describe("validateExportDocumentsInput", () => {
  it("accepts a file name and deliverables that all exist", () => {
    expect(() =>
      validateExportDocumentsInput("Archive", ["a", "b"], [{ id: "a" }, { id: "b" }])
    ).not.toThrow();
  });

  it("reports every problem at once", () => {
    expect(() => validateExportDocumentsInput("", [], [])).toThrow(
      failsWith(
        "File name must not be empty or only whitespace.",
        "At least one deliverable is required to generate a document export."
      )
    );
  });

  it("names the deliverables that are missing or deleted", () => {
    expect(() =>
      validateExportDocumentsInput("Archive", ["a", "b", "c"], [{ id: "a" }])
    ).toThrow(failsWith("Deliverables not found or deleted: b, c."));
  });
});
