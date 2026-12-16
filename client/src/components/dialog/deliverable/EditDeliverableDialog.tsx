import React, { useState } from "react";
import { gql, useMutation, useQuery } from "@apollo/client";

import { Button } from "components/button";
import { BaseDialog } from "components/dialog/BaseDialog";
import { TextInput } from "components/input";
import { Loading } from "components/loading/Loading";
import { useToast } from "components/toast";
import { DeliverableType, DeliverableStatus, Tag, UpdateDeliverableInput } from "demos-server";
import { format, isBefore, parseISO } from "date-fns";
import { DELIVERABLE_UPDATED_MESSAGE } from "util/messages";
import { formatDateForServer, getTodayEst } from "util/formatDate";

import { CMSOwnerField } from "./fields/CMSOwnerField";
import { DeliverableNameField } from "./fields/DeliverableNameField";
import { DeliverableTypeField } from "./fields/DeliverableTypeField";
import { DemonstrationTypeField } from "./fields/DemonstrationTypeField";
import { SingleDeliverableScheduleType } from "./fields/schedule-type/SingleDeliverableScheduleType";
import { requiresDemonstrationTypes } from "./AddDeliverableSlotDialog";

export const EDIT_DELIVERABLE_DIALOG_TITLE = "Edit Deliverable";
export const EDIT_DELIVERABLE_DIALOG_NAME = "edit-deliverable-dialog";
export const EDIT_DELIVERABLE_SAVE_BUTTON_NAME = "button-edit-deliverable-confirm";
export const EDIT_DELIVERABLE_REASON_FIELD_NAME = "edit-deliverable-reason";
export const DELIVERABLE_UPDATE_FAILED_MESSAGE =
  "Your changes could not be saved due to an unknown problem.";

export const UPDATE_DELIVERABLE_MUTATION = gql`
  mutation UpdateDeliverable($id: ID!, $input: UpdateDeliverableInput!) {
    updateDeliverable(id: $id, input: $input) {
      id
      name
      dueDate
      cmsOwner {
        id
        person {
          id
          fullName
        }
      }
      demonstrationTypes {
        tagName
        approvalStatus
      }
      deliverableActions {
        id
        actionType
        actionTimestamp
        userFullName
        details
      }
    }
  }
`;

export const EDIT_DELIVERABLE_DIALOG_QUERY = gql`
  query EditDeliverableDialog($id: ID!) {
    deliverable(id: $id) {
      id
      name
      deliverableType
      dueDate
      cmsOwner {
        id
      }
      demonstrationTypes {
        tagName
        approvalStatus
      }
      demonstration {
        demonstrationTypes {
          demonstrationTypeName
          approvalStatus
        }
      }
    }
  }
`;

export const NON_EDITABLE_DELIVERABLE_STATUSES: ReadonlySet<DeliverableStatus> = new Set([
  "Accepted",
  "Approved",
  "Received and Filed",
]);

export const isDeliverableEditable = (status: DeliverableStatus): boolean =>
  !NON_EDITABLE_DELIVERABLE_STATUSES.has(status);

export interface EditDeliverableInput {
  id: string;
  name: string;
  deliverableType: DeliverableType;
  cmsOwnerUserId: string;
  dueDate: string;
  demonstrationTypes: string[];
}

export interface EditDeliverableDialogDeliverable {
  id: string;
  name: string;
  deliverableType: DeliverableType;
  dueDate: Date;
  cmsOwner: { id: string };
  demonstrationTypes: Tag[];
}

export interface EditDeliverableFormData {
  name: string;
  cmsOwnerUserId: string;
  dueDate: string;
  demonstrationTypes: string[];
  reasonForChange: string;
}

const toIsoDate = (date: Date): string => format(date, "yyyy-MM-dd");

