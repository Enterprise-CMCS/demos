import {
  DeliverableTable,
  DeliverablesQueryResult,
} from "components/table/tables/DeliverableTable";
import { getCurrentUser } from "components/user/UserContext";
import { HorizontalSectionTabs, Tab } from "layout/Tabs";
import React from "react";
import type { UserType } from "demos-server";
import { useSessionStorage } from "hooks";
import { Card } from "components/card/Card";
import { Loading } from "components/loading/Loading";
import { useDeliverables } from "./useDeliverables";

const ASSIGNED_DELIVERABLES_EMPTY_ROWS_MESSAGE = "There are no assigned Deliverables at this time";
const MY_DELIVERABLES_EMPTY_ROWS_MESSAGE = "You have no assigned Deliverables at this time";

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

const LoadingOrErrorOrNoData = ({ loading, error }: { loading: boolean; error: unknown }) => {
  if (loading) return <LoadingDeliverables />;
  if (error) return <DeliverablesLoadError />;
  return null;
};

const StateUserDeliverables: React.FC<{ viewMode: UserType }> = ({ viewMode }) => {
  const { deliverables, loading, error } = useDeliverables();

  if (loading || error) {
    return <LoadingOrErrorOrNoData loading={loading} error={error} />;
  }

  return (
    <DeliverableTable
      deliverables={deliverables}
      emptyRowsMessage={ASSIGNED_DELIVERABLES_EMPTY_ROWS_MESSAGE}
      viewMode={viewMode}
    />
  );
};

const CmsDeliverables: React.FC<{ currentUserId: string; viewMode: UserType }> = ({
  currentUserId,
  viewMode,
}) => {
  const { deliverables, loading, error } = useDeliverables();

  if (loading || error) {
    return <LoadingOrErrorOrNoData loading={loading} error={error} />;
  }

  const myDeliverables = deliverables.filter(
    (deliverable) => deliverable.cmsOwner?.id === currentUserId
  );

  return (
    <DeliverablesTabs
      deliverables={deliverables}
      myDeliverables={myDeliverables}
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
