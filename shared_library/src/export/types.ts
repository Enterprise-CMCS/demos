export type ExportDataType = "text" | "integer" | "number" | "boolean" | "date" | "datetime";

export interface ExportColumn<T> {
  header: string;
  value: (row: T) => unknown;
  dataType?: ExportDataType;
  width?: number;
  numFmt?: string;
}

export interface ExcelSheetOptions<T> {
  name: string;
  rows: readonly T[];
  columns: readonly ExportColumn<T>[];
  headerFontSize?: number;
  wrapText?: boolean;
  rowHeight?: number;
  autoFitColumns?: boolean;
}

export interface KeyValueSheetRow {
  label: string;
  value: unknown;
  dataType?: ExportDataType;
  numFmt?: string;
}

export interface KeyValueSheetOptions {
  name: string;
  rows: readonly KeyValueSheetRow[];
  boldLabels?: boolean;
  alignValues?: "left" | "center" | "right";
  autoFitColumns?: boolean;
}

export interface BuildExcelOptions<T> {
  sheet: ExcelSheetOptions<T>;
  extraSheets?: readonly KeyValueSheetOptions[];
}

export interface BuildCsvOptions<T> {
  rows: readonly T[];
  columns: readonly ExportColumn<T>[];
  bom?: boolean;
  escapeFormulae?: boolean;
}

export interface DateParts {
  year: number;
  month: number;
  day: number;
}

export interface DateTimeParts extends DateParts {
  hours: number;
  minutes: number;
  seconds: number;
  iso: string;
}

export type ExcelCoercedCell =
  | { kind: "empty" }
  | { kind: "value"; value: string | number | boolean; numFmt?: string }
  | { kind: "date"; parts: DateParts; numFmt: string }
  | {
      kind: "datetime";
      parts: {
        year: number;
        month: number;
        day: number;
        hours: number;
        minutes: number;
        seconds: number;
      };
      numFmt: string;
    };