export const buildInitialFormData = (
  deliverable: EditDeliverableDialogDeliverable
): EditDeliverableFormData => ({
  name: deliverable.name,
  cmsOwnerUserId: deliverable.cmsOwner.id,
  dueDate: toIsoDate(deliverable.dueDate),
  demonstrationTypes: deliverable.demonstrationTypes.map((tag) => tag.tagName),
  reasonForChange: "",
});

export const dueDateChanged = (initialDueDate: string, currentDueDate: string): boolean =>
  initialDueDate !== currentDueDate;

export const formIsValid = (
  initial: EditDeliverableFormData,
  current: EditDeliverableFormData,
  today: string,
  deliverableType: DeliverableType
): boolean => {
  const requiredOk =
    current.name.trim().length > 0 &&
    current.cmsOwnerUserId.length > 0 &&
    (!requiresDemonstrationTypes(deliverableType) || current.demonstrationTypes.length > 0);

  if (!requiredOk) return false;

  if (dueDateChanged(initial.dueDate, current.dueDate)) {
    if (isBefore(current.dueDate, today)) return false;
    return current.reasonForChange.trim().length > 0;
  }

  return true;
};

export const formHasChanges = (
  initial: EditDeliverableFormData,
  current: EditDeliverableFormData
): boolean =>
  initial.name !== current.name ||
  initial.cmsOwnerUserId !== current.cmsOwnerUserId ||
  initial.dueDate !== current.dueDate ||
  initial.demonstrationTypes.length !== current.demonstrationTypes.length ||
  initial.demonstrationTypes.some((type, i) => current.demonstrationTypes[i] !== type) ||
  current.reasonForChange.trim().length > 0;

export interface EditDeliverableDialogProps {
  onClose: () => void;
  deliverableId: string;
  onSave?: (input: EditDeliverableInput, reasonForChange?: string) => Promise<void> | void;
}

type EditDeliverableDialogQueryResult = {
  deliverable: EditDeliverableDialogDeliverable & {
    demonstration: {
      demonstrationTypes: {
        demonstrationTypeName: string;
        approvalStatus: "Approved" | "Unapproved";
      }[];
    };
  };
};

const buildUpdateDeliverableInput = (
  input: EditDeliverableInput,
  reasonForChange?: string
): UpdateDeliverableInput => ({
  name: input.name,
  cmsOwnerUserId: input.cmsOwnerUserId,
  demonstrationTypes: input.demonstrationTypes,
  ...(reasonForChange
    ? {
      dueDate: {
        newDueDate: formatDateForServer(parseISO(input.dueDate)),
        dateChangeNote: reasonForChange,
      },
    }
    : {}),
});

