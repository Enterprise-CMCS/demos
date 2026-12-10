import React from "react";
import { useNavigate } from "react-router-dom";
import { gql, useQuery } from "@apollo/client";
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
import { getCurrentUser } from "components/user/UserContext";
import { CommentBox } from "./sections/comment_box";
import { DeliverableInfoFields } from "./sections/DeliverableInfoFields";
import { ExtensionRequestedNotice } from "./sections/ExtensionRequestedNotice";
import { FileAndHistoryTabs } from "./fileAndHistoryTabs/FileAndHistoryTabs";
import { PendingReviewNotice } from "./sections/PendingReviewNotice";
import { DeliverableManagementButtons } from "./sections/DeliverableManagementButtons";
import type { DeliverableFileRow } from "./sections/DeliverableFileTypes";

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
  const navigate = useNavigate();

  const { data, loading, error } = useQuery<{
    deliverable: DeliverableDetailsManagementDeliverable;
  }>(DELIVERABLE_DETAILS_QUERY, {
    variables: { id: deliverableId },
  });

  if (loading) {
    return <Loading />;
  }
  if (error) {
    return <div>Error loading deliverable: {error.message}</div>;
  }
  if (!data?.deliverable) {
    return <div>Deliverable not found.</div>;
  }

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

  return (
    <div className="shadow-md bg-white p-[16px] h-full flex flex-col">
      <h1 className="text-[20px] font-bold mb-[24px] text-brand uppercase border-b pb-[8px]">
        DELIVERABLES
      </h1>
      <div className="flex flex-col gap-2 flex-1">
        <div className="flex justify-between items-start">
          <DeliverableInfoFields
            deliverable={data.deliverable}
            onBack={() => navigate(getDeliverableListPath())}
            title={data.deliverable.name}
          />
          <DeliverableManagementButtons
            deliverable={data.deliverable}
            onDeleted={() => navigate(getDeliverableListPath())}
          />
        </div>
        <PendingReviewNotice
          deliverableId={data.deliverable.id}
          status={data.deliverable.status}
          deliverableActions={data.deliverable.deliverableActions}
        />
        <ExtensionRequestedNotice
          deliverableId={data.deliverable.id}
          extensionRequests={data.deliverable.extensionRequests}
          deliverableActions={data.deliverable.deliverableActions}
        />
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
