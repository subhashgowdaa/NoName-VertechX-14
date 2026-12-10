import React, { useState } from 'react';
import { Search, ShieldAlert, CheckCircle, AlertTriangle } from 'lucide-react';

interface Evidence {
  leaked: string;
  bank_id: string | null;
  score: number;
  status: string;
}

interface InvestigationReport {
  result: string;
  confidence: string;
  reason?: string;
  total: number;
  unmatched: number;
  modified: number;
  evidence: Evidence[];
  ranking: Array<{
    paper_id: string;
    matched: number;
    share: number;
  }>;
  suspects: Array<{
    paper_id: string;
    matched: number;
  }>;
}

export const LeakInvestigationView: React.FC = () => {
  const [leakedText, setLeakedText] = useState('');
  const [report, setReport] = useState<InvestigationReport | null>(null);
  const [rawReport, setRawReport] = useState<object | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const investigate = async () => {
    if (!leakedText.trim()) {
      setError('Please enter at least one leaked question.');
      return;
    }

    setLoading(true);
    setError('');
    setReport(null);
    setRawReport(null);

    try {
      const response = await fetch('/api/investigate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leaked_text: leakedText }),
      });

      const data = await response.json();

      if (!response.ok || !data.success || !data.report) {
        throw new Error(data.error || 'Investigation failed.');
      }

      setReport(data.report);
      setRawReport(data.report);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Backend connection failed.');
    } finally {
      setLoading(false);
    }
  };

  const clear = () => {
    setLeakedText('');
    setReport(null);
    setRawReport(null);
    setError('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-3">
          <ShieldAlert className="w-7 h-7 text-green-700" />
          Leak Investigation
        </h2>
        <p className="text-sm text-slate-500 mt-2">
          Analyse leaked questions and identify possible source papers.
        </p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
        <label className="block text-sm font-semibold">
          Leaked Question Paper
        </label>

        <textarea
          value={leakedText}
          onChange={(e) => setLeakedText(e.target.value)}
          placeholder="Paste leaked questions here, one question per line..."
          className="w-full min-h-56 rounded-lg border border-slate-300 p-4 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
          disabled={loading}
        />

        <p className="text-xs text-slate-500">
          Questions entered: {leakedText.split('\n').filter(q => q.trim()).length}
        </p>

        <div className="flex gap-3">
          <button
            onClick={investigate}
            disabled={loading || !leakedText.trim()}
            className="bg-green-700 hover:bg-green-800 disabled:opacity-50 text-white px-5 py-3 rounded-lg flex items-center gap-2 font-semibold text-sm"
          >
            <Search className="w-4 h-4" />
            {loading ? 'Investigating...' : 'Investigate Leak'}
          </button>

          <button
            onClick={clear}
            disabled={loading}
            className="border border-slate-300 px-5 py-3 rounded-lg text-sm font-semibold"
          >
            Clear
          </button>
        </div>

        {error && (
          <div className="bg-red-50 text-red-700 p-4 rounded-lg text-sm">
            {error}
          </div>
        )}
      </div>

      {report && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="font-bold flex items-center gap-2">
              <CheckCircle className="w-5 h-5 text-green-700" />
              Investigation Result
            </h3>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
              {[
                ['Confidence', report.confidence],
                ['Total Questions', report.total],
                ['Matched', report.total - report.unmatched],
                ['Modified', report.modified],
              ].map(([label, value]) => (
                <div key={label} className="bg-slate-50 border rounded-lg p-4">
                  <p className="text-xs text-slate-500">{label}</p>
                  <p className="text-xl font-bold capitalize mt-2">{value}</p>
                </div>
              ))}
            </div>

            {report.suspects?.length > 0 && (
              <div className="mt-5 bg-green-50 border border-green-300 rounded-xl p-5">
                <p className="text-sm font-semibold text-green-800">
                  Possible Source Papers
                </p>
                <p className="text-3xl font-bold text-green-900 mt-2">
                  {report.suspects.map(s => s.paper_id).join(', ')}
                </p>
              </div>
            )}

            {report.ranking?.length > 0 && (
              <div className="mt-5 space-y-3">
                <h3 className="font-bold">Source Paper Ranking</h3>
                {report.ranking.map((item, index) => (
                  <div key={item.paper_id} className="flex items-center gap-3">
                    <span className="w-16 font-semibold text-sm">
                      {item.paper_id}
                    </span>
                    <div className="flex-1 bg-slate-100 rounded-full h-5 overflow-hidden">
                      <div
                        className={index === 0 ? 'bg-green-600 h-full rounded-full' : 'bg-slate-400 h-full rounded-full'}
                        style={{ width: `${Math.min(100, item.share * 100)}%` }}
                      />
                    </div>
                    <span className="text-sm font-semibold w-24 text-right">
                      {item.matched} matched
                    </span>
                  </div>
                ))}
              </div>
            )}

            <p className="mt-4 font-semibold capitalize">
              Classification: {report.result.replace(/_/g, ' ')}
            </p>

            <p className="text-sm text-slate-600 mt-2">{report.reason}</p>
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex gap-3 text-sm text-amber-800">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            Matching evidence identifies possible source papers.
            It does not establish an individual's responsibility for a leak.
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="font-bold mb-4">Question Matching Evidence</h3>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="p-3">Question</th>
                    <th className="p-3">Bank ID</th>
                    <th className="p-3">Similarity</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(report.evidence || []).map((item, index) => (
                    <tr key={index} className="border-b border-slate-100">
                      <td className="p-3">{item.leaked}</td>
                      <td className="p-3">{item.bank_id || '-'}</td>
                      <td className="p-3">{(item.score * 100).toFixed(1)}%</td>
                      <td className="p-3 capitalize font-semibold">{item.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <details className="bg-white border border-slate-200 rounded-xl p-5">
            <summary className="font-bold cursor-pointer">
              Complete Investigation Report
            </summary>
            <pre className="mt-4 bg-slate-900 text-green-300 p-4 rounded-lg text-xs overflow-auto max-h-96">
              {JSON.stringify(rawReport, null, 2)}
            </pre>
          </details>
        </div>
      )}
    </div>
  );
};
