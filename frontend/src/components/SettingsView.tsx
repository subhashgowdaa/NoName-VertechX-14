import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, Save, Sliders } from 'lucide-react';
import { API_BASE_URL, IS_REMOTE_API_ENABLED, ghostPaperApi } from '../services/api';
import { IconTooltip } from './IconTooltip';
import type { SystemPolicySettings } from '../types/ghostPaper';

interface SettingsViewProps {
  onSettingsUpdated: () => Promise<void>;
}

const API_ENDPOINTS = [
  { method: 'POST', path: '/api/auth/register', purpose: 'Register administrator, trustee, or centre account' },
  { method: 'POST', path: '/api/auth/login', purpose: 'Authenticate user credentials and return session token' },
  { method: 'POST', path: '/api/topics', purpose: 'Create curriculum topics for question bank classification' },
  { method: 'POST', path: '/api/questions', purpose: 'Insert single or bulk questions into topic pools' },
  { method: 'POST', path: '/api/papers/generate', purpose: 'Compile balanced examination papers across topics' },
  { method: 'POST', path: '/api/trustees', purpose: 'Register cryptographic release trustees' },
  { method: 'POST', path: '/api/releases', purpose: 'Schedule examination releases with M-of-N quorum rules' },
  { method: 'POST', path: '/api/releases/:id/approve', purpose: 'Record signed trustee release approval' },
  { method: 'POST', path: '/api/centres/verify', purpose: 'Verify centre certificate fingerprint before retrieval' },
  { method: 'POST', path: '/api/papers/retrieve', purpose: 'Enforce 5-gate paper retrieval verification' },
  { method: 'POST', path: '/api/offline/package', purpose: 'Generate and verify <=200-byte offline payload' },
];

export const SettingsView: React.FC<SettingsViewProps> = ({ onSettingsUpdated }) => {
  const [settings, setSettings] = useState<SystemPolicySettings>({
    quorumRequired: 3,
    totalTrusteesTarget: 5,
    maxOfflinePayloadBytes: 200,
    offlineTolerancePercent: 20,
    enforceTrustedTimeGate: true,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    ghostPaperApi
      .getSettings()
      .then((res) => setSettings(res.settings))
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const res = await ghostPaperApi.updateSettings(settings);
      setSettings(res.settings);
      await onSettingsUpdated();
      setStatusMessage('Security policy configuration saved.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to update settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    setErrorMessage(null);
    try {
      const data = await ghostPaperApi.exportWorkspace();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `ghost-paper-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setStatusMessage('Exported workspace state and audit ledger as JSON.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-2.5">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              Security Policy &amp; Workspace Export
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Configure release quorum thresholds, offline byte limits, and download verifiable
              workspace snapshots
            </p>
          </div>
          <IconTooltip
            label="Policy governance info"
            position="bottom"
            description="Adjusting quorum or offline payload limits immediately updates verification rules across all dashboard screens."
          >
            <Sliders className="w-3.5 h-3.5" />
          </IconTooltip>
        </div>

        <button
          type="button"
          onClick={handleExport}
          disabled={exporting}
          className="h-10 px-4 rounded-lg border border-slate-300 bg-white hover:bg-lime-50 hover:border-[#1BE32C] text-xs font-semibold text-slate-800 flex items-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-50 transition-colors"
        >
          <Download className="w-4 h-4 text-[#15803D]" />
          <span>{exporting ? 'Exporting...' : 'Export Workspace JSON'}</span>
        </button>
      </div>

      {statusMessage && (
        <div className="text-xs font-medium text-[#14532D] bg-lime-50 border border-[#1BE32C]/60 rounded-lg px-4 py-2.5 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-[#15803D]" />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5"
        >
          {errorMessage}
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="gp-section-pop bg-white border border-slate-200 rounded-xl p-6 space-y-5 shadow-xs"
      >
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <h3 className="font-display text-base font-bold text-slate-900">
            Active Security Governance Rules
          </h3>
          <button
            type="submit"
            disabled={saving || loading}
            className="h-9 px-4 rounded-lg bg-[#1BE32C] hover:bg-[#17CC26] text-xs font-semibold text-slate-950 flex items-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-50 shadow-xs transition-colors"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Policy'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label htmlFor="pol-quorum" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Required Trustee Approvals
            </label>
            <input
              id="pol-quorum"
              type="number"
              min={1}
              max={10}
              value={settings.quorumRequired}
              onChange={(e) =>
                setSettings((s) => ({ ...s, quorumRequired: Number(e.target.value) || 1 }))
              }
              className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
            />
          </div>

          <div>
            <label htmlFor="pol-trustees" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Target Trustee Pool Size
            </label>
            <input
              id="pol-trustees"
              type="number"
              min={1}
              max={10}
              value={settings.totalTrusteesTarget}
              onChange={(e) =>
                setSettings((s) => ({ ...s, totalTrusteesTarget: Number(e.target.value) || 1 }))
              }
              className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
            />
          </div>

          <div>
            <label htmlFor="pol-bytes" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Max Offline Payload (Bytes)
            </label>
            <input
              id="pol-bytes"
              type="number"
              min={64}
              max={512}
              value={settings.maxOfflinePayloadBytes}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  maxOfflinePayloadBytes: Number(e.target.value) || 200,
                }))
              }
              className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
            />
          </div>

          <div>
            <label
              htmlFor="pol-tolerance"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Offline Centre Tolerance (%)
            </label>
            <input
              id="pol-tolerance"
              type="number"
              min={0}
              max={100}
              value={settings.offlineTolerancePercent}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  offlineTolerancePercent: Number(e.target.value) || 0,
                }))
              }
              className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
            />
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={settings.enforceTrustedTimeGate}
            onChange={(e) =>
              setSettings((s) => ({ ...s, enforceTrustedTimeGate: e.target.checked }))
            }
            className="w-4 h-4 rounded border-slate-300 accent-[#16A34A]"
          />
          <span>
            Enforce trusted-time release window verification before permitting examination centre
            retrieval
          </span>
        </label>
      </form>

      <section className="gp-section-pop bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">
              Backend API Integration Contract
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              {IS_REMOTE_API_ENABLED
                ? `Connected to remote API: ${API_BASE_URL}`
                : 'Standalone Frontend Mode (Browser localStorage) — set VITE_API_BASE_URL to connect Member 1 backend endpoints'}
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-600">
                <th className="py-3 px-6 font-semibold">Method</th>
                <th className="py-3 px-4 font-semibold">Endpoint</th>
                <th className="py-3 px-6 font-semibold">Responsibility</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {API_ENDPOINTS.map((endpoint) => (
                <tr key={endpoint.path} className="hover:bg-lime-50/40 transition-colors">
                  <td className="py-2.5 px-6 font-mono font-bold text-[#15803D]">
                    {endpoint.method}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-slate-800">{endpoint.path}</td>
                  <td className="py-2.5 px-6 text-slate-600">{endpoint.purpose}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
