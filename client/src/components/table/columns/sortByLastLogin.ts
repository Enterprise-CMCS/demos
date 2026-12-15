import { Row } from "@tanstack/react-table";
import { compareAsc } from "date-fns";
import { User } from "demos-server";

export const sortByLastLogin = <RowData extends Pick<User, "lastLogin">>(
  rowA: Row<RowData>,
  rowB: Row<RowData>
): number => compareAsc(rowA.original.lastLogin ?? 0, rowB.original.lastLogin ?? 0);
