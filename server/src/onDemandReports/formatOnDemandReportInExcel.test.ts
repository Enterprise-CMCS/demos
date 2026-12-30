import { describe, it, expect, vi, beforeEach } from "vitest";
import { TZDate } from "@date-fns/tz";
import { Cell, Column, Row, Workbook } from "documonster/excel";

import type { OnDemandReportType } from "../types";
import type { OnDemandReportConfiguration } from "./configs/onDemandReportConfigTypes";
import type { ReportMetadata } from "./formatOnDemandReportInExcel";

import { formatOnDemandReportInExcel } from "./formatOnDemandReportInExcel";

vi.mock("./configs", () => ({
  getOnDemandReportConfiguration: vi.fn(),
}));

import { getOnDemandReportConfiguration } from "./configs";

describe("formatOnDemandReportInExcel", () => {
  const testReportType: OnDemandReportType = "Basic Test Report";
  const testRequestId = "test-request-id";
  const testReportMetadata: ReportMetadata = {
    requestId: testRequestId,
    requestTimestamp: {
      isEasternTZDate: true,
      easternTZDate: new TZDate(2024, 7, 19, 20, 10, 55, 181, "America/New_York"),
    },
  };

  const mockOnDemandReportConfiguration: Partial<OnDemandReportConfiguration> = {
    excelConfiguration: {
      columns: {
        demoId: { columnName: "Demonstration Number", dataType: "text" },
        notes: { columnName: "Notes", columnWidth: 30 },
        effectiveDate: { columnName: "Effective Date", dataType: "date" },
        amendments: { columnName: "Approved Amendments", dataType: "integer" },
      },
    },
  };

  const testRows = [
    {
      demoId: "00123",
      notes: "First row",
      effectiveDate: "07/04/2025",
      amendments: 3,
    },
    {
      demoId: "11-W-00001/1",
      notes: "Second row",
      effectiveDate: "-",
      amendments: 0,
    },
  ];

  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(getOnDemandReportConfiguration).mockReturnValue(
      mockOnDemandReportConfiguration as never
    );
  });

  it("writes primary and metadata worksheets with typed cells, formatting, and width overrides", async () => {
    const buffer = await formatOnDemandReportInExcel(
      testReportType,
      testRows as never,
      testReportMetadata
    );

    expect(getOnDemandReportConfiguration).toHaveBeenCalledExactlyOnceWith(testReportType);
    expect(Buffer.isBuffer(buffer)).toBe(true);

    const workbook = Workbook.create();
    await Workbook.read(workbook, new Uint8Array(buffer));

    const primarySheet = Workbook.getWorksheet(workbook, testReportType);
    const metadataSheet = Workbook.getWorksheet(workbook, "Report Metadata");
    expect(primarySheet).toBeDefined();
    expect(metadataSheet).toBeDefined();

    // Primary headers
    expect(Row.getValues(primarySheet!, 1)).toEqual([
      "Demonstration Number",
      "Notes",
      "Effective Date",
      "Approved Amendments",
    ]);
    expect(Cell.getFont(primarySheet!, "A1")?.bold).toBe(true);
    expect(Cell.getAlignment(primarySheet!, "A1")?.wrapText).toBe(true);

    // Row 2 typed values, wrapping, height, and width overrides
    expect(Cell.getValue(primarySheet!, "A2")).toBe("00123");
    expect(Cell.getNumFmt(primarySheet!, "A2")).toBe("@");
    expect(Cell.getValue(primarySheet!, "B2")).toBe("First row");
    expect(Cell.getDateParts(primarySheet!, "C2")).toMatchObject({
      year: 2025,
      month: 7,
      day: 4,
    });
    expect(Cell.getNumFmt(primarySheet!, "C2")).toBe("mm/dd/yyyy");
    expect(Cell.getValue(primarySheet!, "D2")).toBe(3);
    expect(Cell.getNumFmt(primarySheet!, "D2")).toBe("0");

    expect(Cell.getAlignment(primarySheet!, "A2")?.wrapText).toBe(true);
    expect(Row.getHeight(primarySheet!, 2)).toBe(12);
    expect(Column.getWidth(primarySheet!, 1)).toBeGreaterThan(10);
    expect(Column.getWidth(primarySheet!, 2)).toBe(30);

    // Row 3 dash sentinel preserved as text
    expect(Cell.getValue(primarySheet!, "A3")).toBe("11-W-00001/1");
    expect(Cell.getNumFmt(primarySheet!, "A3")).toBe("@");
    expect(Cell.getValue(primarySheet!, "C3")).toBe("-");
    expect(Cell.getNumFmt(primarySheet!, "C3")).toBe("@");
    expect(Cell.getValue(primarySheet!, "D3")).toBe(0);
    expect(Cell.getNumFmt(primarySheet!, "D3")).toBe("0");

    // Report Metadata sheet
    expect(Cell.getValue(metadataSheet!, "A1")).toBe("Request Id");
    expect(Cell.getValue(metadataSheet!, "B1")).toBe(testRequestId);
    expect(Cell.getValue(metadataSheet!, "A2")).toBe("Request Timestamp");
    expect(Cell.getValue(metadataSheet!, "B2")).toBe(
      testReportMetadata.requestTimestamp.easternTZDate.toISOString()
    );
    expect(Cell.getNumFmt(metadataSheet!, "B2")).toBe("@");
    expect(Cell.getFont(metadataSheet!, "A1")?.bold).toBe(true);
    expect(Cell.getFont(metadataSheet!, "A2")?.bold).toBe(true);
    expect(Cell.getAlignment(metadataSheet!, "B1")?.horizontal).toBe("right");
    expect(Cell.getAlignment(metadataSheet!, "B2")?.horizontal).toBe("right");
  });
});
