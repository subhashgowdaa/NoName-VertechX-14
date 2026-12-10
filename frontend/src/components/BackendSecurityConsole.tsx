import React, { useEffect, useState } from 'react';

interface GeneratedPaper {
  paper_id: string;
  question_count: number;
  total_marks: number;
  sha256: string;
}

interface BackendPaper {
  paper_id: string;
  centre_id: string;
  subject: string;
  release_time: string;
  status: string;
}

export const BackendSecurityConsole: React.FC = () => {
  const [generatedPapers, setGeneratedPapers] = useState<GeneratedPaper[]>([]);
  const [generatedId, setGeneratedId] = useState('');
  const [catalogueError, setCatalogueError] = useState('');

  const [papers, setPapers] = useState<BackendPaper[]>([]);
  const [centre, setCentre] = useState('C001');
  const [subject, setSubject] = useState('Computer Science');
  const [questions, setQuestions] = useState(
    'Explain computer networks.\nDefine operating system.\nExplain database normalization.'
  );
  const [delay, setDelay] = useState(2);
  const [selected, setSelected] = useState('');
  const [trustees, setTrustees] = useState<number[]>([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [released, setReleased] = useState<object | null>(null);
  const [busy, setBusy] = useState(false);

  async function loadPapers() {
    const response = await fetch('/api/papers');
    if (!response.ok) throw new Error('Backend unavailable');
    const data = await response.json();
    setPapers(data.papers);
  }

  useEffect(() => {
    loadPapers().catch(err => setError(err.message));
  }, []);

  useEffect(() => {
    fetch('/api/generated-papers')
      .then(async response => {
        if (!response.ok) throw new Error('Generator catalogue unavailable');
        return response.json();
      })
      .then(data => setGeneratedPapers(data.papers))
      .catch(err => setCatalogueError(err.message));
  }, []);

  async function createPaper() {
    setBusy(true);
    setError('');
    setMessage('');
    setReleased(null);

    try {
      const response = await fetch(generatedId
        ? '/api/papers/create-generated'
        : '/api/papers/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(generatedId ? { generated_paper_id: generatedId } : {}),
          centre_id: centre,
          subject,
          questions: questions.split('\n').map(q => q.trim()).filter(Boolean),
          release_time: new Date(Date.now() + delay * 60000).toISOString(),
        }),
      });

      const data = await response.json();

      if (!response.ok) throw new Error(data.error || 'Creation failed');

      setSelected(data.paper_id);
      setTrustees([]);
      setMessage(
        generatedId
          ? `Generated paper ${data.generated_paper_id} encrypted successfully: ${data.paper_id} (${data.question_count} questions)`
          : 'Encrypted paper created: ' + data.paper_id
      );
      await loadPapers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Creation failed');
    } finally {
      setBusy(false);
    }
  }

  async function releasePaper() {
    setBusy(true);
    setError('');
    setMessage('');
    setReleased(null);

    try {
      const response = await fetch('/api/papers/release', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paper_id: selected,
          trustee_ids: trustees,
        }),
      });

      const data = await response.json();

      if (!response.ok) throw new Error(data.error || 'Release denied');

      setReleased(data.paper);
      setMessage('Paper decrypted and released successfully.');
      await loadPapers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Release failed');
    } finally {
      setBusy(false);
    }
  }

  const inputStyle = 'w-full border border-slate-300 rounded-lg p-2 text-sm';
  const buttonStyle = 'bg-green-600 text-white rounded-lg px-4 py-2 font-semibold disabled:opacity-50';

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
      <div>
        <h2 className="text-xl font-bold">Backend Security Console</h2>
        <p className="text-sm text-green-700">Connected to Python Flask / SQLite</p>
        <p className="text-xs text-amber-700 mt-2">
          Local demonstration only. Trustee selection simulates approvals.
          Independent trustee authentication is not implemented.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <div className="space-y-3">
          <h3 className="font-bold">1. Create Encrypted Paper</h3>

          <label className="block text-sm">Centre ID
            <input className={inputStyle} value={centre}
              onChange={e => setCentre(e.target.value)} />
          </label>

          <label className="block text-sm">Subject
            <input className={inputStyle} value={subject}
              onChange={e => setSubject(e.target.value)} />
          </label>

          <label className="block text-sm">Question Paper Source
            <select className={inputStyle} value={generatedId}
              onChange={e => setGeneratedId(e.target.value)}>
              <option value="">Manual question entry</option>
              {generatedPapers.map(p => (
                <option key={p.paper_id} value={p.paper_id}>
                  {p.paper_id} - {p.question_count} Questions - {p.total_marks} Marks
                </option>
              ))}
            </select>
          </label>

          <p className="text-xs text-green-700">
            Generated papers available: {generatedPapers.length}
          </p>

          {catalogueError && (
            <p className="text-xs text-red-700">{catalogueError}</p>
          )}

          {!generatedId && (
          <label className="block text-sm">Questions (one per line)
            <textarea className={inputStyle} rows={5} value={questions}
              onChange={e => setQuestions(e.target.value)} />
          </label>

          )}

          <label className="block text-sm">Release delay (minutes)
            <input className={inputStyle} type="number" min={0}
              max={60} value={delay}
              onChange={e => setDelay(Number(e.target.value))} />
          </label>

          <button type="button" className={buttonStyle}
            disabled={busy || !centre.trim() || !subject.trim() ||
              (!generatedId && !questions.trim()) || !Number.isFinite(delay) ||
              delay < 0 || delay > 60}
            onClick={createPaper}>
            Encrypt and Store Paper
          </button>
        </div>

        <div className="space-y-3">
          <h3 className="font-bold">2. Test Secure Release</h3>

          <label className="block text-sm">Select backend paper
            <select className={inputStyle} value={selected}
              onChange={e => {
                setSelected(e.target.value);
                setTrustees([]);
                setReleased(null);
                setMessage('');
                setError('');
              }}>
              <option value="">Select paper</option>
              {papers.map(p => (
                <option key={p.paper_id} value={p.paper_id}>
                  {p.paper_id} - {p.status}
                </option>
              ))}
            </select>
          </label>

          <p className="text-sm font-semibold">
            Simulated trustee approvals: {trustees.length}/5
          </p>

          <div className="space-y-2">
            {[1, 2, 3, 4, 5].map(id => (
              <label key={id} className="flex gap-2 text-sm">
                <input type="checkbox" checked={trustees.includes(id)}
                  onChange={e => setTrustees(previous =>
                    e.target.checked
                      ? [...previous, id]
                      : previous.filter(t => t !== id)
                  )} />
                Trustee {id}
              </label>
            ))}
          </div>

          <button type="button" className={buttonStyle}
            disabled={busy || !selected}
            onClick={releasePaper}>
            Attempt Secure Release
          </button>
        </div>
      </div>

      {message && (
        <div className="bg-green-50 text-green-800 p-3 rounded-lg">
          {message}
        </div>
      )}

      {error && (
        <div role="alert" className="bg-red-50 text-red-800 p-3 rounded-lg">
          {error}
        </div>
      )}

      <div className="overflow-x-auto">
        <h3 className="font-bold mb-3">Stored Backend Papers</h3>

        <table className="w-full text-sm text-left">
          <thead className="bg-slate-100">
            <tr>
              <th className="p-3">Paper ID</th>
              <th className="p-3">Centre</th>
              <th className="p-3">Subject</th>
              <th className="p-3">Release Time</th>
              <th className="p-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {papers.map(p => (
              <tr key={p.paper_id} className="border-b">
                <td className="p-3 font-mono">{p.paper_id}</td>
                <td className="p-3">{p.centre_id}</td>
                <td className="p-3">{p.subject}</td>
                <td className="p-3">
                  {new Date(p.release_time).toLocaleString()}
                </td>
                <td className="p-3 font-bold">{p.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {released && (
        <div className="space-y-2">
          <h3 className="font-bold">Decrypted Question Paper</h3>
          <pre className="bg-slate-100 p-4 rounded-lg overflow-auto text-xs whitespace-pre-wrap">
            {JSON.stringify(released, null, 2)}
          </pre>
        </div>
      )}
    </section>
  );
};
