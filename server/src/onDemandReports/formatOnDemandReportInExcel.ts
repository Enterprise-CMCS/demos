import type { EasternTZDate } from "../dateUtilities";
import type { OnDemandReportType } from "../types";
import type { OnDemandReportRow } from "./configs";

import { buildExcelBuffer, type ExportColumn } from "demos-shared-library/export";
import { getOnDemandReportConfiguration } from "./configs";

export type ReportMetadata = {
  requestId: string;
  requestTimestamp: EasternTZDate;
};

export async function formatOnDemandReportInExcel<T extends OnDemandReportType>(
  reportType: T,
  rows: OnDemandReportRow<T>[],
  reportMetadata: ReportMetadata
): Promise<Buffer> {
  const { columns: columnConfig } = getOnDemandReportConfiguration(reportType).excelConfiguration;
  const columns: ExportColumn<OnDemandReportRow<T>>[] = Object.entries(columnConfig).map(
    ([key, spec]) => ({
      header: spec.columnName,
      value: (row) => (row as Record<string, unknown>)[key],
      dataType: spec.dataType ?? "text",
      width: spec.columnWidth,
    })
  );

  const bytes = await buildExcelBuffer({
    sheet: {
      name: reportType,
      rows,
      columns,
      wrapText: true,
      rowHeight: 12,
      autoFitColumns: true,
    },
    extraSheets: [
      {
        name: "Report Metadata",
        rows: [
          { label: "Request Id", value: reportMetadata.requestId, dataType: "text" },
          {
            label: "Request Timestamp",
            value: reportMetadata.requestTimestamp.easternTZDate.toISOString(),
            dataType: "text",
          },
        ],
        boldLabels: true,
        alignValues: "right",
        autoFitColumns: true,
      },
    ],
  });

  return Buffer.from(bytes);
}
