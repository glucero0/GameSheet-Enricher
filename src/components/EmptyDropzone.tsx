import React, { useRef, useState } from 'react';
import { FileSpreadsheet, Upload, Table2 } from 'lucide-react';

interface EmptyDropzoneProps {
  onFileSelected: (file: File) => void;
  onLoadSample: () => void;
  errorMessage?: string | null;
  isLoading?: boolean;
}

export function EmptyDropzone({
  onFileSelected,
  onLoadSample,
  errorMessage,
  isLoading,
}: EmptyDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onFileSelected(file);
  };

  return (
    <div className="max-w-4xl mx-auto px-6 py-12">
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 text-balance">
          Enrich missing Developer and Publisher columns from your game catalog
        </h1>
        <p className="mt-3 text-base text-slate-600 max-w-2xl leading-relaxed">
          Upload a local CSV or Excel spreadsheet. The studio scans blank{' '}
          <span className="font-medium text-slate-900">Developer(s)</span> and{' '}
          <span className="font-medium text-slate-900">Publisher(s)</span> cells using each
          game&apos;s <span className="font-medium text-slate-900">Name</span> and{' '}
          <span className="font-medium text-slate-900">Platform(s)</span>, then presents
          cited changes for side-by-side approval.
        </p>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`bg-white border rounded-xl p-10 transition-colors ${
          isDragging
            ? 'border-blue-600 bg-blue-50/40'
            : 'border-slate-200 hover:border-slate-300'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".csv,.xlsx,.xls"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onFileSelected(file);
            e.target.value = '';
          }}
        />

        <div className="flex flex-col items-center text-center">
          <div className="w-12 h-12 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 mb-5">
            <FileSpreadsheet className="w-6 h-6" aria-hidden="true" />
          </div>

          <h2 className="text-lg font-semibold text-slate-900">
            Drop your spreadsheet here to begin
          </h2>
          <p className="mt-1.5 text-sm text-slate-500">
            Supports <span className="font-mono text-slate-700">.xlsx</span>,{' '}
            <span className="font-mono text-slate-700">.xls</span>, and{' '}
            <span className="font-mono text-slate-700">.csv</span> workbooks processed
            locally in your browser
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors cursor-pointer disabled:opacity-60"
            >
              <Upload className="w-4 h-4" aria-hidden="true" />
              {isLoading ? 'Reading Workbook...' : 'Select Spreadsheet File'}
            </button>

            <button
              type="button"
              disabled={isLoading}
              onClick={onLoadSample}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer disabled:opacity-60"
            >
              <Table2 className="w-4 h-4" aria-hidden="true" />
              Load Sample Catalog (10 Games)
            </button>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="mt-5 px-4 py-2.5 bg-red-50 border border-red-200 rounded-md text-sm text-red-700"
            >
              {errorMessage}
            </div>
          )}
        </div>

        <div className="mt-10 pt-6 border-t border-slate-100 grid grid-cols-1 md:grid-cols-3 gap-6 text-left">
          <div>
            <div className="text-xs font-semibold text-slate-900">
              1. Expected Schema
            </div>
            <p className="mt-1 text-xs text-slate-500 leading-relaxed">
              Name · Developer(s) · Publisher(s) · Platform(s) · Store · Score · Finished
            </p>
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-900">
              2. Non-Destructive Filling
            </div>
            <p className="mt-1 text-xs text-slate-500 leading-relaxed">
              Only blank Developer(s) and Publisher(s) cells are scraped. Populated cells
              and Score/Store/Finished stay untouched.
            </p>
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-900">
              3. Multi-Source Verification
            </div>
            <p className="mt-1 text-xs text-slate-500 leading-relaxed">
              Queries Wikipedia Infoboxes, Steam Storefront metadata, and live web search
              with clickable source links.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
