import React, { useEffect, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Save, Star } from 'lucide-react';
import type { GameRow } from '../types';

const SCORE_OPTIONS = [-1, 0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100] as const;
const FINISHED_OPTIONS = ['Complete', 'Incomplete', 'Not Started'] as const;
type FinishedOption = (typeof FINISHED_OPTIONS)[number];

function resolveInitialFinished(rawFinished: string): FinishedOption {
  const normalized = rawFinished.trim().toLowerCase();
  if (normalized === 'complete') return 'Complete';
  if (normalized === 'incomplete') return 'Incomplete';
  return 'Not Started';
}

interface ScorerPanelProps {
  row: GameRow | null;
  unscoredCount: number;
  onNavigateUnscored: (direction: 'prev' | 'next') => void;
  onSaveScore: (rowId: string, score: string, finished: string) => void;
}

export function ScorerPanel({
  row,
  unscoredCount,
  onNavigateUnscored,
  onSaveScore,
}: ScorerPanelProps) {
  const [selectedScore, setSelectedScore] = useState<number>(-1);
  const [selectedFinished, setSelectedFinished] = useState<FinishedOption>('Not Started');

  useEffect(() => {
    if (!row) {
      setSelectedScore(-1);
      setSelectedFinished('Not Started');
      return;
    }
    const trimmedScore = row.score.trim();
    if (!trimmedScore) {
      setSelectedScore(-1);
    } else {
      const parsed = Number(trimmedScore);
      setSelectedScore(Number.isFinite(parsed) ? parsed : -1);
    }
    setSelectedFinished(resolveInitialFinished(row.finished));
  }, [row?.id, row?.score, row?.finished]);

  if (!row) {
    return (
      <aside className="w-full lg:w-[400px] xl:w-[430px] shrink-0 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-center items-center text-center min-h-[340px]">
        <Star className="w-7 h-7 text-slate-300 mb-3" aria-hidden="true" />
        <h3 className="text-sm font-semibold text-slate-900">Game Scorer</h3>
        <p className="mt-1.5 text-xs text-slate-500 max-w-[260px] leading-relaxed">
          {unscoredCount === 0
            ? 'All games in your spreadsheet currently have scores assigned.'
            : 'Select an unscored game from the table to choose a score from -1 to 100 and set its Finished status.'}
        </p>
      </aside>
    );
  }

  const devText =
    row.developers.finalValue || row.developers.proposedValue || row.developers.originalValue;
  const pubText =
    row.publishers.finalValue || row.publishers.proposedValue || row.publishers.originalValue;

  return (
    <aside className="w-full lg:w-[400px] xl:w-[430px] shrink-0 bg-white border border-slate-200 rounded-xl flex flex-col max-h-[calc(100vh-250px)] overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70">
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            Row {row.rowIndex}
          </span>
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-slate-500 tabular-nums mr-1">
              {unscoredCount} unscored
            </span>
            <button
              type="button"
              onClick={() => onNavigateUnscored('prev')}
              disabled={unscoredCount <= 1}
              title="Previous unscored game"
              aria-label="Previous unscored game"
              className="p-1 bg-white border border-slate-200 rounded text-slate-600 hover:text-slate-900 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateUnscored('next')}
              disabled={unscoredCount <= 1}
              title="Next unscored game"
              aria-label="Next unscored game"
              className="p-1 bg-white border border-slate-200 rounded text-slate-600 hover:text-slate-900 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <h3 className="text-base font-bold text-slate-900 leading-snug">{row.name}</h3>

        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
          <span>{row.platform || 'No Platform'}</span>
          {row.store && (
            <>
              <span aria-hidden="true">·</span>
              <span>{row.store}</span>
            </>
          )}
          {row.finished && (
            <>
              <span aria-hidden="true">·</span>
              <span>Finished: {row.finished}</span>
            </>
          )}
        </div>

        {(devText || pubText) && (
          <div className="mt-2 pt-2 border-t border-slate-200/70 text-[11px] text-slate-600 space-y-0.5">
            {devText && (
              <div className="truncate">
                <span className="text-slate-500">Dev:</span> {devText}
              </div>
            )}
            {pubText && (
              <div className="truncate">
                <span className="text-slate-500">Pub:</span> {pubText}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="p-5 overflow-y-auto flex-1 space-y-5">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-900">Finished</span>
            <span className="text-xs text-slate-500">{selectedFinished}</span>
          </div>

          <div
            role="radiogroup"
            aria-label={`Finished status for ${row.name}`}
            className="grid grid-cols-3 gap-2"
          >
            {FINISHED_OPTIONS.map((option) => {
              const isSelected = selectedFinished === option;
              return (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => setSelectedFinished(option)}
                  className={`px-2.5 py-2 rounded-md border text-xs font-medium transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    isSelected
                      ? 'bg-blue-50 border-blue-600 text-blue-900 font-semibold'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300'
                  }`}
                >
                  <span>{option}</span>
                  {isSelected && (
                    <Check className="w-3 h-3 text-blue-600 shrink-0" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2.5 pt-4 border-t border-slate-200">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-900">
              Select Score (-1 to 100)
            </span>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              Selected: {selectedScore}
            </span>
          </div>

          <div
            role="radiogroup"
            aria-label={`Score for ${row.name}`}
            className="grid grid-cols-3 gap-2"
          >
            {SCORE_OPTIONS.map((score) => {
              const isSelected = selectedScore === score;
              return (
                <button
                  key={score}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => setSelectedScore(score)}
                  className={`px-3 py-2.5 rounded-md border text-left transition-colors cursor-pointer flex items-center justify-between gap-1.5 ${
                    isSelected
                      ? 'bg-blue-50 border-blue-600 text-blue-900'
                      : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50 hover:border-slate-300'
                  }`}
                >
                  <span className="font-mono text-sm font-semibold tabular-nums">{score}</span>
                  {isSelected && (
                    <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3">
        <span className="text-xs text-slate-500">
          Updates Score &amp; Finished in sheet
        </span>
        <button
          type="button"
          onClick={() => onSaveScore(row.id, String(selectedScore), selectedFinished)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Save className="w-3.5 h-3.5" aria-hidden="true" />
          Save
        </button>
      </div>
    </aside>
  );
}
