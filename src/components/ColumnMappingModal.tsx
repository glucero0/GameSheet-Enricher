import React, { useState } from 'react';
import type { ColumnMapping } from '../types';

interface ColumnMappingPanelProps {
  fileName: string;
  sheetNames: string[];
  activeSheet: string;
  headers: string[];
  mapping: ColumnMapping;
  onChangeSheet: (sheetName: string) => void;
  onApplyMapping: (nextMapping: ColumnMapping) => void;
  onCancel: () => void;
}

const MAPPING_FIELDS: Array<{
  key: keyof ColumnMapping;
  label: string;
  role: string;
}> = [
  { key: 'name', label: 'Name', role: 'Primary lookup key' },
  { key: 'platform', label: 'Platform(s)', role: 'Used to disambiguate ports & publishers' },
  { key: 'developers', label: 'Developer(s)', role: 'Target enrichment column (blanks only)' },
  { key: 'publishers', label: 'Publisher(s)', role: 'Target enrichment column (blanks only)' },
  { key: 'store', label: 'Store', role: 'Read-only storefront hint' },
  { key: 'score', label: 'Score', role: 'Read-only preserved column' },
  { key: 'finished', label: 'Finished', role: 'Read-only preserved column' },
];

export function ColumnMappingPanel({
  fileName,
  sheetNames,
  activeSheet,
  headers,
  mapping,
  onChangeSheet,
  onApplyMapping,
  onCancel,
}: ColumnMappingPanelProps) {
  const [draft, setDraft] = useState<ColumnMapping>(mapping);

  return (
    <div className="max-w-3xl mx-auto px-6 py-8">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex items-start justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Column Mapping &amp; Worksheet
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              File: <span className="font-mono text-slate-700">{fileName}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md cursor-pointer"
          >
            Back to Grid
          </button>
        </div>

        {sheetNames.length > 1 && (
          <div className="mt-5 pb-5 border-b border-slate-200">
            <label
              htmlFor="sheet-select"
              className="block text-xs font-semibold text-slate-700 mb-2"
            >
              Active Excel Worksheet
            </label>
            <select
              id="sheet-select"
              value={activeSheet}
              onChange={(e) => onChangeSheet(e.target.value)}
              className="w-full max-w-xs px-3 py-2 text-sm bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-blue-600"
            >
              {sheetNames.map((sheet) => (
                <option key={sheet} value={sheet}>
                  {sheet}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="mt-5 divide-y divide-slate-100">
          {MAPPING_FIELDS.map((field) => (
            <div
              key={field.key}
              className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div>
                <div className="text-sm font-medium text-slate-900">{field.label}</div>
                <div className="text-xs text-slate-500">{field.role}</div>
              </div>
              <select
                value={draft[field.key]}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, [field.key]: e.target.value }))
                }
                className="w-full sm:w-64 px-3 py-2 text-sm bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-blue-600"
              >
                {!headers.includes(draft[field.key]) && (
                  <option value={draft[field.key]}>
                    {draft[field.key]} (will be added)
                  </option>
                )}
                {headers.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>

        <div className="mt-6 pt-5 border-t border-slate-200 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onApplyMapping(draft)}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700 cursor-pointer"
          >
            Apply Mapping
          </button>
        </div>
      </div>
    </div>
  );
}
