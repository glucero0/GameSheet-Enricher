import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Globe,
  Loader2,
  Lock,
  Pencil,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import type { CellEnrichmentState, GameRow } from '../types';

interface ReviewInspectorProps {
  row: GameRow | null;
  pendingReviewCount: number;
  onNavigatePending: (direction: 'prev' | 'next') => void;
  onAcceptCell: (rowId: string, field: 'developers' | 'publishers') => void;
  onRejectCell: (rowId: string, field: 'developers' | 'publishers') => void;
  onEditCell: (rowId: string, field: 'developers' | 'publishers', value: string) => void;
  onAcceptRow: (rowId: string) => void;
  onScrapeRow: (rowId: string, deepSearch?: boolean) => void;
  onUpdateRowName: (rowId: string, nextName: string, retryAfterSave?: boolean) => void;
  onDeleteRow: (rowId: string) => void;
}

interface FieldDiffCardProps {
  label: string;
  cell: CellEnrichmentState;
  isScraping: boolean;
  helperNote?: string;
  editButtonLabel?: string;
  onAccept: () => void;
  onReject: () => void;
  onSaveEdit: (value: string) => void;
}

function FieldDiffBlock({
  label,
  cell,
  isScraping,
  helperNote,
  editButtonLabel = 'Edit',
  onAccept,
  onReject,
  onSaveEdit,
}: FieldDiffCardProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  useEffect(() => {
    setEditing(false);
    setDraft(cell.finalValue || cell.proposedValue || cell.originalValue || '');
  }, [cell.originalValue, cell.proposedValue, cell.finalValue]);

  const isLocked = cell.decision === 'locked';
  const hasPendingProposal = !isLocked && cell.proposedValue !== '' && cell.decision === 'pending';
  const isApproved = !isLocked && (cell.decision === 'accepted' || cell.decision === 'edited');

  const handleCommitEdit = () => {
    onSaveEdit(draft.trim());
    setEditing(false);
  };

  return (
    <div className="py-4 border-b border-slate-200 last:border-b-0">
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <span className="text-xs font-semibold text-slate-900">{label}</span>
        {isLocked && (
          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
            <Lock className="w-3 h-3" aria-hidden="true" />
            Preserved
          </span>
        )}
        {hasPendingProposal && (
          <span className="text-xs font-semibold text-amber-700">
            Proposed Fill
          </span>
        )}
        {isApproved && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
            <Check className="w-3 h-3" aria-hidden="true" />
            {cell.decision === 'edited' ? 'Edited' : 'Approved'}
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="bg-slate-50 border border-slate-200 rounded-md p-2.5">
          <div className="text-[11px] font-medium text-slate-500 mb-1">
            Original Sheet
          </div>
          <div className="text-xs text-slate-800 break-words min-h-[18px]">
            {cell.originalValue ? (
              cell.originalValue
            ) : (
              <span className="text-slate-400 italic">Blank cell</span>
            )}
          </div>
        </div>

        <div
          className={`border rounded-md p-2.5 ${
            isApproved
              ? 'bg-emerald-50/50 border-emerald-200'
              : hasPendingProposal
                ? 'bg-amber-50/50 border-amber-200'
                : 'bg-white border-slate-200'
          }`}
        >
          <div className="text-[11px] font-medium text-slate-500 mb-1">
            {isLocked ? 'Final Value' : hasPendingProposal ? 'Scraped Proposal' : 'Final Value'}
          </div>
          <div className="text-xs text-slate-900 font-medium break-words min-h-[18px]">
            {isScraping && !isLocked ? (
              <span className="inline-flex items-center gap-1.5 text-blue-700">
                <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                Searching...
              </span>
            ) : isLocked ? (
              cell.originalValue
            ) : isApproved ? (
              cell.finalValue || <span className="text-slate-400 italic">Blank</span>
            ) : cell.proposedValue ? (
              cell.proposedValue
            ) : (
              <span className="text-slate-400 italic font-normal">
                {cell.decision === 'rejected' ? 'Rejected (kept blank)' : 'Not scraped yet'}
              </span>
            )}
          </div>
        </div>
      </div>

      {editing ? (
        <div className="mt-2.5 space-y-1.5">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCommitEdit();
                if (e.key === 'Escape') setEditing(false);
              }}
              autoFocus
              placeholder={`Enter ${label}...`}
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-blue-500 rounded-md text-slate-900 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleCommitEdit}
              className="px-2.5 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700 cursor-pointer whitespace-nowrap"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              aria-label="Cancel edit"
              className="p-1.5 text-slate-500 hover:text-slate-800 border border-slate-200 rounded-md cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          {helperNote && (
            <p className="text-[11px] text-slate-500">{helperNote}</p>
          )}
        </div>
      ) : (
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          {hasPendingProposal && (
            <>
              <button
                type="button"
                onClick={onAccept}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-emerald-600 rounded hover:bg-emerald-700 transition-colors cursor-pointer"
              >
                <Check className="w-3 h-3" aria-hidden="true" />
                Accept
              </button>
              <button
                type="button"
                onClick={onReject}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <X className="w-3 h-3" aria-hidden="true" />
                Reject
              </button>
            </>
          )}

          {isApproved && !isLocked && (
            <button
              type="button"
              onClick={onReject}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              Revert to Blank
            </button>
          )}

          {!isLocked && (
            <button
              type="button"
              onClick={() => {
                setDraft(cell.finalValue || cell.proposedValue || '');
                setEditing(true);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Pencil className="w-3 h-3" aria-hidden="true" />
              {editButtonLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function ReviewInspector({
  row,
  pendingReviewCount,
  onNavigatePending,
  onAcceptCell,
  onRejectCell,
  onEditCell,
  onAcceptRow,
  onScrapeRow,
  onUpdateRowName,
  onDeleteRow,
}: ReviewInspectorProps) {
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [deleteChecked, setDeleteChecked] = useState(false);

  useEffect(() => {
    setDeleteChecked(false);
  }, [row?.id]);

  useEffect(() => {
    if (!row) {
      setEditingName(false);
      setNameDraft('');
      return;
    }
    setNameDraft(row.name);
    // Automatically open the Name field for editing if the lookup failed
    setEditingName(row.status === 'error');
  }, [row?.id, row?.status, row?.name]);

  if (!row) {
    return (
      <aside className="w-full lg:w-[400px] xl:w-[430px] shrink-0 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-center items-center text-center min-h-[340px]">
        <Globe className="w-7 h-7 text-slate-300 mb-3" aria-hidden="true" />
        <h3 className="text-sm font-semibold text-slate-900">
          Side-by-Side Review Inspector
        </h3>
        <p className="mt-1.5 text-xs text-slate-500 max-w-[260px] leading-relaxed">
          Select any row in the spreadsheet to compare original and scraped values, inspect
          source citations, or override cells manually.
        </p>
      </aside>
    );
  }

  const isScraping = row.status === 'scraping';
  const hasPendingProposals =
    (row.developers.decision === 'pending' && row.developers.proposedValue !== '') ||
    (row.publishers.decision === 'pending' && row.publishers.proposedValue !== '');

  return (
    <aside className="w-full lg:w-[400px] xl:w-[430px] shrink-0 bg-white border border-slate-200 rounded-xl flex flex-col max-h-[calc(100vh-250px)] overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70">
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            Row {row.rowIndex}
          </span>
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-slate-500 tabular-nums mr-1">
              {pendingReviewCount} pending
            </span>
            <button
              type="button"
              onClick={() => onNavigatePending('prev')}
              disabled={pendingReviewCount === 0}
              title="Previous pending review"
              aria-label="Previous pending review"
              className="p-1 bg-white border border-slate-200 rounded text-slate-600 hover:text-slate-900 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigatePending('next')}
              disabled={pendingReviewCount === 0}
              title="Next pending review"
              aria-label="Next pending review"
              className="p-1 bg-white border border-slate-200 rounded text-slate-600 hover:text-slate-900 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {editingName ? (
          <div className="space-y-2">
            {row.status === 'error' && (
              <div className="text-xs font-medium text-red-700">
                Lookup failed — edit the game name and retry:
              </div>
            )}
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    onUpdateRowName(row.id, nameDraft, true);
                    setEditingName(false);
                  }
                  if (e.key === 'Escape' && row.status !== 'error') {
                    setEditingName(false);
                  }
                }}
                placeholder="Enter corrected game name..."
                aria-label="Game name"
                className="flex-1 min-w-0 px-2.5 py-1.5 text-sm font-medium bg-white border border-blue-500 rounded-md text-slate-900 focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isScraping || !nameDraft.trim()}
                onClick={() => {
                  onUpdateRowName(row.id, nameDraft, true);
                  setEditingName(false);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
              >
                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                Save &amp; Retry Lookup
              </button>
              <button
                type="button"
                onClick={() => {
                  onUpdateRowName(row.id, nameDraft, false);
                  setEditingName(false);
                }}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                Save Name Only
              </button>
              {row.status !== 'error' && (
                <button
                  type="button"
                  onClick={() => {
                    setNameDraft(row.name);
                    setEditingName(false);
                  }}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-base font-bold text-slate-900 leading-snug">
              {row.name || <span className="text-orange-700 italic">Empty Name</span>}
            </h3>
            {row.status !== 'complete' && (
              <button
                type="button"
                onClick={() => {
                  setNameDraft(row.name);
                  setEditingName(true);
                }}
                title="Edit game name"
                aria-label="Edit game name"
                className="p-1 text-slate-500 hover:text-slate-900 bg-white border border-slate-200 rounded cursor-pointer shrink-0"
              >
                <Pencil className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
          <span>{row.platform || 'No Platform'}</span>
          {row.store && (
            <>
              <span aria-hidden="true">·</span>
              <span>{row.store}</span>
            </>
          )}
          {row.score && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">Score {row.score}</span>
            </>
          )}
          {row.finished && (
            <>
              <span aria-hidden="true">·</span>
              <span>Finished: {row.finished}</span>
            </>
          )}
        </div>
      </div>

      <div className="px-5 overflow-y-auto flex-1">
        <FieldDiffBlock
          label="Developer(s)"
          cell={row.developers}
          isScraping={isScraping}
          helperNote={
            row.publishers.decision !== 'locked'
              ? 'Saving automatically updates Publisher(s) unless you edit it separately.'
              : undefined
          }
          onAccept={() => onAcceptCell(row.id, 'developers')}
          onReject={() => onRejectCell(row.id, 'developers')}
          onSaveEdit={(val) => onEditCell(row.id, 'developers', val)}
        />

        <FieldDiffBlock
          label="Publisher(s)"
          cell={row.publishers}
          isScraping={isScraping}
          editButtonLabel="Edit separately"
          onAccept={() => onAcceptCell(row.id, 'publishers')}
          onReject={() => onRejectCell(row.id, 'publishers')}
          onSaveEdit={(val) => onEditCell(row.id, 'publishers', val)}
        />

        <div className="py-4 border-t border-slate-200 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-900">
              Lookup Verification &amp; Sources
            </span>
            {row.confidence && (
              <span
                className={`text-xs font-medium ${
                  row.confidence === 'high'
                    ? 'text-emerald-700'
                    : row.confidence === 'medium'
                      ? 'text-amber-700'
                      : 'text-red-700'
                }`}
              >
                {row.confidence === 'high'
                  ? 'High confidence'
                  : row.confidence === 'medium'
                    ? 'Medium confidence'
                    : 'Low confidence'}
              </span>
            )}
          </div>

          {row.error && (
            <div className="p-2.5 bg-red-50 border border-red-200 rounded-md text-xs text-red-700">
              {row.error}
            </div>
          )}

          {row.note ? (
            <p className="text-xs text-slate-600 leading-relaxed">{row.note}</p>
          ) : row.status === 'complete' ? (
            <p className="text-xs text-slate-600 leading-relaxed">
              Skipped — both Developer(s) and Publisher(s) are already populated in the
              spreadsheet and remain protected.
            </p>
          ) : row.status === 'unnamed' ? (
            <p className="text-xs text-orange-700 leading-relaxed">
              This row has an empty Name field while other fields contain values. Add a game name
              above to move it into enrichment, or delete unnamed rows from the No Name tab once
              reviewed.
            </p>
          ) : null}

          {row.sources.length > 0 ? (
            <ul className="space-y-2">
              {row.sources.map((src, idx) => (
                <li
                  key={`${src.url}-${idx}`}
                  className="p-2.5 bg-slate-50 border border-slate-200 rounded-md"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-slate-500">
                        {src.provider}
                      </div>
                      <a
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-medium text-blue-700 hover:underline break-words inline-flex items-center gap-1"
                      >
                        <span>{src.title}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                  {(src.developers || src.publishers) && (
                    <div className="mt-1.5 text-[11px] text-slate-600 space-y-0.5">
                      {src.developers && (
                        <div>
                          <span className="text-slate-500">Dev:</span> {src.developers}
                        </div>
                      )}
                      {src.publishers && (
                        <div>
                          <span className="text-slate-500">Pub:</span> {src.publishers}
                        </div>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-400">
              No external sources queried for this row yet.
            </p>
          )}
        </div>
      </div>

      <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isScraping || row.status === 'complete' || row.status === 'unnamed'}
            onClick={() =>
              editingName
                ? (onUpdateRowName(row.id, nameDraft, true), setEditingName(false))
                : onScrapeRow(row.id, false)
            }
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed ${
              row.status === 'error'
                ? 'bg-blue-600 text-white hover:bg-blue-700 font-semibold'
                : 'text-slate-700 bg-white border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isScraping ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {row.status === 'error'
              ? 'Retry Row'
              : row.lastScrapedAt
                ? 'Re-scrape'
                : 'Scrape Row'}
          </button>

          <button
            type="button"
            disabled={isScraping || row.status === 'complete' || row.status === 'unnamed'}
            onClick={() => onScrapeRow(row.id, true)}
            title="Force live web search verification for platform-specific ports"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
          >
            <Globe className="w-3.5 h-3.5" aria-hidden="true" />
            Deep Web Search
          </button>
        </div>

        {hasPendingProposals && (
          <button
            type="button"
            onClick={() => onAcceptRow(row.id)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-md hover:bg-emerald-700 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
            Accept Row
          </button>
        )}
      </div>

      <div className="px-5 py-3 border-t border-slate-200 bg-white flex items-center justify-between gap-3">
        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={deleteChecked}
            onChange={(e) => setDeleteChecked(e.target.checked)}
            className="w-3.5 h-3.5 rounded border-slate-300 text-red-600 focus:ring-red-500 cursor-pointer"
          />
          <span>Delete row</span>
        </label>

        {deleteChecked && (
          <button
            type="button"
            onClick={() => {
              onDeleteRow(row.id);
              setDeleteChecked(false);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-red-600 rounded-md hover:bg-red-700 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            Confirm Delete
          </button>
        )}
      </div>
    </aside>
  );
}
