import React, { createContext, useContext, useState } from "react";
import { DocumentNode } from "@apollo/client";
import {
  DocumentType,
  TagName,
  DemonstrationTypeAssignment,
  Tag,
  Reference,
  ReferenceAgreement,
  Document as ServerDocument,
} from "demos-server";
import { CreateDemonstrationDialog } from "./demonstration/CreateDemonstrationDialog";
import { CreateAmendmentDialog } from "./modification/CreateAmendmentDialog";
import { CreateRenewalDialog } from "./modification/CreateRenewalDialog";
import { EditDemonstrationDialog } from "./demonstration";
import { ExistingContactType, ManageContactsDialog } from "./ManageContactsDialog";
import {
  AddDocumentToApplicationDialog,
  AddDocumentToDeliverableDialog,
  AddDocumentToPhaseDialog,
  EditApplicationDocumentDialog,
  EditDeliverableCmsDocumentDialog,
  EditDeliverableStateDocumentDialog,
  RemoveApplicationDocumentsDialog,
  RemoveDeliverableCmsDocumentsDialog,
  RemoveDeliverableStateDocumentsDialog,
} from "./document";
import { DeclareIncompleteDialog, DeclareIncompleteForm } from "./DeclareIncompleteDialog";
import { ApplyDemonstrationTypesDialog } from "./DemonstrationTypes/ApplyDemonstrationTypesDialog";
import { CreateTypeTagDialog } from "./typeTag/CreateTypeTagDialog";
import { ApplyTagsDialog } from "./ApplyTagsDialog";
import { RemoveDemonstrationTypesDialog } from "./DemonstrationTypes/RemoveDemonstrationTypesDialog";
import { EditDemonstrationTypeDialog } from "./DemonstrationTypes/EditDemonstrationTypeDialog";
import { UpdateRenewalDialog } from "./modification/EditRenewalDialog";
import { UpdateAmendmentDialog } from "./modification/EditAmendmentDialog";
import { ConfirmApproveDialog } from "./ConfirmApproveDialog";
import { AddDeliverableSlotDialog, RemoveDeliverableDialog } from "./deliverable";
import { EditDeliverableDialog } from "./deliverable/EditDeliverableDialog";
import {
  RequestExtensionDeliverableDialog,
  RequestExtensionDeliverableDialogDeliverable,
} from "./deliverable/RequestExtensionDeliverableDialog";
import { WorkflowApplicationType } from "components/application";
import { AddDeliverableSlotDemonstration } from "./deliverable/AddDeliverableSlotDialog";
import {
  RequestResubmissionDeliverableDialog,
  RequestResubmissionDeliverableDialogDeliverable,
} from "./deliverable/RequestResubmissionDeliverableDialog";
import {
  CompleteReviewDeliverableDialog,
  CompleteReviewDeliverableDialogDeliverable,
} from "./deliverable/CompleteReviewDeliverableDialog";
import {
  ReviewExtensionDeliverableDialog,
  ReviewExtensionDeliverableDialogDeliverable,
} from "./deliverable/ReviewExtensionDeliverableDialog";
import { ReferenceAgreementDialog } from "./referenceAgreement/ReferenceAgreementDialog";
import { AssignStatesDialog, AssignStatesDialogPerson } from "./user/AssignStatesDialog";
import { EditTypeTagDialog } from "./typeTag/EditTypeTagDialog";
import { ApproveTypeTagDialog } from "./typeTag/ApproveTypeTagDialog";
import { DeleteTypeTagDialog } from "./typeTag/DeleteTypeTagDialog";
import { ConfirmSuggestedSparklyTagDialog } from "./ConfirmSuggestedSparklyTagDialog";

import { DEMONSTRATION_DETAIL_QUERY } from "pages/DemonstrationDetail/DemonstrationDetail";
import { GET_WORKFLOW_DEMONSTRATION_QUERY } from "components/application/demonstration/DemonstrationWorkflow";
import {GET_AMENDMENT_WORKFLOW_QUERY, GET_RENEWAL_WORKFLOW_QUERY } from "components/application";

const APPLICATION_INTAKE_DOCUMENT_TYPES: DocumentType[] = [
  "State Application",
  "General File",
];

