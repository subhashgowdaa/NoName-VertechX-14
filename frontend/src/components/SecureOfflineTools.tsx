import React, { useState } from 'react';
import { ShieldCheck, Wifi, WifiOff } from 'lucide-react';
import { secureRequest } from '../services/secureApi';
import type { SecureUser, SecurePaper } from '../services/secureApi';

interface OfflinePackage {
  success: boolean;
  paper_id: string;
  centre_id: string;
  token: string;
  total_bytes: number;
  max_bytes: number;
  within_budget: boolean;
}

interface Props {
  user: SecureUser;
  papers: SecurePaper[];
}

export function SecureOfflineTools({ user, papers }: Props) {

  const cacheKey = `ghostpaper_offline_${user.user_id}`;

  const [paperId, setPaperId] = useState('');
  const [cached, setCached] = useState<OfflinePackage | null>(null);
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const buttonClass =
    'px-4 py-2 rounded-lg border font-semibold disabled:opacity-50';

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    setMessage('');

    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setBusy(false);
    }
  }

  async function issue() {
    await run(async () => {

      if (offline) {
        throw new Error('Reconnect before requesting authorization.');
      }

      const result = await secureRequest<OfflinePackage>(
        '/api/offline/issue',
        'POST',
        { paper_id: paperId }
      );

      const bytes = new TextEncoder().encode(result.token).length;

      if (bytes > 200 || bytes !== result.total_bytes) {
        throw new Error('Invalid payload size.');
      }

      localStorage.setItem(cacheKey, JSON.stringify(result));

      setCached(result);
      setMessage('Authorization token generated and cached.');
    });
  }

  function loadCache() {
    setError('');
    setMessage('');

    try {
      const raw = localStorage.getItem(cacheKey);

      if (!raw) {
        throw new Error('No cached authorization found.');
      }

      const result = JSON.parse(raw) as OfflinePackage;

      if (result.centre_id !== user.centre_id) {
        throw new Error('Centre identity mismatch.');
      }

      setCached(result);
      setPaperId(result.paper_id);
      setMessage('Cached metadata loaded locally. Server verification required.');

    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cache unavailable');
    }
  }

  async function verify() {
    await run(async () => {

      if (offline) {
        throw new Error('Verification blocked while offline.');
      }

      if (!cached) {
        throw new Error('No authorization token available.');
      }

      const result = await secureRequest<{ valid: boolean }>(
        '/api/offline/verify',
        'POST',
        {
          paper_id: cached.paper_id,
          token: cached.token
        }
      );

      if (!result.valid) {
        throw new Error('Authorization verification failed.');
      }

      setMessage('Server verified the authorization successfully.');
    });
  }

  function clearCache() {
    localStorage.removeItem(cacheKey);
    setCached(null);
    setError('');
    setMessage('Cached authorization removed.');
  }

  const bytes = cached
    ? new TextEncoder().encode(cached.token).length
    : 0;

  return (
    <section className="bg-white border rounded-xl p-6 space-y-5">

      <div className="flex flex-wrap justify-between items-center gap-3">

        <div className="flex items-center gap-3">
          <ShieldCheck className="text-emerald-600 w-8 h-8" />
          <div>
            <h2 className="text-xl font-bold">
              Offline Authorization Gateway
            </h2>
            <p className="text-sm text-slate-500">
              HMAC-SHA256 | Maximum 200 bytes
            </p>
          </div>
        </div>

        <button
          disabled={busy}
          onClick={() => {
            setOffline(!offline);
            setError('');
            setMessage('');
          }}
          className={buttonClass}
        >
          {offline ? <WifiOff size={18} /> : <Wifi size={18} />}
          {offline ? 'Restore Online Mode' : 'Simulate Offline Mode'}
        </button>

      </div>

      <div className={`p-3 rounded-lg ${
        offline
          ? 'bg-amber-100 text-amber-800'
          : 'bg-emerald-100 text-emerald-800'
      }`}>
        {offline
          ? 'Offline simulation active. Server verification unavailable.'
          : 'Online authorization mode'}
      </div>

      <select
        value={paperId}
        onChange={e => setPaperId(e.target.value)}
        className="w-full border rounded-lg p-3"
      >
        <option value="">Select assigned examination paper</option>

        {papers.map(p => (
          <option key={p.paper_id} value={p.paper_id}>
            {p.paper_id} - {p.subject} - {p.approval_count}/3 approvals
          </option>
        ))}
      </select>

      <div className="flex flex-wrap gap-3">

        <button
          disabled={busy || offline || !paperId}
          onClick={() => void issue()}
          className="bg-emerald-600 text-white rounded-lg px-4 py-2 disabled:opacity-50"
        >
          Generate Authorization
        </button>

        <button
          disabled={busy}
          onClick={loadCache}
          className={buttonClass}
        >
          Load Cached Token
        </button>

        <button
          disabled={busy || !cached}
          onClick={() => void verify()}
          className={buttonClass}
        >
          Verify Authorization
        </button>

        <button
          disabled={busy}
          onClick={clearCache}
          className={buttonClass}
        >
          Clear Cache
        </button>

      </div>

      {cached && (
        <div className="bg-slate-100 rounded-xl p-5 space-y-3">

          <p className="font-bold">
            Cached Authorization Metadata
          </p>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <p className="text-xs text-slate-500">Centre</p>
              <p className="font-bold">{cached.centre_id}</p>
            </div>

            <div>
              <p className="text-xs text-slate-500">Payload</p>
              <p className="font-bold">{bytes} bytes</p>
            </div>

            <div>
              <p className="text-xs text-slate-500">Maximum</p>
              <p className="font-bold">200 bytes</p>
            </div>

            <div>
              <p className="text-xs text-slate-500">Size Check</p>
              <p className="font-bold">
                {bytes <= 200 ? 'Within Budget' : 'Rejected'}
              </p>
            </div>
          </div>

          <div className="h-3 bg-slate-300 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-600"
              style={{ width: `${Math.min(100, bytes / 2)}%` }}
            />
          </div>

          <p className="text-sm">Paper: {cached.paper_id}</p>

          <p className="text-xs text-slate-500">
            Cached metadata is not proof of current authorization.
            No plaintext questions or decryption keys are cached.
          </p>

        </div>
      )}

      {message && (
        <div className="bg-emerald-50 text-emerald-800 rounded-lg p-3">
          {message}
        </div>
      )}

      {error && (
        <div className="bg-red-50 text-red-700 rounded-lg p-3">
          {error}
        </div>
      )}

    </section>
  );
}
