import React, { useState } from 'react';
import { ShieldCheck, LockKeyhole, Mail, Eye, EyeOff } from 'lucide-react';
import { secureApi } from '../services/secureApi';
import type { SecureUser } from '../services/secureApi';

interface Props {
  onAuthenticated: (user: SecureUser) => void;
}

export function SecureLoginView({ onAuthenticated }: Props) {

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleLogin(event: React.FormEvent) {

    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      const user = await secureApi.login(
        email.trim(),
        password
      );

      setPassword('');
      onAuthenticated(user);

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Authentication failed'
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6">

      <div className="w-full max-w-md">

        <div className="text-center mb-8">

          <div className="mx-auto w-20 h-20 rounded-2xl bg-emerald-500/10 flex items-center justify-center mb-5">
            <ShieldCheck className="w-12 h-12 text-emerald-400" />
          </div>

          <h1 className="text-4xl font-bold text-white">
            GhostPaper
          </h1>

          <p className="text-slate-400 mt-2">
            Secure Examination Management System
          </p>

          <div className="mt-4 text-xs text-emerald-400">
            TEAM NONAME | VERTECHX 14
          </div>

        </div>

        <form
          onSubmit={handleLogin}
          className="bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-2xl"
        >

          <h2 className="text-xl font-semibold text-white mb-2">
            Secure Sign In
          </h2>

          <p className="text-sm text-slate-400 mb-6">
            Sign in using your authorized account.
          </p>

          {error && (
            <div className="mb-5 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
              {error}
            </div>
          )}

          <label className="block text-sm text-slate-300 mb-2">
            Email address
          </label>

          <div className="relative mb-5">

            <Mail className="absolute left-3 top-3.5 w-5 h-5 text-slate-500" />

            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="Enter authorized email"
              autoComplete="username"
              required
              disabled={loading}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-11 pr-4 py-3 text-white outline-none focus:border-emerald-500"
            />

          </div>

          <label className="block text-sm text-slate-300 mb-2">
            Password
          </label>

          <div className="relative mb-6">

            <LockKeyhole className="absolute left-3 top-3.5 w-5 h-5 text-slate-500" />

            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="Enter password"
              autoComplete="current-password"
              required
              disabled={loading}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-11 pr-12 py-3 text-white outline-none focus:border-emerald-500"
            />

            <button
              type="button"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-3.5 text-slate-400"
            >
              {showPassword
                ? <EyeOff size={20} />
                : <Eye size={20} />
              }
            </button>

          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold rounded-lg py-3 transition"
          >
            {loading ? 'Authenticating...' : 'Secure Sign In'}
          </button>

          <div className="mt-6 border-t border-slate-800 pt-5 text-center text-xs text-slate-500">
            Access restricted to authorized administrators,
            trustees and examination centre controllers.
          </div>

        </form>

        <div className="text-center text-xs text-slate-500 mt-6">
          AES-256-GCM | 3-of-5 Trustee Approval | Role-Based Access
        </div>

      </div>

    </div>
  );
}
