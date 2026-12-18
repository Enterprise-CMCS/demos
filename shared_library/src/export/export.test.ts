import { describe, expect, it } from "vitest";
import { Cell, Column, Row, Workbook, Worksheet } from "documonster/excel";
import {
  buildCsvString,
  buildExcelBuffer,
  coerceForCsv,
  coerceForExcel,
  parseDateParts,
  parseDateTimeParts,
  type ExportColumn,
} from "./index.js";

interface SampleRow {
  id: string;
  count: number | string | null;
  amount: number | string | null;
  active: boolean | string | null;
  effectiveDate: Date | string | null;
  updatedAt: Date | string | null;
}

const SAMPLE_COLUMNS: ExportColumn<SampleRow>[] = [
  { header: "ID", value: (row) => row.id, dataType: "text", width: 20 },
  { header: "Count", value: (row) => row.count, dataType: "integer" },
  { header: "Amount", value: (row) => row.amount, dataType: "number", numFmt: "#,##0.00" },
  { header: "Active", value: (row) => row.active, dataType: "boolean" },
  { header: "Effective Date", value: (row) => row.effectiveDate, dataType: "date" },
  { header: "Updated At", value: (row) => row.updatedAt, dataType: "datetime" },
];

describe("date parsers", () => {
  it("parses valid Date, YYYY-MM-DD, MM/DD/YYYY, and ISO timestamps and rejects invalid calendar dates", () => {
    expect(parseDateParts(new Date(Date.UTC(2025, 0, 15)))).toEqual({
      year: 2025,
      month: 1,
      day: 15,
    });
    expect(parseDateParts("2025-03-09")).toEqual({ year: 2025, month: 3, day: 9 });
    expect(parseDateParts("03/09/2025")).toEqual({ year: 2025, month: 3, day: 9 });
    expect(parseDateParts("2025-03-09T14:30:00Z")).toEqual({ year: 2025, month: 3, day: 9 });
    expect(parseDateParts("2025-01-15T22:00:00")).toEqual({ year: 2025, month: 1, day: 16 });
    expect(parseDateParts("2025-02-30")).toBeNull();
    expect(parseDateParts("02/30/2025")).toBeNull();
    expect(parseDateParts("2025-02-30T00:00:00Z")).toBeNull();
    expect(parseDateParts("-")).toBeNull();
    expect(parseDateParts(new Date("invalid"))).toBeNull();
  });

  it("parses valid datetimes and rejects invalid strings", () => {
    expect(parseDateTimeParts("2025-03-09T14:30:45Z")).toEqual({
      year: 2025,
      month: 3,
      day: 9,
      hours: 14,
      minutes: 30,
      seconds: 45,
      iso: "2025-03-09T14:30:45.000Z",
    });
    // Timezone-less timestamps are interpreted in America/New_York (EST -05:00 / EDT -04:00)
    expect(parseDateTimeParts("2025-01-15T14:30:00")).toEqual({
      year: 2025,
      month: 1,
      day: 15,
      hours: 19,
      minutes: 30,
      seconds: 0,
      iso: "2025-01-15T19:30:00.000Z",
    });
    expect(parseDateTimeParts("2025-07-04T14:30:00")).toEqual({
      year: 2025,
      month: 7,
      day: 4,
      hours: 18,
      minutes: 30,
      seconds: 0,
      iso: "2025-07-04T18:30:00.000Z",
    });
    // Nonexistent spring-forward DST gap time is rejected; fall-back fold picks EDT (-04:00)
    expect(parseDateTimeParts("2025-03-09T02:30:00")).toBeNull();
    expect(parseDateTimeParts("2025-11-02T01:30:00")).toEqual({
      year: 2025,
      month: 11,
      day: 2,
      hours: 5,
      minutes: 30,
      seconds: 0,
      iso: "2025-11-02T05:30:00.000Z",
    });
    expect(parseDateTimeParts("2025-03-09T14:30:00-05:00")).toEqual({
      year: 2025,
      month: 3,
      day: 9,
      hours: 19,
      minutes: 30,
      seconds: 0,
      iso: "2025-03-09T19:30:00.000Z",
    });
    expect(parseDateTimeParts("2025-03-09")).toBeNull();
    expect(parseDateTimeParts("not-a-date")).toBeNull();
    expect(parseDateTimeParts("2025-02-30T10:00:00Z")).toBeNull();
  });
});

