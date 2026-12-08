import { gql, useQuery } from "@apollo/client";
import type { DeliverablesQueryResult } from "components/table/tables/DeliverableTable";

export const useCmsDeliverables = () => {
  const { data, loading, error } = useQuery<DeliverablesQueryResult>(DELIVERABLES_PAGE_QUERY);
  return {
    deliverables: data?.deliverables ?? [],
    loading,
    error,
  };
};

const DELIVERABLE_TABLE_FIELDS_FRAGMENT = gql`
  fragment DeliverableTableFields on Deliverable {
    id
    name
    deliverableType
    status
    dueDate
    cmsOwner {
      id
      person {
        id
        fullName
      }
    }
    demonstration {
      id
      name
      state {
        id
        name
      }
      demonstrationTypes {
        demonstrationTypeName
        approvalStatus
      }
    }
    extensionRequests {
      id
      status
    }
    deliverableActions {
      id
      actionType
      actionTimestamp
    }
  }
`;

export const DELIVERABLES_PAGE_QUERY = gql`
  ${DELIVERABLE_TABLE_FIELDS_FRAGMENT}
  query GetDeliverablesPage {
    deliverables {
      ...DeliverableTableFields
      demonstrationTypes {
        tagName
        approvalStatus
      }
      canBeDeleted
      cmsDocuments {
        id
      }
      stateDocuments {
        id
      }
      publicComments {
        id
      }
      privateComments {
        id
      }
    }
  }
`;
