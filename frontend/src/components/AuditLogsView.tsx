import React, { useEffect, useState } from 'react';
import { Activity, CheckCircle2, Clock, Search, ShieldAlert } from 'lucide-react';
import { ghostPaperApi } from '../services/api';
import { IconTooltip } from './IconTooltip';
import type { AuditCategory, AuditLogEntry } from '../types/ghostPaper';

interface AuditLogsViewProps {
  refreshTrigger: number;
}

const CATEGORIES: Array<{ id: AuditCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All Events' },
  { id: 'system', label: 'System Events' },
  { id: 'approval', label: 'Approvals' },
  { id: 'centre_auth', label: 'Centre Auth' },
  { id: 'retrieval', label: 'Retrievals' },
  { id: 'offline_sync', label: 'Offline Sync' },
  { id: 'security_block', label: 'Security Blocks' },
];

export const AuditLogsView: React.FC<AuditLogsViewProps> = ({ refreshTrigger }) => {
  const [category, setCategory] = useState<AuditCategory | 'all'>('all');
  const [search, setSearch] = useState('');
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    ghostPaperApi
      .getAuditLogs({ category, search })
      .then((res) => {
        setLogs(res.logs);
        setError('');
      })
      .catch(() => {
        setLogs([]);
        setError('Backend audit logs unavailable. Check Flask server.');
      });
  }, [category, search, refreshTrigger]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-2.5">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              Cryptographic &amp; Operational Audit Ledger
            </h2>
            <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
              {logs.length} recorded backend security and operational events
            </p>
          </div>
          <IconTooltip
            label="Audit immutability info"
            position="bottom"
            description="Displays recorded backend events. Actor identity and tamper resistance are not yet implemented."
          >
            <Activity className="w-3.5 h-3.5" />
          </IconTooltip>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by actor, CTR-001, EXAM..."
            aria-label="Search audit logs"
            className="h-9 pl-9 pr-3 w-64 rounded-lg bg-white border border-slate-300 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
          />
        </div>
      </div>

      <div className="text-sm font-semibold text-green-700">
        Data source: Python Flask / SQLite
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 text-red-700">
          {error}
        </div>
      )}

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-white border border-slate-200 rounded-lg w-fit shadow-xs">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setCategory(cat.id)}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              category === cat.id
                ? 'bg-[#1BE32C] text-slate-950'
                : 'text-slate-600 hover:text-slate-900 hover:bg-lime-50'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Audit Table */}
      <section className="gp-section-pop bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-600">
                <th className="py-3 px-6 font-semibold">Timestamp</th>
                <th className="py-3 px-4 font-semibold">Actor</th>
                <th className="py-3 px-4 font-semibold">Action</th>
                <th className="py-3 px-4 font-semibold">Target</th>
                <th className="py-3 px-4 font-semibold">Outcome</th>
                <th className="py-3 px-6 font-semibold">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No audit records match the active filters.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-lime-50/40 transition-colors">
                    <td className="py-3 px-6 font-mono text-slate-600 whitespace-nowrap tabular-nums">
                      {log.timestamp}
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-900 font-semibold">{log.actor}</div>
                      <div className="text-[11px] text-slate-500">{log.actorRole}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-800">{log.action}</td>
                    <td className="py-3 px-4 font-mono font-semibold text-[#15803D]">
                      {log.target}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {log.outcome === 'blocked' ? (
                        <span className="text-red-700 font-semibold inline-flex items-center gap-1">
                          <ShieldAlert className="w-3.5 h-3.5" /> Blocked
                        </span>
                      ) : log.outcome === 'pending' ? (
                        <span className="text-amber-700 font-semibold inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" /> Pending
                        </span>
                      ) : (
                        <span className="text-[#15803D] font-semibold inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-6 text-slate-600 max-w-md">{log.details}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