describe("coerceForExcel & coerceForCsv", () => {
  it("handles empty, sentinel dash, and unparseable values safely", () => {
    expect(coerceForExcel(null, "integer")).toEqual({ kind: "empty" });
    expect(coerceForExcel(undefined, "date")).toEqual({ kind: "empty" });
    expect(coerceForExcel("", "number")).toEqual({ kind: "empty" });
    expect(coerceForExcel("-", "date")).toEqual({ kind: "value", value: "-", numFmt: "@" });
    expect(coerceForExcel("2025-02-30", "date")).toEqual({
      kind: "value",
      value: "2025-02-30",
      numFmt: "@",
    });
    expect(coerceForExcel("12.34", "integer")).toEqual({
      kind: "value",
      value: "12.34",
      numFmt: "@",
    });
    expect(coerceForCsv(null, "date")).toBe("");
    expect(coerceForCsv("-", "date")).toBe("-");
    expect(coerceForCsv("2025-02-30", "date")).toBe("2025-02-30");
  });
});

describe("buildExcelBuffer", () => {
  it("preserves all 6 data types, formatting, overrides, fallbacks, and extraSheets", async () => {
    const rows: SampleRow[] = [
      {
        id: "00123",
        count: "42",
        amount: 1234.5,
        active: "true",
        effectiveDate: "07/04/2025",
        updatedAt: "2025-07-04T15:20:30Z",
      },
      {
        id: "=SUM(A1:A2)",
        count: "-",
        amount: null,
        active: false,
        effectiveDate: "-",
        updatedAt: "2025-02-30T10:00:00Z",
      },
    ];

    const bytes = await buildExcelBuffer({
      sheet: {
        name: "Typed Data",
        rows,
        columns: SAMPLE_COLUMNS,
        headerFontSize: 14,
        wrapText: true,
        rowHeight: 12,
        autoFitColumns: true,
      },
      extraSheets: [
        {
          name: "Report Metadata",
          rows: [
            { label: "Request Id", value: "req-001", dataType: "text" },
            { label: "Generated Date", value: "2025-07-04", dataType: "date" },
          ],
          boldLabels: true,
          alignValues: "right",
          autoFitColumns: true,
        },
      ],
    });

    const workbook = Workbook.create();
    await Workbook.read(workbook, bytes);

    const sheet = Workbook.getWorksheet(workbook, "Typed Data");
    expect(sheet).toBeDefined();

    // Header row styling
    expect(Row.getValues(sheet!, 1)).toEqual([
      "ID",
      "Count",
      "Amount",
      "Active",
      "Effective Date",
      "Updated At",
    ]);
    expect(Cell.getFont(sheet!, "A1")?.bold).toBe(true);
    expect(Cell.getFont(sheet!, "A1")?.size).toBe(14);
    expect(Cell.getAlignment(sheet!, "A1")?.wrapText).toBe(true);

    // Row 2 typed values
    expect(Cell.getValue(sheet!, "A2")).toBe("00123");
    expect(Cell.getNumFmt(sheet!, "A2")).toBe("@");

    expect(Cell.getValue(sheet!, "B2")).toBe(42);
    expect(Cell.getNumFmt(sheet!, "B2")).toBe("0");

    expect(Cell.getValue(sheet!, "C2")).toBe(1234.5);
    expect(Cell.getNumFmt(sheet!, "C2")).toBe("#,##0.00");

    expect(Cell.getValue(sheet!, "D2")).toBe(true);

    expect(Cell.getDateParts(sheet!, "E2")).toMatchObject({ year: 2025, month: 7, day: 4 });
    expect(Cell.getNumFmt(sheet!, "E2")).toBe("mm/dd/yyyy");

    expect(Cell.getDateParts(sheet!, "F2")).toMatchObject({
      year: 2025,
      month: 7,
      day: 4,
      hour: 15,
      minute: 20,
      second: 30,
    });
    expect(Cell.getNumFmt(sheet!, "F2")).toBe("yyyy-mm-dd hh:mm:ss");

    expect(Row.getHeight(sheet!, 2)).toBe(12);
    expect(Cell.getAlignment(sheet!, "A2")?.wrapText).toBe(true);
    expect(Column.getWidth(sheet!, 1)).toBe(20);

    // Row 3 fallbacks & empty cell
    expect(Cell.getValue(sheet!, "A3")).toBe("=SUM(A1:A2)");
    expect(Cell.getNumFmt(sheet!, "A3")).toBe("@");
    expect(Cell.getValue(sheet!, "B3")).toBe("-");
    expect(Cell.getNumFmt(sheet!, "B3")).toBe("@");
    expect(Cell.getValue(sheet!, "C3")).toBeNull();
    expect(Cell.getValue(sheet!, "D3")).toBe(false);
    expect(Cell.getValue(sheet!, "E3")).toBe("-");
    expect(Cell.getNumFmt(sheet!, "E3")).toBe("@");
    expect(Cell.getValue(sheet!, "F3")).toBe("2025-02-30T10:00:00Z");
    expect(Cell.getNumFmt(sheet!, "F3")).toBe("@");

    // Extra metadata sheet
    const metaSheet = Workbook.getWorksheet(workbook, "Report Metadata");
    expect(metaSheet).toBeDefined();
    expect(Cell.getValue(metaSheet!, "A1")).toBe("Request Id");
    expect(Cell.getValue(metaSheet!, "B1")).toBe("req-001");
    expect(Cell.getNumFmt(metaSheet!, "B1")).toBe("@");
    expect(Cell.getFont(metaSheet!, "A1")?.bold).toBe(true);
    expect(Cell.getAlignment(metaSheet!, "B1")?.horizontal).toBe("right");
    expect(Cell.getDateParts(metaSheet!, "B2")).toMatchObject({ year: 2025, month: 7, day: 4 });
  });

  it("preserves all-empty rows including trailing empty rows when row formatting is disabled", async () => {
    const bytes = await buildExcelBuffer({
      sheet: {
        name: "Sparse",
        rows: [
          { a: null, b: "" },
          { a: "x", b: 1 },
          { a: undefined, b: null },
        ],
        columns: [
          { header: "A", value: (row) => row.a, dataType: "text" },
          { header: "B", value: (row) => row.b, dataType: "integer" },
        ],
      },
    });

    const workbook = Workbook.create();
    await Workbook.read(workbook, bytes);
    const sheet = Workbook.getWorksheet(workbook, "Sparse");
    expect(sheet).toBeDefined();
    expect(Worksheet.rowCount(sheet!)).toBe(4);
    expect(Cell.getValue(sheet!, "A2")).toBeNull();
    expect(Row.getHeight(sheet!, 2)).toBeUndefined();
    expect(Cell.getValue(sheet!, "A3")).toBe("x");
    expect(Cell.getValue(sheet!, "B3")).toBe(1);
    expect(Cell.getValue(sheet!, "A4")).toBeNull();
    expect(Row.getHeight(sheet!, 4)).toBeUndefined();
  });
});

