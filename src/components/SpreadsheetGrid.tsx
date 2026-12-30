import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  Minus,
  Pencil,
  Play,
  RotateCw,
  X,
} from 'lucide-react';
import type {
  CellEnrichmentState,
  GameRow,
  RowStatus,
  SortColumn,
  SortConfig,
} from '../types';

interface SpreadsheetGridProps {
  rows: GameRow[];
  selectedRowId: string | null;
  sortConfig: SortConfig | null;
  onSortColumn: (column: SortColumn) => void;
  onSelectRow: (rowId: string) => void;
  onScrapeSingleRow: (rowId: string) => void;
  onAcceptCell: (rowId: string, field: 'developers' | 'publishers') => void;
  onUpdateRowName: (rowId: string, nextName: string, retryAfterSave?: boolean) => void;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
}

function StatusCell({ status }: { status: RowStatus }) {
  switch (status) {
    case 'complete':
      return (
        <span
          title="Developer(s) and Publisher(s) already populated — skipped"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 whitespace-nowrap"
        >
          <CheckCircle2 className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
          Skipped
        </span>
      );
    case 'missing':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 whitespace-nowrap">
          <Minus className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
          Missing
        </span>
      );
    case 'queued':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
          Queued
        </span>
      );
    case 'scraping':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 whitespace-nowrap">
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
          Scraping
        </span>
      );
    case 'needs_review':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
          Needs Review
        </span>
      );
    case 'approved':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap">
          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
          Approved
        </span>
      );
    case 'error':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 whitespace-nowrap">
          <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" aria-hidden="true" />
          Lookup Failed
        </span>
      );
    case 'unnamed':
      return (
        <span
          title="Name field is empty or whitespace while other fields have values"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-700 whitespace-nowrap"
        >
          <AlertCircle className="w-3.5 h-3.5 text-orange-600 shrink-0" aria-hidden="true" />
          No Name
        </span>
      );
  }
}

