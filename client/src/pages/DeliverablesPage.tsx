import {
  DELIVERABLES_PAGE_QUERY,
  DeliverableTable,
  DeliverablesQueryResult,
  STATE_USER_DELIVERABLES_PAGE_QUERY,
  StateUserDeliverablesQueryResult,
} from "components/table/tables/DeliverableTable";
import { getCurrentUser } from "components/user/UserContext";
import { HorizontalSectionTabs, Tab } from "layout/Tabs";
import React from "react";
import type { UserType } from "demos-server";
import { useSessionStorage } from "hooks";
import { useQuery } from "@apollo/client";
import { Card } from "components/card/Card";
import { Loading } from "components/loading/Loading";

const ASSIGNED_DELIVERABLES_EMPTY_ROWS_MESSAGE = "There are no assigned Deliverables at this time";
const MY_DELIVERABLES_EMPTY_ROWS_MESSAGE = "You have no assigned Deliverables at this time";
const STATE_POINT_OF_CONTACT_ROLE = "State Point of Contact";

const LoadingDeliverables = () => (
  <div className="flex flex-1 items-center justify-center p-4" role="status">
    <Loading />
    <span className="sr-only">Loading deliverables</span>
  </div>
);

const DeliverablesLoadError = () => (
  <div className="p-4 text-red-500" role="alert">
    Error loading deliverables.
  </div>
);

type DeliverablesPageQueryResult = Partial<
  DeliverablesQueryResult & StateUserDeliverablesQueryResult
>;

const getStateUserDeliverables = (
  data: DeliverablesPageQueryResult | undefined
): DeliverablesQueryResult["deliverables"] => {
  const deliverables =
    data?.currentUser?.person.roles
      .filter((roleAssignment) => roleAssignment.role === STATE_POINT_OF_CONTACT_ROLE)
      .flatMap((roleAssignment) => roleAssignment.demonstration.deliverables) ?? [];

  return Array.from(
    new Map(deliverables.map((deliverable) => [deliverable.id, deliverable])).values()
  );
};

const DeliverablesTabs: React.FC<{
  deliverables: DeliverablesQueryResult["deliverables"];
  myDeliverables: DeliverablesQueryResult["deliverables"];
  viewMode: UserType;
}> = ({ deliverables, myDeliverables, viewMode }) => {
  const [storedTab, setStoredTab] = useSessionStorage("selectedDeliverableTab");
  const tabValue = storedTab || "my-deliverables";

  return (
    <HorizontalSectionTabs defaultValue={tabValue} onSelect={setStoredTab}>
      <Tab label={`My Deliverables (${myDeliverables.length})`} value="my-deliverables">
        <DeliverableTable
          deliverables={myDeliverables}
          emptyRowsMessage={MY_DELIVERABLES_EMPTY_ROWS_MESSAGE}
          viewMode={viewMode}
        />
      </Tab>
      <Tab label={`All Deliverables (${deliverables.length})`} value="deliverables">
        <DeliverableTable
          deliverables={deliverables}
          emptyRowsMessage={ASSIGNED_DELIVERABLES_EMPTY_ROWS_MESSAGE}
          viewMode={viewMode}
        />
      </Tab>
    </HorizontalSectionTabs>
  );
};

const LoadingOrErrorOrNoData = ({
  loading,
  error,
  data,
}: {
  loading: boolean;
  error: unknown;
  data: unknown;
}) => {
  if (loading) return <LoadingDeliverables />;
  if (error) return <DeliverablesLoadError />;
  if (!data) return null;
  return null;
};

// NEW WORK

const CmsDeliverables = ({
  currentUserId,
  viewMode,
}: {
  currentUserId: string;
  viewMode: UserType;
}) => {
  const { data, loading, error } = useQuery<DeliverablesQueryResult>(DELIVERABLES_PAGE_QUERY);

  if (loading || error || !data) {
    return <LoadingOrErrorOrNoData loading={loading} error={error} data={data} />;
  }

  const { deliverables } = data;
  const myDeliverables = deliverables.filter(
    (deliverable) => deliverable.cmsOwner.id === currentUserId
  );

  return (
    <DeliverablesTabs
      deliverables={deliverables}
      myDeliverables={myDeliverables}
      viewMode={viewMode}
    />
  );
};
const StateUserDeliverables = ({ viewMode }: { viewMode: UserType }) => {
  const { data, loading, error } = useQuery<StateUserDeliverablesQueryResult>(
    STATE_USER_DELIVERABLES_PAGE_QUERY
  );

  if (loading || error || !data) {
    return <LoadingOrErrorOrNoData loading={loading} error={error} data={data} />;
  }

  const deliverables = getStateUserDeliverables(data);

  return (
    <DeliverableTable
      deliverables={deliverables}
      emptyRowsMessage={ASSIGNED_DELIVERABLES_EMPTY_ROWS_MESSAGE}
      viewMode={viewMode}
    />
  );
};

export const DeliverablesPage: React.FC = () => {
  const { currentUser } = getCurrentUser();
  const viewMode = currentUser.person.personType as UserType;

  return (
    <Card title="Deliverables">
      {viewMode === "demos-state-user" ? (
        <StateUserDeliverables viewMode={viewMode} />
      ) : (
        <CmsDeliverables currentUserId={currentUser.id} viewMode={viewMode} />
      )}
    </Card>
  );
};
