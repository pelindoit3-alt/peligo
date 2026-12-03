'use client';

import React from 'react';

export interface BottomNavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  active?: boolean;
  badge?: number;
  danger?: boolean;
  onClick: () => void;
}

interface BottomNavProps {
  items: BottomNavItem[];
}

export default function BottomNav({ items }: BottomNavProps) {
  return (
    <nav
      aria-label="Navigasi utama"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1.5rem)] max-w-md"
    >
      <div className="bg-white/95 backdrop-blur-md border border-slate-200/90 shadow-xl shadow-slate-900/10 rounded-2xl px-2 py-1.5 flex items-center justify-around gap-1">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={item.onClick}
            className={`relative flex-1 flex flex-col items-center justify-center gap-0.5 py-2 px-2 rounded-xl text-[11px] font-semibold transition-all cursor-pointer active:scale-95 ${
              item.danger
                ? 'text-slate-500 hover:text-red-600 hover:bg-red-50'
                : item.active
                ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/25'
                : 'text-slate-600 hover:text-blue-600 hover:bg-slate-50'
            }`}
          >
            <div className="relative">
              {item.icon}
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span
                  className={`absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-bold flex items-center justify-center ${
                    item.active ? 'bg-amber-400 text-slate-900' : 'bg-amber-500 text-white'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </div>
            <span className="truncate max-w-full leading-tight">{item.label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}
