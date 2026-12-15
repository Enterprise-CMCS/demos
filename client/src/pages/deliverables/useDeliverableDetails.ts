import { gql, useQuery } from "@apollo/client";
import type {
  Deliverable,
  DeliverableAction,
  DeliverableExtension,
  Demonstration,
  DocumentType,
  Tag,
} from "demos-server";
import type { DeliverableFileRow } from "pages/deliverables/sections/DeliverableFileTypes";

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

export const useDeliverableDetails = (deliverableId: string) => {
  const { data, loading, error } = useQuery<{
    deliverable: DeliverableDetailsManagementDeliverable | null;
  }>(DELIVERABLE_DETAILS_QUERY, {
    variables: { id: deliverableId },
  });

  return { data, loading, error };
};