describe("buildCsvString", () => {
  it("emits normalized ISO dates, integers, negative numbers, leading-zero IDs, formula escaping, and optional BOM", () => {
    const rows: SampleRow[] = [
      {
        id: "00123",
        count: -7,
        amount: -99.5,
        active: true,
        effectiveDate: "07/04/2025",
        updatedAt: "2025-07-04T15:20:30Z",
      },
      {
        id: "=CMD()",
        count: "-",
        amount: null,
        active: "false",
        effectiveDate: "-",
        updatedAt: "invalid",
      },
    ];

    const csv = buildCsvString({ rows, columns: SAMPLE_COLUMNS });
    const lines = csv.trim().split(/\r?\n/);
    expect(lines).toEqual([
      "ID,Count,Amount,Active,Effective Date,Updated At",
      "00123,-7,-99.5,true,2025-07-04,2025-07-04T15:20:30.000Z",
      "'=CMD(),'-,,false,'-,invalid",
    ]);

    const csvWithBom = buildCsvString({
      rows: [rows[1]!],
      columns: SAMPLE_COLUMNS.slice(0, 2),
      bom: true,
      escapeFormulae: false,
    });
    expect(csvWithBom.startsWith("\uFEFF")).toBe(true);
    expect(csvWithBom.slice(1).trim().split(/\r?\n/)).toEqual(["ID,Count", "=CMD(),-"]);
  });
});
