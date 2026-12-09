import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { gql, useApolloClient, useMutation, useQuery } from "@apollo/client";
import {
  Deliverable,
  DeliverableAction,
  DeliverableExtension,
  Demonstration,
  DocumentType,
  PersonType,
  Tag,
} from "demos-server";
import { Loading } from "components/loading/Loading";
import { useToast } from "components/toast";
import { getCurrentUser } from "components/user/UserContext";
import { DELIVERABLE_REVIEW_STARTED_MESSAGE } from "util/messages";
import { isDeliverableEditable } from "components/dialog/deliverable";
import { useDialog } from "components/dialog/DialogContext";
import {
  DELIVERABLES_PAGE_QUERY,
  STATE_USER_DELIVERABLES_PAGE_QUERY,
} from "components/table/tables/DeliverableTable";
import { DEMONSTRATION_DELIVERABLE_TAB } from "pages/DemonstrationDetail/deliverables/DeliverablesTab";
import { CommentBox } from "./sections/comment_box";
import { DeliverableInfoFields } from "./sections/DeliverableInfoFields";
import { ExtensionRequestedNotice } from "./sections/ExtensionRequestedNotice";
import { FileAndHistoryTabs } from "./fileAndHistoryTabs/FileAndHistoryTabs";
import { PendingReviewNotice } from "./sections/PendingReviewNotice";
import { DeliverableButtons } from "./sections/DeliverableButtons";
import type { DeliverableFileRow } from "./sections/DeliverableFileTypes";
import { EditAndDeleteButtonGroup } from "./sections/EditAndDeleteButtonGroup";

export const START_DELIVERABLE_REVIEW_MUTATION = gql`
  mutation StartDeliverableReview($id: ID!) {
    startDeliverableReview(id: $id) {
      id
      status
    }
  }
`;

const REVIEW_STARTER_PERSON_TYPES: ReadonlySet<PersonType> = new Set([
  "demos-admin",
  "demos-cms-user",
  "demos-cms-reviewer-user",
]);

const EXTENSION_REVIEWER_PERSON_TYPES: ReadonlySet<PersonType> = new Set([
  "demos-admin",
  "demos-cms-user",
  "demos-cms-reviewer-user",
]);

// State users only get the Request Extension action; edit/delete is hidden for them.
const EDIT_DELETE_PERSON_TYPES: ReadonlySet<PersonType> = new Set([
  "demos-admin",
  "demos-cms-user",
  "demos-cms-reviewer-user",
]);

// Restricted CMS users reach deliverables from the demonstration detail page, so Back returns there.
const DEMONSTRATION_DELIVERABLES_BACK_PERSON_TYPES: ReadonlySet<PersonType> = new Set([
  "demos-admin",
  "demos-cms-user",
  "demos-cms-reviewer-user",
  "demos-restricted-cms-user",
]);

export const GET_DELIVERABLE_DETAILS_QUERY_NAME = "GetDeliverableDetails";
export const DELIVERABLE_DETAILS_QUERY = gql`
  query ${GET_DELIVERABLE_DETAILS_QUERY_NAME}($id: ID!) {
    deliverable(id: $id) {
      id
      name
      deliverableType
      allowedDocumentTypes
      dueDate
      status
      canBeDeleted
      demonstration {
        id
        name
        expirationPlainDate
        state {
          id
        }
        demonstrationTypes {
          demonstrationTypeName
          approvalStatus
        }
      }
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
      stateDocuments {
        id
        name
        description
        documentType
        createdAt
        owner {
          person {
            fullName
          }
        }
        deliverableSubmissionAction {
          actionTimestamp
        }
      }
      cmsDocuments {
        id
        name
        description
        documentType
        createdAt
        owner {
          person {
            fullName
          }
        }
        deliverableSubmissionAction {
          actionTimestamp
        }
      }
      latestSubmissionDate
      resubmissionCount
      deliverableActions {
        id
        actionType
        actionTimestamp
        userFullName
        details
      }
      extensionRequests {
        id
        status
        reasonCode
        reasonDetails
        initialDueDateAtRequest
        originalDateRequested
        createdAt
      }
    }
  }
`;

