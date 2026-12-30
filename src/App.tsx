import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCheck,
  Download,
  FileUp,
  Pause,
  Play,
  RotateCw,
  Search,
  Square,
  Trash2,
} from 'lucide-react';
import { TopBar, type ActiveSection } from './components/TopBar';
import { EmptyDropzone } from './components/EmptyDropzone';
import { SpreadsheetGrid } from './components/SpreadsheetGrid';
import { ReviewInspector } from './components/ReviewInspector';
import { ScorerPanel } from './components/ScorerPanel';
import { ColumnMappingPanel } from './components/ColumnMappingModal';
import { SchemaGuideView } from './components/SchemaGuideView';
import {
  buildRowsFromObjects,
  computeRowStatus,
  createSampleWorkbookData,
  exportWorkbookFile,
  parseSpreadsheetBuffer,
  pruneEmptyRows,
} from './utils/spreadsheet';
import { loadSavedWorkbook, saveWorkbookState } from './utils/storage';
import type {
  ColumnMapping,
  EnrichGameResponse,
  FilterTab,
  GameRow,
  RowStatus,
  SortColumn,
  SortConfig,
  WorkbookState,
} from './types';

const STATUS_SORT_LABELS: Record<RowStatus, string> = {
  approved: 'Approved',
  error: 'Lookup Failed',
  missing: 'Missing',
  needs_review: 'Needs Review',
  unnamed: 'No Name',
  queued: 'Queued',
  scraping: 'Scraping',
  complete: 'Skipped',
};

