'use client';

import React from 'react';
import { Calendar, ChevronDown, RotateCcw } from 'lucide-react';
import { PeriodFilterMode } from '../lib/exportUtils';

interface PeriodFilterBarProps {
  mode: PeriodFilterMode;
  monthValue: string;
  rangeStart: string;
  rangeEnd: string;
  totalCount: number;
  onModeChange: (mode: PeriodFilterMode) => void;
  onMonthChange: (val: string) => void;
  onRangeStartChange: (val: string) => void;
  onRangeEndChange: (val: string) => void;
  onReset: () => void;
}

export default function PeriodFilterBar({
  mode,
  monthValue,
  rangeStart,
  rangeEnd,
  totalCount,
  onModeChange,
  onMonthChange,
  onRangeStartChange,
  onRangeEndChange,
  onReset,
}: PeriodFilterBarProps) {
  const isFiltered = mode !== 'all';

  return (
    <div className="bg-white rounded-2xl p-3 border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        {/* Mode Selector */}
        <div className="relative">
          <Calendar
            size={14}
            className={`absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${
              isFiltered ? 'text-blue-600' : 'text-slate-400'
            }`}
          />
          <select
            aria-label="Filter periode"
            value={mode}
            onChange={(e) => onModeChange(e.target.value as PeriodFilterMode)}
            className={`appearance-none pl-8 pr-8 py-2 rounded-xl text-xs font-bold border cursor-pointer focus:outline-none focus:border-blue-500 transition-colors ${
              isFiltered
                ? 'bg-blue-50 border-blue-300 text-blue-700'
                : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}
          >
            <option value="all">Semua Periode</option>
            <option value="month">Per Bulan</option>
            <option value="range">Rentang Tanggal</option>
          </select>
          <ChevronDown
            size={14}
            className={`absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none ${
              isFiltered ? 'text-blue-600' : 'text-slate-400'
            }`}
          />
        </div>

        {/* Month Picker */}
        {mode === 'month' && (
          <input
            type="month"
            aria-label="Pilih bulan rekap"
            value={monthValue}
            onChange={(e) => onMonthChange(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-white border border-blue-200 text-xs font-semibold text-slate-800 focus:outline-none focus:border-blue-500"
          />
        )}

        {/* Date Range Pickers */}
        {mode === 'range' && (
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              type="date"
              aria-label="Tanggal mulai periode"
              value={rangeStart}
              onChange={(e) => onRangeStartChange(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl bg-white border border-blue-200 text-xs font-semibold text-slate-800 focus:outline-none focus:border-blue-500"
            />
            <span className="text-[11px] font-bold text-slate-400">s/d</span>
            <input
              type="date"
              aria-label="Tanggal akhir periode"
              value={rangeEnd}
              min={rangeStart || undefined}
              onChange={(e) => onRangeEndChange(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl bg-white border border-blue-200 text-xs font-semibold text-slate-800 focus:outline-none focus:border-blue-500"
            />
          </div>
        )}

        {isFiltered && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-[11px] font-bold cursor-pointer transition-colors"
          >
            <RotateCcw size={12} />
            <span>Reset</span>
          </button>
        )}
      </div>

      <span className="text-[11px] font-semibold text-slate-500 shrink-0">
        Menampilkan <strong className="text-slate-800">{totalCount}</strong> data siap ekspor
      </span>
    </div>
  );
}
