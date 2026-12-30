export type CellDecision = 'locked' | 'pending' | 'accepted' | 'rejected' | 'edited';

export type RowStatus =
  | 'complete'
  | 'missing'
  | 'queued'
  | 'scraping'
  | 'needs_review'
  | 'approved'
  | 'error'
  | 'unnamed';

export type SourceProvider = 'Wikipedia' | 'Steam' | 'Wikidata' | 'Web Search';

export interface ScrapeSource {
  provider: SourceProvider;
  title: string;
  url: string;
  developers?: string;
  publishers?: string;
}

export interface CellEnrichmentState {
  originalValue: string;
  proposedValue: string;
  finalValue: string;
  decision: CellDecision;
}

export interface GameRow {
  id: string;
  rowIndex: number;
  raw: Record<string, string>;
  name: string;
  platform: string;
  store: string;
  score: string;
  finished: string;
  developers: CellEnrichmentState;
  publishers: CellEnrichmentState;
  status: RowStatus;
  confidence?: 'high' | 'medium' | 'low';
  note?: string;
  error?: string;
  sources: ScrapeSource[];
  lastScrapedAt?: string;
}

export interface ColumnMapping {
  name: string;
  developers: string;
  publishers: string;
  platform: string;
  store: string;
  score: string;
  finished: string;
}

export interface WorkbookState {
  fileName: string;
  sheetNames: string[];
  activeSheet: string;
  headers: string[];
  mapping: ColumnMapping;
  rows: GameRow[];
}

export interface EnrichGameRequest {
  name: string;
  platform: string;
  store?: string;
  needDevelopers: boolean;
  needPublishers: boolean;
  deepSearch?: boolean;
}

export interface EnrichGameResponse {
  developers: string | null;
  publishers: string | null;
  confidence: 'high' | 'medium' | 'low';
  note: string;
  sources: ScrapeSource[];
}

export type FilterTab =
  | 'all'
  | 'missing'
  | 'needs_review'
  | 'approved'
  | 'complete'
  | 'error'
  | 'unnamed'
  | 'scorer';

export type SortColumn =
  | 'rowIndex'
  | 'name'
  | 'developers'
  | 'publishers'
  | 'platform'
  | 'store'
  | 'score'
  | 'finished'
  | 'status';

export interface SortConfig {
  column: SortColumn;
  direction: 'asc' | 'desc';
}
