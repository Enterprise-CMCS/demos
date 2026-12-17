import { afterEach, describe, expect, it, vi } from "vitest";
import { waitFor } from "@testing-library/react";
import { Workbook, Row, Column, Cell } from "documonster/excel";
import { downloadCsv, downloadExcel } from "./exportExcel";

const readBlobAsArrayBuffer = (blob: Blob): Promise<ArrayBuffer> =>
  new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });

const readBlobAsText = (blob: Blob): Promise<string> =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("downloadExcel", () => {
  it("downloads a real workbook and preserves formula-like values as text", async () => {
    const createObjectURL = vi.fn<(blob: Blob) => string>(() => "blob:excel-export");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", {
      createObjectURL,
      revokeObjectURL,
    });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const rows = [
      { label: '=HYPERLINK("https://example.com","link")', count: 3 },
      { label: "+1+1", count: 2 },
      { label: "@SUM(A1)", count: 1 },
    ];

    await downloadExcel({
      filename: "types.xlsx",
      sheetName: "Custom Sheet",
      rows,
      columns: [
        { header: "Count", value: (row) => row.count, dataType: "integer" },
        { header: "Label", value: (row) => row.label, dataType: "text" },
      ],
    });

    const link = click.mock.instances[0] as HTMLAnchorElement;
    expect(link.download).toBe("types.xlsx");
    expect(link.href).toBe("blob:excel-export");
    expect(document.body.contains(link)).toBe(false);
    const blob = createObjectURL.mock.calls[0][0] as Blob;
    expect(blob.type).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    const bytes = await readBlobAsArrayBuffer(blob);
    const workbook = Workbook.create();
    await Workbook.read(workbook, new Uint8Array(bytes));
    const sheet = Workbook.getWorksheet(workbook, "Custom Sheet")!;
    expect([1, 2, 3, 4].map((index) => Row.getValues(sheet, index))).toEqual([
      ["Count", "Label"],
      [3, '=HYPERLINK("https://example.com","link")'],
      [2, "+1+1"],
      [1, "@SUM(A1)"],
    ]);
    expect(Cell.getFont(sheet, "A1")?.bold).toBe(true);
    expect(Cell.getFont(sheet, "B1")?.bold).toBe(true);
    expect(Cell.getFont(sheet, "A2")?.bold).not.toBe(true);
    expect(Column.getWidth(sheet, 1)).toBeGreaterThan(5);
    expect(Column.getWidth(sheet, 2)).toBeGreaterThan(Column.getWidth(sheet, 1)!);
    await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith("blob:excel-export"), {
      timeout: 2000,
    });
  });

  it("preserves native Excel dates and text-formatted IDs", async () => {
    const createObjectURL = vi.fn<(blob: Blob) => string>(() => "blob:excel-typed");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    await downloadExcel({
      filename: "typed.xlsx",
      sheetName: "Typed",
      rows: [{ demoId: "00123", effectiveDate: "2025-07-04" }],
      columns: [
        { header: "Demo ID", value: (row) => row.demoId, dataType: "text" },
        { header: "Effective Date", value: (row) => row.effectiveDate, dataType: "date" },
      ],
    });

    const blob = createObjectURL.mock.calls[0][0] as Blob;
    const bytes = await readBlobAsArrayBuffer(blob);
    const workbook = Workbook.create();
    await Workbook.read(workbook, new Uint8Array(bytes));
    const sheet = Workbook.getWorksheet(workbook, "Typed")!;
    expect(Cell.getValue(sheet, "A2")).toBe("00123");
    expect(Cell.getNumFmt(sheet, "A2")).toBe("@");
    expect(Cell.getDateParts(sheet, "B2")).toMatchObject({ year: 2025, month: 7, day: 4 });
    expect(Cell.getNumFmt(sheet, "B2")).toBe("mm/dd/yyyy");
  });
});

describe("downloadCsv", () => {
  it("downloads UTF-8 CSV with ISO dates, integers, and formula escaping", async () => {
    const createObjectURL = vi.fn<(blob: Blob) => string>(() => "blob:csv-export");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    downloadCsv({
      filename: "records.csv",
      rows: [
        { id: "00123", count: 5, effectiveDate: "07/04/2025", note: "=SUM(A1:A2)" },
      ],
      columns: [
        { header: "ID", value: (row) => row.id, dataType: "text" },
        { header: "Count", value: (row) => row.count, dataType: "integer" },
        { header: "Effective Date", value: (row) => row.effectiveDate, dataType: "date" },
        { header: "Note", value: (row) => row.note, dataType: "text" },
      ],
    });

    const link = click.mock.instances[0] as HTMLAnchorElement;
    expect(link.download).toBe("records.csv");
    expect(link.href).toBe("blob:csv-export");
    expect(document.body.contains(link)).toBe(false);
    const blob = createObjectURL.mock.calls[0][0] as Blob;
    expect(blob.type).toBe("text/csv;charset=utf-8");
    const text = await readBlobAsText(blob);
    expect(text.trim().split(/\r?\n/)).toEqual([
      "ID,Count,Effective Date,Note",
      "00123,5,2025-07-04,'=SUM(A1:A2)",
    ]);
  });
});
