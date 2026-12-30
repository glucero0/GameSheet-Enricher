import * as XLSX from 'xlsx';
import type { CellEnrichmentState, ColumnMapping, GameRow, RowStatus } from '../types';
import { DEFAULT_MAPPING, SAMPLE_ROWS, STANDARD_HEADERS } from '../data/sampleSheet';

function normalizeHeaderKey(header: string): string {
  return header.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function detectColumnMapping(headers: string[]): ColumnMapping {
  const findCol = (candidates: string[], fallback: string): string => {
    for (const candidate of candidates) {
      const exact = headers.find((h) => h.trim().toLowerCase() === candidate.toLowerCase());
      if (exact) return exact;
    }
    for (const candidate of candidates) {
      const normCand = normalizeHeaderKey(candidate);
      const fuzzy = headers.find((h) => normalizeHeaderKey(h) === normCand);
      if (fuzzy) return fuzzy;
    }
    return fallback;
  };

  return {
    name: findCol(['Name', 'Game', 'Title', 'Game Name'], DEFAULT_MAPPING.name),
    developers: findCol(['Developer(s)', 'Developer', 'Developers', 'Dev'], DEFAULT_MAPPING.developers),
    publishers: findCol(['Publisher(s)', 'Publisher', 'Publishers', 'Pub'], DEFAULT_MAPPING.publishers),
    platform: findCol(['Platform(s)', 'Platform', 'Platforms', 'System', 'Console'], DEFAULT_MAPPING.platform),
    store: findCol(['Store', 'Storefront', 'Shop'], DEFAULT_MAPPING.store),
    score: findCol(['Score', 'Rating', 'Metacritic'], DEFAULT_MAPPING.score),
    finished: findCol(['Finished', 'Completed', 'Status', 'Beaten'], DEFAULT_MAPPING.finished),
  };
}

function makeCellState(originalValue: string): CellEnrichmentState {
  const trimmed = originalValue.trim();
  if (trimmed) {
    return {
      originalValue: trimmed,
      proposedValue: '',
      finalValue: trimmed,
      decision: 'locked',
    };
  }
  return {
    originalValue: '',
    proposedValue: '',
    finalValue: '',
    decision: 'pending',
  };
}

export function computeRowStatus(
  developers: CellEnrichmentState,
  publishers: CellEnrichmentState,
  currentStatus?: RowStatus,
  hasError?: boolean,
  name?: string
): RowStatus {
  if (name !== undefined && name.trim() === '') {
    return 'unnamed';
  }

  if (currentStatus === 'queued' || currentStatus === 'scraping') {
    return currentStatus;
  }

  const devNeedsFill = developers.originalValue === '';
  const pubNeedsFill = publishers.originalValue === '';

  if (!devNeedsFill && !pubNeedsFill) {
    return 'complete';
  }

  const devHasProposal = devNeedsFill && developers.proposedValue !== '' && developers.decision === 'pending';
  const pubHasProposal = pubNeedsFill && publishers.proposedValue !== '' && publishers.decision === 'pending';
  if (devHasProposal || pubHasProposal) {
    return 'needs_review';
  }

  const devResolved =
    !devNeedsFill ||
    developers.decision === 'accepted' ||
    developers.decision === 'edited' ||
    (developers.finalValue !== '' && developers.decision !== 'rejected');
  const pubResolved =
    !pubNeedsFill ||
    publishers.decision === 'accepted' ||
    publishers.decision === 'edited' ||
    (publishers.finalValue !== '' && publishers.decision !== 'rejected');

  if (devResolved && pubResolved) {
    return 'approved';
  }

  if (hasError) return 'error';

  return 'missing';
}

export function isRowAllEmpty(row: GameRow): boolean {
  const hasRawValue = Object.values(row.raw).some((v) => v.trim() !== '');
  const hasDevValue =
    row.developers.originalValue.trim() !== '' ||
    row.developers.proposedValue.trim() !== '' ||
    row.developers.finalValue.trim() !== '';
  const hasPubValue =
    row.publishers.originalValue.trim() !== '' ||
    row.publishers.proposedValue.trim() !== '' ||
    row.publishers.finalValue.trim() !== '';
  return (
    !hasRawValue &&
    !hasDevValue &&
    !hasPubValue &&
    row.name.trim() === '' &&
    row.platform.trim() === '' &&
    row.store.trim() === '' &&
    row.score.trim() === '' &&
    row.finished.trim() === ''
  );
}

export function pruneEmptyRows(rows: GameRow[]): GameRow[] {
  return rows
    .filter((row) => !isRowAllEmpty(row))
    .map((row, idx) => ({
      ...row,
      rowIndex: idx + 1,
    }));
}

export function buildRowsFromObjects(
  rawRows: Array<Record<string, string>>,
  headers: string[],
  mapping: ColumnMapping
): { rows: GameRow[]; headers: string[]; removedEmptyCount: number } {
  const ensuredHeaders = [...headers];
  if (!ensuredHeaders.includes(mapping.developers)) ensuredHeaders.push(mapping.developers);
  if (!ensuredHeaders.includes(mapping.publishers)) ensuredHeaders.push(mapping.publishers);

  const nonEmptyRawRows = rawRows.filter((raw) =>
    ensuredHeaders.some((h) => {
      const val = raw[h];
      return val !== undefined && val !== null && String(val).trim() !== '';
    })
  );

  const removedEmptyCount = rawRows.length - nonEmptyRawRows.length;

  const rows: GameRow[] = nonEmptyRawRows.map((raw, idx) => {
    const normalizedRaw: Record<string, string> = {};
    for (const h of ensuredHeaders) {
      const val = raw[h];
      normalizedRaw[h] = val !== undefined && val !== null ? String(val).trim() : '';
    }

    const name = normalizedRaw[mapping.name] ?? '';
    const platform = normalizedRaw[mapping.platform] ?? '';
    const store = normalizedRaw[mapping.store] ?? '';
    const score = normalizedRaw[mapping.score] ?? '';
    const finished = normalizedRaw[mapping.finished] ?? '';

    const developers = makeCellState(normalizedRaw[mapping.developers] ?? '');
    const publishers = makeCellState(normalizedRaw[mapping.publishers] ?? '');
    const status = computeRowStatus(developers, publishers, undefined, undefined, name);

    return {
      id: `row-${idx + 1}-${name.slice(0, 16)}`,
      rowIndex: idx + 1,
      raw: normalizedRaw,
      name,
      platform,
      store,
      score,
      finished,
      developers,
      publishers,
      status,
      sources: [],
    };
  });

  return { rows, headers: ensuredHeaders, removedEmptyCount };
}

export async function parseSpreadsheetBuffer(
  buffer: ArrayBuffer,
  sheetName?: string
): Promise<{
  sheetNames: string[];
  activeSheet: string;
  headers: string[];
  mapping: ColumnMapping;
  rows: GameRow[];
  removedEmptyCount: number;
}> {
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetNames = workbook.SheetNames;
  if (sheetNames.length === 0) {
    throw new Error('The uploaded workbook contains no worksheets.');
  }

  const activeSheet = sheetName && sheetNames.includes(sheetName) ? sheetName : sheetNames[0];
  const worksheet = workbook.Sheets[activeSheet];

  const matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  if (matrix.length === 0) {
    throw new Error(`Worksheet "${activeSheet}" is empty.`);
  }

  const headerRow = (matrix[0] ?? []).map((cell, i) => {
    const txt = String(cell ?? '').trim();
    return txt || `Column ${i + 1}`;
  });

  let emptyMatrixRows = 0;
  const rawObjects: Array<Record<string, string>> = [];
  for (let r = 1; r < matrix.length; r++) {
    const rowArr = matrix[r] ?? [];
    const obj: Record<string, string> = {};
    let hasAnyValue = false;
    for (let c = 0; c < headerRow.length; c++) {
      const val = rowArr[c] !== undefined && rowArr[c] !== null ? String(rowArr[c]).trim() : '';
      if (val) hasAnyValue = true;
      obj[headerRow[c]] = val;
    }
    if (hasAnyValue) {
      rawObjects.push(obj);
    } else {
      emptyMatrixRows++;
    }
  }

  const mapping = detectColumnMapping(headerRow);
  const { rows, headers, removedEmptyCount } = buildRowsFromObjects(
    rawObjects,
    headerRow,
    mapping
  );

  return {
    sheetNames,
    activeSheet,
    headers,
    mapping,
    rows,
    removedEmptyCount: emptyMatrixRows + removedEmptyCount,
  };
}

export function createSampleWorkbookData() {
  const headers = [...STANDARD_HEADERS];
  const mapping = { ...DEFAULT_MAPPING };
  const { rows } = buildRowsFromObjects(SAMPLE_ROWS, headers, mapping);
  return {
    fileName: 'sample_game_catalog.xlsx',
    sheetNames: ['Games'],
    activeSheet: 'Games',
    headers,
    mapping,
    rows,
  };
}

export function exportWorkbookFile(
  rows: GameRow[],
  headers: string[],
  mapping: ColumnMapping,
  fileName: string,
  format: 'xlsx' | 'csv'
): void {
  const exportObjects = rows
    .filter((row) => !isRowAllEmpty(row))
    .map((row) => {
      const record: Record<string, string> = {};
      for (const h of headers) {
        if (h === mapping.developers) {
          record[h] = row.developers.finalValue || row.developers.originalValue;
        } else if (h === mapping.publishers) {
          record[h] = row.publishers.finalValue || row.publishers.originalValue;
        } else {
          record[h] = row.raw[h] ?? '';
        }
      }
      return record;
    });

  const worksheet = XLSX.utils.json_to_sheet(exportObjects, { header: headers });
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Games');

  const baseName = fileName.replace(/\.(xlsx|xls|csv)$/i, '') || 'game_catalog';
  const outName = `${baseName}_enriched.${format}`;

  XLSX.writeFile(workbook, outName, { bookType: format });
}
