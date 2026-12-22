'use client';

import React from 'react';
import { UserProfileDropdown } from './UserProfileDropdown';

interface HeaderProps {
  title: string;
  subtitle: string;
  badge?: string;
  actions?: React.ReactNode;
}

export function Header({ title, subtitle, badge, actions }: HeaderProps) {
  return (
    <header className="border-b border-slate-200 bg-white sticky top-0 z-10 px-6 lg:px-8 py-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 max-w-7xl">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-lg font-semibold tracking-tight text-slate-900">{title}</h1>
            {badge && (
              <span className="px-2 py-0.5 rounded text-[11px] font-mono font-medium bg-slate-100 border border-slate-200 text-slate-600">
                {badge}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
        </div>

        <div className="flex items-center gap-3">
          {actions}
          <div className="h-5 w-px bg-slate-200 hidden sm:block" />
          <UserProfileDropdown variant="header" />
        </div>
      </div>
    </header>
  );
}
