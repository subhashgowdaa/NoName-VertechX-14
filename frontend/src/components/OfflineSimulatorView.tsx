import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Info,
  Lock,
  RefreshCw,
  ShieldAlert,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { ghostPaperApi } from '../services/api';
import {
  clearOfflineSyncQueue,
  enqueueOfflineSyncEvent,
  listOfflineSyncQueue,
  loadOfflineMetadata,
  saveOfflineMetadata,
} from '../utils/offlineStore';
import { IconTooltip } from './IconTooltip';
import type {
  ExaminationCentre,
  OfflineMetadataRecord,
  OfflinePayloadEvaluation,
  OfflineSyncQueueItem,
  PaperRelease,
} from '../types/ghostPaper';

interface OfflineSimulatorViewProps {
  selectedCentreId: string;
  onSelectCentreId: (id: string) => void;
  releases: PaperRelease[];
  maxOfflinePayloadBytes: number;
  isOfflineSimulated: boolean;
  onToggleOffline: () => void;
  onAfterSync: () => Promise<void>;
}

export const OfflineSimulatorView: React.FC<OfflineSimulatorViewProps> = ({
  selectedCentreId,
  onSelectCentreId,
  releases,
  maxOfflinePayloadBytes,
  isOfflineSimulated,
  onToggleOffline,
  onAfterSync,
}) => {
  const [centres, setCentres] = useState<ExaminationCentre[]>([]);
  const [extraField, setExtraField] = useState('');
  const [payloadEval, setPayloadEval] = useState<OfflinePayloadEvaluation | null>(null);
  const [payloadError, setPayloadError] = useState<string | null>(null);
  const [cachedMeta, setCachedMeta] = useState<OfflineMetadataRecord | null>(null);
  const [syncQueue, setSyncQueue] = useState<OfflineSyncQueueItem[]>([]);
  const [blockedAttemptNotice, setBlockedAttemptNotice] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [swActive, setSwActive] = useState(false);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistration().then((reg) => {
        setSwActive(Boolean(reg));
      });
    }
  }, []);

  useEffect(() => {
    ghostPaperApi
      .getCentres({ pageSize: 50 })
      .then((res) => {
        setCentres(res.centres);
        if (!selectedCentreId && res.centres[0]) {
          onSelectCentreId(res.centres[0].id);
        }
      })
      .catch(() => undefined);
  }, [selectedCentreId, onSelectCentreId]);

  const loadOfflineState = useCallback(async () => {
    const queue = await listOfflineSyncQueue();
    setSyncQueue(queue);

    if (!selectedCentreId) {
      setCachedMeta(null);
      setPayloadEval(null);
      return;
    }

    const existing = await loadOfflineMetadata(selectedCentreId);
    if (existing) {
      setCachedMeta(existing);
      setPayloadEval(existing.payloadEvaluation);
    }

    if (!isOfflineSimulated) {
      try {
        const res = await ghostPaperApi.generateOfflinePackage({
          centreId: selectedCentreId,
        });
        setPayloadEval(res.payloadEvaluation);
        setPayloadError(res.error ?? null);

        if (res.centre && res.release) {
          const meta: OfflineMetadataRecord = {
            centreId: res.centre.id,
            centreName: res.centre.name,
            assignedPaperId: res.centre.assignedPaperId,
            assignedReleaseId: res.centre.assignedReleaseId,
            examinationSubject: res.centre.examinationSubject,
            lastSyncAt: res.centre.lastSyncAt ?? 'Synced',
            offlineReleaseStatus: 'offline_token_cached',
            payloadEvaluation: res.payloadEvaluation,
            paperAssignmentVerified: Boolean(res.centre.assignedPaperId),
          };
          await saveOfflineMetadata(meta);
          setCachedMeta(meta);
        }
      } catch (err) {
        setPayloadError(err instanceof Error ? err.message : null);
      }
    }
  }, [selectedCentreId, isOfflineSimulated]);

  useEffect(() => {
    loadOfflineState();
  }, [loadOfflineState]);

  const handleRebuildPackage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCentreId) return;
    if (isOfflineSimulated) {
      setPayloadError('Reconnect to server to request a newly signed release token.');
      return;
    }
    setPayloadError(null);
    try {
      const res = await ghostPaperApi.generateOfflinePackage({
        centreId: selectedCentreId,
        extraField: extraField.trim() || undefined,
      });
      setPayloadEval(res.payloadEvaluation);
      setPayloadError(res.error ?? null);
    } catch (err) {
      setPayloadError(err instanceof Error ? err.message : 'Package verification failed.');
    }
  };

  const handleQueueCheck = async () => {
    if (!selectedCentreId) return;
    const newItem: OfflineSyncQueueItem = {
      id: `QUE-${Date.now()}`,
      centreId: selectedCentreId,
      eventType: 'metadata_check',
      createdAt: new Date().toISOString(),
      summary: `Offline metadata check queued (${payloadEval?.totalBytes ?? 0} B package)`,
    };
    const nextQueue = await enqueueOfflineSyncEvent(newItem);
    setSyncQueue(nextQueue);
    setSyncMessage('Queued non-sensitive telemetry record in IndexedDB until reconnection.');
  };

  const handleTestRetrieval = async () => {
    if (!selectedCentreId) return;
    if (isOfflineSimulated) {
      const blockedItem: OfflineSyncQueueItem = {
        id: `BLK-${Date.now()}`,
        centreId: selectedCentreId,
        eventType: 'blocked_attempt_report',
        createdAt: new Date().toISOString(),
        summary: 'Blocked offline plaintext paper retrieval attempt',
      };
      const nextQueue = await enqueueOfflineSyncEvent(blockedItem);
      setSyncQueue(nextQueue);
      setBlockedAttemptNotice(
        'Retrieval blocked: centre link is offline. Cached IndexedDB metadata and compact release tokens never permit offline decryption.'
      );
      return;
    }

    try {
      const res = await ghostPaperApi.retrievePaper({
        centreId: selectedCentreId,
        releaseId: cachedMeta?.assignedReleaseId ?? undefined,
        clientOnline: true,
      });
      setBlockedAttemptNotice(
        res.evaluation?.reason ?? res.error ?? 'Retrieval gate evaluated.'
      );
    } catch (err) {
      setBlockedAttemptNotice(err instanceof Error ? err.message : 'Retrieval test failed.');
    }
  };

  const handleSyncNow = async () => {
    if (!selectedCentreId) return;
    if (isOfflineSimulated) {
      setSyncMessage('Cannot synchronize while Offline Mode is active. Reconnect first.');
      return;
    }

    try {
      const res = await ghostPaperApi.syncOfflineQueue({
        centreId: selectedCentreId,
        queuedItems: syncQueue,
      });
      await clearOfflineSyncQueue();
      setSyncQueue([]);

      if (cachedMeta) {
        const updated: OfflineMetadataRecord = {
          ...cachedMeta,
          lastSyncAt: res.syncedAt,
          offlineReleaseStatus: 'synced',
        };
        await saveOfflineMetadata(updated);
        setCachedMeta(updated);
      }

      setSyncMessage(
        `Synchronized ${res.syncedCount} queued record${res.syncedCount === 1 ? '' : 's'} at ${res.syncedAt}.`
      );
      await onAfterSync();
    } catch (err) {
      setSyncMessage(err instanceof Error ? err.message : 'Sync failed.');
    }
  };

  const activeCentreObj = centres.find((c) => c.id === selectedCentreId) ?? null;
  const utilizationBarWidth = payloadEval
    ? Math.min(100, Math.round((payloadEval.totalBytes / maxOfflinePayloadBytes) * 100))
    : 0;

  return (
    <div className="space-y-6">
      {/* Status Banner */}
      <section className="gp-section-pop bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5 shadow-xs">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs">
            <span
              className={`font-semibold flex items-center gap-1.5 ${
                isOfflineSimulated ? 'text-amber-700' : 'text-[#15803D]'
              }`}
            >
              {isOfflineSimulated ? (
                <WifiOff className="w-4 h-4" />
              ) : (
                <Wifi className="w-4 h-4" />
              )}
              <span>{isOfflineSimulated ? 'Offline Mode Active' : 'Online Link Active'}</span>
            </span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="text-slate-600 tabular-nums">
              {centres.length} registered centre{centres.length === 1 ? '' : 's'} ·{' '}
              {releases.length} release{releases.length === 1 ? '' : 's'}
            </span>
          </div>
          <h2 className="font-display text-2xl font-bold text-slate-900">
            Offline Monitoring &amp; Payload Gateway
          </h2>
          <p className="text-xs text-slate-600 max-w-2xl">
            Monitors signed &le;{maxOfflinePayloadBytes}-byte offline authorization packages,
            non-sensitive IndexedDB metadata caching, and offline retrieval enforcement.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {centres.length > 0 && (
            <select
              aria-label="Select examination centre"
              value={selectedCentreId}
              onChange={(e) => onSelectCentreId(e.target.value)}
              className="h-10 px-3 rounded-lg bg-slate-50 border border-slate-300 text-xs font-mono text-slate-900 focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
            >
              {centres.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.id} · {c.name}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={onToggleOffline}
            className={`h-10 px-4 rounded-lg text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap transition-colors ${
              isOfflineSimulated
                ? 'bg-[#1BE32C] hover:bg-[#17CC26] text-slate-950'
                : 'bg-amber-500 hover:bg-amber-600 text-slate-950'
            }`}
          >
            {isOfflineSimulated ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
            <span>{isOfflineSimulated ? 'Restore Online Link' : 'Test Offline Mode'}</span>
          </button>

          <button
            type="button"
            onClick={handleSyncNow}
            disabled={isOfflineSimulated || !selectedCentreId}
            className="h-10 px-4 rounded-lg border border-slate-300 bg-white hover:bg-lime-50 hover:border-[#1BE32C] disabled:opacity-40 text-xs font-semibold text-slate-800 flex items-center gap-2 cursor-pointer whitespace-nowrap transition-colors"
          >
            <RefreshCw className="w-4 h-4 text-[#15803D]" />
            <span>Synchronize ({syncQueue.length})</span>
          </button>
        </div>
      </section>

      {!activeCentreObj ? (
        <div className="gp-section-pop bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2 shadow-xs">
          <div className="text-sm font-semibold text-slate-900">
            No examination centre selected
          </div>
          <p className="text-xs text-slate-600">
            Register an examination centre and assign a scheduled paper release to generate and
            inspect its &le;{maxOfflinePayloadBytes}-byte offline authorization payload.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Left: Cached Centre Metadata & Retrieval Gate */}
          <section className="xl:col-span-5 gp-section-pop bg-white border border-slate-200 rounded-xl p-6 space-y-5 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="font-display text-base font-bold text-slate-900">
                  Cached Centre Metadata
                </h3>
                <IconTooltip
                  label="IndexedDB isolation policy"
                  position="bottom"
                  description="Only non-sensitive assignment telemetry and compact signed tokens are stored locally; plaintext questions are never persisted offline."
                >
                  <Database className="w-3.5 h-3.5" />
                </IconTooltip>
              </div>
              <span className="font-mono text-xs font-semibold text-[#15803D]">
                {activeCentreObj.id}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-50 rounded-lg p-3.5">
                <div className="text-[11px] text-slate-600">Assigned Paper</div>
                <div className="mt-1 font-mono text-sm font-bold text-slate-900">
                  {activeCentreObj.assignedPaperId ?? 'Unassigned'}
                </div>
              </div>

              <div className="bg-slate-50 rounded-lg p-3.5">
                <div className="text-[11px] text-slate-600">Last Sync</div>
                <div className="mt-1 font-mono text-sm font-bold text-slate-900 tabular-nums">
                  {cachedMeta?.lastSyncAt ?? activeCentreObj.lastSyncAt ?? 'Never'}
                </div>
              </div>

              <div className="bg-slate-50 rounded-lg p-3.5">
                <div className="text-[11px] text-slate-600">Assignment Status</div>
                <div
                  className={`mt-1 text-sm font-semibold flex items-center gap-1.5 ${
                    activeCentreObj.assignedReleaseId ? 'text-[#15803D]' : 'text-amber-700'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{activeCentreObj.assignedReleaseId ? 'Assigned' : 'Pending'}</span>
                </div>
              </div>

              <div className="bg-slate-50 rounded-lg p-3.5">
                <div className="text-[11px] text-slate-600">Payload Size</div>
                <div
                  className={`mt-1 font-mono text-sm font-bold tabular-nums ${
                    payloadEval?.withinBudget !== false ? 'text-[#15803D]' : 'text-red-700'
                  }`}
                >
                  {payloadEval ? `${payloadEval.totalBytes} / ${payloadEval.maxBytes} B` : '—'}
                </div>
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-200 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">Service Worker Shell</span>
                <span className="font-mono text-slate-800">
                  {swActive ? 'Registered (API uncached)' : 'Active Session'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">IndexedDB Metadata Store</span>
                <span className="font-mono font-semibold text-[#15803D] flex items-center gap-1">
                  <Database className="w-3 h-3" /> Non-sensitive only
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              <button
                type="button"
                onClick={handleTestRetrieval}
                className="w-full sm:flex-1 min-h-11 px-3 py-2.5 rounded-lg bg-[#1BE32C] hover:bg-[#17CC26] text-xs font-semibold text-slate-950 flex items-center justify-center gap-1.5 cursor-pointer shadow-xs transition-colors"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Test Paper Retrieval</span>
              </button>

              <button
                type="button"
                onClick={handleQueueCheck}
                className="w-full sm:flex-1 min-h-11 px-3 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-lime-50 hover:border-[#1BE32C] text-xs font-semibold text-slate-800 cursor-pointer transition-colors"
              >
                Queue Offline Check
              </button>
            </div>

            {blockedAttemptNotice && (
              <div
                role="status"
                className={`rounded-lg border p-3.5 text-xs flex items-start gap-2.5 ${
                  isOfflineSimulated
                    ? 'bg-red-50 border-red-200 text-red-800'
                    : 'bg-lime-50 border-[#1BE32C]/60 text-[#14532D]'
                }`}
              >
                {isOfflineSimulated ? (
                  <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                )}
                <span>{blockedAttemptNotice}</span>
              </div>
            )}

            {syncMessage && (
              <div className="rounded-lg border border-[#1BE32C]/60 bg-lime-50 p-3 text-xs text-[#14532D] font-medium">
                {syncMessage}
              </div>
            )}
          </section>

          {/* Right: Signed <=200-Byte Release Package Inspector */}
          <section className="xl:col-span-7 gp-section-pop bg-white border border-slate-200 rounded-xl p-6 space-y-5 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Signed Offline Release Payload (&le;{maxOfflinePayloadBytes} Bytes)
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    HMAC-SHA256 wire token verified against strict UTF-8 byte constraints
                  </p>
                </div>
                <IconTooltip
                  label="Byte budget verification info"
                  position="bottom"
                  description="Measures exact UTF-8 byte length across every wire segment and rejects any token exceeding 200 bytes."
                >
                  <Info className="w-3.5 h-3.5" />
                </IconTooltip>
              </div>
            </div>

            <form onSubmit={handleRebuildPackage} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={extraField}
                onChange={(e) => setExtraField(e.target.value)}
                placeholder="Optional extra wire metadata (test byte budget boundary)..."
                aria-label="Optional extra wire metadata"
                className="flex-1 h-9 px-3 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
              />
              <button
                type="submit"
                disabled={isOfflineSimulated}
                className="h-9 px-3.5 rounded-lg bg-[#1BE32C] hover:bg-[#17CC26] disabled:opacity-40 text-xs font-semibold text-slate-950 whitespace-nowrap cursor-pointer shadow-xs transition-colors"
              >
                Verify Package Bytes
              </button>
            </form>

            {payloadError && (
              <div
                role="alert"
                className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5"
              >
                {payloadError}
              </div>
            )}

            {payloadEval ? (
              <>
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="text-slate-800 font-semibold flex items-center gap-1.5">
                      {payloadEval.withinBudget ? (
                        <CheckCircle2 className="w-4 h-4 text-[#15803D]" />
                      ) : (
                        <XCircle className="w-4 h-4 text-red-600" />
                      )}
                      <span>
                        {payloadEval.withinBudget
                          ? `Within ${payloadEval.maxBytes}-byte transmission cap`
                          : `Rejected: exceeds ${payloadEval.maxBytes}-byte limit`}
                      </span>
                    </span>
                    <span
                      className={`font-mono font-bold ${
                        payloadEval.withinBudget ? 'text-[#15803D]' : 'text-red-700'
                      }`}
                    >
                      {payloadEval.totalBytes} / {payloadEval.maxBytes} bytes
                    </span>
                  </div>
                  <div className="h-3 w-full rounded bg-slate-100 overflow-hidden">
                    <div
                      style={{ width: `${utilizationBarWidth}%` }}
                      className={`h-full transition-all ${
                        payloadEval.withinBudget ? 'bg-[#1BE32C]' : 'bg-red-500'
                      }`}
                    />
                  </div>
                </div>

                <div className="overflow-x-auto border-y border-slate-200">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] text-slate-600">
                        <th className="py-2.5 px-4 font-semibold">Segment</th>
                        <th className="py-2.5 px-4 font-semibold">Encoded Value</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Bytes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {payloadEval.segments.map((seg) => (
                        <tr key={seg.key}>
                          <td className="py-2 px-4 text-slate-800 font-medium">{seg.label}</td>
                          <td className="py-2 px-4 font-mono text-slate-600 truncate max-w-[260px]">
                            {seg.value}
                          </td>
                          <td className="py-2 px-4 text-right font-mono font-semibold text-[#15803D] tabular-nums">
                            {seg.bytes} B
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="space-y-2">
                  <div className="text-[11px] font-semibold text-slate-600">
                    Signed Wire Token (UTF-8)
                  </div>
                  <pre className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-mono text-slate-800 break-all whitespace-pre-wrap">
                    {payloadEval.rawPayload}
                  </pre>
                </div>
              </>
            ) : (
              <div className="py-8 text-center text-xs text-slate-500 border-t border-slate-200">
                Assign a scheduled paper release to {activeCentreObj.id} in Examination Centres to
                generate its signed offline payload.
              </div>
            )}
          </section>
        </div>
      )}

      {/* Sync Queue Ledger */}
      <section className="gp-section-pop bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">
              IndexedDB Sync Queue ({syncQueue.length} Pending)
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Non-sensitive offline telemetry queued locally and flushed on reconnect
            </p>
          </div>
        </div>
        {syncQueue.length === 0 ? (
          <div className="px-6 py-6 text-xs text-slate-500">
            All offline metadata records are synchronized.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {syncQueue.map((item) => (
              <div
                key={item.id}
                className="px-6 py-3 flex items-center justify-between gap-4 text-xs"
              >
                <div>
                  <div className="text-slate-900 font-semibold">{item.summary}</div>
                  <div className="text-[11px] text-slate-500">
                    Centre {item.centreId} · {item.eventType}
                  </div>
                </div>
                <div className="font-mono text-[11px] font-semibold text-amber-700 tabular-nums shrink-0">
                  Queued
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
