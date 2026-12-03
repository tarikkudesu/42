import React from 'react';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right';
  widthClass?: string;
  render: (row: T) => React.ReactNode;
}

interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  highlightRow?: (row: T) => boolean;
  emptyMessage?: string;
  className?: string;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  highlightRow,
  emptyMessage = 'No records available.',
  className = '',
}: DataTableProps<T>) {
  if (rows.length === 0) {
    return (
      <div className="border-y border-[var(--border-hairline)] py-8 text-center text-sm text-[var(--text-secondary)]">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className={`overflow-x-auto border-y border-[var(--border-hairline)] ${className}`}>
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="border-b border-[var(--gold)] bg-[var(--bg-subtle)]">
            {columns.map((col) => (
              <th
                key={col.key}
                className={`px-3.5 py-2.5 font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--accent)] ${
                  col.align === 'right' ? 'text-right' : 'text-left'
                } ${col.widthClass ?? ''}`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-hairline)]">
          {rows.map((row) => {
            const active = highlightRow ? highlightRow(row) : false;
            return (
              <tr
                key={rowKey(row)}
                className={
                  active
                    ? 'bg-[var(--accent-subtle)]'
                    : 'hover:bg-[var(--bg-hover)]'
                }
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-3.5 py-2.5 text-sm text-[var(--text-primary)] ${
                      col.align === 'right' ? 'text-right font-mono tabular-nums' : ''
                    }`}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