const EditDeliverableForm: React.FC<{
  onClose: () => void;
  deliverable: EditDeliverableDialogDeliverable;
  demonstrationTypeTags: Tag[];
  onSave?: (input: EditDeliverableInput, reasonForChange?: string) => Promise<void> | void;
}> = ({ onClose, deliverable, demonstrationTypeTags, onSave }) => {
  const { showSuccess, showError } = useToast();
  const [updateDeliverable, { loading: isSaving }] = useMutation(UPDATE_DELIVERABLE_MUTATION);

  const initialFormData = buildInitialFormData(deliverable);
  const [formData, setFormData] = useState<EditDeliverableFormData>(initialFormData);
  const [attemptedSubmit, setAttemptedSubmit] = useState(false);

  const today = getTodayEst();
  const dueDateWasChanged = dueDateChanged(initialFormData.dueDate, formData.dueDate);
  const isFormValid = formIsValid(initialFormData, formData, today, deliverable.deliverableType);
  const hasChanges = formHasChanges(initialFormData, formData);

  const reasonInvalid =
    attemptedSubmit && dueDateWasChanged && formData.reasonForChange.trim().length === 0;

  const handleSave = async () => {
    setAttemptedSubmit(true);
    if (!isFormValid || isSaving) return;

    const input = {
      id: deliverable.id,
      name: formData.name.trim(),
      deliverableType: deliverable.deliverableType,
      cmsOwnerUserId: formData.cmsOwnerUserId,
      dueDate: formData.dueDate,
      demonstrationTypes: formData.demonstrationTypes,
    };
    const reasonForChange = dueDateWasChanged ? formData.reasonForChange.trim() : undefined;

    try {
      if (onSave) {
        await onSave(input, reasonForChange);
      } else {
        await updateDeliverable({
          variables: {
            id: input.id,
            input: buildUpdateDeliverableInput(input, reasonForChange),
          },
        });
      }

      showSuccess(DELIVERABLE_UPDATED_MESSAGE);
      onClose();
    } catch {
      showError(DELIVERABLE_UPDATE_FAILED_MESSAGE);
    }
  };

  return (
    <BaseDialog
      name={EDIT_DELIVERABLE_DIALOG_NAME}
      title={EDIT_DELIVERABLE_DIALOG_TITLE}
      onClose={onClose}
      dialogHasChanges={hasChanges}
      maxWidthClass="max-w-[960px]"
      actionButton={
        <Button
          name={EDIT_DELIVERABLE_SAVE_BUTTON_NAME}
          onClick={handleSave}
          disabled={!isFormValid || isSaving || !hasChanges}
        >
          {isSaving ? "Saving..." : "Save Changes"}
        </Button>
      }
    >
      <div className="flex flex-col gap-sm">
        <div className="grid grid-cols-2 gap-sm">
          <DeliverableTypeField
            value={deliverable.deliverableType}
            onSelect={() => {}}
            isDisabled
          />
          <SingleDeliverableScheduleType
            value={formData.dueDate}
            onChange={(dueDate) => setFormData((prev) => ({ ...prev, dueDate }))}
          />
        </div>
        <DeliverableNameField
          value={formData.name}
          onChange={(name) => setFormData((prev) => ({ ...prev, name }))}
        />
        <div className="grid grid-cols-2 gap-sm">
          <CMSOwnerField
            value={formData.cmsOwnerUserId}
            onSelect={(cmsOwnerId) =>
              setFormData((prev) => ({ ...prev, cmsOwnerUserId: cmsOwnerId }))
            }
          />
          <DemonstrationTypeField
            demonstrationTypeTags={demonstrationTypeTags}
            selectedValues={formData.demonstrationTypes}
            onSelect={(selectedTypes) =>
              setFormData((prev) => ({ ...prev, demonstrationTypes: selectedTypes }))
            }
            isRequired={requiresDemonstrationTypes(deliverable.deliverableType)}
          />
        </div>
        {dueDateWasChanged && (
          <TextInput
            name={EDIT_DELIVERABLE_REASON_FIELD_NAME}
            label="Reason for Change"
            isRequired
            placeholder="Provide a reason for changing the due date"
            value={formData.reasonForChange}
            onChange={(event) =>
              setFormData((prev) => ({ ...prev, reasonForChange: event.target.value }))
            }
            getValidationMessage={(value) =>
              reasonInvalid && value.trim() === ""
                ? "Reason for Change is required when the due date is modified."
                : ""
            }
          />
        )}
      </div>
    </BaseDialog>
  );
};

export const EditDeliverableDialog: React.FC<EditDeliverableDialogProps> = ({
  onClose,
  deliverableId,
  onSave,
}) => {
  const { data, loading, error } = useQuery<EditDeliverableDialogQueryResult>(
    EDIT_DELIVERABLE_DIALOG_QUERY,
    { variables: { id: deliverableId } }
  );
  const deliverable = data?.deliverable;

  return (
    <>
      {loading && <Loading />}
      {error && <div>Error loading deliverable data.</div>}
      {deliverable && (
        <EditDeliverableForm
          onClose={onClose}
          deliverable={deliverable}
          demonstrationTypeTags={deliverable.demonstration.demonstrationTypes.map(
            (demonstrationType) => ({
              tagName: demonstrationType.demonstrationTypeName,
              approvalStatus: demonstrationType.approvalStatus,
            })
          )}
          onSave={onSave}
        />
      )}
    </>
  );
};
