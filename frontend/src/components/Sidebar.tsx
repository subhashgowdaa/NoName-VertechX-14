import React from 'react';
import {
  Activity,
  Search,
  Building2,
  FileText,
  LayoutDashboard,
  Radio,
  Settings,
  Shield,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import type { NavSection, UserSession } from '../types/ghostPaper';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  session: UserSession;
  pendingApprovalsCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'papers', label: 'Question Papers', icon: FileText },
  { id: 'centres', label: 'Examination Centres', icon: Building2 },
  { id: 'trustees', label: 'Trustees', icon: Users },
  { id: 'releases', label: 'Paper Release', icon: ShieldCheck },
  { id: 'offline', label: 'Offline Monitoring', icon: Radio },
  { id: 'investigation', label: 'Leak Investigation', icon: Search },
  { id: 'audit-logs', label: 'Audit Logs', icon: Activity },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onSelectSection,
  session,
  pendingApprovalsCount,
  mobileOpen,
  onCloseMobile,
}) => {
  const navContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 w-[260px]">
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#1BE32C] flex items-center justify-center text-slate-950 shadow-xs shrink-0">
            <Shield className="w-4 h-4 stroke-[2.25]" />
          </div>
          <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            Ghost Paper
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {NAV_ITEMS.filter(item => item.id !== 'investigation' || session.role === 'admin').map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectSection(item.id);
                onCloseMobile();
              }}
              aria-current={active ? 'page' : undefined}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm transition-all cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16A34A] ${
                active
                  ? 'bg-lime-50 text-[#14532D] font-semibold border border-[#1BE32C]/70 shadow-xs'
                  : 'text-slate-700 font-medium hover:text-slate-900 hover:bg-lime-50/50 hover:border-[#1BE32C]/40 border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${active ? 'text-[#15803D]' : 'text-slate-500'}`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'trustees' && pendingApprovalsCount > 0 && (
                <span className="font-mono text-xs font-semibold text-amber-700 tabular-nums shrink-0">
                  {pendingApprovalsCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200 bg-slate-50/70 space-y-1">
        <div className="text-xs font-semibold text-slate-900 truncate">{session.name}</div>
        <div className="text-xs text-slate-600 truncate">
          {session.roleLabel} · {session.email}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0">{navContent}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{navContent}</div>
        </div>
      )}
    </>
  );
};
