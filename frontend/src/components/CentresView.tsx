import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Fingerprint,
  KeyRound,
  Lock,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Wifi,
  WifiOff,
  X,
  XCircle,
} from 'lucide-react';
import { ghostPaperApi } from '../services/api';
import { IconTooltip } from './IconTooltip';
import type {
  ExaminationCentre,
  PaperRelease,
  RetrievalEvaluationResult,
} from '../types/ghostPaper';

interface CentresViewProps {
  selectedCentreId: string;
  onSelectCentreId: (id: string) => void;
  releases: PaperRelease[];
  isOfflineSimulated: boolean;
  onAfterAction: () => Promise<void>;
}

const ZONES = ['North Zone', 'South Zone', 'East Zone', 'West Zone', 'Central Zone'];

export const CentresView: React.FC<CentresViewProps> = ({
  selectedCentreId,
  onSelectCentreId,
  releases,
  isOfflineSimulated,
  onAfterAction,
}) => {
  const [activeCentre, setActiveCentre] = useState<ExaminationCentre | null>(null);
  const [activeRelease, setActiveRelease] = useState<PaperRelease | null>(null);
  const [quorumInfo, setQuorumInfo] = useState<{
    approvedCount: number;
    thresholdReached: boolean;
  } | null>(null);

  const [assignReleaseId, setAssignReleaseId] = useState('');

  const [retrievalResult, setRetrievalResult] = useState<{
    authorized: boolean;
    error?: string;
    evaluation?: RetrievalEvaluationResult;
    paperManifest?: {
      paperId: string;
      subject: string;
      examCode: string;
      totalQuestions: number;
      durationMinutes: number;
      encryptionScheme: string;
      packageHash: string;
      watermarkedForCentre: string;
      issuedAt: string;
      topicDistribution: Array<{ topicId: string; topicName: string; count: number }>;
      questions: Array<{
        number: number;
        id: string;
        prompt: string;
        difficulty: string;
      }>;
    };
  } | null>(null);

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newCentreId, setNewCentreId] = useState('');
  const [newCentreName, setNewCentreName] = useState('');
  const [newCentreCity, setNewCentreCity] = useState('');
  const [newCentreZone, setNewCentreZone] = useState('North Zone');
  const [newCentreReleaseId, setNewCentreReleaseId] = useState('');
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [showVerifyModal, setShowVerifyModal] = useState(false);
  const [credentialInput, setCredentialInput] = useState('');
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const [actionBusy, setActionBusy] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  // Directory state
  const [directoryCentres, setDirectoryCentres] = useState<ExaminationCentre[]>([]);
  const [directoryTotal, setDirectoryTotal] = useState(0);
  const [directoryCounts, setDirectoryCounts] = useState({
    all: 0,
    online: 0,
    offline: 0,
    verified: 0,
    unverified: 0,
  });
  const [search, setSearch] = useState('');
  const [networkFilter, setNetworkFilter] = useState<'all' | 'online' | 'offline'>('all');
  const [authFilter, setAuthFilter] = useState<'all' | 'verified' | 'unverified'>('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const loadCentreDetail = useCallback(async (id: string) => {
    if (!id) {
      setActiveCentre(null);
      setActiveRelease(null);
      setQuorumInfo(null);
      return;
    }
    try {
      const data = await ghostPaperApi.getCentre(id);
      setActiveCentre(data.centre);
      setActiveRelease(data.release);
      setQuorumInfo(data.quorum);
      setAssignReleaseId(data.centre.assignedReleaseId ?? '');
    } catch {
      setActiveCentre(null);
    }
  }, []);

  const loadDirectory = useCallback(async () => {
    try {
      const res = await ghostPaperApi.getCentres({
        search,
        network: networkFilter,
        auth: authFilter,
        page,
        pageSize: 10,
      });
      setDirectoryCentres(res.centres);
      setDirectoryTotal(res.total);
      setTotalPages(res.totalPages);
      setDirectoryCounts(res.counts);
      if (!selectedCentreId && res.centres[0]) {
        onSelectCentreId(res.centres[0].id);
      }
    } catch {
      // handled gracefully
    }
  }, [search, networkFilter, authFilter, page, selectedCentreId, onSelectCentreId]);

  useEffect(() => {
    setRetrievalResult(null);
    setActionMessage(null);
    loadCentreDetail(selectedCentreId);
  }, [selectedCentreId, loadCentreDetail]);

  useEffect(() => {
    loadDirectory();
  }, [loadDirectory]);

  const handleCreateCentre = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCentreName.trim() || !newCentreCity.trim()) {
      setCreateError('Institution name and city are required.');
      return;
    }

    setCreateBusy(true);
    setCreateError(null);
    try {
      const res = await ghostPaperApi.createCentre({
        id: newCentreId.trim() || undefined,
        name: newCentreName.trim(),
        city: newCentreCity.trim(),
        zone: newCentreZone,
        assignedReleaseId: newCentreReleaseId || undefined,
      });
      setNewCentreId('');
      setNewCentreName('');
      setNewCentreCity('');
      setNewCentreReleaseId('');
      setShowCreateModal(false);
      onSelectCentreId(res.centre.id);
      await loadDirectory();
      await onAfterAction();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to register centre.');
    } finally {
      setCreateBusy(false);
    }
  };

  const handleAssignRelease = async () => {
    if (!activeCentre || !assignReleaseId) return;
    setActionBusy(true);
    setActionMessage(null);
    try {
      const res = await ghostPaperApi.assignReleaseToCentre(activeCentre.id, assignReleaseId);
      setActiveCentre(res.centre);
      await loadCentreDetail(res.centre.id);
      await loadDirectory();
      await onAfterAction();
      setActionMessage(`Assigned release ${assignReleaseId} to ${res.centre.id}.`);
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : 'Failed to assign release.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleVerifyCentre = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCentre) return;
    if (!credentialInput.trim()) {
      setVerifyError('Enter the centre credential fingerprint.');
      return;
    }
    setActionBusy(true);
    setVerifyError(null);
    setActionMessage(null);
    try {
      const res = await ghostPaperApi.verifyCentre({
        centreId: activeCentre.id,
        credentialCode: credentialInput.trim(),
      });
      setActiveCentre(res.centre);
      setShowVerifyModal(false);
      setCredentialInput('');
      setActionMessage(`Centre ${res.centre.id} credentials verified by authorization server.`);
      await loadDirectory();
      await onAfterAction();
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleToggleCentreNetwork = async () => {
    if (!activeCentre) return;
    setActionBusy(true);
    setActionMessage(null);
    try {
      const nextStatus = activeCentre.networkStatus === 'online' ? 'offline' : 'online';
      const res = await ghostPaperApi.setCentreNetwork(activeCentre.id, nextStatus);
      setActiveCentre(res.centre);
      await loadDirectory();
      await onAfterAction();
      setActionMessage(`Centre ${res.centre.id} link updated to ${res.centre.networkStatus}.`);
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : 'Network update failed.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleRetrievePaper = async () => {
    if (!activeCentre) return;
    setActionBusy(true);
    setActionMessage(null);
    try {
      const res = await ghostPaperApi.retrievePaper({
        centreId: activeCentre.id,
        releaseId: activeCentre.assignedReleaseId ?? undefined,
        clientOnline: !isOfflineSimulated,
      });
      setRetrievalResult(res);
      if (res.centre) {
        setActiveCentre(res.centre);
      }
      if (res.error && !res.evaluation) {
        setActionMessage(res.error);
      }
      await loadDirectory();
      await onAfterAction();
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : 'Paper retrieval request failed.');
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-2.5">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              Examination Centres &amp; Paper Retrieval
            </h2>
            <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
              {directoryCounts.all} registered centre{directoryCounts.all === 1 ? '' : 's'} ·{' '}
              {directoryCounts.verified} verified · {directoryCounts.online} online
            </p>
          </div>
          <IconTooltip
            label="5-gate centre retrieval info"
            position="bottom"
            description="Retrieval enforces online connectivity, verified centre credential fingerprint, assigned release, quorum, and active time window."
          >
            <ShieldCheck className="w-3.5 h-3.5" />
          </IconTooltip>
        </div>

        <button
          type="button"
          onClick={() => {
            setCreateError(null);
            setNewCentreReleaseId(releases[0]?.id ?? '');
            setShowCreateModal(true);
          }}
          className="h-9 px-3.5 rounded-lg bg-[#1BE32C] hover:bg-[#17CC26] text-xs font-semibold text-slate-950 flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0 shadow-xs transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Register Centre</span>
        </button>
      </div>

      {/* Active Centre Operations Portal */}
      {activeCentre ? (
        <section className="gp-section-pop bg-white border border-slate-200 rounded-xl p-6 space-y-6 shadow-xs">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-5">
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <span className="font-mono text-[#15803D] font-bold">{activeCentre.id}</span>
                <span aria-hidden="true">·</span>
                <span>{activeCentre.zone}</span>
                <span aria-hidden="true">·</span>
                <span>{activeCentre.city}</span>
              </div>
              <h3 className="font-display text-xl font-bold text-slate-900 mt-1">
                {activeCentre.name}
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleToggleCentreNetwork}
                disabled={actionBusy}
                className="h-10 px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-lime-50 hover:border-[#1BE32C] text-xs font-semibold text-slate-800 flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50 transition-colors"
              >
                {activeCentre.networkStatus === 'online' ? (
                  <>
                    <WifiOff className="w-3.5 h-3.5 text-amber-600" />
                    <span>Set Centre Offline</span>
                  </>
                ) : (
                  <>
                    <Wifi className="w-3.5 h-3.5 text-[#15803D]" />
                    <span>Set Centre Online</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setVerifyError(null);
                  setCredentialInput('');
                  setShowVerifyModal(true);
                }}
                disabled={actionBusy}
                className="h-10 px-4 rounded-lg border border-slate-300 bg-white hover:bg-lime-50 hover:border-[#1BE32C] text-xs font-semibold text-slate-800 flex items-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-50 transition-colors"
              >
                <ShieldCheck className="w-4 h-4 text-[#15803D]" />
                <span>Verify Centre</span>
              </button>

              <button
                type="button"
                onClick={handleRetrievePaper}
                disabled={actionBusy}
                className="h-10 px-4 rounded-lg bg-[#1BE32C] hover:bg-[#17CC26] text-xs font-semibold text-slate-950 flex items-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-50 shadow-xs transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Retrieve Examination Paper</span>
              </button>
            </div>
          </div>

          {/* Key Centre Telemetry Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="bg-slate-50 rounded-lg p-3.5">
              <div className="text-[11px] text-slate-600">Centre ID</div>
              <div className="mt-1 font-mono text-sm font-bold text-slate-900">
                {activeCentre.id}
              </div>
            </div>

            <div className="bg-slate-50 rounded-lg p-3.5">
              <div className="text-[11px] text-slate-600">Assigned Paper</div>
              <div className="mt-1 font-mono text-sm font-bold text-[#15803D]">
                {activeCentre.assignedPaperId ?? 'Unassigned'}
              </div>
            </div>

            <div className="bg-slate-50 rounded-lg p-3.5">
              <div className="text-[11px] text-slate-600">Authentication</div>
              <div
                className={`mt-1 text-sm font-semibold flex items-center gap-1.5 ${
                  activeCentre.authStatus === 'verified' ? 'text-[#15803D]' : 'text-amber-700'
                }`}
              >
                {activeCentre.authStatus === 'verified' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{activeCentre.authStatus === 'verified' ? 'Verified' : 'Unverified'}</span>
              </div>
            </div>

            <div className="bg-slate-50 rounded-lg p-3.5">
              <div className="text-[11px] text-slate-600">Network Link</div>
              <div
                className={`mt-1 text-sm font-semibold flex items-center gap-1.5 ${
                  !isOfflineSimulated && activeCentre.networkStatus === 'online'
                    ? 'text-[#15803D]'
                    : 'text-amber-700'
                }`}
              >
                {!isOfflineSimulated && activeCentre.networkStatus === 'online' ? (
                  <>
                    <Wifi className="w-3.5 h-3.5 shrink-0" />
                    <span>Online</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3.5 h-3.5 shrink-0" />
                    <span>Offline</span>
                  </>
                )}
              </div>
            </div>

            <div className="bg-slate-50 rounded-lg p-3.5">
              <div className="text-[11px] text-slate-600">Release Gate</div>
              <div className="mt-1 font-mono text-sm font-bold text-slate-900">
                {activeRelease?.windowState === 'active_window'
                  ? 'Window Open'
                  : activeRelease
                    ? 'Scheduled'
                    : 'No Release'}
              </div>
            </div>

            <div className="bg-slate-50 rounded-lg p-3.5">
              <div className="text-[11px] text-slate-600">Paper Retrieval</div>
              <div
                className={`mt-1 text-sm font-semibold ${
                  activeCentre.retrievalStatus === 'authorized'
                    ? 'text-[#15803D]'
                    : activeCentre.retrievalStatus === 'blocked'
                      ? 'text-red-700'
                      : 'text-slate-700'
                }`}
              >
                {activeCentre.retrievalStatus === 'authorized'
                  ? 'Authorized'
                  : activeCentre.retrievalStatus === 'blocked'
                    ? 'Blocked'
                    : 'Waiting'}
              </div>
            </div>
          </div>

          {/* Release Assignment + Issued Fingerprint */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-2 border-t border-slate-200 text-xs">
            <div className="text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
              <IconTooltip
                label="Credential fingerprint explanation"
                position="top"
                description="Copy this issued fingerprint into Verify Centre to authenticate this examination node before paper release."
              >
                <Fingerprint className="w-3.5 h-3.5" />
              </IconTooltip>
              <span>
                Issued Credential Fingerprint:{' '}
                <strong className="font-mono text-slate-900 select-all">
                  {activeCentre.credentialFingerprint}
                </strong>
              </span>
              {activeCentre.examinationSubject && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Subject:{' '}
                    <strong className="text-slate-900">{activeCentre.examinationSubject}</strong>
                  </span>
                </>
              )}
              {quorumInfo && activeRelease && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    Quorum:{' '}
                    <strong
                      className={quorumInfo.thresholdReached ? 'text-[#15803D]' : 'text-amber-700'}
                    >
                      {quorumInfo.approvedCount} / {activeRelease.totalTrustees}
                    </strong>
                  </span>
                </>
              )}
            </div>

            {releases.length > 0 && (
              <div className="flex items-center gap-2 shrink-0">
                <select
                  aria-label="Assign release to centre"
                  value={assignReleaseId}
                  onChange={(e) => setAssignReleaseId(e.target.value)}
                  className="h-8 px-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
                >
                  <option value="">Select release to assign...</option>
                  {releases.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.id} · {r.paperId}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAssignRelease}
                  disabled={!assignReleaseId || actionBusy}
                  className="h-8 px-3 rounded-lg border border-slate-300 bg-white hover:bg-lime-50 hover:border-[#1BE32C] disabled:opacity-40 text-xs font-semibold text-slate-800 cursor-pointer whitespace-nowrap"
                >
                  Assign
                </button>
              </div>
            )}
          </div>

          {actionMessage && (
            <div className="text-xs font-medium text-[#14532D] bg-lime-50 border border-[#1BE32C]/60 rounded-lg px-4 py-2.5">
              {actionMessage}
            </div>
          )}

          {/* Security Gate Evaluation Output */}
          {retrievalResult?.evaluation && (
            <div
              className={`rounded-xl border p-5 space-y-4 ${
                retrievalResult.authorized
                  ? 'bg-emerald-50 border-emerald-200'
                  : 'bg-red-50 border-red-200'
              }`}
            >
              <div className="flex items-start gap-3">
                {retrievalResult.authorized ? (
                  <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                )}
                <div>
                  <div
                    className={`text-sm font-bold ${
                      retrievalResult.authorized ? 'text-[#14532D]' : 'text-red-800'
                    }`}
                  >
                    {retrievalResult.authorized
                      ? 'Authorized Examination Paper Retrieval'
                      : `Security Gate Blocked (${retrievalResult.evaluation.code})`}
                  </div>
                  <p className="text-xs text-slate-700 mt-1">{retrievalResult.evaluation.reason}</p>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-2 border-t border-slate-200/80">
                {retrievalResult.evaluation.checks.map((chk) => (
                  <div key={chk.id} className="text-xs space-y-1">
                    <div className="flex items-center gap-1.5 font-semibold">
                      {chk.passed ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                      )}
                      <span className={chk.passed ? 'text-[#15803D]' : 'text-red-700'}>
                        {chk.label}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 leading-snug">{chk.detail}</div>
                  </div>
                ))}
              </div>

              {retrievalResult.authorized && retrievalResult.paperManifest && (
                <div className="bg-white rounded-lg p-4 space-y-4 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-900 flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-[#15803D]" />
                      <span>
                        Authorized Delivery Manifest · {retrievalResult.paperManifest.paperId}
                      </span>
                    </span>
                    <span className="font-mono font-semibold text-[#15803D]">
                      Watermarked: {retrievalResult.paperManifest.watermarkedForCentre} ·{' '}
                      {retrievalResult.paperManifest.totalQuestions} Question
                      {retrievalResult.paperManifest.totalQuestions === 1 ? '' : 's'}
                    </span>
                  </div>

                  <div className="divide-y divide-slate-200 max-h-60 overflow-y-auto">
                    {retrievalResult.paperManifest.questions.map((q) => (
                      <div key={q.id} className="py-2 text-xs flex items-start gap-3">
                        <span className="font-mono font-semibold text-[#15803D] shrink-0 tabular-nums">
                          Q{String(q.number).padStart(2, '0')}
                        </span>
                        <span className="text-slate-800 flex-1">{q.prompt}</span>
                        <span className="font-mono text-[11px] text-slate-500 shrink-0">
                          {q.difficulty}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      ) : (
        <div className="gp-section-pop bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3 shadow-xs">
          <div className="text-sm font-semibold text-slate-900">
            No examination centres registered yet
          </div>
          <p className="text-xs text-slate-600 max-w-md mx-auto">
            Register an examination centre to issue its hardware credential fingerprint, assign an
            examination paper release, and run retrieval authorization checks.
          </p>
          <button
            type="button"
            onClick={() => {
              setCreateError(null);
              setNewCentreReleaseId(releases[0]?.id ?? '');
              setShowCreateModal(true);
            }}
            className="h-9 px-4 rounded-lg bg-[#1BE32C] hover:bg-[#17CC26] text-xs font-semibold text-slate-950 cursor-pointer"
          >
            Register First Examination Centre
          </button>
        </div>
      )}

      {/* Examination Centre Registry Table */}
      <section className="gp-section-pop bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-lg font-bold text-slate-900">
              Examination Centre Registry ({directoryCounts.all})
            </h3>
            <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
              {directoryCounts.online} online · {directoryCounts.offline} offline ·{' '}
              {directoryCounts.verified} verified · {directoryCounts.unverified} unverified
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search ID, city, paper..."
                aria-label="Search examination centres"
                className="h-9 pl-8 pr-3 w-52 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
              />
            </div>

            <select
              aria-label="Filter by network status"
              value={networkFilter}
              onChange={(e) => {
                setNetworkFilter(e.target.value as 'all' | 'online' | 'offline');
                setPage(1);
              }}
              className="h-9 px-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-800 focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
            >
              <option value="all">All Links</option>
              <option value="online">Online Only</option>
              <option value="offline">Offline Only</option>
            </select>

            <select
              aria-label="Filter by credential status"
              value={authFilter}
              onChange={(e) => {
                setAuthFilter(e.target.value as 'all' | 'verified' | 'unverified');
                setPage(1);
              }}
              className="h-9 px-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-800 focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
            >
              <option value="all">All Credentials</option>
              <option value="verified">Verified</option>
              <option value="unverified">Unverified</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-600">
                <th className="py-3 px-6 font-semibold">Centre ID</th>
                <th className="py-3 px-4 font-semibold">Institution &amp; Zone</th>
                <th className="py-3 px-4 font-semibold">Assigned Paper</th>
                <th className="py-3 px-4 font-semibold">Authentication</th>
                <th className="py-3 px-4 font-semibold">Network</th>
                <th className="py-3 px-6 font-semibold text-right">Select</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {directoryCentres.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No examination centres found.
                  </td>
                </tr>
              ) : (
                directoryCentres.map((centre) => {
                  const isSelected = centre.id === activeCentre?.id;
                  return (
                    <tr
                      key={centre.id}
                      className={
                        isSelected ? 'bg-lime-50/70' : 'hover:bg-lime-50/35 transition-colors'
                      }
                    >
                      <td className="py-2.5 px-6 font-mono font-semibold text-[#15803D]">
                        {centre.id}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="text-slate-900 font-semibold">{centre.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {centre.city} · {centre.zone}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-700">
                        {centre.assignedPaperId ?? '—'}
                      </td>
                      <td className="py-2.5 px-4">
                        <span
                          className={
                            centre.authStatus === 'verified'
                              ? 'text-[#15803D] font-semibold'
                              : 'text-amber-700 font-semibold'
                          }
                        >
                          {centre.authStatus === 'verified' ? 'Verified' : 'Unverified'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4">
                        <span
                          className={
                            centre.networkStatus === 'online'
                              ? 'text-[#15803D] font-medium'
                              : 'text-amber-700 font-medium'
                          }
                        >
                          {centre.networkStatus === 'online' ? 'Online' : 'Offline'}
                        </span>
                      </td>
                      <td className="py-2.5 px-6 text-right">
                        <button
                          type="button"
                          onClick={() => onSelectCentreId(centre.id)}
                          className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                            isSelected
                              ? 'bg-[#1BE32C] text-slate-950'
                              : 'border border-slate-300 bg-white text-slate-700 hover:bg-lime-50 hover:border-[#1BE32C]'
                          }`}
                        >
                          {isSelected ? 'Active' : 'Inspect'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="px-6 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600 tabular-nums">
          <span>
            Showing page {page} of {totalPages} ({directoryTotal} matching centres)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1 rounded border border-slate-300 bg-white disabled:opacity-40 hover:bg-slate-50 text-slate-700 font-medium cursor-pointer"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1 rounded border border-slate-300 bg-white disabled:opacity-40 hover:bg-slate-50 text-slate-700 font-medium cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      </section>

      {/* Register Centre Modal */}
      {showCreateModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Register examination centre"
          className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleCreateCentre}
            className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Register Examination Centre
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                aria-label="Close register centre modal"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ctr-id" className="block text-xs font-semibold text-slate-700 mb-1">
                    Centre ID (Optional)
                  </label>
                  <input
                    id="ctr-id"
                    type="text"
                    value={newCentreId}
                    onChange={(e) => setNewCentreId(e.target.value)}
                    placeholder="CTR-001"
                    className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-300 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
                  />
                </div>

                <div>
                  <label htmlFor="ctr-zone" className="block text-xs font-semibold text-slate-700 mb-1">
                    Zone
                  </label>
                  <select
                    id="ctr-zone"
                    value={newCentreZone}
                    onChange={(e) => setNewCentreZone(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-300 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
                  >
                    {ZONES.map((z) => (
                      <option key={z} value={z}>
                        {z}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="ctr-name" className="block text-xs font-semibold text-slate-700 mb-1">
                  Institution Name
                </label>
                <input
                  id="ctr-name"
                  type="text"
                  value={newCentreName}
                  onChange={(e) => setNewCentreName(e.target.value)}
                  placeholder="e.g. National Institute of Technology"
                  className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
                />
              </div>

              <div>
                <label htmlFor="ctr-city" className="block text-xs font-semibold text-slate-700 mb-1">
                  City
                </label>
                <input
                  id="ctr-city"
                  type="text"
                  value={newCentreCity}
                  onChange={(e) => setNewCentreCity(e.target.value)}
                  placeholder="e.g. Bengaluru"
                  className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
                />
              </div>

              {releases.length > 0 && (
                <div>
                  <label
                    htmlFor="ctr-release"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Assign Paper Release (Optional)
                  </label>
                  <select
                    id="ctr-release"
                    value={newCentreReleaseId}
                    onChange={(e) => setNewCentreReleaseId(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-300 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
                  >
                    <option value="">Assign later</option>
                    {releases.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.id} · {r.subject}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {createError && (
              <div
                role="alert"
                className="text-xs text-red-700 bg-red-50 border border-red-200 p-2.5 rounded-lg"
              >
                {createError}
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
                disabled={createBusy}
                className="px-4 py-2 rounded-lg bg-[#1BE32C] hover:bg-[#17CC26] text-xs font-semibold text-slate-950 cursor-pointer disabled:opacity-50"
              >
                {createBusy ? 'Registering...' : 'Save Centre'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Verify Centre Credential Modal */}
      {showVerifyModal && activeCentre && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Verify credentials for ${activeCentre.id}`}
          className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleVerifyCentre}
            className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-mono text-xs font-semibold text-[#15803D]">
                  {activeCentre.id}
                </div>
                <h3 className="font-display text-lg font-bold text-slate-900 mt-0.5">
                  Verify Centre Credentials
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowVerifyModal(false)}
                aria-label="Close verify modal"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs text-slate-600 bg-lime-50/70 rounded-lg p-3 space-y-1">
              <div>Expected issued fingerprint for {activeCentre.id}:</div>
              <div className="font-mono text-[#15803D] font-bold select-all">
                {activeCentre.credentialFingerprint}
              </div>
            </div>

            <div>
              <label
                htmlFor="verify-cred-code"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Credential Fingerprint
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  id="verify-cred-code"
                  type="text"
                  value={credentialInput}
                  onChange={(e) => setCredentialInput(e.target.value)}
                  placeholder="Enter CERT-XXXXXXXX"
                  className="w-full h-10 pl-9 pr-3 rounded-lg bg-slate-50 border border-slate-300 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
                />
              </div>
            </div>

            {verifyError && (
              <div
                role="alert"
                className="text-xs text-red-700 bg-red-50 border border-red-200 p-2.5 rounded-lg"
              >
                {verifyError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowVerifyModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionBusy}
                className="px-4 py-2 rounded-lg bg-[#1BE32C] hover:bg-[#17CC26] text-xs font-semibold text-slate-950 cursor-pointer disabled:opacity-50"
              >
                {actionBusy ? 'Verifying...' : 'Confirm Verification'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
