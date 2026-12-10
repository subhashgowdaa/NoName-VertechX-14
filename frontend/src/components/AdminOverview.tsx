import React from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  FileText,
  Info,
  KeyRound,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { evaluateQuorum } from '../domain/ghostPaperLogic';
import { IconTooltip } from './IconTooltip';
import type {
  AuditLogEntry,
  DashboardSummary,
  NavSection,
  PaperRelease,
  QuestionTopic,
} from '../types/ghostPaper';

interface AdminOverviewProps {
  summary: DashboardSummary;
  topics: QuestionTopic[];
  releases: PaperRelease[];
  recentLogs: AuditLogEntry[];
  onNavigate: (section: NavSection, contextId?: string) => void;
}

export const AdminOverview: React.FC<AdminOverviewProps> = ({
  summary,
  topics,
  releases,
  recentLogs,
  onNavigate,
}) => {
  const onlinePct =
    summary.totalCentres > 0 ? Math.round((summary.onlineCentres / summary.totalCentres) * 100) : 0;
  const offlinePct = summary.totalCentres > 0 ? 100 - onlinePct : 0;
  const maxZoneTotal = Math.max(...summary.zones.map((z) => z.total), 1);

  const isFreshWorkspace =
    summary.totalCentres === 0 &&
    summary.registeredQuestions === 0 &&
    summary.generatedPapers === 0 &&
    summary.activeTrustees === 0;

  return (
    <div className="space-y-6">
      {/* Top 5-KPI Executive Strip */}
      <section aria-label="System KPIs" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <div className="gp-section-pop bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600">Total Centres</span>
            <IconTooltip
              label="Total centres info"
              position="bottom"
              align="right"
              description="Tracks all registered examination centres and splits live online links vs offline-buffered sites."
            >
              <Building2 className="w-3.5 h-3.5" />
            </IconTooltip>
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-slate-900 tabular-nums">
            {summary.totalCentres}
          </div>
          <div className="mt-1.5 text-xs text-slate-600 tabular-nums">
            {summary.onlineCentres} online · {summary.offlineCentres} offline
          </div>
        </div>

        <div className="gp-section-pop bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600">Registered Questions</span>
            <IconTooltip
              label="Question bank info"
              position="bottom"
              align="right"
              description="Total items indexed across curriculum domains for balanced round-robin paper compilation."
            >
              <FileText className="w-3.5 h-3.5" />
            </IconTooltip>
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-slate-900 tabular-nums">
            {summary.registeredQuestions.toLocaleString()}
          </div>
          <div className="mt-1.5 text-xs text-slate-600 tabular-nums">
            Across {summary.topicCount} curriculum topic{summary.topicCount === 1 ? '' : 's'}
          </div>
        </div>

        <div className="gp-section-pop bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600">Compiled Papers</span>
            <IconTooltip
              label="Compiled papers info"
              position="bottom"
              align="right"
              description="Sealed AES-256-GCM examination papers awaiting quorum authorization and centre verification."
            >
              <ShieldCheck className="w-3.5 h-3.5" />
            </IconTooltip>
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-slate-900 tabular-nums">
            {summary.generatedPapers}
          </div>
          <div className="mt-1.5 text-xs text-slate-600 tabular-nums">
            {summary.verifiedCentres} verified centre{summary.verifiedCentres === 1 ? '' : 's'}
          </div>
        </div>

        <div className="gp-section-pop bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600">Registered Trustees</span>
            <IconTooltip
              label="Trustees quorum info"
              position="bottom"
              align="right"
              description={`Requires ${summary.quorumRequired} independent trustee HMAC signatures before any paper release unlocks.`}
            >
              <KeyRound className="w-3.5 h-3.5" />
            </IconTooltip>
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-slate-900 tabular-nums">
            {summary.activeTrustees}
          </div>
          <div className="mt-1.5 text-xs font-semibold text-[#15803D] tabular-nums">
            Quorum threshold: {summary.quorumRequired} approvals
          </div>
        </div>

        <div className="gp-section-pop bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600">Pending Approvals</span>
            <IconTooltip
              label="Offline token cap info"
              position="bottom"
              align="right"
              description={`Signed offline wire tokens are strictly capped at ${summary.maxOfflinePayloadBytes} UTF-8 bytes.`}
            >
              <Info className="w-3.5 h-3.5" />
            </IconTooltip>
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-amber-700 tabular-nums">
            {summary.pendingApprovalsCount}
          </div>
          <div className="mt-1.5 text-xs text-slate-600 tabular-nums">
            Offline cap &le; {summary.maxOfflinePayloadBytes} bytes
          </div>
        </div>
      </section>

      {/* Workspace Onboarding Guide when brand new */}
      {isFreshWorkspace && (
        <section className="gp-section-pop bg-white border border-slate-200 rounded-xl p-6 space-y-5 shadow-xs">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Workspace Setup Checklist
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Complete these four steps to build your question bank, authorize trustees, register
              examination centres, and schedule a protected release.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            <button
              type="button"
              onClick={() => onNavigate('papers')}
              className="gp-section-pop text-left p-4 rounded-xl bg-slate-50 border border-slate-200 hover:bg-lime-50/70 transition-colors space-y-2 cursor-pointer"
            >
              <div className="flex items-center justify-between text-[#15803D]">
                <FileText className="w-4 h-4" />
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
              <div className="text-sm font-semibold text-slate-900">01. Topics &amp; Questions</div>
              <p className="text-xs text-slate-600">
                Register curriculum domains, insert questions, and compile a sealed paper.
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('trustees')}
              className="gp-section-pop text-left p-4 rounded-xl bg-slate-50 border border-slate-200 hover:bg-lime-50/70 transition-colors space-y-2 cursor-pointer"
            >
              <div className="flex items-center justify-between text-[#15803D]">
                <Users className="w-4 h-4" />
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
              <div className="text-sm font-semibold text-slate-900">02. Register Trustees</div>
              <p className="text-xs text-slate-600">
                Add at least {summary.quorumRequired} trustees to satisfy quorum authorization.
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('centres')}
              className="gp-section-pop text-left p-4 rounded-xl bg-slate-50 border border-slate-200 hover:bg-lime-50/70 transition-colors space-y-2 cursor-pointer"
            >
              <div className="flex items-center justify-between text-[#15803D]">
                <Building2 className="w-4 h-4" />
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
              <div className="text-sm font-semibold text-slate-900">03. Examination Centres</div>
              <p className="text-xs text-slate-600">
                Register centres across zones and issue credential fingerprints.
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('releases')}
              className="gp-section-pop text-left p-4 rounded-xl bg-slate-50 border border-slate-200 hover:bg-lime-50/70 transition-colors space-y-2 cursor-pointer"
            >
              <div className="flex items-center justify-between text-[#15803D]">
                <ShieldCheck className="w-4 h-4" />
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
              <div className="text-sm font-semibold text-slate-900">04. Schedule Release</div>
              <p className="text-xs text-slate-600">
                Link a compiled paper to a release window and collect quorum approvals.
              </p>
            </button>
          </div>
        </section>
      )}

      {/* Visual Analytics Row: Centre Readiness + Curriculum Question Bank */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left: Zonal Fleet Connectivity & Offline Tolerance */}
        <section className="xl:col-span-6 gp-section-pop bg-white border border-slate-200 rounded-xl p-6 space-y-5 shadow-xs">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-2.5">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Examination Centre Connectivity
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Live link distribution across zones ({summary.offlineTolerancePercent}% offline
                  resilience policy)
                </p>
              </div>
              <IconTooltip
                label="Offline resilience policy info"
                position="bottom"
                description="Up to 20% of centres can run in offline-buffered mode using compact metadata until live release synchronization."
              >
                <Radio className="w-3.5 h-3.5" />
              </IconTooltip>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('offline')}
              className="text-xs font-semibold text-[#15803D] hover:text-[#166534] flex items-center gap-1 whitespace-nowrap cursor-pointer shrink-0"
            >
              <span>Offline Monitoring</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {summary.totalCentres === 0 ? (
            <div className="py-6 text-xs text-slate-600 flex items-center justify-between gap-4 border-t border-slate-200">
              <span>No examination centres registered yet.</span>
              <button
                type="button"
                onClick={() => onNavigate('centres')}
                className="px-3.5 py-2 rounded-lg bg-[#1BE32C] hover:bg-[#17CC26] text-xs font-semibold text-slate-950 whitespace-nowrap cursor-pointer"
              >
                Register Centre
              </button>
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-700 font-medium tabular-nums">
                  <span>
                    Online Centres: {summary.onlineCentres} ({onlinePct}%)
                  </span>
                  <span className="text-amber-700">
                    Offline-Buffered: {summary.offlineCentres} ({offlinePct}%)
                  </span>
                </div>
                <div className="h-3 w-full rounded-md bg-slate-100 overflow-hidden flex">
                  <div
                    style={{ width: `${onlinePct}%` }}
                    className="bg-[#1BE32C] h-full"
                    title={`Online: ${summary.onlineCentres}`}
                  />
                  <div
                    style={{ width: `${offlinePct}%` }}
                    className="bg-amber-500 h-full"
                    title={`Offline: ${summary.offlineCentres}`}
                  />
                </div>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-slate-200">
                <div className="text-xs font-semibold text-slate-800">Regional Zone Breakdown</div>
                {summary.zones.map((z) => {
                  const onlineW = (z.online / maxZoneTotal) * 100;
                  const offlineW = (z.offline / maxZoneTotal) * 100;
                  return (
                    <div key={z.zone} className="grid grid-cols-12 items-center gap-3 text-xs">
                      <div className="col-span-4 sm:col-span-3 text-slate-700 truncate">
                        {z.zone}
                      </div>
                      <div className="col-span-5 sm:col-span-6 h-2.5 rounded bg-slate-100 overflow-hidden flex">
                        <div style={{ width: `${onlineW}%` }} className="bg-[#16A34A] h-full" />
                        <div style={{ width: `${offlineW}%` }} className="bg-amber-500 h-full" />
                      </div>
                      <div className="col-span-3 text-right font-mono text-slate-600 tabular-nums">
                        {z.online} on / {z.offline} off
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>

        {/* Right: Curriculum Topics Pool */}
        <section className="xl:col-span-6 gp-section-pop bg-white border border-slate-200 rounded-xl p-6 space-y-5 shadow-xs">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Question Bank &amp; Curriculum Topics
              </h2>
              <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                {summary.registeredQuestions.toLocaleString()} registered questions across{' '}
                {topics.length} topic{topics.length === 1 ? '' : 's'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('papers')}
              className="text-xs font-semibold text-[#15803D] hover:text-[#166534] flex items-center gap-1 whitespace-nowrap cursor-pointer shrink-0"
            >
              <span>Manage Bank</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {topics.length === 0 ? (
            <div className="py-6 text-xs text-slate-600 flex items-center justify-between gap-4 border-t border-slate-200">
              <span>No curriculum topics added yet.</span>
              <button
                type="button"
                onClick={() => onNavigate('papers')}
                className="px-3.5 py-2 rounded-lg bg-[#1BE32C] hover:bg-[#17CC26] text-xs font-semibold text-slate-950 whitespace-nowrap cursor-pointer"
              >
                Add Topic &amp; Questions
              </button>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-x-6 gap-y-2.5">
              {topics.map((topic) => (
                <div
                  key={topic.id}
                  className="py-1.5 border-b border-slate-200 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-800 truncate">
                      {topic.code} · {topic.name}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {topic.description || 'Active curriculum domain'}
                    </div>
                  </div>
                  <div className="font-mono text-xs font-semibold text-[#15803D] tabular-nums shrink-0">
                    {topic.questionCount} Qs
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Bottom Row: Scheduled Releases + Recent Activity Logs */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <section className="xl:col-span-8 gp-section-pop bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div className="flex items-start gap-2.5">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Release Monitoring &amp; Quorum Status
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Server validates trustee approvals and trusted-time gates before authorizing paper
                  retrieval
                </p>
              </div>
              <IconTooltip
                label="Release gate enforcement info"
                position="bottom"
                description="All 5 security gates (trustee quorum, trusted-time window, credential verification, release assignment, and online link) must pass."
              >
                <ShieldCheck className="w-3.5 h-3.5" />
              </IconTooltip>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('trustees')}
              className="px-3.5 py-2 rounded-lg bg-[#1BE32C] hover:bg-[#17CC26] text-xs font-semibold text-slate-950 whitespace-nowrap cursor-pointer shrink-0"
            >
              Trustee Portal
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-600">
                  <th className="py-3 pl-6 pr-3 font-semibold">Release</th>
                  <th className="py-3 px-3 font-semibold whitespace-nowrap">Paper</th>
                  <th className="py-3 px-3 font-semibold whitespace-nowrap">Scheduled</th>
                  <th className="py-3 px-3 font-semibold whitespace-nowrap">Quorum</th>
                  <th className="py-3 pl-3 pr-6 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {releases.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                      No examination releases scheduled yet.
                    </td>
                  </tr>
                ) : (
                  releases.map((rel) => {
                    const q = evaluateQuorum(rel.approvals, rel.requiredApprovals);
                    return (
                      <tr key={rel.id} className="hover:bg-lime-50/40 transition-colors">
                        <td className="py-3 pl-6 pr-3">
                          <div className="font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                            {rel.id}
                          </div>
                          <div className="text-xs text-slate-600 truncate max-w-[190px]">
                            {rel.subject}
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                          {rel.paperId}
                        </td>
                        <td className="py-3 px-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                          {rel.scheduledReleaseTime}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-1.5 text-xs tabular-nums">
                            {q.thresholdReached ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
                            ) : (
                              <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            )}
                            <span
                              className={`font-mono font-semibold ${
                                q.thresholdReached ? 'text-[#15803D]' : 'text-amber-700'
                              }`}
                            >
                              {q.approvedCount} / {q.totalTrustees}
                            </span>
                            <span className="text-slate-600">
                              {q.thresholdReached ? 'Reached' : 'Pending'}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 pl-3 pr-6 text-right">
                          <button
                            type="button"
                            onClick={() => onNavigate('trustees', rel.id)}
                            className="text-xs font-semibold text-[#15803D] hover:text-[#166534] whitespace-nowrap cursor-pointer"
                          >
                            Review
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="xl:col-span-4 gp-section-pop bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <h2 className="font-display text-lg font-bold text-slate-900">Recent Activity Logs</h2>
            <button
              type="button"
              onClick={() => onNavigate('audit-logs')}
              className="text-xs font-semibold text-[#15803D] hover:text-[#166534] whitespace-nowrap cursor-pointer"
            >
              View All
            </button>
          </div>

          <div className="divide-y divide-slate-200">
            {recentLogs.length === 0 ? (
              <div className="px-6 py-8 text-xs text-slate-500 text-center">
                No audit activity recorded yet.
              </div>
            ) : (
              recentLogs.slice(0, 6).map((log) => (
                <div key={log.id} className="px-6 py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-xs font-semibold text-slate-800 truncate">{log.action}</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {log.actor} · {log.target}
                    </div>
                  </div>
                  <div className="text-right shrink-0 space-y-0.5">
                    <div className="flex items-center justify-end gap-1 text-[11px] font-semibold">
                      {log.outcome === 'blocked' ? (
                        <>
                          <ShieldAlert className="w-3 h-3 text-red-600" />
                          <span className="text-red-700">Blocked</span>
                        </>
                      ) : log.outcome === 'pending' ? (
                        <span className="text-amber-700">Pending</span>
                      ) : (
                        <span className="text-[#15803D]">Verified</span>
                      )}
                    </div>
                    <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {log.timestamp.slice(11)}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