const COMPLETENESS_DOCUMENT_TYPES: DocumentType[] = [
  "Application Completeness Letter",
  "General File",
  "Internal Completeness Review Form",
];

const CONCEPT_PRE_SUBMISSION_DOCUMENT_TYPES: DocumentType[] = [
  "Pre-Submission",
  "General File",
];

const FEDERAL_COMMENT_DOCUMENT_TYPES: DocumentType[] = [
  "Federal Comment Internal Analysis Document",
  "General File",
];

const SDG_PREPARATION_DOCUMENT_TYPES: DocumentType[] = ["General File"];

type DialogContextType = {
  content: React.ReactNode | null;
  showDialog: (content: React.ReactNode) => void;
  hideDialog: () => void;
};

const DialogContext = createContext<DialogContextType | null>(null);

export const DialogProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [content, setContent] = useState<React.ReactNode | null>(null);

  const showDialog = (dialogContent: React.ReactNode) => setContent(dialogContent);
  const hideDialog = () => setContent(null);

  return (
    <DialogContext.Provider value={{ content, showDialog, hideDialog }}>
      {children}
      {content}
    </DialogContext.Provider>
  );
};

export const useDialog = () => {
  const context = useContext(DialogContext);
  if (!context) throw new Error("useDialog must be used within a DialogProvider");

  const showCreateDemonstrationDialog = () => {
    context.showDialog(<CreateDemonstrationDialog onClose={context.hideDialog} />);
  };

  const showEditDemonstrationDialog = (demonstrationId: string) => {
    context.showDialog(
      <EditDemonstrationDialog demonstrationId={demonstrationId} onClose={context.hideDialog} />
    );
  };

  const showCreateAmendmentDialog = (demonstrationId?: string) => {
    context.showDialog(<CreateAmendmentDialog demonstrationId={demonstrationId} />);
  };

  const showCreateRenewalDialog = (demonstrationId?: string) => {
    context.showDialog(<CreateRenewalDialog demonstrationId={demonstrationId} />);
  };

  const showUpdateRenewalDialog = (renewalId: string, refetchQueries: string[] = []) => {
    context.showDialog(
      <UpdateRenewalDialog renewalId={renewalId} refetchQueries={refetchQueries} />
    );
  };

  const showUpdateAmendmentDialog = (amendmentId: string, refetchQueries: string[] = []) => {
    context.showDialog(
      <UpdateAmendmentDialog amendmentId={amendmentId} refetchQueries={refetchQueries} />
    );
  };

  const showManageContactsDialog = (
    demonstrationId: string,
    stateId: string,
    existingContacts?: ExistingContactType[]
  ) => {
    context.showDialog(
      <ManageContactsDialog
        demonstrationId={demonstrationId}
        stateId={stateId}
        existingContacts={existingContacts}
        onClose={context.hideDialog}
      />
    );
  };

  const showUploadDocumentDialog = (
    applicationId: string,
    onDocumentUploadSucceeded?: () => void,
    documentTypeSubset?: DocumentType[]
  ) => {
    context.showDialog(
      <AddDocumentToApplicationDialog
        onClose={context.hideDialog}
        applicationId={applicationId}
        onDocumentUploadSucceeded={onDocumentUploadSucceeded}
        documentTypeSubset={documentTypeSubset}
      />
    );
  };

  const showEditApplicationDocumentDialog = (
    document: Pick<ServerDocument, "id" | "name" | "description">,
    refetchQueries?: DocumentNode[]
  ) => {
    context.showDialog(
      <EditApplicationDocumentDialog document={document} refetchQueries={refetchQueries} />
    );
  };

  const showEditDeliverableCmsDocumentDialog = (
    document: Pick<ServerDocument, "id" | "name" | "description">,
    refetchQueries?: DocumentNode[]
  ) => {
    context.showDialog(
      <EditDeliverableCmsDocumentDialog document={document} refetchQueries={refetchQueries} />
    );
  };

  const showEditDeliverableStateDocumentDialog = (
    document: Pick<ServerDocument, "id" | "name" | "description">,
    refetchQueries?: DocumentNode[]
  ) => {
    context.showDialog(
      <EditDeliverableStateDocumentDialog document={document} refetchQueries={refetchQueries} />
    );
  };

  const showRemoveApplicationDocumentsDialog = (
    documentIds: string[],
    options: { refetchQueries?: DocumentNode[] } = {}
  ) => {
    context.showDialog(
      <RemoveApplicationDocumentsDialog
        documentIds={documentIds}
        onClose={context.hideDialog}
        refetchQueries={options.refetchQueries}
      />
    );
  };

  const showRemoveDeliverableCmsDocumentsDialog = (
    documentIds: string[],
    options: { refetchQueries?: DocumentNode[] } = {}
  ) => {
    context.showDialog(
      <RemoveDeliverableCmsDocumentsDialog
        documentIds={documentIds}
        onClose={context.hideDialog}
        refetchQueries={options.refetchQueries}
      />
    );
  };

  const showRemoveDeliverableStateDocumentsDialog = (
    documentIds: string[],
    options: { refetchQueries?: DocumentNode[] } = {}
  ) => {
    context.showDialog(
      <RemoveDeliverableStateDocumentsDialog
        documentIds={documentIds}
        onClose={context.hideDialog}
        refetchQueries={options.refetchQueries}
      />
    );
  };

  const showAddDeliverableFileDialog = (args: {
    deliverableId: string;
    applicationId: string;
    isCmsFile: boolean;
    documentTypeSubset?: DocumentType[];
    refetchQueries?: string[];
  }) => {
    context.showDialog(<AddDocumentToDeliverableDialog onClose={context.hideDialog} {...args} />);
  };

  const showApplicationIntakeDocumentUploadDialog = (applicationId: string) => {
    context.showDialog(
      <AddDocumentToPhaseDialog
        onClose={context.hideDialog}
        applicationId={applicationId}
        documentTypeSubset={APPLICATION_INTAKE_DOCUMENT_TYPES}
        titleOverride="Add State Application"
        refetchQueries={[GET_WORKFLOW_DEMONSTRATION_QUERY, DEMONSTRATION_DETAIL_QUERY]}
        phaseName="Application Intake"
      />
    );
  };

  const showCompletenessDocumentUploadDialog = (applicationId: string) => {
    context.showDialog(
      <AddDocumentToPhaseDialog
        applicationId={applicationId}
        onClose={context.hideDialog}
        documentTypeSubset={COMPLETENESS_DOCUMENT_TYPES}
        titleOverride="Add Completeness Document"
        phaseName="Completeness"
        refetchQueries={[
          GET_WORKFLOW_DEMONSTRATION_QUERY,
          GET_AMENDMENT_WORKFLOW_QUERY,
          GET_RENEWAL_WORKFLOW_QUERY,
        ]}
      />
    );
  };

  const showConceptPreSubmissionDocumentUploadDialog = (applicationId: string) => {
    context.showDialog(
      <AddDocumentToPhaseDialog
        applicationId={applicationId}
        onClose={context.hideDialog}
        documentTypeSubset={CONCEPT_PRE_SUBMISSION_DOCUMENT_TYPES}
        titleOverride="Pre-Submission Document"
        refetchQueries={[
          DEMONSTRATION_DETAIL_QUERY,
          GET_WORKFLOW_DEMONSTRATION_QUERY,
          GET_AMENDMENT_WORKFLOW_QUERY,
          GET_RENEWAL_WORKFLOW_QUERY,
        ]}
        phaseName="Concept"
      />
    );
  };

  const showFederalCommentDocumentUploadDialog = (applicationId: string) => {
    context.showDialog(
      <AddDocumentToPhaseDialog
        onClose={context.hideDialog}
        documentTypeSubset={FEDERAL_COMMENT_DOCUMENT_TYPES}
        applicationId={applicationId}
        titleOverride="Add Federal Comment Document"
        refetchQueries={[
          GET_AMENDMENT_WORKFLOW_QUERY,
          GET_RENEWAL_WORKFLOW_QUERY,
          GET_WORKFLOW_DEMONSTRATION_QUERY,
        ]}
        phaseName="Federal Comment"
      />
    );
  };

  const showSdgPreparationDocumentUploadDialog = (applicationId: string) => {
    context.showDialog(
      <AddDocumentToPhaseDialog
        onClose={context.hideDialog}
        documentTypeSubset={SDG_PREPARATION_DOCUMENT_TYPES}
        applicationId={applicationId}
        titleOverride="Add Draft Document"
        refetchQueries={[
          GET_AMENDMENT_WORKFLOW_QUERY,
          GET_RENEWAL_WORKFLOW_QUERY,
          GET_WORKFLOW_DEMONSTRATION_QUERY,
        ]}
        phaseName="SDG Preparation"
      />
    );
  };

  const showDeclareIncompleteDialog = (onConfirm: (form: DeclareIncompleteForm) => void) => {
    context.showDialog(
      <DeclareIncompleteDialog onConfirm={onConfirm} onClose={context.hideDialog} />
    );
  };

  const showApprovalPackageDocumentUploadDialog = (
    applicationId: string,
    documentType: DocumentType
  ) => {
    context.showDialog(
      <AddDocumentToPhaseDialog
        onClose={context.hideDialog}
        applicationId={applicationId}
        documentTypeSubset={[documentType]}
        titleOverride="Add Approval Package Document(s)"
        refetchQueries={[
          GET_WORKFLOW_DEMONSTRATION_QUERY,
          GET_AMENDMENT_WORKFLOW_QUERY,
          GET_RENEWAL_WORKFLOW_QUERY,
        ]}
        phaseName="Approval Package"
      />
    );
  };

  const showApplyDemonstrationTypesDialog = (demonstrationId: string) => {
    context.showDialog(<ApplyDemonstrationTypesDialog demonstrationId={demonstrationId} />);
  };

  const showCreateTypeTagDialog = () => {
    context.showDialog(<CreateTypeTagDialog />);
  };

  const showRemoveDemonstrationTypesDialog = (
    demonstrationId: string,
    demonstrationTypeNames: TagName[]
  ) => {
    context.showDialog(
      <RemoveDemonstrationTypesDialog
        demonstrationId={demonstrationId}
        demonstrationTypeNames={demonstrationTypeNames}
      />
    );
  };

  const showEditDemonstrationTypeDialog = (
    demonstrationId: string,
    demonstrationType: Pick<
      DemonstrationTypeAssignment,
      | "demonstrationTypeName"
      | "status"
      | "effectivePlainDate"
      | "expirationPlainDate"
      | "approvalStatus"
    >
  ) => {
    context.showDialog(
      <EditDemonstrationTypeDialog
        demonstrationId={demonstrationId}
        initialDemonstrationType={demonstrationType}
      />
    );
  };

  const showApplyTagsDialog = (demonstrationId: string, allTags: Tag[], selectedTags: Tag[]) => {
    context.showDialog(
      <ApplyTagsDialog
        demonstrationId={demonstrationId}
        allTags={allTags}
        initiallySelectedTags={selectedTags}
        onClose={context.hideDialog}
      />
    );
  };

  const showConfirmApproveDialog = (
    onConfirm: () => void,
    applicationType: WorkflowApplicationType
  ) => {
    context.showDialog(
      <ConfirmApproveDialog onConfirm={onConfirm} applicationType={applicationType} />
    );
  };

  const showAddDeliverableSlotDialog = (demonstration: AddDeliverableSlotDemonstration) => {
    context.showDialog(
      <AddDeliverableSlotDialog onClose={context.hideDialog} demonstration={demonstration} />
    );
  };

  const showRemoveDeliverableDialog = (deliverableIds: string[], onDeleted?: () => void) => {
    context.showDialog(
      <RemoveDeliverableDialog
        deliverableIds={deliverableIds}
        onClose={context.hideDialog}
        onDeleted={onDeleted}
      />
    );
  };

  const showRequestExtensionDeliverableDialog = (
    deliverable: RequestExtensionDeliverableDialogDeliverable
  ) => {
    context.showDialog(
      <RequestExtensionDeliverableDialog onClose={context.hideDialog} deliverable={deliverable} />
    );
  };

  const showRequestResubmissionDeliverableDialog = (
    deliverable: RequestResubmissionDeliverableDialogDeliverable
  ) => {
    context.showDialog(
      <RequestResubmissionDeliverableDialog
        onClose={context.hideDialog}
        deliverable={deliverable}
      />
    );
  };

  const showCompleteReviewDeliverableDialog = (
    deliverable: CompleteReviewDeliverableDialogDeliverable
  ) => {
    context.showDialog(
      <CompleteReviewDeliverableDialog onClose={context.hideDialog} deliverable={deliverable} />
    );
  };

  const showReviewExtensionDeliverableDialog = (
    deliverable: ReviewExtensionDeliverableDialogDeliverable
  ) => {
    context.showDialog(
      <ReviewExtensionDeliverableDialog onClose={context.hideDialog} deliverable={deliverable} />
    );
  };

  const showEditDeliverableDialog = (deliverableId: string) => {
    context.showDialog(
      <EditDeliverableDialog onClose={context.hideDialog} deliverableId={deliverableId} />
    );
  };

  const showAssignStatesDialog = (person: AssignStatesDialogPerson) => {
    context.showDialog(<AssignStatesDialog person={person} onClose={context.hideDialog} />);
  };

  const showEditTypeTagDialog = (typeTagName: TagName, existingTypeTagNames: TagName[]) => {
    context.showDialog(
      <EditTypeTagDialog
        typeTagName={typeTagName}
        existingTypeTagNames={existingTypeTagNames}
        onClose={context.hideDialog}
      />
    );
  };

  const showApproveTypeTagDialog = (typeTagNames: TagName[]) => {
    context.showDialog(
      <ApproveTypeTagDialog typeTagNames={typeTagNames} onClose={context.hideDialog} />
    );
  };

  const showDeleteTypeTagDialog = (typeTagNames: TagName[]) => {
    context.showDialog(
      <DeleteTypeTagDialog typeTagNames={typeTagNames} onClose={context.hideDialog} />
    );
  };

  const showReferenceAgreementDialog = (
    reference: Pick<Reference, "id"> & {
      agreement: Pick<ReferenceAgreement, "id" | "name" | "createdAt">;
    }
  ) => {
    context.showDialog(<ReferenceAgreementDialog reference={reference} />);
  };

  const showConfirmSuggestedSparklyTagDialog = (args: {
    applicationId: string;
    tagName: TagName;
    onConfirm: (tagName: TagName) => void;
    onRemove: (tagName: TagName) => void;
    isSubmitting?: boolean;
  }) => {
    context.showDialog(<ConfirmSuggestedSparklyTagDialog {...args} onClose={context.hideDialog} />);
  };

  return {
    closeDialog: context.hideDialog,
    showCreateDemonstrationDialog,
    showEditDemonstrationDialog,
    showCreateAmendmentDialog,
    showCreateRenewalDialog,
    showManageContactsDialog,
    showUploadDocumentDialog,
    showEditApplicationDocumentDialog,
    showEditDeliverableCmsDocumentDialog,
    showEditDeliverableStateDocumentDialog,
    showRemoveApplicationDocumentsDialog,
    showRemoveDeliverableCmsDocumentsDialog,
    showRemoveDeliverableStateDocumentsDialog,
    showAddDeliverableFileDialog,
    showApplicationIntakeDocumentUploadDialog,
    showCompletenessDocumentUploadDialog,
    showConceptPreSubmissionDocumentUploadDialog,
    showFederalCommentDocumentUploadDialog,
    showSdgPreparationDocumentUploadDialog,
    showApprovalPackageDocumentUploadDialog,
    showDeclareIncompleteDialog,
    showApplyDemonstrationTypesDialog,
    showCreateTypeTagDialog,
    showApplyTagsDialog,
    showRemoveDemonstrationTypesDialog,
    showEditDemonstrationTypeDialog,
    showUpdateRenewalDialog,
    showUpdateAmendmentDialog,
    showConfirmApproveDialog,
    showAddDeliverableSlotDialog,
    showRemoveDeliverableDialog,
    showEditDeliverableDialog,
    showRequestExtensionDeliverableDialog,
    showRequestResubmissionDeliverableDialog,
    showCompleteReviewDeliverableDialog,
    showReviewExtensionDeliverableDialog,
    showReferenceAgreementDialog,
    showAssignStatesDialog,
    showEditTypeTagDialog,
    showApproveTypeTagDialog,
    showDeleteTypeTagDialog,
    showConfirmSuggestedSparklyTagDialog,
  };
};
