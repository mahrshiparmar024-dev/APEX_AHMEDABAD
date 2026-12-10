"use client";

import React, { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from "lucide-react";
import { EmptyState } from "./StateBlocks";

export interface ColumnDef<T> {
  key: string;
  header: string;
  sortable?: boolean;
  align?: "left" | "right";
  sortValue?: (row: T) => string | number;
  render: (row: T) => React.ReactNode;
}

export interface DataTableProps<T extends { id: string }> {
  caption: string;
  rows: T[];
  columns: ColumnDef<T>[];
  selectable?: boolean;
  selectedIds?: string[];
  onSelectionChange?: (ids: string[]) => void;
  bulkActions?: React.ReactNode;
  onRowClick?: (row: T) => void;
  pageSize?: number;
  emptyMessage?: string;
}

export function DataTable<T extends { id: string }>({
  caption,
  rows,
  columns,
  selectable = false,
  selectedIds = [],
  onSelectionChange,
  bulkActions,
  onRowClick,
  pageSize = 10,
  emptyMessage = "No records found.",
}: DataTableProps<T>) {
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"ascending" | "descending">("ascending");
  const [page, setPage] = useState(1);
  const [statusMessage, setStatusMessage] = useState("");

  const collator = useMemo(
    () => new Intl.Collator(undefined, { numeric: true, sensitivity: "base" }),
    []
  );

  const sortedRows = useMemo(() => {
    if (!sortKey) return rows;
    const col = columns.find((c) => c.key === sortKey);
    if (!col || !col.sortValue) return rows;
    const factor = sortDir === "ascending" ? 1 : -1;
    const getVal = col.sortValue;
    return [...rows].sort((a, b) => {
      const va = getVal(a);
      const vb = getVal(b);
      if (typeof va === "number" && typeof vb === "number") {
        return factor * (va - vb);
      }
      return factor * collator.compare(String(va), String(vb));
    });
  }, [rows, columns, sortKey, sortDir, collator]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = sortedRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const allOnPageSelected =
    pagedRows.length > 0 && pagedRows.every((r) => selectedIds.includes(r.id));

  const toggleSort = (col: ColumnDef<T>) => {
    if (!col.sortable) return;
    const nextDir =
      sortKey === col.key && sortDir === "ascending" ? "descending" : "ascending";
    setSortKey(col.key);
    setSortDir(nextDir);
    setStatusMessage(`Sorted by ${col.header}, ${nextDir}, ${rows.length} rows`);
  };

  const toggleAll = () => {
    if (!onSelectionChange) return;
    if (allOnPageSelected) {
      const pageSet = new Set(pagedRows.map((r) => r.id));
      onSelectionChange(selectedIds.filter((id) => !pageSet.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...pagedRows.map((r) => r.id)]);
      onSelectionChange(Array.from(merged));
    }
  };

  const toggleRow = (id: string) => {
    if (!onSelectionChange) return;
    if (selectedIds.includes(id)) {
      onSelectionChange(selectedIds.filter((x) => x !== id));
    } else {
      onSelectionChange([...selectedIds, id]);
    }
  };

  if (rows.length === 0) {
    return <EmptyState message={emptyMessage} />;
  }

  return (
    <div className="flex flex-col gap-3">
      <div role="status" className="visually-hidden">
        {statusMessage}
      </div>

      {selectable && selectedIds.length > 0 && bulkActions && (
        <div className="bg-[var(--surface-2)] border border-[var(--accent)] rounded-[var(--radius-sm)] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <span className="font-mono-tabular text-[12px] uppercase text-[var(--accent)]">
            {selectedIds.length} SELECTED
          </span>
          <div className="flex flex-wrap items-center gap-2">{bulkActions}</div>
        </div>
      )}

      {/* Desktop Table */}
      <div
        tabIndex={0}
        role="region"
        aria-label={caption}
        className="hidden md:block overflow-x-auto border border-[var(--border)] rounded-[var(--radius-sm)] bg-[var(--surface)]"
      >
        <table className="w-full border-collapse text-left">
          <caption className="visually-hidden">{caption}</caption>
          <thead className="sticky top-0 z-10 bg-[var(--bg)] border-b border-[var(--border)]">
            <tr className="h-12">
              {selectable && (
                <th scope="col" className="w-12 px-4">
                  <input
                    type="checkbox"
                    aria-label="Select all visible rows"
                    checked={allOnPageSelected}
                    onChange={toggleAll}
                    className="w-4 h-4 accent-[var(--accent)] cursor-pointer"
                  />
                </th>
              )}
              {columns.map((col) => {
                const isSorted = sortKey === col.key;
                return (
                  <th
                    key={col.key}
                    scope="col"
                    aria-sort={isSorted ? sortDir : undefined}
                    className={`label-caps text-[var(--muted)] ${
                      col.align === "right" ? "text-right" : "text-left"
                    } ${col.sortable ? "p-0" : "px-4 py-3"}`}
                  >
                    {col.sortable ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(col)}
                        aria-description="Sortable"
                        className={`w-full h-12 px-4 inline-flex items-center gap-1.5 hover:text-[var(--text)] cursor-pointer ${
                          col.align === "right" ? "justify-end" : "justify-start"
                        }`}
                      >
                        <span>{col.header}</span>
                        {isSorted ? (
                          sortDir === "ascending" ? (
                            <ArrowUp className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                          ) : (
                            <ArrowDown className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3.5 h-3.5 opacity-50" aria-hidden="true" />
                        )}
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {pagedRows.map((row, idx) => (
              <tr
                key={row.id}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={`h-12 border-b border-[var(--border)] last:border-b-0 transition-colors ${
                  idx % 2 === 0 ? "bg-[var(--surface)]" : "bg-[var(--surface-2)]"
                } ${onRowClick ? "cursor-pointer hover:border-l-2 hover:border-l-[var(--accent)]" : ""}`}
              >
                {selectable && (
                  <td
                    className="w-12 px-4"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="checkbox"
                      aria-label={`Select row ${row.id}`}
                      checked={selectedIds.includes(row.id)}
                      onChange={() => toggleRow(row.id)}
                      className="w-4 h-4 accent-[var(--accent)] cursor-pointer"
                    />
                  </td>
                )}
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-4 py-2 text-[14px] ${
                      col.align === "right" ? "text-right font-mono-tabular" : "text-left"
                    }`}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Stacked Card Fallback (< 768px) */}
      <div className="flex flex-col gap-3 md:hidden">
        {pagedRows.map((row) => (
          <div
            key={row.id}
            onClick={onRowClick ? () => onRowClick(row) : undefined}
            className={`bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-sm)] p-4 flex flex-col gap-2 ${
              onRowClick ? "cursor-pointer hover:border-[var(--text)]" : ""
            }`}
          >
            {selectable && (
              <div
                className="flex items-center justify-between pb-2 border-b border-[var(--border)]"
                onClick={(e) => e.stopPropagation()}
              >
                <label className="flex items-center gap-2 text-[12px] font-mono-tabular text-[var(--muted)]">
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(row.id)}
                    onChange={() => toggleRow(row.id)}
                    className="w-4 h-4 accent-[var(--accent)]"
                  />
                  SELECT
                </label>
              </div>
            )}
            {columns.map((col) => (
              <div
                key={col.key}
                className="flex items-center justify-between gap-4 py-1"
              >
                <span className="label-caps text-[var(--muted)]">{col.header}</span>
                <div className={col.align === "right" ? "font-mono-tabular text-right" : "text-right"}>
                  {col.render(row)}
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <span className="font-mono-tabular text-[12px] text-[var(--muted)]">
            PAGE {safePage} / {totalPages} ({rows.length} TOTAL)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Previous page"
              className="h-10 w-10 inline-flex items-center justify-center border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] rounded-[var(--radius-sm)] disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Next page"
              className="h-10 w-10 inline-flex items-center justify-center border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] rounded-[var(--radius-sm)] disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
