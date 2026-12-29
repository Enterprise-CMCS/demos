import React, { useState } from "react";
import { Select } from "components/input/select/Select";
import { SecondaryButton } from "components/button";

export const OactAssigneePicker = ({
  isReadonly,
  isRequired,
}: {
  isReadonly: boolean;
  isRequired: boolean;
}) => {
  const [assigneeId, setAssigneeId] = useState("temp");

  // todo during integration story, wait until assignment is possible
  const assigneeOptions = [
    {
      label: "Temp Assignee",
      value: "temp",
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
          isRequired={isRequired}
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