export default function App() {
  const [activeSection, setActiveSection] = useState<ActiveSection>('workspace');
  const [workbook, setWorkbook] = useState<WorkbookState | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);

  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);
  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortConfig, setSortConfig] = useState<SortConfig | null>(null);
  const [isParsingFile, setIsParsingFile] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [confirmDeleteUnnamed, setConfirmDeleteUnnamed] = useState(false);

  const [queueStatus, setQueueStatus] = useState<'idle' | 'running' | 'paused'>('idle');
  const [queueProgress, setQueueProgress] = useState({
    completed: 0,
    total: 0,
    matched: 0,
    failed: 0,
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const rawBufferRef = useRef<ArrayBuffer | null>(null);
  const hasUserMutatedRef = useRef(false);
  const queueControlRef = useRef<{ cancelled: boolean; paused: boolean }>({
    cancelled: false,
    paused: false,
  });
  const rowsRef = useRef<GameRow[]>([]);
  const workbookRef = useRef<WorkbookState | null>(null);

  useEffect(() => {
    let active = true;
    loadSavedWorkbook().then((saved) => {
      if (!active || hasUserMutatedRef.current) {
        setIsHydrated(true);
        return;
      }
      if (saved && Array.isArray(saved.rows)) {
        const sanitizedRows = saved.rows.map((r) => {
          const nextStatus = computeRowStatus(
            r.developers,
            r.publishers,
            undefined,
            Boolean(r.error),
            r.name
          );
          return {
            ...r,
            error: nextStatus === 'error' ? r.error : undefined,
            status: nextStatus,
          };
        });
        setWorkbook({ ...saved, rows: sanitizedRows });
      }
      setIsHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    rowsRef.current = workbook?.rows ?? [];
    workbookRef.current = workbook;
  }, [workbook]);

  useEffect(() => {
    if (!isHydrated) return;
    const timer = window.setTimeout(() => {
      void saveWorkbookState(workbook);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [workbook, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        void saveWorkbookState(workbookRef.current);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [isHydrated]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  const handleFileUpload = useCallback(
    async (file: File) => {
      hasUserMutatedRef.current = true;
      setUploadError(null);
      setIsParsingFile(true);
      try {
        const buffer = await file.arrayBuffer();
        rawBufferRef.current = buffer;
        const parsed = await parseSpreadsheetBuffer(buffer);
        setWorkbook({
          fileName: file.name,
          sheetNames: parsed.sheetNames,
          activeSheet: parsed.activeSheet,
          headers: parsed.headers,
          mapping: parsed.mapping,
          rows: parsed.rows,
        });
        setSelectedRowId(parsed.rows[0]?.id ?? null);
        setFilterTab('all');
        setSearchQuery('');
        setSortConfig(null);
        setActiveSection('workspace');
        showToast(
          parsed.removedEmptyCount > 0
            ? `Loaded ${parsed.rows.length} rows from ${file.name} (deleted ${parsed.removedEmptyCount} empty rows)`
            : `Loaded ${parsed.rows.length} rows from ${file.name}`
        );
      } catch (err) {
        setUploadError(
          err instanceof Error ? err.message : 'Unable to parse spreadsheet file.'
        );
      } finally {
        setIsParsingFile(false);
      }
    },
    [showToast]
  );

  const handleLoadSample = useCallback(() => {
    hasUserMutatedRef.current = true;
    setUploadError(null);
    rawBufferRef.current = null;
    const sample = createSampleWorkbookData();
    setWorkbook(sample);
    setSelectedRowId(sample.rows[0]?.id ?? null);
    setFilterTab('all');
    setSearchQuery('');
    setSortConfig(null);
    setActiveSection('workspace');
    showToast('Loaded 10-game sample catalog');
  }, [showToast]);

  const handleChangeSheet = useCallback(
    async (sheetName: string) => {
      if (!rawBufferRef.current || !workbook) return;
      try {
        const parsed = await parseSpreadsheetBuffer(rawBufferRef.current, sheetName);
        setWorkbook({
          fileName: workbook.fileName,
          ...parsed,
        });
        setSelectedRowId(parsed.rows[0]?.id ?? null);
        setSortConfig(null);
        showToast(`Switched to worksheet "${sheetName}"`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to load worksheet');
      }
    },
    [workbook, showToast]
  );

  const handleApplyMapping = useCallback(
    (nextMapping: ColumnMapping) => {
      setWorkbook((prev) => {
        if (!prev) return null;
        const rawObjects = prev.rows.map((r) => r.raw);
        const { rows, headers } = buildRowsFromObjects(
          rawObjects,
          prev.headers,
          nextMapping
        );
        return {
          ...prev,
          headers,
          mapping: nextMapping,
          rows,
        };
      });
      setActiveSection('workspace');
      showToast('Updated column mapping');
    },
    [showToast]
  );

  const updateRowById = useCallback(
    (rowId: string, updater: (row: GameRow) => GameRow) => {
      setWorkbook((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          rows: prev.rows.map((r) => (r.id === rowId ? updater(r) : r)),
        };
      });
    },
    []
  );

  const scrapeRow = useCallback(
    async (rowId: string, deepSearch = false, nameOverride?: string): Promise<'matched' | 'error' | 'skipped'> => {
      const target = rowsRef.current.find((r) => r.id === rowId);
      if (!target) return 'skipped';

      const lookupName = nameOverride !== undefined ? nameOverride : target.name;
      if (!lookupName.trim()) return 'skipped';
      const needDevelopers = target.developers.originalValue === '';
      const needPublishers = target.publishers.originalValue === '';
      if (!needDevelopers && !needPublishers) return 'skipped';

      updateRowById(rowId, (r) => ({
        ...r,
        status: 'scraping',
        error: undefined,
      }));

      try {
        const res = await fetch('/api/enrich-game', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(25000),
          body: JSON.stringify({
            name: lookupName,
            platform: target.platform,
            store: target.store,
            needDevelopers,
            needPublishers,
            deepSearch,
          }),
        });

        if (!res.ok) {
          const errBody = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errBody.error || `Lookup failed (${res.status})`);
        }

        const data = (await res.json()) as EnrichGameResponse;
        let didMatchAny = false;

        updateRowById(rowId, (r) => {
          const nextDevs =
            r.developers.originalValue === ''
              ? {
                  ...r.developers,
                  proposedValue: data.developers ?? '',
                  decision:
                    data.developers && r.developers.decision === 'rejected'
                      ? ('pending' as const)
                      : r.developers.decision,
                }
              : r.developers;

          const nextPubs =
            r.publishers.originalValue === ''
              ? {
                  ...r.publishers,
                  proposedValue: data.publishers ?? '',
                  decision:
                    data.publishers && r.publishers.decision === 'rejected'
                      ? ('pending' as const)
                      : r.publishers.decision,
                }
              : r.publishers;

          const foundAny = Boolean(
            (r.developers.originalValue === '' && data.developers) ||
              (r.publishers.originalValue === '' && data.publishers)
          );
          didMatchAny = foundAny;

          return {
            ...r,
            developers: nextDevs,
            publishers: nextPubs,
            confidence: data.confidence,
            note: data.note,
            sources: data.sources,
            lastScrapedAt: new Date().toISOString(),
            error: foundAny ? undefined : data.note,
            status: computeRowStatus(nextDevs, nextPubs, undefined, !foundAny, r.name),
          };
        });

        return didMatchAny ? 'matched' : 'error';
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Automated lookup failed.';
        updateRowById(rowId, (r) => ({
          ...r,
          error: msg,
          status: 'error',
        }));
        return 'error';
      }
    },
    [updateRowById]
  );

  const handleStartBatch = useCallback(
    async (mode: 'missing' | 'error' = 'missing') => {
      if (!workbook || queueStatus !== 'idle') return;
      const eligibleIds = workbook.rows
        .filter((r) => (mode === 'error' ? r.status === 'error' : r.status === 'missing'))
        .map((r) => r.id);
      const skippedCount = workbook.rows.filter((r) => r.status === 'complete').length;

      if (eligibleIds.length === 0) {
        showToast(
          skippedCount > 0
            ? `All ${skippedCount} populated rows skipped — no missing fields to scrape.`
            : 'No rows left to scrape.'
        );
        return;
      }

      queueControlRef.current = { cancelled: false, paused: false };
      setQueueStatus('running');
      setQueueProgress({
        completed: 0,
        total: eligibleIds.length,
        matched: 0,
        failed: 0,
      });

      if (mode === 'missing' && skippedCount > 0) {
        showToast(
          `Scraping ${eligibleIds.length} rows with missing fields (skipping ${skippedCount} already populated)`
        );
      }

      setWorkbook((prev) => {
        if (!prev) return null;
        const eligibleSet = new Set(eligibleIds);
        return {
          ...prev,
          rows: prev.rows.map((r) =>
            eligibleSet.has(r.id) ? { ...r, status: 'queued', error: undefined } : r
          ),
        };
      });

      let cursor = 0;
      let matchedTotal = 0;
      let failedTotal = 0;
      const concurrency = 2;

      const worker = async () => {
        while (cursor < eligibleIds.length) {
          if (queueControlRef.current.cancelled) break;

          while (queueControlRef.current.paused && !queueControlRef.current.cancelled) {
            await new Promise((resolve) => window.setTimeout(resolve, 200));
          }

          if (queueControlRef.current.cancelled) break;

          const nextIdx = cursor++;
          const rowId = eligibleIds[nextIdx];
          if (!rowId) break;

          const outcome = await scrapeRow(rowId, mode === 'error');
          if (outcome === 'matched') matchedTotal++;
          else if (outcome === 'error') failedTotal++;

          setQueueProgress((prev) => ({
            ...prev,
            completed: prev.completed + 1,
            matched: prev.matched + (outcome === 'matched' ? 1 : 0),
            failed: prev.failed + (outcome === 'error' ? 1 : 0),
          }));
        }
      };

      await Promise.all(Array.from({ length: concurrency }, () => worker()));

      if (queueControlRef.current.cancelled) {
        setWorkbook((prev) => {
          if (!prev) return null;
          return {
            ...prev,
            rows: prev.rows.map((r) =>
              r.status === 'queued'
                ? { ...r, status: computeRowStatus(r.developers, r.publishers, undefined, undefined, r.name) }
                : r
            ),
          };
        });
        showToast(
          `Stopped batch (${matchedTotal} matched, ${failedTotal} failed)`
        );
      } else {
        showToast(
          `Scraped ${eligibleIds.length} rows: ${matchedTotal} ready for review${
            failedTotal > 0 ? `, ${failedTotal} failed` : ''
          }`
        );
      }

      setQueueStatus('idle');
    },
    [workbook, queueStatus, scrapeRow, showToast]
  );

  const handlePauseResume = useCallback(() => {
    if (queueStatus === 'running') {
      queueControlRef.current.paused = true;
      setQueueStatus('paused');
    } else if (queueStatus === 'paused') {
      queueControlRef.current.paused = false;
      setQueueStatus('running');
    }
  }, [queueStatus]);

  const handleCancelBatch = useCallback(() => {
    queueControlRef.current.cancelled = true;
    queueControlRef.current.paused = false;
  }, []);

  const handleAcceptCell = useCallback(
    (rowId: string, field: 'developers' | 'publishers') => {
      updateRowById(rowId, (r) => {
        const target = r[field];
        if (!target.proposedValue) return r;
        const updated = {
          ...target,
          finalValue: target.proposedValue,
          decision: 'accepted' as const,
        };
        const nextDevs = field === 'developers' ? updated : r.developers;
        let nextPubs = field === 'publishers' ? updated : r.publishers;

        // If Developer(s) is accepted and Publisher(s) is unlocked with no distinct proposal, sync Publisher(s)
        if (
          field === 'developers' &&
          r.publishers.decision !== 'locked' &&
          r.publishers.decision === 'pending' &&
          !r.publishers.proposedValue
        ) {
          nextPubs = {
            ...r.publishers,
            finalValue: target.proposedValue,
            decision: 'accepted' as const,
          };
        }

        const nextStatus = computeRowStatus(nextDevs, nextPubs, undefined, undefined, r.name);
        return {
          ...r,
          developers: nextDevs,
          publishers: nextPubs,
          error: undefined,
          status: nextStatus,
        };
      });
    },
    [updateRowById]
  );

  const handleRejectCell = useCallback(
    (rowId: string, field: 'developers' | 'publishers') => {
      updateRowById(rowId, (r) => {
        const target = r[field];
        if (target.decision === 'locked') return r;
        const updated = {
          ...target,
          finalValue: '',
          decision: 'rejected' as const,
        };
        const nextDevs = field === 'developers' ? updated : r.developers;
        const nextPubs = field === 'publishers' ? updated : r.publishers;
        return {
          ...r,
          [field]: updated,
          status: computeRowStatus(nextDevs, nextPubs, undefined, undefined, r.name),
        };
      });
    },
    [updateRowById]
  );

  const handleEditCell = useCallback(
    (rowId: string, field: 'developers' | 'publishers', value: string) => {
      const currentRow = rowsRef.current.find((r) => r.id === rowId);
      const willSyncPublisher =
        Boolean(currentRow) &&
        field === 'developers' &&
        currentRow?.publishers.decision !== 'locked';

      let didPruneEmpty = false;
      setWorkbook((prev) => {
        if (!prev) return null;
        const mapped = prev.rows.map((r) => {
          if (r.id !== rowId) return r;
          const target = r[field];
          if (target.decision === 'locked') return r;

          const updated = {
            ...target,
            finalValue: value,
            decision: value ? ('edited' as const) : ('rejected' as const),
          };

          const nextDevs = field === 'developers' ? updated : r.developers;
          let nextPubs = field === 'publishers' ? updated : r.publishers;
          const nextRaw = {
            ...r.raw,
            [field === 'developers' ? prev.mapping.developers : prev.mapping.publishers]: value,
          };

          // When Developer(s) is updated, automatically update Publisher(s) unless Publisher(s) is locked
          if (field === 'developers' && r.publishers.decision !== 'locked') {
            nextPubs = {
              ...r.publishers,
              finalValue: value,
              decision: value ? ('edited' as const) : ('rejected' as const),
            };
            nextRaw[prev.mapping.publishers] = value;
          }

          const nextStatus = computeRowStatus(nextDevs, nextPubs, undefined, undefined, r.name);
          return {
            ...r,
            raw: nextRaw,
            developers: nextDevs,
            publishers: nextPubs,
            error: undefined,
            status: nextStatus,
          };
        });

        const pruned = pruneEmptyRows(mapped);
        didPruneEmpty = pruned.length < mapped.length;
        return { ...prev, rows: pruned };
      });

      if (didPruneEmpty) {
        showToast('Deleted empty row');
      } else if (willSyncPublisher && value) {
        showToast('Updated Developer(s) and Publisher(s)');
      }
    },
    [showToast]
  );

  const handleUpdateRowName = useCallback(
    (rowId: string, nextName: string, retryAfterSave = false) => {
      const trimmed = nextName.trim();
      let rowWasDeleted = false;

      setWorkbook((prev) => {
        if (!prev) return null;
        const mapped = prev.rows.map((r) => {
          if (r.id !== rowId) return r;
          const nextRaw = { ...r.raw, [prev.mapping.name]: trimmed };
          return {
            ...r,
            name: trimmed,
            raw: nextRaw,
            error: undefined,
            status: computeRowStatus(r.developers, r.publishers, undefined, undefined, trimmed),
          };
        });
        const pruned = pruneEmptyRows(mapped);
        rowWasDeleted = pruned.length < mapped.length;
        return { ...prev, rows: pruned };
      });

      if (rowWasDeleted) {
        setSelectedRowId((curr) => (curr === rowId ? null : curr));
        showToast('Deleted empty row');
        return;
      }

      if (retryAfterSave) {
        void scrapeRow(rowId, false, trimmed);
      } else {
        showToast('Updated game name');
      }
    },
    [scrapeRow, showToast]
  );

  const handleDeleteRow = useCallback(
    (rowId: string) => {
      const currentRows = rowsRef.current;
      const targetIdx = currentRows.findIndex((r) => r.id === rowId);
      if (targetIdx === -1) return;

      const targetRow = currentRows[targetIdx];
      const deletedLabel = targetRow.name || `Row ${targetRow.rowIndex}`;
      const remainingPreview = currentRows.filter((r) => r.id !== rowId);
      const nextSelectedId =
        remainingPreview.length > 0
          ? remainingPreview[Math.min(targetIdx, remainingPreview.length - 1)].id
          : null;

      setWorkbook((prev) => {
        if (!prev) return null;
        const remaining = prev.rows
          .filter((r) => r.id !== rowId)
          .map((r, idx) => ({ ...r, rowIndex: idx + 1 }));
        return { ...prev, rows: remaining };
      });

      setSelectedRowId((curr) => (curr === rowId ? nextSelectedId : curr));
      showToast(`Deleted "${deletedLabel}"`);
    },
    [showToast]
  );

  const handleAcceptRow = useCallback(
    (rowId: string) => {
      updateRowById(rowId, (r) => {
        const nextDevs =
          r.developers.decision === 'pending' && r.developers.proposedValue
            ? {
                ...r.developers,
                finalValue: r.developers.proposedValue,
                decision: 'accepted' as const,
              }
            : r.developers;
        const nextPubs =
          r.publishers.decision === 'pending' && r.publishers.proposedValue
            ? {
                ...r.publishers,
                finalValue: r.publishers.proposedValue,
                decision: 'accepted' as const,
              }
            : r.publishers;
        return {
          ...r,
          developers: nextDevs,
          publishers: nextPubs,
          status: computeRowStatus(nextDevs, nextPubs, undefined, undefined, r.name),
        };
      });
    },
    [updateRowById]
  );

  const handleAcceptAllHighConfidence = useCallback(() => {
    let acceptedCount = 0;
    setWorkbook((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        rows: prev.rows.map((r) => {
          if (r.status !== 'needs_review' || r.confidence !== 'high') return r;
          acceptedCount++;
          const nextDevs =
            r.developers.decision === 'pending' && r.developers.proposedValue
              ? {
                  ...r.developers,
                  finalValue: r.developers.proposedValue,
                  decision: 'accepted' as const,
                }
              : r.developers;
          const nextPubs =
            r.publishers.decision === 'pending' && r.publishers.proposedValue
              ? {
                  ...r.publishers,
                  finalValue: r.publishers.proposedValue,
                  decision: 'accepted' as const,
                }
              : r.publishers;
          return {
            ...r,
            developers: nextDevs,
            publishers: nextPubs,
            status: computeRowStatus(nextDevs, nextPubs, undefined, undefined, r.name),
          };
        }),
      };
    });
    if (acceptedCount > 0) {
      showToast(`Approved ${acceptedCount} high-confidence rows`);
    } else {
      showToast('No pending high-confidence rows to approve');
    }
  }, [showToast]);

  const handleDeleteAllUnnamed = useCallback(() => {
    const currentRows = rowsRef.current;
    const unnamedIds = new Set(
      currentRows.filter((r) => r.status === 'unnamed' || r.name.trim() === '').map((r) => r.id)
    );
    if (unnamedIds.size === 0) return;

    const remaining = currentRows
      .filter((r) => !unnamedIds.has(r.id))
      .map((r, idx) => ({ ...r, rowIndex: idx + 1 }));

    setWorkbook((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        rows: prev.rows
          .filter((r) => !unnamedIds.has(r.id))
          .map((r, idx) => ({ ...r, rowIndex: idx + 1 })),
      };
    });

    setSelectedRowId((curr) =>
      curr && unnamedIds.has(curr) ? (remaining[0]?.id ?? null) : curr
    );
    setConfirmDeleteUnnamed(false);
    setFilterTab('all');
    showToast(`Deleted ${unnamedIds.size} unnamed row${unnamedIds.size === 1 ? '' : 's'}`);
  }, [showToast]);

  const counts = useMemo(() => {
    const rows = workbook?.rows ?? [];
    return {
      all: rows.length,
      missing: rows.filter(
        (r) => r.status === 'missing' || r.status === 'queued' || r.status === 'scraping'
      ).length,
      needs_review: rows.filter((r) => r.status === 'needs_review').length,
      approved: rows.filter((r) => r.status === 'approved').length,
      complete: rows.filter((r) => r.status === 'complete').length,
      error: rows.filter((r) => r.status === 'error').length,
      unnamed: rows.filter((r) => r.status === 'unnamed').length,
      scorer: rows.filter((r) => r.name.trim() !== '' && r.score.trim() === '').length,
      highConfidencePending: rows.filter(
        (r) => r.status === 'needs_review' && r.confidence === 'high'
      ).length,
    };
  }, [workbook]);

  useEffect(() => {
    if (filterTab !== 'unnamed' || counts.unnamed === 0) {
      setConfirmDeleteUnnamed(false);
    }
  }, [filterTab, counts.unnamed]);

  const filteredRows = useMemo(() => {
    if (!workbook) return [];
    const q = searchQuery.trim().toLowerCase();
    return workbook.rows.filter((r) => {
      if (filterTab === 'scorer') {
        if (r.name.trim() === '' || r.score.trim() !== '') {
          return false;
        }
      } else if (filterTab === 'missing') {
        if (
          r.status !== 'missing' &&
          r.status !== 'queued' &&
          r.status !== 'scraping'
        ) {
          return false;
        }
      } else if (filterTab !== 'all' && r.status !== filterTab) {
        return false;
      }

      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.platform.toLowerCase().includes(q) ||
        r.store.toLowerCase().includes(q) ||
        r.developers.finalValue.toLowerCase().includes(q) ||
        r.developers.proposedValue.toLowerCase().includes(q) ||
        r.publishers.finalValue.toLowerCase().includes(q) ||
        r.publishers.proposedValue.toLowerCase().includes(q)
      );
    });
  }, [workbook, filterTab, searchQuery]);

  const handleSortColumn = useCallback((column: SortColumn) => {
    setSortConfig((prev) => {
      if (!prev || prev.column !== column) {
        return { column, direction: 'asc' };
      }
      if (prev.direction === 'asc') {
        return { column, direction: 'desc' };
      }
      return null;
    });
  }, []);

  const sortedRows = useMemo(() => {
    if (!sortConfig) return filteredRows;

    const { column, direction } = sortConfig;
    const dirMult = direction === 'asc' ? 1 : -1;

    const getDisplayValue = (row: GameRow): string => {
      switch (column) {
        case 'name':
          return row.name.trim();
        case 'developers':
          return (
            row.developers.finalValue ||
            row.developers.proposedValue ||
            row.developers.originalValue
          ).trim();
        case 'publishers':
          return (
            row.publishers.finalValue ||
            row.publishers.proposedValue ||
            row.publishers.originalValue
          ).trim();
        case 'platform':
          return row.platform.trim();
        case 'store':
          return row.store.trim();
        case 'score':
          return row.score.trim();
        case 'finished':
          return row.finished.trim();
        case 'status':
          return STATUS_SORT_LABELS[row.status];
        default:
          return '';
      }
    };

    return [...filteredRows].sort((a, b) => {
      if (column === 'rowIndex') {
        return (a.rowIndex - b.rowIndex) * dirMult;
      }

      const aVal = getDisplayValue(a);
      const bVal = getDisplayValue(b);

      if (!aVal && !bVal) return a.rowIndex - b.rowIndex;
      if (!aVal) return 1;
      if (!bVal) return -1;

      if (column === 'score') {
        const aNum = Number(aVal);
        const bNum = Number(bVal);
        if (Number.isFinite(aNum) && Number.isFinite(bNum)) {
          if (aNum !== bNum) return (aNum - bNum) * dirMult;
          return a.rowIndex - b.rowIndex;
        }
      }

      const cmp = aVal.localeCompare(bVal, undefined, {
        numeric: true,
        sensitivity: 'base',
      });
      if (cmp !== 0) return cmp * dirMult;
      return a.rowIndex - b.rowIndex;
    });
  }, [filteredRows, sortConfig]);

  const selectedRow = useMemo(() => {
    if (!workbook || !selectedRowId) return null;
    return workbook.rows.find((r) => r.id === selectedRowId) ?? null;
  }, [workbook, selectedRowId]);

  const handleNavigatePending = useCallback(
    (direction: 'prev' | 'next') => {
      if (!workbook) return;
      const pendingRows = workbook.rows.filter((r) => r.status === 'needs_review');
      if (pendingRows.length === 0) return;
      const currentIdx = pendingRows.findIndex((r) => r.id === selectedRowId);
      if (currentIdx === -1) {
        setSelectedRowId(pendingRows[0].id);
        return;
      }
      const nextIdx =
        direction === 'next'
          ? (currentIdx + 1) % pendingRows.length
          : (currentIdx - 1 + pendingRows.length) % pendingRows.length;
      setSelectedRowId(pendingRows[nextIdx].id);
    },
    [workbook, selectedRowId]
  );

  const handleNavigateUnscored = useCallback(
    (direction: 'prev' | 'next') => {
      const unscoredRows =
        filterTab === 'scorer'
          ? sortedRows
          : (workbook?.rows ?? []).filter(
              (r) => r.name.trim() !== '' && r.score.trim() === ''
            );
      if (unscoredRows.length === 0) return;
      const currentIdx = unscoredRows.findIndex((r) => r.id === selectedRowId);
      if (currentIdx === -1) {
        setSelectedRowId(unscoredRows[0].id);
        return;
      }
      const nextIdx =
        direction === 'next'
          ? (currentIdx + 1) % unscoredRows.length
          : (currentIdx - 1 + unscoredRows.length) % unscoredRows.length;
      setSelectedRowId(unscoredRows[nextIdx].id);
    },
    [filterTab, sortedRows, workbook, selectedRowId]
  );

  const handleSaveScore = useCallback(
    (rowId: string, scoreValue: string, finishedValue: string) => {
      const trimmedScore = scoreValue.trim();
      const trimmedFinished = finishedValue.trim() || 'Not Started';
      if (!trimmedScore) return;

      const currentIdx = sortedRows.findIndex((r) => r.id === rowId);
      const remainingVisible = sortedRows.filter((r) => r.id !== rowId);
      const nextRow =
        remainingVisible.length > 0
          ? remainingVisible[Math.min(Math.max(0, currentIdx), remainingVisible.length - 1)]
          : null;

      const targetName = rowsRef.current.find((r) => r.id === rowId)?.name || 'row';

      setWorkbook((prev) => {
        if (!prev) return null;
        const scoreHeader = prev.mapping.score || 'Score';
        const finishedHeader = prev.mapping.finished || 'Finished';
        const nextHeaders = [...prev.headers];
        if (!nextHeaders.includes(scoreHeader)) nextHeaders.push(scoreHeader);
        if (!nextHeaders.includes(finishedHeader)) nextHeaders.push(finishedHeader);

        return {
          ...prev,
          headers: nextHeaders,
          rows: prev.rows.map((r) => {
            if (r.id !== rowId) return r;
            return {
              ...r,
              score: trimmedScore,
              finished: trimmedFinished,
              raw: {
                ...r.raw,
                [scoreHeader]: trimmedScore,
                [finishedHeader]: trimmedFinished,
              },
            };
          }),
        };
      });

      if (filterTab === 'scorer') {
        setSelectedRowId(nextRow?.id ?? null);
      }
      showToast(`Saved score ${trimmedScore} (${trimmedFinished}) for "${targetName}"`);
    },
    [filterTab, sortedRows, showToast]
  );

  const handleSelectFilterTab = useCallback(
    (tab: FilterTab) => {
      setFilterTab(tab);
      if (tab === 'scorer' && workbook) {
        const currentIsUnscored = workbook.rows.some(
          (r) => r.id === selectedRowId && r.name.trim() !== '' && r.score.trim() === ''
        );
        if (!currentIsUnscored) {
          const firstUnscored = workbook.rows.find(
            (r) => r.name.trim() !== '' && r.score.trim() === ''
          );
          setSelectedRowId(firstUnscored?.id ?? null);
        }
      }
    },
    [workbook, selectedRowId]
  );

  const handleExport = useCallback(
    (format: 'xlsx' | 'csv') => {
      if (!workbook) return;
      exportWorkbookFile(
        workbook.rows,
        workbook.headers,
        workbook.mapping,
        workbook.fileName,
        format
      );
      showToast(`Exported ${format.toUpperCase()} workbook`);
    },
    [workbook, showToast]
  );

  const handleClearWorkbook = useCallback(() => {
    hasUserMutatedRef.current = true;
    if (queueStatus !== 'idle') {
      queueControlRef.current.cancelled = true;
      queueControlRef.current.paused = false;
      setQueueStatus('idle');
    }
    rawBufferRef.current = null;
    setWorkbook(null);
    setSelectedRowId(null);
    setSortConfig(null);
    setActiveSection('workspace');
    void saveWorkbookState(null);
  }, [queueStatus]);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <TopBar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        hasWorkbook={Boolean(workbook)}
        onExportXlsx={() => handleExport('xlsx')}
      />

      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,.xlsx,.xls"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFileUpload(file);
          e.target.value = '';
        }}
      />

      <main className="flex-1">
        {activeSection === 'guide' ? (
          <SchemaGuideView onBackToWorkspace={() => setActiveSection('workspace')} />
        ) : activeSection === 'mapping' && workbook ? (
          <ColumnMappingPanel
            fileName={workbook.fileName}
            sheetNames={workbook.sheetNames}
            activeSheet={workbook.activeSheet}
            headers={workbook.headers}
            mapping={workbook.mapping}
            onChangeSheet={handleChangeSheet}
            onApplyMapping={handleApplyMapping}
            onCancel={() => setActiveSection('workspace')}
          />
        ) : !workbook ? (
          <EmptyDropzone
            onFileSelected={handleFileUpload}
            onLoadSample={handleLoadSample}
            errorMessage={uploadError}
            isLoading={isParsingFile}
          />
        ) : (
          <div className="max-w-[1600px] mx-auto px-6 py-5 space-y-4">
            {/* Workspace Control Strip */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <h1 className="text-base font-bold text-slate-900">
                      {workbook.fileName}
                    </h1>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs text-slate-600 tabular-nums">
                      {counts.all} rows
                    </span>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs text-slate-600 tabular-nums">
                      {counts.missing} missing credits
                    </span>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs font-medium text-amber-700 tabular-nums">
                      {counts.needs_review} awaiting review
                    </span>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs font-medium text-emerald-700 tabular-nums">
                      {counts.approved} approved
                    </span>
                    {counts.unnamed > 0 && (
                      <>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <button
                          type="button"
                          onClick={() => setFilterTab('unnamed')}
                          className="text-xs font-medium text-orange-700 hover:underline tabular-nums cursor-pointer"
                        >
                          {counts.unnamed} no name
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {queueStatus === 'idle' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleStartBatch('missing')}
                        disabled={counts.missing === 0}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5" aria-hidden="true" />
                        Enrich Missing Rows ({counts.missing})
                      </button>
                      {counts.error > 0 && (
                        <button
                          type="button"
                          onClick={() => handleStartBatch('error')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-md hover:bg-red-100 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                          Retry Failed ({counts.error})
                        </button>
                      )}
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={handlePauseResume}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-amber-50 border border-amber-300 rounded-md hover:bg-amber-100 cursor-pointer whitespace-nowrap"
                      >
                        {queueStatus === 'paused' ? (
                          <>
                            <Play className="w-3.5 h-3.5" aria-hidden="true" />
                            Resume ({queueProgress.completed}/{queueProgress.total})
                          </>
                        ) : (
                          <>
                            <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                            Pause ({queueProgress.completed}/{queueProgress.total})
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={handleCancelBatch}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-md hover:bg-red-50 cursor-pointer whitespace-nowrap"
                      >
                        <Square className="w-3.5 h-3.5" aria-hidden="true" />
                        Stop
                      </button>
                    </>
                  )}

                  {counts.highConfidencePending > 0 && (
                    <button
                      type="button"
                      onClick={handleAcceptAllHighConfidence}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      Approve High-Confidence ({counts.highConfidencePending})
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleExport('csv')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    Export CSV
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                  >
                    <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
                    Replace File
                  </button>

                  <button
                    type="button"
                    onClick={handleClearWorkbook}
                    title="Close current workbook"
                    aria-label="Close current workbook"
                    className="p-2 text-slate-500 hover:text-red-600 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {queueStatus !== 'idle' && queueProgress.total > 0 && (
                <div className="pt-2 space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums">
                    <span>
                      {queueStatus === 'paused' ? 'Paused' : 'Enriching'} {queueProgress.completed}{' '}
                      of {queueProgress.total} rows
                    </span>
                    <span>
                      {queueProgress.matched} matched · {queueProgress.failed} failed
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-600 transition-all duration-150"
                      style={{
                        width: `${Math.round(
                          (queueProgress.completed / Math.max(1, queueProgress.total)) * 100
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Filter Tabs & Search Row */}
              <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
                  {(
                    [
                      { id: 'all', label: 'All Rows', count: counts.all },
                      { id: 'missing', label: 'Missing', count: counts.missing },
                      {
                        id: 'needs_review',
                        label: 'Needs Review',
                        count: counts.needs_review,
                      },
                      { id: 'approved', label: 'Approved', count: counts.approved },
                      { id: 'complete', label: 'Skipped', count: counts.complete },
                      { id: 'error', label: 'Failed', count: counts.error },
                      { id: 'unnamed', label: 'No Name', count: counts.unnamed },
                      { id: 'scorer', label: 'Scorer', count: counts.scorer },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => handleSelectFilterTab(tab.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        filterTab === tab.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}{' '}
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums ml-1">
                        {tab.count}
                      </span>
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-72">
                  <Search
                    className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter by game, platform, studio..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>
            </div>

            {filterTab === 'unnamed' && counts.unnamed > 0 && (
              <div className="bg-orange-50/70 border border-orange-200 rounded-xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-orange-950">
                    Review Rows Without a Name ({counts.unnamed})
                  </div>
                  <p className="text-xs text-orange-800">
                    These rows have an empty or whitespace-only Name field while other columns
                    contain values. Add a game name to keep a row, or delete them all once
                    reviewed.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-orange-950 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={confirmDeleteUnnamed}
                      onChange={(e) => setConfirmDeleteUnnamed(e.target.checked)}
                      className="w-3.5 h-3.5 rounded border-orange-300 text-red-600 focus:ring-red-500 cursor-pointer"
                    />
                    <span>Reviewed all {counts.unnamed} rows</span>
                  </label>
                  <button
                    type="button"
                    disabled={!confirmDeleteUnnamed}
                    onClick={handleDeleteAllUnnamed}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-red-600 rounded-md hover:bg-red-700 disabled:bg-slate-200 disabled:text-slate-400 transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Delete All Unnamed ({counts.unnamed})
                  </button>
                </div>
              </div>
            )}

            {/* Master-Detail Grid + Side-by-Side Review Inspector / Scorer */}
            <div className="flex flex-col lg:flex-row items-stretch gap-4">
              <SpreadsheetGrid
                rows={sortedRows}
                selectedRowId={selectedRowId}
                sortConfig={sortConfig}
                onSortColumn={handleSortColumn}
                onSelectRow={setSelectedRowId}
                onScrapeSingleRow={(id) => scrapeRow(id, false)}
                onAcceptCell={handleAcceptCell}
                onUpdateRowName={handleUpdateRowName}
                hasActiveFilters={filterTab !== 'all' || searchQuery.trim() !== ''}
                onResetFilters={() => {
                  setFilterTab('all');
                  setSearchQuery('');
                }}
                emptyTitle={
                  filterTab === 'scorer' && !searchQuery.trim()
                    ? 'All games in your spreadsheet have scores'
                    : undefined
                }
                emptyDescription={
                  filterTab === 'scorer' && !searchQuery.trim()
                    ? 'Switch to All Rows to review or edit existing scores, or export your updated workbook.'
                    : undefined
                }
              />

              {filterTab === 'scorer' ? (
                <ScorerPanel
                  row={sortedRows.find((r) => r.id === selectedRowId) ?? null}
                  unscoredCount={counts.scorer}
                  onNavigateUnscored={handleNavigateUnscored}
                  onSaveScore={handleSaveScore}
                />
              ) : (
                <ReviewInspector
                  row={selectedRow}
                  pendingReviewCount={counts.needs_review}
                  onNavigatePending={handleNavigatePending}
                  onAcceptCell={handleAcceptCell}
                  onRejectCell={handleRejectCell}
                  onEditCell={handleEditCell}
                  onAcceptRow={handleAcceptRow}
                  onScrapeRow={scrapeRow}
                  onUpdateRowName={handleUpdateRowName}
                  onDeleteRow={handleDeleteRow}
                />
              )}
            </div>
          </div>
        )}
      </main>

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 bg-slate-900 text-white text-xs font-medium rounded-lg shadow-lg"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
