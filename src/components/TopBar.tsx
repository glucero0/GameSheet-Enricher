import React from 'react';
import { Download } from 'lucide-react';

export type ActiveSection = 'workspace' | 'mapping' | 'guide';

interface TopBarProps {
  activeSection: ActiveSection;
  onSelectSection: (section: ActiveSection) => void;
  hasWorkbook: boolean;
  onExportXlsx: () => void;
}

export function TopBar({
  activeSection,
  onSelectSection,
  hasWorkbook,
  onExportXlsx,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
      <div className="max-w-[1600px] mx-auto px-6 h-14 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => onSelectSection('workspace')}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 rounded"
        >
          GameSheet Enricher
        </button>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          <button
            type="button"
            onClick={() => onSelectSection('workspace')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSection === 'workspace'
                ? 'border-blue-600 text-slate-900'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            Workspace
          </button>
          <button
            type="button"
            onClick={() => onSelectSection('mapping')}
            disabled={!hasWorkbook}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              !hasWorkbook
                ? 'border-transparent text-slate-300 cursor-not-allowed'
                : activeSection === 'mapping'
                  ? 'border-blue-600 text-slate-900 cursor-pointer'
                  : 'border-transparent text-slate-600 hover:text-slate-900 cursor-pointer'
            }`}
          >
            Column Mapping
          </button>
          <button
            type="button"
            onClick={() => onSelectSection('guide')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSection === 'guide'
                ? 'border-blue-600 text-slate-900'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            Schema Guide
          </button>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onExportXlsx}
            disabled={!hasWorkbook}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              hasWorkbook
                ? 'bg-blue-600 text-white hover:bg-blue-700 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600'
                : 'bg-slate-100 text-slate-400 cursor-not-allowed'
            }`}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export Workbook
          </button>
        </div>
      </div>
    </header>
  );
}
