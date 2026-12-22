'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LeoBrand } from './LeoBrand';
import { UserProfileDropdown } from './UserProfileDropdown';
import {
  LayoutDashboard,
  Bot,
  FileCheck,
  ArrowRightLeft,
  Binary,
  CheckSquare,
  AlertTriangle,
  Settings,
} from 'lucide-react';

const navGroups = [
  {
    label: 'Overview',
    items: [{ name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard }],
  },
  {
    label: 'Control',
    items: [
      { name: 'Agents', href: '/agents', icon: Bot },
      { name: 'Mandates', href: '/mandates', icon: FileCheck },
      { name: 'Transactions', href: '/transactions', icon: ArrowRightLeft },
    ],
  },
  {
    label: 'Security',
    items: [
      { name: 'Approvals', href: '/approvals', icon: CheckSquare },
      { name: 'Audit Log', href: '/audit', icon: Binary },
      { name: 'Disputes', href: '/disputes', icon: AlertTriangle },
    ],
  },
];

export function Sidebar() {
  const pathname = usePathname();

  const isNavActive = (href: string) => {
    if (href === '/dashboard') return pathname === '/dashboard';
    return pathname === href || pathname?.startsWith(`${href}/`);
  };

  return (
    <aside className="w-60 bg-slate-950 border-r border-slate-800 text-slate-300 flex flex-col justify-between shrink-0 select-none h-screen z-20">
      <div className="overflow-y-auto">
        <div className="px-5 py-4 border-b border-slate-800/80">
          <Link href="/dashboard" className="block">
            <LeoBrand />
          </Link>
        </div>

        <div className="px-3 py-4 space-y-5">
          {navGroups.map((group) => (
            <div key={group.label}>
              <div className="px-3 mb-1.5 text-[11px] font-medium text-slate-500">
                {group.label}
              </div>
              <nav className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = isNavActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-medium transition-colors ${
                        active
                          ? 'bg-slate-800 text-white'
                          : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.name}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>
          ))}
        </div>
      </div>

      <div className="border-t border-slate-800/80 p-3 space-y-2">
        <Link
          href="/settings"
          className={`flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-medium transition-colors ${
            isNavActive('/settings')
              ? 'bg-slate-800 text-white'
              : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900'
          }`}
        >
          <Settings className="w-4 h-4 shrink-0" />
          <span>Settings</span>
        </Link>
        <div className="px-3 py-1 flex items-center justify-between text-[11px] text-slate-500 font-mono">
          <span>Environment</span>
          <span className="text-slate-300">Sandbox</span>
        </div>
        <UserProfileDropdown variant="sidebar" />
      </div>
    </aside>
  );
}
