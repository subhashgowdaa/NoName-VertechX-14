import React, { useState } from 'react';
import { Search, ShieldCheck } from 'lucide-react';
import { secureApi } from '../services/secureApi';

type Evidence = { leaked: string; bank_id: string | null; score: number; status: string };
type Ranking = { paper_id: string; matched: number; share: number };
type Investigation = {
  confidence: string; result: string; reason: string; total: number;
  unmatched: number; modified: number; evidence: Evidence[];
  ranking: Ranking[]; suspects: { paper_id: string; matched: number }[];
  setter?: string | number | null;
};

function InvestigationReport({ report }: { report: Record<string, unknown> }) {
  const r = (report.report ?? report) as Investigation;
  if (!Array.isArray(r.evidence) || !Array.isArray(r.ranking)) {
    return <p className="text-amber-700">Unexpected report format. See technical JSON below.</p>;
  }
  const exact = r.evidence.filter(e => e.status === 'exact').length;
  return <div className="space-y-4">
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      {[["Questions", r.total], ["Exact matches", exact], ["Modified", r.modified], ["Unmatched", r.unmatched]].map(([label, value]) => (
        <div key={label} className="border rounded-lg p-4 bg-slate-50"><p className="text-sm text-slate-500">{label}</p><p className="text-2xl font-bold">{value}</p></div>
      ))}
    </div>
    <div className="border rounded-lg p-4 space-y-2">
      <p className="text-lg font-bold capitalize">{String(r.result ?? 'Unknown').replace(/_/g, ' ')}</p>
      <p className="font-semibold capitalize">Confidence: {r.confidence}</p>
      <p>{r.reason}</p>
      {r.suspects?.length > 0 && <p>Potential source papers: {r.suspects.map(s => s.paper_id).join(', ')}</p>}
      {r.setter != null && <p>Potential setter association: {r.setter}</p>}
    </div>
    <h4 className="font-bold">Ranked candidate papers</h4>
    {!r.ranking.length && <p>No matching candidate papers.</p>}
    {r.ranking.map(p => <div key={p.paper_id} className="space-y-1">
      <div className="flex justify-between text-sm"><strong>{p.paper_id}</strong><span>{p.matched} unique matches · {Math.round(p.share * 100)}% coverage</span></div>
      <div className="h-2 bg-slate-200 rounded-full overflow-hidden"><div className="h-full bg-emerald-600" style={{width: `${Math.max(0, Math.min(100, p.share * 100))}%`}} /></div>
    </div>)}
    <h4 className="font-bold">Question-level evidence</h4>
    <div className="overflow-auto max-h-96"><table className="w-full text-sm text-left"><thead className="bg-slate-100 sticky top-0"><tr>{['Question', 'Bank ID', 'Similarity', 'Status'].map(h => <th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>
      {r.evidence.map((e, i) => <tr key={i} className="border-b"><td className="p-3">{e.leaked}</td><td className="p-3">{e.bank_id ?? '—'}</td><td className="p-3">{Math.round(e.score * 100)}%</td><td className="p-3 capitalize">{e.status}</td></tr>)}
    </tbody></table></div>
  </div>;
}

export function SecureAdminTools() {

  const [leakedText, setLeakedText] = useState('');
  const [report, setReport] = useState<Record<string, unknown> | null>(null);
  const [logs, setLogs] = useState<Array<{
    log_id: number;
    action: string;
    details: string;
    timestamp: string;
  }>>([]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');

    try {
      await action();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Request failed'
      );
    } finally {
      setBusy(false);
    }
  }

  async function investigate() {
    setReport(null);

    await run(async () => {
      const result = await secureApi.investigate(
        leakedText.trim()
      );
      setReport(result);
    });
  }

  async function loadLogs() {
    await run(async () => {
      const result = await secureApi.auditLogs();
      setLogs(result.logs);
    });
  }

  return (
    <div className="space-y-6">

      {error && (
        <div className="bg-red-50 text-red-700 border rounded-lg p-4">
          {error}
        </div>
      )}

      <section className="bg-white border rounded-xl p-6 space-y-4">

        <h2 className="text-xl font-bold flex items-center gap-2">
          <Search size={22} />
          Leak Investigation Engine
        </h2>

        <p className="text-sm text-slate-500">
          Paste suspected leaked questions, one question per line.
        </p>

        <textarea
          value={leakedText}
          onChange={e => setLeakedText(e.target.value)}
          rows={8}
          placeholder="Paste leaked examination questions here..."
          className="w-full border rounded-lg p-4"
        />

        <button
          disabled={busy || !leakedText.trim()}
          onClick={() => void investigate()}
          className="bg-emerald-600 text-white px-5 py-3 rounded-lg disabled:opacity-50"
        >
          {busy ? 'Processing...' : 'Investigate Leak'}
        </button>

        {report && (
          <div className="space-y-3">

            <h3 className="font-bold">
              Investigation Report
            </h3>

            <InvestigationReport report={report} />
            <details className="border rounded-lg p-4">
              <summary className="cursor-pointer font-semibold">Technical JSON</summary>
              <pre className="bg-slate-100 rounded-lg p-4 overflow-auto max-h-96 text-sm">{JSON.stringify(report, null, 2)}</pre>
            </details>

            <p className="text-sm text-amber-700">
              A matching paper indicates a possible source.
              It does not establish individual responsibility.
            </p>

          </div>
        )}

      </section>

      <section className="bg-white border rounded-xl p-6 space-y-4">

        <h2 className="text-xl font-bold flex items-center gap-2">
          <ShieldCheck size={22} />
          Security Audit Logs
        </h2>

        <button
          disabled={busy}
          onClick={() => void loadLogs()}
          className="bg-slate-900 text-white px-5 py-3 rounded-lg disabled:opacity-50"
        >
          Load Audit Logs
        </button>

        <p className="text-sm text-slate-500">
          Records loaded: {logs.length}
        </p>

        <div className="overflow-auto max-h-96">

          <table className="w-full text-sm text-left">

            <thead className="bg-slate-100 sticky top-0">
              <tr>
                <th className="p-3">ID</th>
                <th className="p-3">Action</th>
                <th className="p-3">Details</th>
                <th className="p-3">Timestamp</th>
              </tr>
            </thead>

            <tbody>
              {logs.map(log => (
                <tr key={log.log_id} className="border-b">
                  <td className="p-3">{log.log_id}</td>
                  <td className="p-3 font-semibold">{log.action}</td>
                  <td className="p-3">{log.details}</td>
                  <td className="p-3">
                    {new Date(log.timestamp).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>

          </table>

        </div>

      </section>

    </div>
  );
}
