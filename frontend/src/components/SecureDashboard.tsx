import { SecureOfflineTools } from './SecureOfflineTools';
import { SecureAdminTools } from './SecureAdminTools';
import React, { useEffect, useState, useRef, useCallback } from 'react';
import { ShieldCheck, RefreshCw, LogOut } from 'lucide-react';
import { secureApi } from '../services/secureApi';
import type {
  SecureUser,
  SecurePaper,
  GeneratedPaper
} from '../services/secureApi';

interface Props {
  user: SecureUser;
  onSignOut: () => void;
}

export function SecureDashboard({ user, onSignOut }: Props) {

  const [papers, setPapers] = useState<SecurePaper[]>([]);
  const [generated, setGenerated] = useState<GeneratedPaper[]>([]);
  const [generatedId, setGeneratedId] = useState('P001');
  const [centreId, setCentreId] = useState('C001');
  const [subject, setSubject] = useState('Computer Science');
  const [delay, setDelay] = useState(2);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [released, setReleased] = useState<{
    paper_id: string;
    centre_id: string;
    subject: string;
    questions: string[];
  } | null>(null);

  const [details, setDetails] = useState('');

  const [lastSync, setLastSync] = useState<Date | null>(null);
  const [syncError, setSyncError] = useState('');
  const requestVersion = useRef(0);
  const actionBusy = useRef(false);
  const refresh = useCallback(async () => {
    const version = ++requestVersion.current;
    try {
      const result = await secureApi.listPapers();
      if (version !== requestVersion.current) return;
      setPapers(result.papers);
      setLastSync(new Date());
      setSyncError('');
    } catch (err) {
      if (version === requestVersion.current) setSyncError('Synchronization failed. Retry or check connection.');
      throw err;
    }
  }, []);

  async function run(action: () => Promise<void>) {
    actionBusy.current = true;
    setBusy(true);
    setError('');
    setMessage('');

    try {
      await action();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Request failed'
      );
    } finally {
      actionBusy.current = false;
      setBusy(false);
    }
  }

  useEffect(() => {
    void run(async () => {
      await refresh();

      if (user.role === 'admin') {
        const result = await secureApi.generatedPapers();
        setGenerated(result.papers);
      }
    });
  }, [user.user_id, refresh]);

  useEffect(() => {
    let pending = false;
    const timer = window.setInterval(async () => {
      if (actionBusy.current || pending || document.hidden) return;
      pending = true;
      try { await refresh(); } catch { /* sync status is displayed */ }
      finally { pending = false; }
    }, 5000);
    return () => { window.clearInterval(timer); ++requestVersion.current; };
  }, [refresh]);

  async function createPaper(event: React.FormEvent) {
    event.preventDefault();

    await run(async () => {
      const result = await secureApi.createGeneratedPaper({
        generated_paper_id: generatedId,
        centre_id: centreId.trim().toUpperCase(),
        subject: subject.trim(),
        release_time: new Date(
          Date.now() + delay * 60000
        ).toISOString()
      });

      setMessage(
        `Encrypted paper created: ${result.paper_id}`
      );

      await refresh();
    });
  }

  async function approve(paperId: string) {
    await run(async () => {
      const result = await secureApi.approvePaper(paperId);

      setMessage(
        `Approval recorded. ${result.approvals}/3 required approvals.`
      );

      await refresh();
    });
  }

  async function retrieve(paperId: string) {
    setReleased(null);

    await run(async () => {
      const result = await secureApi.retrievePaper(paperId);

      setReleased(result.paper);
      setMessage('Paper successfully decrypted.');

      await refresh();
    });
  }

  async function viewApprovals(paperId: string) {
    setDetails('');

    await run(async () => {
      const result = await secureApi.approvalStatus(paperId);

      setDetails(JSON.stringify(result, null, 2));
    });
  }

  const inputClass =
    'w-full border border-slate-300 rounded-lg p-3 bg-white';

  const buttonClass =
    'px-4 py-2 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50';

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">

      <header className="bg-slate-950 text-white p-5">

        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">

          <div className="flex items-center gap-3">
            <ShieldCheck className="text-emerald-400 w-10 h-10" />

            <div>
              <h1 className="text-2xl font-bold">GhostPaper</h1>
              <p className="text-xs text-slate-400">
                Authenticated Examination Portal
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div>
              <p className="font-semibold">{user.name}</p>
              <p className="text-xs text-emerald-400 uppercase">
                {user.role}
                {user.trustee_id && ` ${user.trustee_id}`}
                {user.centre_id && ` | ${user.centre_id}`}
              </p>
            </div>

            <button
              onClick={onSignOut}
              disabled={busy}
              className="flex gap-2 items-center bg-slate-800 px-4 py-2 rounded-lg"
            >
              <LogOut size={16} />
              Sign Out
            </button>
          </div>

        </div>
      </header>

      <main className="max-w-7xl mx-auto p-6 space-y-6">

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

          {[
            ['Visible Papers', papers.length],
            ['Locked Papers', papers.filter(p => p.status === 'LOCKED').length],
            ['Released Papers', papers.filter(p => p.status === 'RELEASED').length]
          ].map(([label, value]) => (
            <div key={label} className="bg-white border rounded-xl p-5">
              <p className="text-sm text-slate-500">{label}</p>
              <p className="text-3xl font-bold mt-2">{value}</p>
            </div>
          ))}

        </div>

        {error && (
          <div role="alert" className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-4">
            {error}
          </div>
        )}

        {message && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg p-4">
            {message}
          </div>
        )}

        {user.role === 'admin' && (

          <form
            onSubmit={createPaper}
            className="bg-white border rounded-xl p-6 space-y-4"
          >

            <h2 className="text-xl font-bold">
              Create Encrypted Examination Paper
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

              <label>
                Generated paper
                <select
                  value={generatedId}
                  onChange={e => setGeneratedId(e.target.value)}
                  className={inputClass}
                  required
                >
                  {generated.map(p => (
                    <option key={p.paper_id} value={p.paper_id}>
                      {p.paper_id} - {p.question_count} questions
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Examination centre
                <input
                  value={centreId}
                  onChange={e => setCentreId(e.target.value)}
                  className={inputClass}
                  required
                />
              </label>

              <label>
                Subject
                <input
                  value={subject}
                  onChange={e => setSubject(e.target.value)}
                  className={inputClass}
                  required
                />
              </label>

              <label>
                Release delay (minutes)
                <input
                  type="number"
                  min="0"
                  max="1440"
                  value={delay}
                  onChange={e => setDelay(Number(e.target.value))}
                  className={inputClass}
                  required
                />
              </label>

            </div>

            <button
              type="submit"
              disabled={busy || generated.length === 0}
              className={buttonClass}
            >
              Encrypt and Assign Paper
            </button>

          </form>
        )}

        <section className="bg-white border rounded-xl p-6">

          <div className="flex justify-between items-center mb-5">

            <h2 className="text-xl font-bold">
              {user.role === 'centre'
                ? 'Assigned Examination Papers'
                : 'Examination Papers'}
            </h2>

            <button
              disabled={busy}
              onClick={() => void run(refresh)}
              className="flex items-center gap-2 border rounded-lg px-4 py-2"
            >
              <RefreshCw size={16} />
              Refresh
            </button>

          </div>

          <p className="text-sm text-slate-500 mb-4" role="status">
            {syncError || (lastSync ? `Last synchronized: ${lastSync.toLocaleTimeString()} · Auto-refresh every 5 seconds` : 'Waiting for synchronization...')}
          </p>
          <div className="overflow-x-auto">

            <table className="w-full text-sm text-left">

              <thead className="bg-slate-100">
                <tr>
                  {['Paper ID', 'Subject', 'Centre', 'Release Time', 'Approvals', 'Status', 'Actions'].map(label => (
                    <th key={label} className="p-3">{label}</th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {papers.map(p => (
                  <tr key={p.paper_id} className="border-b">

                    <td className="p-3 font-mono">{p.paper_id}</td>
                    <td className="p-3">{p.subject}</td>
                    <td className="p-3">{p.centre_id}</td>
                    <td className="p-3">
                      {new Date(p.release_time).toLocaleString()}
                    </td>
                    <td className="p-3 font-semibold">
                      {p.approval_count}/3
                    </td>
                    <td className="p-3">{p.status}</td>

                    <td className="p-3">

                      <div className="flex flex-wrap gap-2">

                        <button
                          disabled={busy}
                          onClick={() => viewApprovals(p.paper_id)}
                          className="border rounded-lg px-3 py-2"
                        >
                          Details
                        </button>

                        {user.role === 'trustee' && p.status === 'LOCKED' && (
                          <button
                            disabled={busy}
                            onClick={() => approve(p.paper_id)}
                            className={buttonClass}
                          >
                            Approve
                          </button>
                        )}

                        {user.role === 'centre' && (
                          <div className="flex flex-col gap-1">
                          <button
                            disabled={busy}
                            onClick={() => retrieve(p.paper_id)}
                            className={buttonClass}
                          >
                            Retrieve
                          </button>
                          <span className="text-xs text-slate-500">
                            {p.approval_count < 3 ? 'Awaiting approvals' : Date.parse(p.release_time) > Date.now() ? 'Awaiting release time' : 'Eligible to request release'}
                          </span>
                          </div>
                        )}

                      </div>

                    </td>

                  </tr>
                ))}
              </tbody>

            </table>

            {!papers.length && (
              <p className="p-6 text-slate-500 text-center">
                No papers available.
              </p>
            )}

          </div>
        </section>

        {details && (
          <section className="bg-white border rounded-xl p-6">
            <h2 className="font-bold mb-4">Approval Details</h2>
            <pre className="overflow-auto text-sm bg-slate-100 p-4 rounded-lg">
              {details}
            </pre>
          </section>
        )}

        {released && user.role === 'centre' && (

          <section className="bg-white border rounded-xl p-6">

            <h2 className="text-2xl font-bold">
              {released.subject}
            </h2>

            <p className="text-sm text-slate-500 mt-2">
              Paper: {released.paper_id} |
              Centre: {released.centre_id}
            </p>

            <p className="text-sm mt-2">
              Total questions: {released.questions.length}
            </p>

            <ol className="list-decimal pl-6 mt-6 space-y-4">
              {released.questions.map((question, index) => (
                <li key={index}>{question}</li>
              ))}
            </ol>

            <button
              onClick={() => setReleased(null)}
              className="mt-6 border rounded-lg px-4 py-2"
            >
              Close Paper
            </button>

          </section>
        )}

        {user.role === 'centre' && <SecureOfflineTools user={user} papers={papers} />}

        {user.role === 'admin' && <SecureAdminTools />}

        <footer className="text-center text-xs text-slate-500">
          GhostPaper | Team NoName | VertechX 14
        </footer>

      </main>
    </div>
  );
}
