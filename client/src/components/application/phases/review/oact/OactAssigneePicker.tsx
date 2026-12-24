import React, { useState } from "react";
import { Select } from "components/input/select/Select";
import { SecondaryButton } from "components/button";
import { getCurrentUser } from "components/user/UserContext";

export const OactAssigneePicker = ({ isReadonly }: { isReadonly: boolean }) => {
  const { currentUser } = getCurrentUser();
  const [assigneeId, setAssigneeId] = useState(currentUser.person.id);

  // Only the logged-in user is selectable until assignable people are available
  const assigneeOptions = [
    {
      label:
        currentUser.person.fullName ??
        `${currentUser.person.firstName} ${currentUser.person.lastName}`,
      value: currentUser.person.id,
    },
  ];

  return (
    <div className="grid grid-cols-4 items-end gap-1">
      <div className="col-span-3">
        <Select
          id="oact-assignee-select"
          label="Assigned OACT Lead"
          options={assigneeOptions}
          value={assigneeId}
          onSelect={setAssigneeId}
          isDisabled={isReadonly}
        />
      </div>
      <div className="col-span-1">
        <SecondaryButton name="oact-assign-button" size="large" disabled={isReadonly}>
          Assign
        </SecondaryButton>
      </div>
    </div>
  );
};
