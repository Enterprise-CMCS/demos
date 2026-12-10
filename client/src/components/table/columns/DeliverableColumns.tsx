import * as React from "react";
import { createColumnHelper } from "@tanstack/react-table";
import { createDateColumnDef } from "./dateColumn";
import { getColumnBuilder } from "./createColumn";
import {
  DELIVERABLE_STATUSES,
  DELIVERABLE_TYPES,
  STATES_AND_TERRITORIES,
} from "demos-server-constants";
import type { UserType } from "demos-server";
import type { Option } from "components/input/select/Select";

import { SecondaryButton } from "../../button/SecondaryButton";
import type { FormattedDeliverableTableRow } from "../tables/DeliverableTable";

type DeliverableColumnsProps = {
  viewMode: UserType;
  demonstrationNameOptions?: Option[];
  cmsOwnerOptions?: Option[];
  variant?: "deliverables-page" | "demonstration-detail";
  onViewDeliverable?: (deliverableId: string) => void;
};

const { createColumn, createSelectColumn } = getColumnBuilder<FormattedDeliverableTableRow>();

const DETAIL_STATUS_OPTIONS = DELIVERABLE_STATUSES.filter((status) => status !== "Deleted").map(
  (status) => ({
    label: status,
    value: status,
  })
);

const COMBINED_STATUS_OPTIONS = [
  "Upcoming",
  "Upcoming - Extension Requested",
  "Submitted",
  "Submitted - Extension Requested",
  "Past Due",
  "Past Due - Extension Requested",
  "Under CMS Review",
  "Under CMS Review - Extension Requested",
  "Approved",
  "Accepted",
  "Received and Filed",
].map((status) => ({
  label: status,
  value: status,
}));

export function DeliverableColumns({
  viewMode,
  demonstrationNameOptions = [],
  cmsOwnerOptions = [],
  variant = "deliverables-page",
  onViewDeliverable,
}: DeliverableColumnsProps) {
  const columnHelper = createColumnHelper<FormattedDeliverableTableRow>();
  const isDemonstrationDetail = variant === "demonstration-detail";

  const demonstrationNameColumn = createColumn(
    (row) => row.demonstration.name,
    "Demonstration Name",
    {
      id: "demonstration_name",
      filterFn: "arrIncludesSome",
      filterConfig: {
        filterType: "select",
        options: demonstrationNameOptions,
      },
    }
  );

  const deliverableTypeColumn = createColumn((row) => row.deliverableType, "Deliverable Type", {
    id: "deliverableType",
    filterFn: "arrIncludesSome",
    filterConfig: {
      filterType: "select",
      options: DELIVERABLE_TYPES.map((type) => ({ label: type, value: type })),
    },
  });

  const deliverableNameColumn = createColumn((row) => row.name, "Deliverable Name", {
    id: "name",
    filterFn: "includesString",
  });

  const dueDateColumn = createDateColumnDef(columnHelper, "dueDate", "Due Date");

  const submissionDateColumn = createDateColumnDef(
    columnHelper,
    "latestSubmissionDate",
    "Submission Date",
    "-"
  );
  const statusColumn = createColumn((row) => row.combinedStatus, "Status", {
    id: "combinedStatus",
    filterFn: (row, _columnId, filterValue: string[]) => {
      if (filterValue.length === 0) {
        return true;
      }
      return filterValue.includes(row.original.combinedStatusFilter);
    },
    filterConfig: {
      filterType: "select",
      options: isDemonstrationDetail ? DETAIL_STATUS_OPTIONS : COMBINED_STATUS_OPTIONS,
    },
  });
  const viewColumn = columnHelper.display({
    id: "view",
    cell: ({ row }) => {
      const deliverableId = row.original.id;
      const handleClick = () => {
        if (isDemonstrationDetail) {
          onViewDeliverable?.(deliverableId);
          return;
        }
        window.open(`/deliverables/${deliverableId}`, "_blank");
      };
      return (
        <SecondaryButton
          type="button"
          size={isDemonstrationDetail ? "small" : undefined}
          onClick={handleClick}
          name={isDemonstrationDetail ? `view-deliverable-${deliverableId}` : "view-deliverable"}
          aria-label={`View ${row.original.name}`}
        >
          View
        </SecondaryButton>
      );
    },
    enableSorting: false,
  });

  if (isDemonstrationDetail) {
    const detailColumns = [
      deliverableTypeColumn,
      deliverableNameColumn,
      dueDateColumn,
      submissionDateColumn,
      statusColumn,
      viewColumn,
    ];

    if (viewMode === "demos-state-user") {
      return detailColumns;
    }

    if (viewMode === ("demos-restricted-cms-user" satisfies UserType)) {
      // Returns everything except select column
      return [
        ...detailColumns.slice(0, 2),
        createColumn((row) => row.cmsOwner.person.fullName, "CMS Owner", {
          id: "cmsOwner_person_fullName",
          filterFn: "arrIncludesSome",
          filterConfig: {
            filterType: "select",
            options: cmsOwnerOptions,
          },
        }),
        ...detailColumns.slice(2),
      ];
    }

    return [
      createSelectColumn(),
      ...detailColumns.slice(0, 2),
      createColumn((row) => row.cmsOwner.person.fullName, "CMS Owner", {
        id: "cmsOwner_person_fullName",
        filterFn: "arrIncludesSome",
        filterConfig: {
          filterType: "select",
          options: cmsOwnerOptions,
        },
      }),
      ...detailColumns.slice(2),
    ];
  }

  if (viewMode === "demos-state-user") {
    return [
      demonstrationNameColumn,
      deliverableTypeColumn,
      deliverableNameColumn,
      dueDateColumn,
      submissionDateColumn,
      statusColumn,
      viewColumn,
    ];
  }

  if (viewMode === ("demos-restricted-cms-user" satisfies UserType)) {
    // Returns everything except select column
    return [
      createColumn((row) => row.demonstration.state.name, "State/\u200BTerritory", {
        id: "stateId",
        filterFn: "arrIncludesSome",
        filterConfig: {
          filterType: "select",
          options: STATES_AND_TERRITORIES.map((state) => ({
            label: state.name,
            value: state.name,
          })),
        },
      }),
      demonstrationNameColumn,
      deliverableTypeColumn,
      deliverableNameColumn,
      createColumn((row) => row.cmsOwner.person.fullName, "CMS Owner", {
        id: "cmsOwner_person_fullName",
        filterFn: "arrIncludesSome",
        filterConfig: {
          filterType: "select",
          options: cmsOwnerOptions,
        },
      }),
      dueDateColumn,
      submissionDateColumn,
      statusColumn,
      viewColumn,
    ];
  }

  return [
    createSelectColumn(),
    createColumn((row) => row.demonstration.state.name, "State/\u200BTerritory", {
      id: "stateId",
      filterFn: "arrIncludesSome",
      filterConfig: {
        filterType: "select",
        options: STATES_AND_TERRITORIES.map((state) => ({
          label: state.name,
          value: state.name,
        })),
      },
    }),
    demonstrationNameColumn,
    deliverableTypeColumn,
    deliverableNameColumn,
    createColumn((row) => row.cmsOwner.person.fullName, "CMS Owner", {
      id: "cmsOwner_person_fullName",
      filterFn: "arrIncludesSome",
      filterConfig: {
        filterType: "select",
        options: cmsOwnerOptions,
      },
    }),
    dueDateColumn,
    submissionDateColumn,
    statusColumn,
    viewColumn,
  ];
}
