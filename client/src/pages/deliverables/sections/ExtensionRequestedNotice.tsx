import React from "react";
import type { DeliverableAction, DeliverableExtension, PersonType } from "demos-server";
import { Button } from "components/button";
import { WarningIcon } from "components/icons";
import { useDialog } from "components/dialog/DialogContext";
import { getCurrentUser } from "components/user/UserContext";

export const REVIEW_EXTENSION_REQUEST_BUTTON_NAME = "button-review-extension-request";
export const EXTENSION_REQUESTED_NOTICE_NAME = "extension-requested-notice";

const EXTENSION_REVIEWER_PERSON_TYPES: ReadonlySet<PersonType> = new Set([
  "demos-admin",
  "demos-cms-user",
  "demos-cms-reviewer-user",
]);

type DeliverableExtensionRequest = Pick<
  DeliverableExtension,
  | "id"
  | "status"
  | "reasonCode"
  | "reasonDetails"
  | "initialDueDateAtRequest"
  | "originalDateRequested"
>;

type ExtensionDeliverableAction = Pick<DeliverableAction, "actionType" | "userFullName">;

export const ExtensionRequestedNotice = ({
  deliverableId,
  extensionRequests,
  deliverableActions,
}: {
  deliverableId: string;
  extensionRequests: DeliverableExtensionRequest[];
  deliverableActions: ExtensionDeliverableAction[];
}) => {
  const { showReviewExtensionDeliverableDialog } = useDialog();
  const { currentUser } = getCurrentUser();
  const pendingExtensionRequest = extensionRequests.find(
    (extensionRequest) => extensionRequest.status === "Requested"
  );
  const canReviewExtension =
    EXTENSION_REVIEWER_PERSON_TYPES.has(currentUser.person.personType) &&
    pendingExtensionRequest !== undefined;

  if (!canReviewExtension || !pendingExtensionRequest) return null;

  const requestExtensionActions = deliverableActions.filter(
    (action) => action.actionType === "Requested Extension"
  );
  const requesterName =
    requestExtensionActions[requestExtensionActions.length - 1]?.userFullName ?? "State User";

  const handleReviewRequest = () => {
    showReviewExtensionDeliverableDialog({
      id: deliverableId,
      extensionRequest: {
        id: pendingExtensionRequest.id,
        reasonCode: pendingExtensionRequest.reasonCode,
        reasonDetails: pendingExtensionRequest.reasonDetails,
        initialDueDateAtRequest: pendingExtensionRequest.initialDueDateAtRequest,
        originalDateRequested: pendingExtensionRequest.originalDateRequested,
      },
    });
  };

  return (
    <div
      className="flex items-center gap-2 border border-border-alert border-l-[6px] rounded-sm bg-white px-1 py-1"
      data-testid={EXTENSION_REQUESTED_NOTICE_NAME}
    >
      <span className="shrink-0" aria-hidden="true">
        <WarningIcon width="28" height="28" />
      </span>
      <div className="flex-1 leading-2">
        <p className="text-[15px] font-bold text-text-font">Extension Requested</p>
        <p className="text-sm text-text-font">
          {requesterName} has requested an extension on this deliverable.
        </p>
      </div>
      <Button
        type="button"
        size="small"
        name={REVIEW_EXTENSION_REQUEST_BUTTON_NAME}
        onClick={handleReviewRequest}
      >
        Review Request
      </Button>
    </div>
  );
};
