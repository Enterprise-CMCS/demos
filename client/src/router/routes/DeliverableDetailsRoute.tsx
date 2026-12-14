import React from "react";
import { useParams } from "react-router-dom";
import { DeliverableDetailsManagementPage } from "pages/deliverables/DeliverableDetailsManagementPage";

export const DeliverableDetailsRoute = () => {
  const { deliverableId } = useParams<{ deliverableId: string }>();
  if (!deliverableId) {
    throw new Error("Deliverable details route is missing a deliverableId.");
  }

  return <DeliverableDetailsManagementPage deliverableId={deliverableId} />;
};
