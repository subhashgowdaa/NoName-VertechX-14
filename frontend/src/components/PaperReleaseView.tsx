import { BackendSecurityConsole } from './BackendSecurityConsole';
import React, { useState } from 'react';
import { CheckCircle2, Clock, Lock, Plus, ShieldCheck, Unlock, X } from 'lucide-react';
import { evaluateQuorum } from '../domain/ghostPaperLogic';
import { ghostPaperApi } from '../services/api';
import { IconTooltip } from './IconTooltip';
import type { NavSection, PaperRelease, QuestionPaper } from '../types/ghostPaper';

interface PaperReleaseViewProps {
  releases: PaperRelease[];
  papers: QuestionPaper[];
  trusteeCount: number;
  quorumRequired: number;
  maxOfflinePayloadBytes: number;
  onToggleWindow: (releaseId: string, open: boolean) => Promise<void>;
  onAfterAction: () => Promise<void>;
  onNavigate: (section: NavSection, contextId?: string) => void;
}

export const PaperReleaseView: React.FC<PaperReleaseViewProps> = ({
  releases,
  papers,
  trusteeCount,
  quorumRequired,
  maxOfflinePayloadBytes,
  onToggleWindow,
  onAfterAction,
  onNavigate,
}) => {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [paperId, setPaperId] = useState('');
  const [scheduledReleaseTime, setScheduledReleaseTime] = useState(
    () => new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC'
  );
  const [openWindowImmediately, setOpenWindowImmediately] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const openScheduleModal = () => {
    setFormError(null);
    setPaperId(papers[0]?.id ?? '');
    setScheduledReleaseTime(new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC');
    setOpenWindowImmediately(false);
    setShowCreateModal(true);
  };

  const handleScheduleRelease = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetPaperId = paperId || papers[0]?.id;
    if (!targetPaperId) {
      setFormError('Compile an examination paper before scheduling a release.');
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      await ghostPaperApi.createRelease({
        paperId: targetPaperId,
        scheduledReleaseTime: scheduledReleaseTime.trim() || undefined,
        openWindowImmediately,
      });
      setShowCreateModal(false);
      await onAfterAction();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to schedule release.');
    } finally {
      setSubmitting(false);
    }
  };

  const canSchedule = papers.length > 0 && trusteeCount >= quorumRequired;

  return (
    <div className="space-y-6">
      <BackendSecurityConsole />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-2.5">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              Release Orchestration &amp; Security Gates
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Every examination release requires {quorumRequired} trustee approvals, an active
              trusted-time window, and a &le;{maxOfflinePayloadBytes}-byte offline release token.
            </p>
          </div>
          <IconTooltip
            label="Release time-window gate info"
            position="bottom"
            description="Even with full trustee quorum, centres stay locked until the trusted-time examination window is opened."
          >
            <ShieldCheck className="w-3.5 h-3.5" />
          </IconTooltip>
        </div>

        <button
          type="button"
          onClick={openScheduleModal}
          className="h-9 px-3.5 rounded-lg bg-[#1BE32C] hover:bg-[#17CC26] text-xs font-semibold text-slate-950 flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0 shadow-xs transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Schedule Release</span>
        </button>
      </div>

      {releases.length === 0 ? (
        <div className="gp-section-pop bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3 shadow-xs">
          <div className="text-sm font-semibold text-slate-900">
            No paper releases scheduled yet
          </div>
          <p className="text-xs text-slate-600 max-w-lg mx-auto">
            {papers.length === 0
              ? 'First compile an examination paper in Question Papers.'
              : trusteeCount < quorumRequired
                ? `Register at least ${quorumRequired} release trustees (currently ${trusteeCount}) in Trustees before scheduling a release.`
                : 'Select a compiled paper to initialize a quorum-protected release schedule.'}
          </p>
          <div className="pt-1 flex flex-wrap justify-center gap-2.5">
            {papers.length === 0 && (
              <button
                type="button"
                onClick={() => onNavigate('papers')}
                className="h-9 px-4 rounded-lg border border-slate-300 bg-white hover:bg-lime-50 hover:border-[#1BE32C] text-xs font-semibold text-slate-800 cursor-pointer"
              >
                Open Question Papers
              </button>
            )}
            {trusteeCount < quorumRequired && (
              <button
                type="button"
                onClick={() => onNavigate('trustees')}
                className="h-9 px-4 rounded-lg border border-slate-300 bg-white hover:bg-lime-50 hover:border-[#1BE32C] text-xs font-semibold text-slate-800 cursor-pointer"
              >
                Register Trustees ({trusteeCount}/{quorumRequired})
              </button>
            )}
            {canSchedule && (
              <button
                type="button"
                onClick={openScheduleModal}
                className="h-9 px-4 rounded-lg bg-[#1BE32C] hover:bg-[#17CC26] text-xs font-semibold text-slate-950 cursor-pointer"
              >
                Schedule First Release
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {releases.map((rel) => {
            const quorum = evaluateQuorum(rel.approvals, rel.requiredApprovals);
            const windowOpen = rel.windowState === 'active_window' && rel.trustedTimeVerified;

            return (
              <div
                key={rel.id}
                className="gp-section-pop bg-white border border-slate-200 rounded-xl p-6 space-y-5 shadow-xs"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono text-[#15803D] font-bold">{rel.id}</span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono font-medium text-slate-700">{rel.paperId}</span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono text-slate-500">{rel.scheduledReleaseTime}</span>
                    </div>
                    <h3 className="font-display text-lg font-bold text-slate-900 mt-1">
                      {rel.subject}
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onToggleWindow(rel.id, !windowOpen)}
                      className={`h-9 px-3.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                        windowOpen
                          ? 'bg-lime-50 border-[#1BE32C] text-[#14532D] hover:bg-lime-100'
                          : 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-lime-50 hover:border-[#1BE32C]'
                      }`}
                    >
                      {windowOpen ? (
                        <>
                          <Unlock className="w-3.5 h-3.5 text-[#15803D]" />
                          <span>Trusted-Time Gate: Open</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3.5 h-3.5 text-slate-600" />
                          <span>Open Time Window</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onNavigate('trustees', rel.id)}
                      className="h-9 px-3.5 rounded-lg bg-[#1BE32C] hover:bg-[#17CC26] text-xs font-semibold text-slate-950 cursor-pointer whitespace-nowrap shadow-xs transition-colors"
                    >
                      Manage Trustees
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                  <div className="bg-slate-50 rounded-lg p-3.5 space-y-1">
                    <div className="text-slate-600">1. Trustee Quorum</div>
                    <div className="flex items-center gap-1.5 font-semibold">
                      {quorum.thresholdReached ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-[#15803D]" />
                          <span className="text-[#15803D] tabular-nums">
                            {quorum.approvedCount} / {quorum.totalTrustees} Approved
                          </span>
                        </>
                      ) : (
                        <>
                          <Clock className="w-4 h-4 text-amber-600" />
                          <span className="text-amber-700 tabular-nums">
                            {quorum.approvedCount} / {quorum.totalTrustees} (Need{' '}
                            {rel.requiredApprovals})
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="bg-slate-50 rounded-lg p-3.5 space-y-1">
                    <div className="text-slate-600">2. Trusted-Time Gate</div>
                    <div
                      className={`font-semibold ${
                        windowOpen ? 'text-[#15803D]' : 'text-amber-700'
                      }`}
                    >
                      {windowOpen ? 'Verified & Active' : 'Scheduled / Locked'}
                    </div>
                  </div>

                  <div className="bg-slate-50 rounded-lg p-3.5 space-y-1">
                    <div className="text-slate-600">3. Offline Token Size</div>
                    <div className="font-mono font-semibold text-[#15803D] tabular-nums">
                      {rel.offlinePackageBytes} / {maxOfflinePayloadBytes} bytes
                    </div>
                  </div>

                  <div className="bg-slate-50 rounded-lg p-3.5 space-y-1">
                    <div className="text-slate-600">4. Centre Delivery</div>
                    <div className="font-semibold text-slate-900">
                      {quorum.thresholdReached && windowOpen
                        ? 'Ready for Verified Centres'
                        : 'Awaiting Prerequisites'}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Schedule Release Modal */}
      {showCreateModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Schedule examination paper release"
          className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleScheduleRelease}
            className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Schedule Paper Release
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                aria-label="Close schedule modal"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="rel-paper"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Compiled Examination Paper
                </label>
                <select
                  id="rel-paper"
                  value={paperId}
                  onChange={(e) => setPaperId(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-300 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
                >
                  {papers.length === 0 ? (
                    <option value="">No compiled papers available</option>
                  ) : (
                    papers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.id} · {p.subject} ({p.totalQuestions} Qs)
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label
                  htmlFor="rel-time"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Scheduled Release Timestamp (UTC)
                </label>
                <input
                  id="rel-time"
                  type="text"
                  value={scheduledReleaseTime}
                  onChange={(e) => setScheduledReleaseTime(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={openWindowImmediately}
                  onChange={(e) => setOpenWindowImmediately(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 accent-[#16A34A]"
                />
                <span>Open trusted-time window immediately upon creation</span>
              </label>
            </div>

            {formError && (
              <div
                role="alert"
                className="text-xs text-red-700 bg-red-50 border border-red-200 p-2.5 rounded-lg"
              >
                {formError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-[#1BE32C] hover:bg-[#17CC26] text-xs font-semibold text-slate-950 cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Scheduling...' : 'Create Release'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