function EnrichmentCell({
  cell,
  onQuickAccept,
}: {
  cell: CellEnrichmentState;
  onQuickAccept: (e: React.MouseEvent) => void;
}) {
  if (cell.decision === 'locked') {
    return (
      <div className="flex items-center justify-between gap-2 text-slate-900">
        <span className="truncate">{cell.originalValue}</span>
        <Lock className="w-3 h-3 text-slate-300 shrink-0" aria-label="Existing cell preserved" />
      </div>
    );
  }

  if (cell.decision === 'accepted' || cell.decision === 'edited') {
    return (
      <div className="flex items-center justify-between gap-2 text-emerald-900 font-medium">
        <span className="truncate">{cell.finalValue}</span>
        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-label="Approved" />
      </div>
    );
  }

  if (cell.proposedValue && cell.decision === 'pending') {
    return (
      <div className="flex items-center justify-between gap-2 text-amber-900 font-medium">
        <span className="truncate" title={`Proposed: ${cell.proposedValue}`}>
          {cell.proposedValue}
        </span>
        <button
          type="button"
          onClick={onQuickAccept}
          title="Accept proposed value"
          aria-label={`Accept proposed value ${cell.proposedValue}`}
          className="p-1 rounded bg-white border border-amber-300 text-amber-700 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 transition-colors shrink-0 cursor-pointer"
        >
          <Check className="w-3 h-3" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return <span className="text-slate-400 italic text-xs">Blank</span>;
}

export function SpreadsheetGrid({
  rows,
  selectedRowId,
  sortConfig,
  onSortColumn,
  onSelectRow,
  onScrapeSingleRow,
  onAcceptCell,
  onUpdateRowName,
  hasActiveFilters,
  onResetFilters,
  emptyTitle,
  emptyDescription,
}: SpreadsheetGridProps) {
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState('');

  if (rows.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center flex-1 min-w-0">
        <p className="text-sm font-medium text-slate-900">
          {emptyTitle || 'No rows match the current filter criteria'}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          {emptyDescription ||
            'Adjust your search query or switch status tabs to view the rest of the catalog.'}
        </p>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-4 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
          >
            Reset Filters
          </button>
        )}
      </div>
    );
  }

  const columns: Array<{
    key: SortColumn;
    label: string;
    className: string;
    align?: 'left' | 'right';
    hasRightBorder?: boolean;
  }> = [
    {
      key: 'rowIndex',
      label: '#',
      className: 'w-14 font-mono tabular-nums',
      align: 'right',
      hasRightBorder: true,
    },
    { key: 'name', label: 'Name', className: 'min-w-[200px]', hasRightBorder: true },
    { key: 'developers', label: 'Developer(s)', className: 'min-w-[180px]', hasRightBorder: true },
    { key: 'publishers', label: 'Publisher(s)', className: 'min-w-[180px]', hasRightBorder: true },
    { key: 'platform', label: 'Platform(s)', className: 'min-w-[130px]', hasRightBorder: true },
    { key: 'store', label: 'Store', className: 'min-w-[110px]', hasRightBorder: true },
    { key: 'score', label: 'Score', className: 'w-22', align: 'right', hasRightBorder: true },
    { key: 'finished', label: 'Finished', className: 'w-24', hasRightBorder: true },
    { key: 'status', label: 'Status', className: 'w-40', hasRightBorder: false },
  ];

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex-1 min-w-0">
      <div className="overflow-x-auto max-h-[calc(100vh-250px)]">
        <table className="w-full border-collapse text-left text-[13px]">
          <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
            <tr>
              {columns.map((col) => {
                const isActive = sortConfig?.column === col.key;
                const ariaSort = isActive
                  ? sortConfig.direction === 'asc'
                    ? 'ascending'
                    : 'descending'
                  : 'none';
                const isRight = col.align === 'right';
                return (
                  <th
                    key={col.key}
                    aria-sort={ariaSort}
                    className={`p-0 ${col.className} ${
                      col.hasRightBorder ? 'border-r border-slate-200' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSortColumn(col.key)}
                      title={`Sort by ${col.label}`}
                      className={`group w-full py-2.5 px-3 flex items-center gap-1.5 hover:bg-slate-100/80 transition-colors cursor-pointer select-none ${
                        isRight ? 'justify-end text-right' : 'justify-between text-left'
                      } ${isActive ? 'text-slate-900 bg-slate-100/60' : 'text-slate-600'}`}
                    >
                      <span>{col.label}</span>
                      {isActive ? (
                        sortConfig.direction === 'asc' ? (
                          <ArrowUp className="w-3.5 h-3.5 text-blue-600 shrink-0" aria-hidden="true" />
                        ) : (
                          <ArrowDown className="w-3.5 h-3.5 text-blue-600 shrink-0" aria-hidden="true" />
                        )
                      ) : (
                        <ArrowUpDown
                          className="w-3 h-3 text-slate-300 group-hover:text-slate-500 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {rows.map((row) => {
              const isSelected = row.id === selectedRowId;
              const isEditingThisName = editingRowId === row.id;
              const isErrorRow = row.status === 'error';
              const isUnnamedRow = row.status === 'unnamed';

              const devBg =
                row.developers.decision === 'accepted' || row.developers.decision === 'edited'
                  ? 'bg-emerald-50/50'
                  : row.developers.proposedValue && row.developers.decision === 'pending'
                    ? 'bg-amber-50/60'
                    : '';
              const pubBg =
                row.publishers.decision === 'accepted' || row.publishers.decision === 'edited'
                  ? 'bg-emerald-50/50'
                  : row.publishers.proposedValue && row.publishers.decision === 'pending'
                    ? 'bg-amber-50/60'
                    : '';

              return (
                <tr
                  key={row.id}
                  onClick={() => onSelectRow(row.id)}
                  className={`h-11 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-blue-50/70'
                      : isErrorRow
                        ? 'bg-red-50/30 hover:bg-red-50/50'
                        : isUnnamedRow
                          ? 'bg-orange-50/30 hover:bg-orange-50/50'
                          : 'hover:bg-slate-50/80'
                  }`}
                >
                  <td className="py-2 px-3 text-right font-mono text-xs text-slate-400 tabular-nums border-r border-slate-200">
                    {row.rowIndex}
                  </td>
                  <td
                    className={`py-2 px-3.5 font-medium text-slate-900 border-r border-slate-200 max-w-[260px] ${
                      isErrorRow ? 'bg-red-50/40' : isUnnamedRow ? 'bg-orange-50/40' : ''
                    }`}
                  >
                    {isEditingThisName ? (
                      <div
                        className="flex items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="text"
                          value={nameDraft}
                          onChange={(e) => setNameDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              onUpdateRowName(row.id, nameDraft, isErrorRow);
                              setEditingRowId(null);
                            }
                            if (e.key === 'Escape') {
                              setEditingRowId(null);
                            }
                          }}
                          autoFocus
                          aria-label="Edit game name"
                          className="w-full min-w-0 px-2 py-1 text-xs bg-white border border-blue-500 rounded text-slate-900 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateRowName(row.id, nameDraft, isErrorRow);
                            setEditingRowId(null);
                          }}
                          title={isErrorRow ? 'Save name and retry lookup' : 'Save game name'}
                          aria-label={isErrorRow ? 'Save name and retry lookup' : 'Save game name'}
                          className="p-1 bg-blue-600 text-white rounded hover:bg-blue-700 shrink-0 cursor-pointer"
                        >
                          {isErrorRow ? (
                            <RotateCw className="w-3 h-3" aria-hidden="true" />
                          ) : (
                            <Check className="w-3 h-3" aria-hidden="true" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingRowId(null)}
                          title="Cancel edit"
                          aria-label="Cancel edit"
                          className="p-1 text-slate-500 hover:text-slate-800 border border-slate-200 bg-white rounded shrink-0 cursor-pointer"
                        >
                          <X className="w-3 h-3" aria-hidden="true" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate" title={row.name}>
                          {row.name || <span className="text-orange-700/80 italic">Empty Name</span>}
                        </span>
                        {(isErrorRow || isUnnamedRow) && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectRow(row.id);
                              setNameDraft(row.name);
                              setEditingRowId(row.id);
                            }}
                            title="Edit game name"
                            aria-label={`Edit name for row ${row.rowIndex}`}
                            className={`p-1 rounded bg-white border shrink-0 cursor-pointer ${
                              isErrorRow
                                ? 'border-red-200 text-red-700 hover:bg-red-50'
                                : 'border-orange-200 text-orange-700 hover:bg-orange-50'
                            }`}
                          >
                            <Pencil className="w-3 h-3" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                  <td className={`py-2 px-3.5 border-r border-slate-200 max-w-[220px] ${devBg}`}>
                    <EnrichmentCell
                      cell={row.developers}
                      onQuickAccept={(e) => {
                        e.stopPropagation();
                        onAcceptCell(row.id, 'developers');
                      }}
                    />
                  </td>
                  <td className={`py-2 px-3.5 border-r border-slate-200 max-w-[220px] ${pubBg}`}>
                    <EnrichmentCell
                      cell={row.publishers}
                      onQuickAccept={(e) => {
                        e.stopPropagation();
                        onAcceptCell(row.id, 'publishers');
                      }}
                    />
                  </td>
                  <td className="py-2 px-3.5 text-slate-700 border-r border-slate-200 max-w-[160px]">
                    <div className="truncate" title={row.platform}>
                      {row.platform || <span className="text-slate-300">—</span>}
                    </div>
                  </td>
                  <td className="py-2 px-3.5 text-slate-600 border-r border-slate-200 max-w-[140px]">
                    <div className="truncate" title={row.store}>
                      {row.store || <span className="text-slate-300">—</span>}
                    </div>
                  </td>
                  <td className="py-2 px-3 text-right font-mono text-xs text-slate-700 tabular-nums border-r border-slate-200">
                    {row.score || <span className="text-slate-300">—</span>}
                  </td>
                  <td className="py-2 px-3 text-slate-600 border-r border-slate-200">
                    {row.finished || <span className="text-slate-300">—</span>}
                  </td>
                  <td className="py-2 px-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <StatusCell status={row.status} />
                      {row.status === 'missing' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onScrapeSingleRow(row.id);
                          }}
                          title="Scrape this row"
                          aria-label={`Scrape ${row.name}`}
                          className="p-1 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                      {row.status === 'error' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onScrapeSingleRow(row.id);
                          }}
                          title="Retry lookup for this row"
                          aria-label={`Retry lookup for ${row.name}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold text-red-700 bg-white border border-red-200 rounded hover:bg-red-50 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <RotateCw className="w-3 h-3" aria-hidden="true" />
                          Retry
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
