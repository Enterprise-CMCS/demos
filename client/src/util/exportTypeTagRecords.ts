import { TAG_STATUS_LABELS } from "components/badge/TagStatusBadge";
import type { TypeTagAssociatedRecordRow } from "components/table/columns/TypeTagAssociatedRecordsColumns";
import { downloadExcel, type ExportColumn } from "components/table/exportExcel";

export const TYPE_TAG_RECORD_EXPORT_COLUMNS: ExportColumn<TypeTagAssociatedRecordRow>[] = [
  { header: "Type/Tag Name", value: (row) => row.tagName, dataType: "text" },
  { header: "Record Type", value: (row) => row.recordType, dataType: "text" },
  { header: "Related Item Name", value: (row) => row.relatedItemName, dataType: "text" },
  { header: "State/Territory", value: (row) => row.stateName, dataType: "text" },
  { header: "Status", value: (row) => TAG_STATUS_LABELS[row.approvalStatus], dataType: "text" },
  { header: "Project Officer", value: (row) => row.projectOfficerName, dataType: "text" },
  {
    header: "Link",
    value: (row) => new URL(row.href, window.location.origin).href,
    dataType: "text",
  },
];

export const exportTypeTagRecords = (rows: TypeTagAssociatedRecordRow[]): Promise<void> =>
  downloadExcel({
    filename: "type-tag-associated-records.xlsx",
    sheetName: "Associated Records",
    rows,
    columns: TYPE_TAG_RECORD_EXPORT_COLUMNS,
  });
