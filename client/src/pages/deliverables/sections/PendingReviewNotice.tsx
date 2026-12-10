import React from "react";
import { gql, useMutation } from "@apollo/client";
import type { Deliverable, DeliverableAction, PersonType } from "demos-server";
import { Button } from "components/button";
import { InfoIcon } from "components/icons";
import { useToast } from "components/toast";
import { getCurrentUser } from "components/user/UserContext";
import { DELIVERABLE_REVIEW_STARTED_MESSAGE } from "util/messages";
import { GET_DELIVERABLE_DETAILS_QUERY_NAME } from "pages/deliverables/useDeliverableDetails";

export const START_REVIEW_BUTTON_NAME = "button-start-review";
export const DELIVERABLE_REVIEW_NOTICE_NAME = "deliverable-review-notice";

const REVIEW_STARTER_PERSON_TYPES: ReadonlySet<PersonType> = new Set([
  "demos-admin",
  "demos-cms-user",
  "demos-cms-reviewer-user",
]);

export const START_DELIVERABLE_REVIEW_MUTATION = gql`
  mutation StartDeliverableReview($id: ID!) {
    startDeliverableReview(id: $id) {
      id
      status
    }
  }
`;

export const PendingReviewNotice = ({
  deliverableId,
  status,
  deliverableActions,
}: {
  deliverableId: string;
  status: Deliverable["status"];
  deliverableActions: Pick<DeliverableAction, "actionType" | "actionTimestamp" | "userFullName">[];
}) => {
  const { currentUser } = getCurrentUser();
  const { showSuccess, showError } = useToast();
  const [startReviewTrigger, { loading: isSubmitting }] = useMutation(
    START_DELIVERABLE_REVIEW_MUTATION
  );
  const canStartReview =
    REVIEW_STARTER_PERSON_TYPES.has(currentUser.person.personType) && status === "Submitted";

  if (!canStartReview) return null;

  const submitterName =
    [...deliverableActions]
      .filter((action) => action.actionType === "Submitted Deliverable")
      .sort(
        (a, b) => new Date(b.actionTimestamp).getTime() - new Date(a.actionTimestamp).getTime()
      )[0]?.userFullName ?? "State User";

  const handleStartReview = async () => {
    try {
      await startReviewTrigger({
        variables: { id: deliverableId },
        refetchQueries: [GET_DELIVERABLE_DETAILS_QUERY_NAME],
        awaitRefetchQueries: true,
      });
      showSuccess(DELIVERABLE_REVIEW_STARTED_MESSAGE);
    } catch {
      showError("Unable to start deliverable review.");
    }
  };

  return (
    <div
      className="flex items-center gap-2 border border-brand border-l-[6px] rounded-sm bg-white px-1 py-1"
      data-testid={DELIVERABLE_REVIEW_NOTICE_NAME}
    >
      <span className="shrink-0" aria-hidden="true">
        <InfoIcon width="28" height="28" />
      </span>
      <div className="flex-1 leading-2">
        <p className="text-[15px] font-bold text-text-font">Submission pending review</p>
        <p className="text-sm text-text-font">
          {submitterName} has submitted deliverable(s) for review
        </p>
      </div>
      <Button
        type="button"
        size="small"
        name={START_REVIEW_BUTTON_NAME}
        onClick={handleStartReview}
        disabled={isSubmitting}
      >
        Start Review
      </Button>
    </div>
  );
};
