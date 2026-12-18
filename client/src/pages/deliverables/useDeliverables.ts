import { gql, useQuery } from "@apollo/client";
import type { Role } from "demos-server";
import { getCurrentUser } from "components/user/UserContext";
import type { DeliverableTableRow } from "components/table/tables/DeliverableTable";

export type DeliverablesQueryResult = {
  deliverables: DeliverableTableRow[];
};

type StateUserDeliverablesQueryResult = {
  currentUser?: {
    person: {
      roles: {
        role: Role;
        demonstration: {
          id: string;
          deliverables: DeliverableTableRow[];
        };
      }[];
    };
  } | null;
};

type DeliverablesPageQueryResult = DeliverablesQueryResult | StateUserDeliverablesQueryResult;

const DELIVERABLE_TABLE_FIELDS_FRAGMENT = gql`
  fragment DeliverableTableFields on Deliverable {
    id
    name
    deliverableType
    status
    dueDate
    latestSubmissionDate
    resubmissionCount
  }
`;

export const DELIVERABLES_PAGE_QUERY = gql`
  ${DELIVERABLE_TABLE_FIELDS_FRAGMENT}
  query GetDeliverablesPage {
    deliverables {
      ...DeliverableTableFields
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
      }
      extensionRequests {
        id
        status
      }
    }
  }
`;

export const STATE_USER_DELIVERABLES_PAGE_QUERY = gql`
  ${DELIVERABLE_TABLE_FIELDS_FRAGMENT}
  query GetStateUserDeliverablesPage {
    currentUser {
      person {
        roles {
          role
          demonstration {
            id
            deliverables {
              ...DeliverableTableFields
              cmsOwner {
                id
              }
              demonstration {
                id
                name
                state {
                  id
                  name
                }
              }
              extensionRequests {
                id
                status
              }
            }
          }
        }
      }
    }
  }
`;

const getCmsDeliverables = (
  data: DeliverablesPageQueryResult | undefined
): DeliverableTableRow[] => (data && "deliverables" in data ? data.deliverables : []);

const getStateUserDeliverables = (
  data: DeliverablesPageQueryResult | undefined
): DeliverableTableRow[] => {
  if (!data || !("currentUser" in data)) {
    return [];
  }

  const deliverables =
    data.currentUser?.person.roles
      .filter((roleAssignment) => roleAssignment.role === "State Point of Contact")
      .flatMap((roleAssignment) => roleAssignment.demonstration.deliverables) ?? [];

  return Array.from(
    new Map(deliverables.map((deliverable) => [deliverable.id, deliverable])).values()
  );
};

export const useDeliverables = () => {
  const { currentUser } = getCurrentUser();
  const isStateUser = currentUser.person.personType === "demos-state-user";
  const query = isStateUser ? STATE_USER_DELIVERABLES_PAGE_QUERY : DELIVERABLES_PAGE_QUERY;
  const { data, loading, error } = useQuery<DeliverablesPageQueryResult>(query);

  return {
    deliverables: isStateUser ? getStateUserDeliverables(data) : getCmsDeliverables(data),
    loading,
    error,
  };
};
