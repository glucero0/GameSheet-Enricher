# GameSheet Enricher — Automated Game Spreadsheet Studio

A crisp, light-mode spreadsheet enrichment workspace that ingests local CSV and Excel game catalogs, automatically scrapes missing `Developer(s)` and `Publisher(s)` metadata using each row's `Name` and `Platform(s)`, and presents every discovered change in a side-by-side review queue before exporting the updated workbook.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> The plan below incorporates every choice you confirmed in Phase 1. Please review the workflow and architecture, and click **Proceed** if you are ready for implementation or request adjustments.

- **Confirmed Spreadsheet I/O**: Local `.csv`, `.xlsx`, and `.xls` file upload and export (with a one-click sample dataset option so you can test the pipeline immediately).
- **Confirmed Lookup Strategy**: Multi-source automated scraping combining direct Wikipedia Infobox HTML parsing, Steam storefront lookups, and live web search grounding for platform-specific disambiguation and hard-to-find titles.
- **Confirmed Cell Protection & Review**: Only blank `Developer(s)` and `Publisher(s)` cells are targeted by default; existing values are preserved, and every proposed fill appears in a side-by-side review panel for approval, inline editing, or rejection before export.
- **Confirmed Visual Aesthetic**: Crisp light spreadsheet studio with high-density data rows, hairline borders, and tabular numeric alignment.

---

## 1. Overview & Core Concept

- **What It Does**: Walks row-by-row through an uploaded game catalog matching the 7-column schema (`Name`, `Developer(s)`, `Publisher(s)`, `Platform(s)`, `Store`, `Score`, `Finished`), identifies rows missing `Developer(s)` and/or `Publisher(s)`, runs an automated server-side web lookup pipeline tailored to the game's `Name` and `Platform(s)`, and surfaces proposed updates with clickable source citations for side-by-side review and export.
- **Target Audience / Persona**: Game collectors, backlog curators, archivists, and catalog maintainers managing multi-platform spreadsheets who want accurate developer/publisher attribution without manually researching hundreds of titles.
- **Key Value**: Eliminates tedious manual lookup while preventing silent overwrites or platform-port misattributions (for example, distinguishing the original PC publisher from a console port publisher) through transparent side-by-side verification.

---

## 2. User Experience & Visual Design

### Key User Flows

1. **Import & Schema Validation (Zero State → Loaded Grid)**
   - Users drag-and-drop or browse to upload a `.csv`, `.xlsx`, or `.xls` spreadsheet, or load a pre-built multi-platform sample catalog to preview the workflow.
   - Multi-sheet Excel workbooks allow selecting the target worksheet.
   - Column headers are automatically matched against `Name`, `Developer(s)`, `Publisher(s)`, `Platform(s)`, `Store`, `Score`, and `Finished` (with resilient matching for minor spacing/casing differences while preserving all original columns and untouched values for `Store`, `Score`, and `Finished`).

2. **Queue Scanning & Automated Scraping**
   - Once loaded, the workspace immediately flags rows with blank `Developer(s)` or `Publisher(s)` cells.
   - Users can run **Enrich Missing Rows** across the full queue (with live progress, pause, resume, and cancel controls) or trigger **Scrape Row** on any individual row.
   - Only blank target cells are requested and proposed; populated `Developer(s)` or `Publisher(s)` cells remain locked against automatic changes.

3. **Side-by-Side Review & Inline Editing**
   - Selecting any row opens the **Side-by-Side Review Inspector** adjacent to the grid.
   - Displays original spreadsheet values alongside proposed scraped values for `Developer(s)` and `Publisher(s)`, matched against the row's `Name` and `Platform(s)`.
   - Lists clickable source links (Wikipedia article, Steam store page, or grounded web sources) and extraction notes so the user can verify platform-specific publishers.
   - Users can **Accept**, **Edit Inline**, or **Reject** per cell or per row, or use **Accept All High-Confidence** for verified matches.

4. **Verified Export**
   - Exports the updated spreadsheet back to `.xlsx` or `.csv` with all original columns, row order, and non-target columns (`Store`, `Score`, `Finished`) faithfully preserved.

### Visual Identity & Theme

