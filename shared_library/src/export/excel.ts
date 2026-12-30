import { Cell, Column, Row, Workbook, Worksheet } from "documonster/excel";
import { coerceForExcel } from "./coerce.js";
import type { BuildExcelOptions, ExcelCoercedCell } from "./types.js";

function writeCoercedCell(
  ws: Worksheet.Handle,
  row: number,
  col: number,
  coerced: ExcelCoercedCell
): void {
  const addr = { row, col };
  switch (coerced.kind) {
    case "empty":
      return;
    case "date":
      Cell.setDateParts(ws, addr, coerced.parts, "date");
      Cell.setNumFmt(ws, addr, coerced.numFmt);
      return;
    case "datetime":
      Cell.setDateParts(
        ws,
        addr,
        {
          year: coerced.parts.year,
          month: coerced.parts.month,
          day: coerced.parts.day,
          hour: coerced.parts.hours,
          minute: coerced.parts.minutes,
          second: coerced.parts.seconds,
        },
        "dateTime"
      );
      Cell.setNumFmt(ws, addr, coerced.numFmt);
      return;
    case "value":
      Cell.setValue(ws, addr, coerced.value);
      if (coerced.numFmt !== undefined) {
        Cell.setNumFmt(ws, addr, coerced.numFmt);
      }
      return;
  }
}

export async function buildExcelBuffer<T>(options: BuildExcelOptions<T>): Promise<Uint8Array> {
  const { sheet, extraSheets = [] } = options;
  const workbook = Workbook.create();
  const ws = Workbook.addWorksheet(workbook, sheet.name);

  Row.add(
    ws,
    sheet.columns.map((column) => column.header)
  );
  Row.setFont(ws, 1, {
    bold: true,
    ...(sheet.headerFontSize !== undefined ? { size: sheet.headerFontSize } : {}),
  });
  if (sheet.wrapText) {
    Row.setAlignment(ws, 1, { wrapText: true });
  }

  for (let i = 0; i < sheet.rows.length; i++) {
    const rowData = sheet.rows[i] as T;
    const rowIdx = Row.add(ws, []);
    let wroteCell = false;
    for (let j = 0; j < sheet.columns.length; j++) {
      const column = sheet.columns[j];
      if (!column) {
        continue;
      }
      const coerced = coerceForExcel(
        column.value(rowData),
        column.dataType ?? "text",
        column.numFmt
      );
      if (coerced.kind !== "empty") {
        wroteCell = true;
      }
      writeCoercedCell(ws, rowIdx, j + 1, coerced);
    }
    if (sheet.wrapText) {
      Row.setAlignment(ws, rowIdx, { wrapText: true });
    }
    if (sheet.rowHeight !== undefined) {
      Row.setHeight(ws, rowIdx, sheet.rowHeight);
    } else if (!wroteCell && !sheet.wrapText && sheet.columns.length > 0) {
      Cell.setNumFmt(ws, { row: rowIdx, col: 1 }, "@");
    }
  }

  if (sheet.autoFitColumns !== false) {
    Worksheet.autoFitColumns(ws);
  }

  for (let j = 0; j < sheet.columns.length; j++) {
    const column = sheet.columns[j];
    if (column?.width !== undefined) {
      Column.setWidth(ws, j + 1, column.width);
    }
  }

  for (const extraSheet of extraSheets) {
    const extraWs = Workbook.addWorksheet(workbook, extraSheet.name);
    for (let i = 0; i < extraSheet.rows.length; i++) {
      const kvRow = extraSheet.rows[i];
      if (!kvRow) {
        continue;
      }
      const rowIdx = i + 1;
      Cell.setValue(extraWs, { row: rowIdx, col: 1 }, kvRow.label);
      const coerced = coerceForExcel(kvRow.value, kvRow.dataType ?? "text", kvRow.numFmt);
      writeCoercedCell(extraWs, rowIdx, 2, coerced);
    }
    if (extraSheet.boldLabels) {
      Column.setFont(extraWs, 1, { bold: true });
    }
    if (extraSheet.alignValues) {
      Column.setAlignment(extraWs, 2, { horizontal: extraSheet.alignValues });
    }
    if (extraSheet.autoFitColumns !== false) {
      Worksheet.autoFitColumns(extraWs);
    }
  }

  return new Uint8Array(await Workbook.toBuffer(workbook));
}