export type DeliverableDetailsManagementDeliverable = Pick<
  Deliverable,
  | "id"
  | "deliverableType"
  | "dueDate"
  | "status"
  | "name"
  | "canBeDeleted"
  | "latestSubmissionDate"
  | "resubmissionCount"
> & {
  allowedDocumentTypes: DocumentType[];
  demonstration: Pick<Demonstration, "id" | "name" | "expirationPlainDate"> & {
    state: { id: string; name: string };
    demonstrationTypes: {
      demonstrationTypeName: string;
      approvalStatus: "Approved" | "Unapproved";
    }[];
  };
  cmsOwner: { id: string; person: { id: string; fullName: string } };
  demonstrationTypes: Tag[];
  stateDocuments: DeliverableFileRow[];
  cmsDocuments: DeliverableFileRow[];
  deliverableActions: Pick<
    DeliverableAction,
    "id" | "actionType" | "actionTimestamp" | "userFullName" | "details"
  >[];
  extensionRequests: Pick<
    DeliverableExtension,
    | "id"
    | "status"
    | "reasonCode"
    | "reasonDetails"
    | "initialDueDateAtRequest"
    | "originalDateRequested"
    | "createdAt"
  >[];
};

export const DeliverableDetailsManagementPage: React.FC<{
  deliverableId: string;
}> = ({ deliverableId }) => {
  const { currentUser } = getCurrentUser();
  const { showSuccess, showError } = useToast();
  const {
    showEditDeliverableDialog,
    showRemoveDeliverableDialog,
    showReviewExtensionDeliverableDialog,
  } = useDialog();
  const navigate = useNavigate();
  const client = useApolloClient();
  const [showAdditionalDetails, setShowAdditionalDetails] = useState(false);

  const { data, loading, error } = useQuery<{
    deliverable: DeliverableDetailsManagementDeliverable;
  }>(DELIVERABLE_DETAILS_QUERY, {
    variables: { id: deliverableId },
  });

  const [startReviewTrigger, { loading: startReviewLoading }] = useMutation(
    START_DELIVERABLE_REVIEW_MUTATION
  );

  if (loading) {
    return <Loading />;
  }
  if (error) {
    return <div>Error loading deliverable: {error.message}</div>;
  }
  if (!data?.deliverable) {
    return <div>Deliverable not found.</div>;
  }

  const handleToggleAdditionalDetails = () => {
    setShowAdditionalDetails((currentValue) => !currentValue);
  };

  const handleStartReview = async () => {
    try {
      await startReviewTrigger({
        variables: { id: deliverableId },
        refetchQueries: [{ query: DELIVERABLE_DETAILS_QUERY, variables: { id: deliverableId } }],
        awaitRefetchQueries: true,
      });
      showSuccess(DELIVERABLE_REVIEW_STARTED_MESSAGE);
    } catch (mutationError) {
      console.error(mutationError);
      showError("Unable to start deliverable review.");
    }
  };

  const getDeliverableListPath = () => {
    if (DEMONSTRATION_DELIVERABLES_BACK_PERSON_TYPES.has(currentUser.person.personType)) {
      const demonstrationId = data?.deliverable?.demonstration?.id;
      if (!demonstrationId) {
        throw new Error(
          "Cannot navigate to demonstration deliverables without a demonstration id."
        );
      }
      return `/demonstrations/${demonstrationId}`;
    }

    return "/";
  };

  const handleBack = () => {
    navigate(getDeliverableListPath());
  };

  const handleDeleteDeliverable = () => {
    showRemoveDeliverableDialog([data.deliverable.id], async () => {
      await Promise.all([
        client.query({ query: DELIVERABLES_PAGE_QUERY, fetchPolicy: "network-only" }),
        client.query({ query: STATE_USER_DELIVERABLES_PAGE_QUERY, fetchPolicy: "network-only" }),
        client.query({
          query: DEMONSTRATION_DELIVERABLE_TAB,
          variables: { id: data.deliverable.demonstration?.id },
          fetchPolicy: "network-only",
        }),
      ]);
      navigate(getDeliverableListPath());
    });
  };

  const handleEditDeliverable = () => {
    showEditDeliverableDialog(data.deliverable);
  };

  const canStartReview =
    REVIEW_STARTER_PERSON_TYPES.has(currentUser.person.personType) &&
    data.deliverable.status === "Submitted";
  const isFinalized = !isDeliverableEditable(data.deliverable.status);
  const canEditDelete = EDIT_DELETE_PERSON_TYPES.has(currentUser.person.personType);

  const submitterName =
    [...data.deliverable.deliverableActions]
      .filter((action) => action.actionType === "Submitted Deliverable")
      .sort(
        (a, b) => new Date(b.actionTimestamp).getTime() - new Date(a.actionTimestamp).getTime()
      )[0]?.userFullName ?? "State User";

  const pendingExtensionRequest =
    data.deliverable.extensionRequests.find((e) => e.status === "Requested") ?? null;
  const canReviewExtension =
    EXTENSION_REVIEWER_PERSON_TYPES.has(currentUser.person.personType) &&
    pendingExtensionRequest !== null;

  const requestExtensionActions = data.deliverable.deliverableActions.filter(
    (a) => a.actionType === "Requested Extension"
  );
  const extensionRequesterName =
    requestExtensionActions[requestExtensionActions.length - 1]?.userFullName ?? "State User";

  const handleReviewExtensionRequest = () => {
    if (!pendingExtensionRequest) return;
    const { id, reasonCode, reasonDetails, initialDueDateAtRequest, originalDateRequested } =
      pendingExtensionRequest;
    showReviewExtensionDeliverableDialog({
      id: data.deliverable.id,
      extensionRequest: {
        id,
        reasonCode,
        reasonDetails,
        initialDueDateAtRequest,
        originalDateRequested,
      },
    });
  };

  return (
    <div className="shadow-md bg-white p-[16px] h-full flex flex-col">
      <h1 className="text-[20px] font-bold mb-[24px] text-brand uppercase border-b pb-[8px]">
        DELIVERABLES
      </h1>
      <div className="flex flex-col gap-2 flex-1">
        <div className="flex justify-between items-start">
          <DeliverableInfoFields
            deliverable={data.deliverable}
            onBack={handleBack}
            title={data.deliverable.name}
            showAdditionalDetails={showAdditionalDetails}
            showAdditionalDetailsToggle
            onToggleAdditionalDetails={handleToggleAdditionalDetails}
          />
          <div className="flex items-start gap-2">
            <DeliverableButtons deliverable={data.deliverable} />
            {canEditDelete && (
              <EditAndDeleteButtonGroup
                onDelete={handleDeleteDeliverable}
                onEdit={handleEditDeliverable}
                deleteDisabled={isFinalized || !data.deliverable.canBeDeleted}
                editDisabled={isFinalized}
              />
            )}
          </div>
        </div>
        {canStartReview && (
          <PendingReviewNotice
            submitterName={submitterName}
            onStartReview={handleStartReview}
            isSubmitting={startReviewLoading}
          />
        )}
        {canReviewExtension && (
          <ExtensionRequestedNotice
            requesterName={extensionRequesterName}
            onReviewRequest={handleReviewExtensionRequest}
          />
        )}
        <div className="flex w-full gap-2 flex-1">
          <div className="flex-1">
            <FileAndHistoryTabs deliverable={data.deliverable} />
          </div>
          <div className="self-start">
            <CommentBox deliverableId={data.deliverable.id} />
          </div>
        </div>
      </div>
    </div>
  );
};
