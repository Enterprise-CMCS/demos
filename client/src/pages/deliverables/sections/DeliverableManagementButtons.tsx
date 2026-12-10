import React, { useEffect, useState } from "react";
import { gql, useApolloClient, useLazyQuery } from "@apollo/client";
import { Deliverable, PersonType } from "demos-server";
import { CircleButton, SecondaryButton } from "components/button";
import { canRequestExtension, isDeliverableEditable } from "components/dialog/deliverable";
import { useDialog } from "components/dialog/DialogContext";
import { DeleteIcon, EditIcon, EllipsisIcon } from "components/icons";
import {
  DELIVERABLES_PAGE_QUERY,
  STATE_USER_DELIVERABLES_PAGE_QUERY,
} from "components/table/tables/DeliverableTable";
import { getCurrentUser } from "components/user/UserContext";
import { DEMONSTRATION_DELIVERABLE_TAB } from "pages/DemonstrationDetail/deliverables/DeliverablesTab";
import { DeliverableDetailsManagementDeliverable } from "pages/deliverables/DeliverableDetailsManagementPage";

export const DELIVERABLE_BUTTONS_NAME = "deliverable-buttons";
export const REQUEST_EXTENSION_BUTTON_NAME = "button-request-extension";

export const DELIVERABLE_CAN_BE_DELETED_QUERY = gql`
  query GetDeliverableCanBeDeleted($id: ID!) {
    deliverable(id: $id) {
      id
      canBeDeleted
    }
  }
`;

const REQUEST_EXTENSION_PERSON_TYPES: ReadonlySet<PersonType> = new Set([
  "demos-admin",
  "demos-state-user",
]);

const EDIT_DELETE_PERSON_TYPES: ReadonlySet<PersonType> = new Set([
  "demos-admin",
  "demos-cms-user",
  "demos-cms-reviewer-user",
]);

export const DeliverableManagementButtons = ({
  deliverable,
  onDeleted,
}: {
  deliverable: DeliverableDetailsManagementDeliverable;
  onDeleted: () => void;
}) => {
  const { showRequestExtensionDeliverableDialog, showEditDeliverableDialog, showRemoveDeliverableDialog } =
    useDialog();
  const { currentUser } = getCurrentUser();
  const [showButtons, setShowButtons] = useState(true);
  const [eligibilityError, setEligibilityError] = useState("");
  const client = useApolloClient();
  const [loadCanBeDeleted, { data, error, loading }] = useLazyQuery<{
    deliverable: Pick<Deliverable, "id" | "canBeDeleted"> | null;
  }>(DELIVERABLE_CAN_BE_DELETED_QUERY, { fetchPolicy: "no-cache" });
  const canSeeRequestExtension = REQUEST_EXTENSION_PERSON_TYPES.has(currentUser.person.personType);
  const canEditDelete = EDIT_DELETE_PERSON_TYPES.has(currentUser.person.personType);
  const isFinalized = !isDeliverableEditable(deliverable.status);

  useEffect(() => {
    if (!canEditDelete || isFinalized) return;

    setEligibilityError("");
    void loadCanBeDeleted({ variables: { id: deliverable.id } }).catch((queryError: unknown) => {
      setEligibilityError(queryError instanceof Error ? queryError.message : "Unknown error");
    });
  }, [canEditDelete, isFinalized, deliverable.id, loadCanBeDeleted]);

  const handleRequestExtension = () => {
    showRequestExtensionDeliverableDialog({
      id: deliverable.id,
      dueDate: deliverable.dueDate,
    });
  };

  const handleDeleteDeliverable = () => {
    showRemoveDeliverableDialog([deliverable.id], async () => {
      await Promise.all([
        client.query({ query: DELIVERABLES_PAGE_QUERY, fetchPolicy: "network-only" }),
        client.query({ query: STATE_USER_DELIVERABLES_PAGE_QUERY, fetchPolicy: "network-only" }),
        client.query({
          query: DEMONSTRATION_DELIVERABLE_TAB,
          variables: { id: deliverable.demonstration.id },
          fetchPolicy: "network-only",
        }),
      ]);
      onDeleted();
    });
  };

  return (
    <div className="flex items-start gap-2" data-testid={DELIVERABLE_BUTTONS_NAME}>
      {canSeeRequestExtension ? (
        <SecondaryButton
          name={REQUEST_EXTENSION_BUTTON_NAME}
          onClick={handleRequestExtension}
          disabled={!canRequestExtension(deliverable.status, deliverable.extensionRequests)}
        >
          Request Extension
        </SecondaryButton>
      ) : null}
      {canEditDelete && (
        <div className="flex items-center gap-1 mt-0.5">
          {showButtons && (
            <>
              <button
                type="button"
                name="Delete deliverable"
                data-testid="delete-deliverable-button"
                onClick={handleDeleteDeliverable}
                disabled={
                  isFinalized ||
                  loading ||
                  !!error ||
                  !!eligibilityError ||
                  data?.deliverable?.id !== deliverable.id ||
                  !data.deliverable.canBeDeleted
                }
                className="inline-flex cursor-pointer items-center justify-center text-[#CD2026] hover:opacity-80 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:opacity-40"
              >
                <DeleteIcon fill="currentColor" width="18" height="18" />
              </button>
              <button
                type="button"
                name="Edit deliverable"
                data-testid="edit-deliverable-button"
                onClick={() => showEditDeliverableDialog(deliverable)}
                disabled={isFinalized}
                className="inline-flex cursor-pointer items-center justify-center text-action hover:opacity-80 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:opacity-40"
              >
                <EditIcon width="18" height="18" />
              </button>
            </>
          )}
          <CircleButton
            name="Toggle deliverable options"
            data-testid="toggle-deliverable-ellipsis-button"
            size="small"
            onClick={() => setShowButtons((currentValue) => !currentValue)}
          >
            <span
              className={`transform transition-transform duration-200 ease-in-out ${
                showButtons ? "rotate-90" : "rotate-0"
              }`}
            >
              <EllipsisIcon />
            </span>
          </CircleButton>
        </div>
      )}
      {canEditDelete && !isFinalized && (error || eligibilityError) && (
        <div role="alert">
          Error checking whether deliverable can be deleted: {error?.message || eligibilityError}
        </div>
      )}
    </div>
  );
};
