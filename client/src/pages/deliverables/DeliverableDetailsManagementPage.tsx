import React from "react";
import { useNavigate } from "react-router-dom";
import type { PersonType } from "demos-server";
import { Loading } from "components/loading/Loading";
import { getCurrentUser } from "components/user/UserContext";
import { useDeliverableDetails } from "pages/deliverables/useDeliverableDetails";
import { CommentBox } from "pages/deliverables/sections/comment_box";
import { DeliverableInfoFields } from "pages/deliverables/sections/DeliverableInfoFields";
import { ExtensionRequestedNotice } from "pages/deliverables/sections/ExtensionRequestedNotice";
import { FileAndHistoryTabs } from "pages/deliverables/fileAndHistoryTabs/FileAndHistoryTabs";
import { PendingReviewNotice } from "pages/deliverables/sections/PendingReviewNotice";
import { DeliverableManagementButtons } from "pages/deliverables/sections/DeliverableManagementButtons";

// Restricted CMS users reach deliverables from the demonstration detail page, so Back returns there.
const DEMONSTRATION_DELIVERABLES_BACK_PERSON_TYPES: ReadonlySet<PersonType> = new Set([
  "demos-admin",
  "demos-cms-user",
  "demos-cms-reviewer-user",
  "demos-restricted-cms-user",
]);

export const DeliverableDetailsManagementPage: React.FC<{
  deliverableId: string;
}> = ({ deliverableId }) => {
  const { currentUser } = getCurrentUser();
  const navigate = useNavigate();

  const { data, loading, error } = useDeliverableDetails(deliverableId);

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
