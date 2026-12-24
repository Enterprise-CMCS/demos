import React from "react";
import type { Table as TanstackTable } from "@tanstack/react-table";

import { CircleButton } from "components/index";
import { useDialog } from "components/dialog/DialogContext";
import { isDeliverableEditable } from "components/dialog/deliverable";
import { EditIcon } from "components/icons/Navigation/EditIcon";

import { selectionTooltip } from "./actionTooltips";
import type { FormattedDeliverableTableRow } from "./DeliverableTable";


/**
 * Action buttons for Deliverables Table.
 */
export const DeliverableActionButtons: React.FC<{
  table: TanstackTable<FormattedDeliverableTableRow>;
}> = ({ table }) => {
  const { showEditDeliverableDialog } = useDialog();
  const selectedRows = table.getSelectedRowModel().rows;
  const selectedCount = selectedRows.length;
  const oneSelectedDeliverable = selectedCount === 1 ? selectedRows[0].original : null;
  const selectedIsEditable =
    oneSelectedDeliverable === null || isDeliverableEditable(oneSelectedDeliverable.status);
  const editEnabled = selectedCount === 1 && selectedIsEditable;

  const baseEditTooltip = selectionTooltip({
    action: "Edit",
    nounSingular: "Deliverable",
    selectedCount,
    rule: { kind: "exactly", count: 1 },
  });
  const editTooltip =
    selectedCount === 1 && !selectedIsEditable ? "Select a Deliverable to Edit" : baseEditTooltip;

  return (
    <div className="flex gap-1 ml-4">
      <CircleButton
        name="edit-deliverable"
        aria-label="Edit Deliverable"
        tooltip={editTooltip}
        disabled={!editEnabled}
        onClick={() => {
          if (oneSelectedDeliverable) {
            showEditDeliverableDialog(oneSelectedDeliverable.id);
          }
        }}
      >
        <EditIcon />
      </CircleButton>
    </div>
  );
};
