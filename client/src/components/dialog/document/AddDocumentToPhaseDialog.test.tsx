import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { TestProvider } from "test-utils/TestProvider";
import { AddDocumentToPhaseDialog } from "./AddDocumentToPhaseDialog";
import { DocumentType, PhaseName } from "demos-server";
import { DIALOG_CANCEL_BUTTON_NAME } from "components/dialog/BaseDialog";

interface PhaseConfiguration {
  phaseName: PhaseName;
  title: string;
  documentTypes: DocumentType[];
}

const PHASE_CONFIGURATIONS: PhaseConfiguration[] = [
  {
    phaseName: "Application Intake",
    title: "Add State Application",
    documentTypes: ["State Application", "General File"],
  },
  {
    phaseName: "Completeness",
    title: "Add Completeness Document",
    documentTypes: [
      "Application Completeness Letter",
      "General File",
      "Internal Completeness Review Form",
    ],
  },
  {
    phaseName: "Concept",
    title: "Pre-Submission Document",
    documentTypes: ["Pre-Submission", "General File"],
  },
  {
    phaseName: "Federal Comment",
    title: "Add Federal Comment Document",
    documentTypes: ["Federal Comment Internal Analysis Document", "General File"],
  },
  {
    phaseName: "SDG Preparation",
    title: "Add Draft Document",
    documentTypes: ["General File"],
  },
];

const renderDialog = (
  props: React.ComponentProps<typeof AddDocumentToPhaseDialog>
) =>
  render(
    <TestProvider>
      <AddDocumentToPhaseDialog {...props} />
    </TestProvider>
  );

describe.each(PHASE_CONFIGURATIONS)(
  "$phaseName document upload dialog",
  ({ phaseName, title, documentTypes }) => {
    it("renders the correct title and document type options", async () => {
      renderDialog({
        applicationId: "test-application-id",
        onClose: () => {},
        phaseName,
        titleOverride: title,
        documentTypeSubset: documentTypes,
        onSubmit: undefined, // Remove this line; AddDocumentToPhaseDialog owns onSubmit.
      } as React.ComponentProps<typeof AddDocumentToPhaseDialog>);

      expect(screen.getByText(title)).toBeInTheDocument();

      const documentTypeInput = screen.getByRole("combobox", { name: "*Document Type" });
      expect(documentTypeInput).toHaveValue(documentTypes[0]);

      expect(screen.getByText("Drop file(s) to upload")).toBeInTheDocument();
      expect(screen.getByText("Select File(s)")).toBeInTheDocument();
      expect(screen.getByLabelText("*Document Title")).toBeInTheDocument();
      expect(screen.getByText("Document Description")).toBeInTheDocument();
      expect(screen.getByText("Document Type")).toBeInTheDocument();
      expect(screen.getByTestId("input-file")).toBeInTheDocument();
      expect(screen.getByTestId(DIALOG_CANCEL_BUTTON_NAME)).toBeInTheDocument();
    });
  }
);
