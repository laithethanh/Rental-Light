import { Fragment, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "../lib/cn";
import { EmptyState } from "./empty-state";
import { TableSkeleton } from "./table-skeleton";

export interface DataTableColumn<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  className?: string;
  align?: "left" | "right" | "center";
  width?: string;
  hideBelow?: "sm" | "md" | "lg";
}

export interface DataTableProps<T> {
  columns: readonly DataTableColumn<T>[];
  rows: readonly T[];
  rowKey: (row: T, index: number) => string | number;
  loading?: boolean;
  empty?: ReactNode;
  onRowClick?: (row: T) => void;
  stickyHeader?: boolean;
  skeletonRows?: number;
  className?: string;
  ariaLabel?: string;
  getRowClassName?: (row: T) => string | undefined;
  renderExpandedRow?: (row: T) => ReactNode;
  isRowExpanded?: (row: T) => boolean;
}

const ALIGN_CLASS = {
  left: "text-left",
  right: "text-right",
  center: "text-center",
} as const;

const HIDE_BELOW_CLASS = {
  sm: "hidden sm:table-cell",
  md: "hidden md:table-cell",
  lg: "hidden lg:table-cell",
} as const;

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading = false,
  empty,
  onRowClick,
  stickyHeader = false,
  skeletonRows = 5,
  className,
  ariaLabel = "Danh sách dữ liệu",
  getRowClassName,
  renderExpandedRow,
  isRowExpanded,
}: DataTableProps<T>) {
  if (loading) {
    return (
      <TableSkeleton
        rows={skeletonRows}
        columns={columns.length}
        className={className}
      />
    );
  }

  if (rows.length === 0) {
    return (
      <div className={className}>
        {empty ?? (
          <EmptyState
            title="Chưa có dữ liệu"
            description="Không tìm thấy bản ghi phù hợp với điều kiện hiện tại."
          />
        )}
      </div>
    );
  }

  const handleRowKeyDown = (
    event: KeyboardEvent<HTMLTableRowElement>,
    row: T,
  ) => {
    if (onRowClick === undefined) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onRowClick(row);
    }
  };

  const handleCardKeyDown = (
    event: KeyboardEvent<HTMLDivElement>,
    row: T,
  ) => {
    if (onRowClick === undefined) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onRowClick(row);
    }
  };

  return (
    <div className={className}>
      <div
        className={cn(
          "hidden overflow-hidden rounded-xl border border-border bg-card shadow-card md:block",
        )}
      >
        <div
          className={cn(
            "overflow-x-auto",
            stickyHeader && "max-h-[calc(100vh-220px)] overflow-y-auto",
          )}
        >
          <table
            aria-label={ariaLabel}
            className="w-full border-collapse text-sm"
          >
            <thead
              className={cn(
                "bg-muted/60 text-xs font-medium tracking-wide text-muted-foreground uppercase",
                stickyHeader && "sticky top-0 z-10 backdrop-blur",
              )}
            >
              <tr className="border-b border-border">
                {columns.map((column) => (
                  <th
                    key={column.key}
                    scope="col"
                    style={column.width === undefined ? undefined : { width: column.width }}
                    className={cn(
                      "px-4 py-3 font-medium whitespace-nowrap",
                      ALIGN_CLASS[column.align ?? "left"],
                      column.hideBelow !== undefined &&
                        HIDE_BELOW_CLASS[column.hideBelow],
                      column.className,
                    )}
                  >
                    {column.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => {
                const expandedContent =
                  isRowExpanded?.(row) === true
                    ? renderExpandedRow?.(row)
                    : undefined;

                return (
                  <Fragment key={rowKey(row, index)}>
                    <tr
                      tabIndex={onRowClick === undefined ? undefined : 0}
                      onClick={
                        onRowClick === undefined
                          ? undefined
                          : () => onRowClick(row)
                      }
                      onKeyDown={(event) => handleRowKeyDown(event, row)}
                      className={cn(
                        "h-12 border-b border-border/70 transition-colors last:border-b-0 even:bg-muted/20",
                        expandedContent !== undefined &&
                          expandedContent !== null &&
                          "border-b-0",
                        onRowClick !== undefined &&
                          "cursor-pointer hover:bg-secondary/60 focus-visible:bg-secondary/60 focus-visible:outline-none",
                        getRowClassName?.(row),
                      )}
                    >
                      {columns.map((column) => (
                        <td
                          key={column.key}
                          className={cn(
                            "px-4 py-2.5 align-middle text-foreground",
                            ALIGN_CLASS[column.align ?? "left"],
                            column.hideBelow !== undefined &&
                              HIDE_BELOW_CLASS[column.hideBelow],
                            column.className,
                          )}
                        >
                          {column.cell(row)}
                        </td>
                      ))}
                    </tr>
                    {expandedContent !== undefined &&
                    expandedContent !== null ? (
                      <tr className="border-b border-border/70 last:border-b-0">
                        <td
                          colSpan={columns.length}
                          className="bg-muted/30 px-4 py-4 align-top"
                        >
                          {expandedContent}
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex flex-col gap-2.5 md:hidden">
        {rows.map((row, index) => {
          const visibleColumns = columns.filter(
            (column) => column.hideBelow === undefined,
          );
          const expandedContent =
            isRowExpanded?.(row) === true
              ? renderExpandedRow?.(row)
              : undefined;

          return (
            <div
              key={rowKey(row, index)}
              role={onRowClick === undefined ? undefined : "button"}
              tabIndex={onRowClick === undefined ? undefined : 0}
              onClick={
                onRowClick === undefined ? undefined : () => onRowClick(row)
              }
              onKeyDown={(event) => handleCardKeyDown(event, row)}
              className={cn(
                "rounded-xl border border-border bg-card p-3.5 shadow-card",
                onRowClick !== undefined &&
                  "cursor-pointer transition-colors hover:bg-secondary/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                getRowClassName?.(row),
              )}
            >
              <dl className="grid gap-2">
                {visibleColumns.map((column) => (
                  <div
                    key={column.key}
                    className="flex items-start justify-between gap-3 text-sm"
                  >
                    <dt className="shrink-0 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                      {column.header}
                    </dt>
                    <dd className="min-w-0 text-right break-words text-foreground">
                      {column.cell(row)}
                    </dd>
                  </div>
                ))}
              </dl>
              {expandedContent !== undefined &&
              expandedContent !== null ? (
                <div className="mt-3 border-t border-border/70 pt-3 text-left">
                  {expandedContent}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export type { DataTableColumn as Column };
