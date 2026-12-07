import { gql } from "@apollo/client/core";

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
