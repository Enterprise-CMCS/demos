import { createColumnHelper, CellContext } from "@tanstack/react-table";
import type { FilterFn } from "@tanstack/react-table";
import { highlightCell } from "components/table";
import { createSelectColumnDef } from "./selectColumn";
import type { ColumnMetaFilterConfig } from "components/table/ColumnFilter";

type ColumnFilterFn<RowData> = "arrIncludesSome" | "includesString" | FilterFn<RowData>;

export interface ColumnOptions<RowData> {
  id?: string;
  enableSorting?: boolean;
  enableColumnFilter?: boolean;
  cell?: (info: CellContext<RowData, unknown>) => React.ReactNode;
  highlightSearchResults?: boolean;
  filterFn?: ColumnFilterFn<RowData>;
  filterConfig?: ColumnMetaFilterConfig["filterConfig"];
}

// Generates a ID for a table column header by converting to lowercase and removing spaces
function generateHeaderId(header: string) {
  return header.toLowerCase().replace(/\s+/g, "");
}

// Merges provided options with defaults
function getOptions<RowData>(optionOverrides?: ColumnOptions<RowData>) {
  return {
    id: optionOverrides?.id,
    enableSorting: optionOverrides?.enableSorting ?? true,
    enableColumnFilter: optionOverrides?.enableColumnFilter ?? true,
    highlightSearchResults: optionOverrides?.highlightSearchResults !== false,
    cell: optionOverrides?.cell,
    filterFn: optionOverrides?.filterFn,
    filterConfig: optionOverrides?.filterConfig,
  };
}

// Creates a function that generates table columns with sensible defaults
export function getColumnBuilder<RowData>() {
  const createColumn = (
    accessor: (row: RowData) => string | number,
    header: string,
    optionOverrides?: ColumnOptions<RowData>
  ) => {
    const columnHelper = createColumnHelper<RowData>();
    const options = getOptions(optionOverrides);

    const cellRenderer = options.highlightSearchResults
      ? highlightCell
      : optionOverrides?.cell || ((info) => info.getValue());

    const columnConfig = {
      id: options.id ?? generateHeaderId(header),
      header,
      cell: cellRenderer,
      enableSorting: options.enableSorting,
      enableColumnFilter: options.enableColumnFilter,
      filterFn: options.filterFn,
      meta: options.filterConfig ? { filterConfig: options.filterConfig } : undefined,
    };

    return columnHelper.accessor(accessor, columnConfig);
  };

  const createDisplayColumn = (
    header: string,
    cell: (info: CellContext<RowData, unknown>) => React.ReactNode
  ) => {
    const columnHelper = createColumnHelper<RowData>();
    return columnHelper.display({
      id: generateHeaderId(header),
      header,
      cell,
    });
  };

  const createSelectColumn = () => {
    const columnHelper = createColumnHelper<RowData>();
    return createSelectColumnDef(columnHelper);
  };

  return { createColumn, createDisplayColumn, createSelectColumn };
}