- **Aesthetic Direction**: Crisp light spreadsheet studio—high-clarity utility inspired by modern tabular editors and archival catalog tools, free of decorative clutter or dark-neon gimmicks.
- **Color Palette & Mood**:
  - *60% Dominant Canvas*: Pure white (`#FFFFFF`) grid surface paired with cool off-white (`#F8FAFC`) workspace backdrop.
  - *30% Structural Surfaces*: Cool slate hairline borders (`#E2E8F0`), subtle surface fills (`#F1F5F9`), deep slate primary ink (`#0F172A`), and muted secondary ink (`#475569`).
  - *10% Accent Budget*: Cobalt blue (`#2563EB`) strictly reserved for primary CTAs (`Enrich Missing`, `Export`), active row selection, and focus rings.
  - *Semantic States (always paired with explicit text labels or icons)*: Emerald (`#16A34A`) for approved/matched cells, Amber (`#D97706`) for pending review/partial matches, Crimson (`#DC2626`) for lookup failures or unverified rows.
- **Typography & Hierarchy**:
  - *Display & Navigation*: `Plus Jakarta Sans` (weights 500, 600, 700) for crisp structural headings and toolbar controls.
  - *Grid & Body Prose*: `DM Sans` (13px–14px dense tabular scannability, 1.5 line height).
  - *Tabular Figures*: `JetBrains Mono` with `font-variant-numeric: tabular-nums` for row numbers, progress counters, and the `Score` column.
- **Component Styling & Layout**:
  - **Top Bar Contract**: Single-row header with `GameSheet Enricher` wordmark on the left, concise single-line section links/breadcrumbs (`Workspace`, `Review Queue`, `Schema Guide`), and a primary `Export Workbook` button on the right.
  - **Master-Detail Split Workspace**: Full-width desktop layout combining a compact summary & filter toolbar above a high-density data grid (`40px` row height) and a docked right-hand Side-by-Side Review Inspector (`380px`–`420px` width) on desktop.
  - **Zero-Pill Discipline**: Row statuses, source counts, and platform metadata render as clean unboxed text with typographic separators (`·`) or compact square-edged status indicators with explicit labels—never floating pill clouds or nested card-within-card shadows.

### Interactive Feedback & Motion

- Smooth 150ms transitions on row selection, filter tab switching, and drawer updates (`transform` / `opacity` only, respecting `prefers-reduced-motion`).
- Real-time row-level progress indicators during batch scraping (`Queued` → `Scraping` → `Pending Review` / `No Match`) plus clear error messages and retry buttons if an individual lookup fails.
- Empty state guides the user directly to upload a file or load the sample catalog; filter empty states offer a one-click reset.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1: Layered Scraping Pipeline (Direct HTML/API Scraping + Grounded Web Search Fallback)**
  - *Chosen Approach*: The server first queries Wikipedia's search and HTML page endpoints to parse the structured game Infobox (`Developer(s)` / `Publisher(s)` rows, matching platform notes where available) and checks the Steam Store API/page when applicable. When direct scraping cannot find the game, encounters ambiguous multi-platform publisher splits, or misses one of the two fields, the server runs a grounded live web search query (`gemini-4-hydrogen` with Google Search grounding) to resolve the exact `Name` + `Platform(s)` pairing and return verified source URLs.
  - *Why*: Direct Wikipedia/Steam scraping is fast, deterministic, and cites canonical game pages directly; pairing it with live search grounding handles regional/console-port publisher differences and obscure indie titles that lack a Wikipedia infobox.
  - *Alternatives Considered*: Pure HTML scraping without search fallback fails frequently on console ports, remasters, and indie titles; pure LLM recall without live web retrieval risks stale or hallucinated publisher data.

- **Decision 2: Server-Side Scraping Proxy with Controlled Batch Concurrency**
  - *Chosen Approach*: All external HTTP requests (Wikipedia, Steam, and Gemini Search Grounding) execute on the Express backend via dedicated API endpoints, orchestrated from the client as a cancellable queue with concurrency throttling (`2–3` rows in flight) and automatic backoff.
  - *Why*: Avoids browser CORS restrictions when scraping external sites, keeps credentials server-side, prevents rate-limiting on external sources, and lets the user pause, inspect, or export partial progress at any point.
  - *Alternatives Considered*: Sending the entire spreadsheet in one monolithic request would block the UI, risk timeouts on large files, and prevent real-time row-by-row review.

- **Decision 3: Non-Destructive Cell Protection & Diff-Based State**
  - *Chosen Approach*: Each row stores `original` values separately from `proposed` scraped values and `accepted` overrides. Only blank `Developer(s)` or `Publisher(s)` cells are marked eligible for enrichment, and `Store`, `Score`, and `Finished` are treated as strictly read-only metadata.
  - *Why*: Guarantees existing curated data is never overwritten without explicit user action, and makes side-by-side comparison and rollback effortless.
  - *Alternatives Considered*: Mutating cells in-place during scraping would make it impossible to audit what changed or revert an incorrect match.

---

## 4. Technical Architecture & Data Strategy

