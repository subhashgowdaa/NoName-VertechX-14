import React from 'react';
import { HelpCircle, LogOut, Menu, Wifi, WifiOff } from 'lucide-react';
import { IconTooltip } from './IconTooltip';
import type { NavSection, UserSession } from '../types/ghostPaper';

interface TopBarProps {
  activeSection: NavSection;
  session: UserSession;
  isOfflineSimulated: boolean;
  onToggleOffline: () => void;
  onOpenMobileMenu: () => void;
  onSignOut: () => void;
}

const SECTION_LABELS: Record<NavSection, string> = {
  overview: 'Overview',
  papers: 'Question Papers',
  centres: 'Examination Centres',
  trustees: 'Trustees',
  releases: 'Paper Release',
  offline: 'Offline Monitoring',
  'investigation': 'Leak Investigation',
  'audit-logs': 'Audit Logs',
  settings: 'Settings',
};

export const TopBar: React.FC<TopBarProps> = ({
  activeSection,
  session,
  isOfflineSimulated,
  onToggleOffline,
  onOpenMobileMenu,
  onSignOut,
}) => {
  return (
    <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="text-slate-500 hidden sm:inline whitespace-nowrap">Ghost Paper</span>
          <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
            /
          </span>
          <h1 className="font-display text-base font-bold text-slate-900 truncate">
            {SECTION_LABELS[activeSection]}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        <IconTooltip
          label="Connectivity gate policy"
          position="bottom"
          align="right"
          description="Switches live vs simulated offline mode so you can verify plaintext paper retrieval stays blocked when disconnected."
        >
          <HelpCircle className="w-3.5 h-3.5" />
        </IconTooltip>

        <button
          type="button"
          onClick={onToggleOffline}
          aria-pressed={isOfflineSimulated}
          aria-label={isOfflineSimulated ? 'Network: Offline' : 'Network: Online'}
          className={`h-9 px-2.5 sm:px-3.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16A34A] ${
            isOfflineSimulated
              ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
              : 'bg-lime-50 border-[#1BE32C]/70 text-[#14532D] hover:bg-lime-100'
          }`}
        >
          {isOfflineSimulated ? (
            <WifiOff className="w-3.5 h-3.5 shrink-0 text-amber-700" />
          ) : (
            <Wifi className="w-3.5 h-3.5 shrink-0 text-[#15803D]" />
          )}
          <span className="sm:hidden">{isOfflineSimulated ? 'Offline' : 'Online'}</span>
          <span className="hidden sm:inline">
            {isOfflineSimulated ? 'Network: Offline' : 'Network: Online'}
          </span>
        </button>

        <span className="hidden md:inline text-xs font-medium text-slate-600 whitespace-nowrap">
          {session.roleLabel}
        </span>

        <button
          type="button"
          onClick={onSignOut}
          aria-label="Sign Out"
          className="h-9 px-2.5 sm:px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 hover:border-slate-400 text-xs font-semibold text-slate-700 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16A34A]"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Sign Out</span>
        </button>
      </div>
    </header>
  );
};
