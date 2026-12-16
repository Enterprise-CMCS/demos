import { SortingFn } from "@tanstack/react-table";
import { compareAsc } from "date-fns";

export const sortByDate =
  <RowData>(getDate: (row: RowData) => Date | null): SortingFn<RowData> =>
    (rowA, rowB) =>
      compareAsc(getDate(rowA.original) ?? 0, getDate(rowB.original) ?? 0);
