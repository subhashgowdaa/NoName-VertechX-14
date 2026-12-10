import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Fingerprint,
  KeyRound,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import { evaluateQuorum } from '../domain/ghostPaperLogic';
import { ghostPaperApi } from '../services/api';
import { IconTooltip } from './IconTooltip';
import type {
  NavSection,
  PaperRelease,
  TrusteeApprovalRecord,
  TrusteeProfile,
} from '../types/ghostPaper';

interface TrusteeApprovalViewProps {
  trustees: TrusteeProfile[];
  releases: PaperRelease[];
  quorumRequired: number;
  totalTrusteesTarget: number;
  selectedReleaseId: string;
  onSelectRelease: (releaseId: string) => void;
  onAfterAction: () => Promise<void>;
  onNavigate: (section: NavSection, contextId?: string) => void;
}

export const TrusteeApprovalView: React.FC<TrusteeApprovalViewProps> = ({
  trustees,
  releases,
  quorumRequired,
  totalTrusteesTarget,
  selectedReleaseId,
  onSelectRelease,
  onAfterAction,
  onNavigate,
}) => {
  const activeRelease = releases.find((r) => r.id === selectedReleaseId) ?? releases[0] ?? null;

  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [trusteeName, setTrusteeName] = useState('');
  const [trusteeEmail, setTrusteeEmail] = useState('');
  const [trusteeTitle, setTrusteeTitle] = useState('');
  const [registerBusy, setRegisterBusy] = useState(false);
  const [registerError, setRegisterError] = useState<string | null>(null);

  const [signingTrustee, setSigningTrustee] = useState<TrusteeApprovalRecord | null>(null);
  const [signingSecret, setSigningSecret] = useState('');
  const [comment, setComment] = useState('');
  const [decision, setDecision] = useState<'approved' | 'rejected'>('approved');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRegisterTrustee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trusteeName.trim() || !trusteeEmail.includes('@')) {
      setRegisterError('Full name and valid email address are required.');
      return;
    }
    setRegisterBusy(true);
    setRegisterError(null);
    try {
      await ghostPaperApi.registerTrustee({
        name: trusteeName.trim(),
        email: trusteeEmail.trim(),
        title: trusteeTitle.trim() || undefined,
      });
      setTrusteeName('');
      setTrusteeEmail('');
      setTrusteeTitle('');
      setShowRegisterModal(false);
      await onAfterAction();
    } catch (err) {
      setRegisterError(err instanceof Error ? err.message : 'Failed to register trustee.');
    } finally {
      setRegisterBusy(false);
    }
  };

  const openSignModal = (trustee: TrusteeApprovalRecord) => {
    setSigningTrustee(trustee);
    setDecision('approved');
    setComment('');
    setSigningSecret('');
    setError(null);
  };

  const handleConfirmApproval = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signingTrustee || !activeRelease) return;
    if (signingSecret.trim().length < 4) {
      setError('Enter a signing passphrase of at least 4 characters.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await ghostPaperApi.approveRelease(activeRelease.id, {
        trusteeId: signingTrustee.trusteeId,
        decision,
        comment: comment.trim() || undefined,
        signingSecret: signingSecret.trim(),
      });
      setSigningTrustee(null);
      await onAfterAction();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const quorum = activeRelease
    ? evaluateQuorum(activeRelease.approvals, activeRelease.requiredApprovals)
    : null;
  const quorumPercent =
    quorum && quorum.totalTrustees > 0
      ? Math.round((quorum.approvedCount / quorum.totalTrustees) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-2.5">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              Trustee Quorum &amp; Release Authorization
            </h2>
            <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
              {trustees.length} / {totalTrusteesTarget} trustees registered · {quorumRequired}{' '}
              cryptographic approvals required per examination release
            </p>
          </div>
          <IconTooltip
            label="M-of-N trustee signature policy"
            position="bottom"
            description="No single administrator can decrypt a paper alone; threshold trustee signatures must be committed first."
          >
            <KeyRound className="w-3.5 h-3.5" />
          </IconTooltip>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setRegisterError(null);
              setShowRegisterModal(true);
            }}
            className="h-9 px-3.5 rounded-lg bg-[#1BE32C] hover:bg-[#17CC26] text-xs font-semibold text-slate-950 flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-xs transition-colors"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Register Trustee</span>
          </button>

          {activeRelease && releases.length > 0 && (
            <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg overflow-x-auto">
              {releases.map((rel) => {
                const q = evaluateQuorum(rel.approvals, rel.requiredApprovals);
                const active = rel.id === activeRelease.id;
                return (
                  <button
                    key={rel.id}
                    type="button"
                    onClick={() => onSelectRelease(rel.id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#1BE32C] text-slate-950'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-lime-50'
                    }`}
                  >
                    <span className="font-mono">{rel.id}</span> · {q.approvedCount}/
                    {q.totalTrustees}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Registered Trustee Roster */}
      <section className="gp-section-pop bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <h3 className="font-display text-base font-bold text-slate-900">
              Registered Release Trustees ({trustees.length})
            </h3>
            <IconTooltip
              label="Trustee key fingerprint info"
              position="bottom"
              description="Each registered trustee receives a deterministic SHA-256 identity fingerprint used to bind HMAC release approvals."
            >
              <Fingerprint className="w-3.5 h-3.5" />
            </IconTooltip>
          </div>
          <span className="text-xs text-slate-600 tabular-nums">
            Minimum {quorumRequired} needed to schedule a release
          </span>
        </div>

        {trustees.length === 0 ? (
          <div className="px-6 py-8 text-center space-y-2">
            <div className="text-sm font-semibold text-slate-900">
              No release trustees registered yet
            </div>
            <p className="text-xs text-slate-600">
              Register at least {quorumRequired} trustees before scheduling examination paper
              releases.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-600">
                  <th className="py-3 px-6 font-semibold">Trustee ID</th>
                  <th className="py-3 px-4 font-semibold">Name &amp; Title</th>
                  <th className="py-3 px-4 font-semibold">Email</th>
                  <th className="py-3 px-6 font-semibold text-right">Key Fingerprint</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {trustees.map((t) => (
                  <tr key={t.id} className="hover:bg-lime-50/40 transition-colors">
                    <td className="py-2.5 px-6 font-mono text-[#15803D] font-semibold">
                      {t.id} · {t.trusteeNumber}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="text-slate-900 font-semibold">{t.name}</div>
                      <div className="text-[11px] text-slate-500">{t.title}</div>
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">{t.email}</td>
                    <td className="py-2.5 px-6 text-right font-mono font-semibold text-[#15803D]">
                      {t.keyFingerprint}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Active Release Quorum & Signatures */}
      {!activeRelease ? (
        <div className="gp-section-pop bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3 shadow-xs">
          <div className="text-sm font-semibold text-slate-900">
            No scheduled releases awaiting quorum
          </div>
          <p className="text-xs text-slate-600">
            Compile an examination paper and schedule a release in the Paper Release panel to begin
            collecting trustee approvals.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('releases')}
            className="h-9 px-4 rounded-lg bg-[#1BE32C] hover:bg-[#17CC26] text-xs font-semibold text-slate-950 cursor-pointer"
          >
            Go to Paper Release
          </button>
        </div>
      ) : (
        quorum && (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <section className="lg:col-span-5 gp-section-pop bg-white border border-slate-200 rounded-xl p-6 space-y-5 shadow-xs">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-xs font-mono font-semibold text-[#15803D]">
                      {activeRelease.id} · {activeRelease.paperId}
                    </div>
                    <h3 className="font-display text-lg font-bold text-slate-900 mt-0.5">
                      {activeRelease.subject}
                    </h3>
                  </div>

                  {quorum.thresholdReached ? (
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#15803D] shrink-0">
                      <ShieldCheck className="w-4 h-4" />
                      <span>Threshold Reached</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 shrink-0">
                      <Clock className="w-4 h-4" />
                      <span>Quorum Pending</span>
                    </div>
                  )}
                </div>

                <div className="flex items-baseline gap-2">
                  <span className="font-mono text-4xl font-bold text-slate-900 tabular-nums">
                    {quorum.approvedCount} / {quorum.totalTrustees}
                  </span>
                  <span className="text-xs text-slate-600 tabular-nums">
                    (Minimum {activeRelease.requiredApprovals} required)
                  </span>
                </div>

                {/* Quorum Segments */}
                <div className="space-y-2">
                  <div
                    className="grid gap-2"
                    style={{
                      gridTemplateColumns: `repeat(${Math.max(1, activeRelease.approvals.length)}, minmax(0, 1fr))`,
                    }}
                  >
                    {activeRelease.approvals.map((a) => (
                      <div
                        key={a.trusteeId}
                        className={`h-2.5 rounded-sm ${
                          a.status === 'approved'
                            ? 'bg-[#1BE32C]'
                            : a.status === 'rejected'
                              ? 'bg-red-500'
                              : 'bg-slate-200'
                        }`}
                        title={`${a.trusteeNumber}: ${a.status}`}
                      />
                    ))}
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-600 tabular-nums">
                    <span>{quorumPercent}% trustee consensus</span>
                    <span>
                      Trusted time:{' '}
                      <strong
                        className={
                          activeRelease.trustedTimeVerified ? 'text-[#15803D]' : 'text-amber-700'
                        }
                      >
                        {activeRelease.trustedTimeVerified ? 'Verified' : 'Scheduled'}
                      </strong>
                    </span>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-200 space-y-2 text-xs text-slate-600 leading-relaxed">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                    <ShieldAlert className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
                    <span>Enforced Decryption Gate</span>
                  </div>
                  <p>
                    Each trustee signature is computed with HMAC-SHA256. Examination centres remain
                    blocked from retrieving papers until quorum, trusted-time window, and centre
                    credentials all pass simultaneously.
                  </p>
                </div>
              </section>

              <section className="lg:col-span-7 gp-section-pop bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Approval Votes for {activeRelease.id}
                  </h3>
                  <span className="font-mono text-xs text-slate-600">
                    {activeRelease.scheduledReleaseTime}
                  </span>
                </div>

                <div className="divide-y divide-slate-200">
                  {activeRelease.approvals.map((trustee) => (
                    <div
                      key={trustee.trusteeId}
                      className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-lime-50/40 transition-colors"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 text-sm">
                          <span className="font-mono text-xs text-[#15803D] font-semibold">
                            {trustee.trusteeNumber}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-semibold text-slate-900 truncate">
                            {trustee.name}
                          </span>
                        </div>
                        <div className="text-xs text-slate-600">
                          {trustee.title} · ID {trustee.trusteeId}
                        </div>
                        {trustee.signatureFingerprint && (
                          <div className="font-mono text-[11px] text-slate-500">
                            {trustee.signatureFingerprint} · {trustee.approvedAt}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="flex items-center gap-1.5 text-xs font-semibold min-w-[90px]">
                          {trustee.status === 'approved' ? (
                            <>
                              <CheckCircle2 className="w-4 h-4 text-[#15803D]" />
                              <span className="text-[#15803D]">Approved</span>
                            </>
                          ) : trustee.status === 'rejected' ? (
                            <>
                              <XCircle className="w-4 h-4 text-red-600" />
                              <span className="text-red-700">Rejected</span>
                            </>
                          ) : (
                            <>
                              <Clock className="w-4 h-4 text-amber-600" />
                              <span className="text-amber-700">Pending</span>
                            </>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => openSignModal(trustee)}
                          aria-label={
                            trustee.status === 'pending'
                              ? `Submit approval for ${trustee.trusteeNumber}`
                              : `Update approval for ${trustee.trusteeNumber}`
                          }
                          className={`h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                            trustee.status === 'pending'
                              ? 'bg-[#1BE32C] hover:bg-[#17CC26] text-slate-950'
                              : 'border border-slate-300 bg-white hover:bg-lime-50 hover:border-[#1BE32C] text-slate-700'
                          }`}
                        >
                          {trustee.status === 'pending' ? 'Submit Approval' : 'Update'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            {/* Approval History Table */}
            <section className="gp-section-pop bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
              <div className="px-6 py-4 border-b border-slate-200">
                <h3 className="font-display text-base font-bold text-slate-900">
                  Approval History for {activeRelease.id}
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-600">
                      <th className="py-3 px-6 font-semibold">Trustee</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-4 font-semibold">Timestamp</th>
                      <th className="py-3 px-4 font-semibold">Signature Fingerprint</th>
                      <th className="py-3 px-6 font-semibold">Verification Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    {activeRelease.approvals.map((row) => (
                      <tr key={row.trusteeId} className="hover:bg-lime-50/40 transition-colors">
                        <td className="py-3 px-6 text-slate-900 font-semibold">
                          {row.trusteeNumber} · {row.name}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={
                              row.status === 'approved'
                                ? 'text-[#15803D] font-semibold'
                                : row.status === 'rejected'
                                  ? 'text-red-700 font-semibold'
                                  : 'text-amber-700 font-semibold'
                            }
                          >
                            {row.status === 'approved'
                              ? 'Approved'
                              : row.status === 'rejected'
                                ? 'Rejected'
                                : 'Pending'}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600 tabular-nums">
                          {row.approvedAt ?? '—'}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600">
                          {row.signatureFingerprint ?? 'Awaiting signature'}
                        </td>
                        <td className="py-3 px-6 text-slate-600">{row.comment ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )
      )}

      {/* Register Trustee Modal */}
      {showRegisterModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Register release trustee"
          className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleRegisterTrustee}
            className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Register Release Trustee
              </h3>
              <button
                type="button"
                onClick={() => setShowRegisterModal(false)}
                aria-label="Close register trustee modal"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="new-trustee-name"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Full Name
                </label>
                <input
                  id="new-trustee-name"
                  type="text"
                  value={trusteeName}
                  onChange={(e) => setTrusteeName(e.target.value)}
                  placeholder="e.g. Prof. Arvind Kulkarni"
                  className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
                />
              </div>

              <div>
                <label
                  htmlFor="new-trustee-email"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Official Email
                </label>
                <input
                  id="new-trustee-email"
                  type="email"
                  value={trusteeEmail}
                  onChange={(e) => setTrusteeEmail(e.target.value)}
                  placeholder="kulkarni@university.edu"
                  className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
                />
              </div>

              <div>
                <label
                  htmlFor="new-trustee-title"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Designation / Office
                </label>
                <input
                  id="new-trustee-title"
                  type="text"
                  value={trusteeTitle}
                  onChange={(e) => setTrusteeTitle(e.target.value)}
                  placeholder="e.g. Dean of Academic Governance"
                  className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
                />
              </div>
            </div>

            {registerError && (
              <div
                role="alert"
                className="text-xs text-red-700 bg-red-50 border border-red-200 p-2.5 rounded-lg"
              >
                {registerError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowRegisterModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={registerBusy}
                className="px-4 py-2 rounded-lg bg-[#1BE32C] hover:bg-[#17CC26] text-xs font-semibold text-slate-950 cursor-pointer disabled:opacity-50"
              >
                {registerBusy ? 'Registering...' : 'Register Trustee'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Sign Approval Modal */}
      {signingTrustee && activeRelease && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Submit trustee decision for ${signingTrustee.trusteeNumber}`}
          className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleConfirmApproval}
            className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-mono text-xs font-semibold text-[#15803D]">
                  {activeRelease.id} · {signingTrustee.trusteeNumber}
                </div>
                <h3 className="font-display text-lg font-bold text-slate-900 mt-0.5">
                  {signingTrustee.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSigningTrustee(null)}
                aria-label="Close approval modal"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <span className="block text-xs font-semibold text-slate-700 mb-1.5">Decision</span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDecision('approved')}
                    className={`h-9 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                      decision === 'approved'
                        ? 'bg-lime-50 border-[#1BE32C] text-[#14532D]'
                        : 'bg-slate-50 border-slate-300 text-slate-700'
                    }`}
                  >
                    Approve Release
                  </button>
                  <button
                    type="button"
                    onClick={() => setDecision('rejected')}
                    className={`h-9 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                      decision === 'rejected'
                        ? 'bg-red-50 border-red-400 text-red-700'
                        : 'bg-slate-50 border-slate-300 text-slate-700'
                    }`}
                  >
                    Withhold / Reject
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="trustee-secret"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Signing Passphrase
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    id="trustee-secret"
                    type="password"
                    value={signingSecret}
                    onChange={(e) => setSigningSecret(e.target.value)}
                    placeholder="Enter signing passphrase (min 4 chars)"
                    className="w-full h-10 pl-9 pr-3 rounded-lg bg-slate-50 border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="trustee-comment"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Audit Note (Optional)
                </label>
                <input
                  id="trustee-comment"
                  type="text"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Verified release schedule and paper hash"
                  className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
                />
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="text-xs text-red-700 bg-red-50 border border-red-200 p-2.5 rounded-lg"
              >
                {error}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSigningTrustee(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-[#1BE32C] hover:bg-[#17CC26] text-xs font-semibold text-slate-950 cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Signing...' : 'Commit Signature'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