### System & Component Architecture

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                         Browser Workspace (React)                       │
│                                                                         │
│  ┌─────────────────────────┐   ┌──────────────────────────────────────┐ │
│  │  Spreadsheet I/O Engine │   │         Session Store (State)        │ │
│  │  • CSV / XLSX / XLS     │──▶│  • Columns & Original Rows           │ │
│  │  • Header Normalization │   │  • Proposed Diffs & Source Citations │ │
│  │  • Workbook Exporter    │   │  • Queue Status & Filter Criteria    │ │
│  └─────────────────────────┘   └──────────────────┬───────────────────┘ │
│                                                   │                     │
│         ┌─────────────────────────────────────────┴──────────────┐      │
│         ▼                                                        ▼      │
│  ┌────────────────────────────────────┐   ┌───────────────────────────┐ │
│  │        Spreadsheet Data Grid       │   │  Side-by-Side Review Pane │ │
│  │  • Search & Status Filter Tabs     │◀─▶│  • Current vs Proposed    │ │
│  │  • Batch Queue Controls            │   │  • Inline Cell Overrides  │ │
│  │  • Cell-Level Diff Highlights      │   │  • Clickable Source URLs  │ │
│  └────────────────────────────────────┘   └───────────────────────────┘ │
└─────────────────────────────────────┬───────────────────────────────────┘
                                      │ POST /api/enrich-game
                                      ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                       Express Backend Scraping API                      │
│                                                                         │
│  ┌───────────────────────────────────────────────────────────────────┐  │
│  │                   Multi-Source Enrichment Pipeline                │  │
│  │                                                                   │  │
│  │  1. Wikipedia Scraper ──▶ OpenSearch + HTML Infobox Parser        │  │
│  │         │ (missing / platform mismatch)                           │  │
│  │         ▼                                                         │  │
│  │  2. Steam Store Scraper ──▶ Store Search + App Details Extraction │  │
│  │         │ (still incomplete / console-specific publisher needed)  │  │
│  │         ▼                                                         │  │
│  │  3. Live Web Search Grounding ──▶ gemini-4-hydrogen + googleSearch│  │
│  └───────────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────────┘
```

### Data Model & State

- **Spreadsheet Row Record**:
  - `rowIndex`: 1-based tabular row identifier.
  - `raw`: Full key-value map of all original columns from the uploaded sheet (preserving `Store`, `Score`, `Finished`, and any extra user columns).
  - `name`: Extracted `Name` string used as primary lookup key.
  - `platform`: Extracted `Platform(s)` string used to disambiguate ports and console publishers.
  - `developers` / `publishers`: Object tracking `{ originalValue, proposedValue, finalValue, decision: 'locked' | 'pending' | 'accepted' | 'rejected' | 'edited' }`.
  - `enrichment`: `{ status: 'complete' | 'missing' | 'queued' | 'scraping' | 'needs_review' | 'approved' | 'error', sources: Array<{ title, url, provider }>, note?: string, error?: string }`.
- **Workspace Persistence**: Automatically persists the active workbook session in browser storage (`localStorage` / `IndexedDB` fallback) so accidental refreshes do not lose review progress.

### Interactive Component & State Mapping

- **Upload & Sample Loader**: Validates file extension (`.csv`, `.xlsx`, `.xls`), lets the user pick a sheet if an Excel file has multiple tabs, maps the 7 expected columns, and marks rows with blank `Developer(s)` or `Publisher(s)` as `missing` (while already-populated rows are marked `complete` with `locked` cells).
- **Queue Runner**: Iterates through eligible `missing` rows, sending `{ name, platform, needDevelopers, needPublishers }` to `POST /api/enrich-game`. Updates row status live, populates `proposedValue` only for requested blank fields, and transitions rows to `needs_review`. Supports `Pause`, `Resume`, `Cancel`, and per-row `Re-scrape`.
- **Filter & Search Controls**: Segmented tabs (`All`, `Missing`, `Needs Review`, `Approved`, `Complete`) and instant text search across `Name`, `Platform(s)`, `Developer(s)`, and `Publisher(s)` filter the grid without mutating underlying export order.
- **Side-by-Side Review Inspector**: Bound to the active row selection; provides one-click `Accept`, `Reject`, and inline text editing for `Developer(s)` and `Publisher(s)`, updating `finalValue` and row status immediately, plus `Previous / Next Pending` keyboard-friendly stepping for rapid review.
- **Workbook Exporter**: Builds a downloadable `.xlsx` or `.csv` file merging `finalValue` (for accepted/edited cells) or `originalValue` (for locked/rejected/unreviewed cells) into the original column structure so `Store`, `Score`, and `Finished` remain untouched.
