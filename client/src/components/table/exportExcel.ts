import {
  buildCsvString,
  buildExcelBuffer,
  type ExportColumn,
  type ExportDataType,
} from "demos-shared-library/export";

export type { ExportColumn, ExportDataType };

const triggerBlobDownload = (blob: Blob, filename: string): void => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
};

export const downloadExcel = async <T>({
  filename,
  sheetName,
  rows,
  columns,
}: {
  filename: string;
  sheetName: string;
  rows: readonly T[];
  columns: readonly ExportColumn<T>[];
}): Promise<void> => {
  const bytes = await buildExcelBuffer({
    sheet: {
      name: sheetName,
      rows,
      columns,
      headerFontSize: 14,
    },
  });
  triggerBlobDownload(
    new Blob([bytes as Uint8Array<ArrayBuffer>], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    filename
  );
};

export const downloadCsv = <T>({
  filename,
  rows,
  columns,
  bom,
  escapeFormulae,
}: {
  filename: string;
  rows: readonly T[];
  columns: readonly ExportColumn<T>[];
  bom?: boolean;
  escapeFormulae?: boolean;
}): void => {
  const csv = buildCsvString({
    rows,
    columns,
    bom,
    escapeFormulae,
  });
  triggerBlobDownload(new Blob([csv], { type: "text/csv;charset=utf-8" }), filename);
};
