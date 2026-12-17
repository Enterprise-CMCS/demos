import { Csv } from "documonster/csv";
import { coerceForCsv } from "./coerce.js";
import type { BuildCsvOptions } from "./types.js";

export function buildCsvString<T>(options: BuildCsvOptions<T>): string {
  const { rows, columns, bom = false, escapeFormulae = true } = options;
  const matrix: string[][] = [
    columns.map((column) => column.header),
    ...rows.map((row) =>
      columns.map((column) => coerceForCsv(column.value(row), column.dataType ?? "text"))
    ),
  ];

  return Csv.format(matrix, {
    bom,
    escapeFormulae,
  });
}
