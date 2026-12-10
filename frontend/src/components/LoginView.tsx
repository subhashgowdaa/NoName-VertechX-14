import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Building2,
  FileSpreadsheet,
  KeyRound,
  Lock,
  Mail,
  Radio,
  Shield,
  ShieldCheck,
  User,
  UserPlus,
} from 'lucide-react';
import { ghostPaperApi } from '../services/api';
import type { UserRole, UserSession } from '../types/ghostPaper';
import { IconTooltip } from './IconTooltip';

interface LoginViewProps {
  onAuthenticated: (session: UserSession) => Promise<void>;
}

const CONCEPT_MODULES = [
  {
    id: 'bank',
    title: 'Balanced Paper Assembly',
    subtitle: 'Curated topic pools compiled into uniform examination sets',
    icon: FileSpreadsheet,
    tooltip:
      'Draws questions evenly across curriculum domains using deterministic round-robin balancing before encryption.',
  },
  {
    id: 'gate',
    title: 'Multi-Key Approval Gate',
    subtitle: 'Distributed authorization signatures verified prior to unlock',
    icon: ShieldCheck,
    tooltip:
      'Independent reviewers sign each scheduled examination release; decryption stays locked until approval thresholds pass.',
  },
  {
    id: 'centre',
    title: 'Verified Centre Delivery',
    subtitle: 'Credential-checked endpoints with offline resilience tracking',
    icon: Building2,
    tooltip:
      'Validates hardware certificate fingerprints, release time windows, and live or compact offline transmission rules.',
  },
];

export const LoginView: React.FC<LoginViewProps> = ({ onAuthenticated }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [hasRegisteredUsers, setHasRegisteredUsers] = useState(true);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('admin');
  const [trusteeTitle, setTrusteeTitle] = useState('');
  const [centreId, setCentreId] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    ghostPaperApi
      .getAuthStatus()
      .then((res) => {
        if (!active) return;
        setHasRegisteredUsers(res.hasRegisteredUsers);
        if (!res.hasRegisteredUsers) {
          setMode('register');
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setCheckingStatus(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const switchMode = (nextMode: 'login' | 'register') => {
    setMode(nextMode);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    if (mode === 'register' && !name.trim()) {
      setError('Enter your full name to create an account.');
      return;
    }

    setSubmitting(true);
    try {
      const res =
        mode === 'register'
          ? await ghostPaperApi.register({
              name: name.trim(),
              email: trimmedEmail,
              password,
              role,
              trusteeTitle: role === 'trustee' ? trusteeTitle.trim() : undefined,
              centreId: role === 'centre' ? centreId.trim() : undefined,
            })
          : await ghostPaperApi.login({
              email: trimmedEmail,
              password,
            });
      await onAuthenticated(res.session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7FAF8] text-slate-900 grid lg:grid-cols-12">
      {/* Left Architectural White & Lime Showcase Panel */}
      <div className="relative lg:col-span-6 bg-white gp-blueprint-grid border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col justify-between p-8 lg:p-12 overflow-hidden">
        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#1BE32C] flex items-center justify-center text-slate-950 shadow-sm">
              <Shield className="w-5 h-5 stroke-[2.25]" />
            </div>
            <span className="font-display text-xl font-bold tracking-tight text-slate-950 whitespace-nowrap">
              Ghost Paper
            </span>
          </div>

          <div className="flex items-center gap-2">
            <IconTooltip
              label="Cryptographic integrity check"
              description="Every question paper compilation produces a SHA-256 fingerprint before any release schedule is created."
              position="bottom"
              align="right"
            >
              <Lock className="w-3.5 h-3.5" />
            </IconTooltip>
            <IconTooltip
              label="Low-bandwidth delivery mode"
              description="Supports compact authorization manifests and local IndexedDB metadata caching for intermittent connectivity."
              position="bottom"
              align="right"
            >
              <Radio className="w-3.5 h-3.5" />
            </IconTooltip>
          </div>
        </div>

        {/* Program Concept Schematic & Interactive Cards */}
        <div className="relative z-10 my-8 space-y-6">
          <div className="space-y-2.5 max-w-lg">
            <p className="text-xs font-mono font-semibold text-[#15803D] tracking-wide">
              Secure Examination Delivery Ecosystem
            </p>
            <h1 className="font-display text-3xl lg:text-4xl font-bold tracking-tight text-slate-950 leading-tight">
              Zero-Leak Paper Governance &amp; Controlled Distribution
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Coordinate question banks, release approvals, examination centre verification, and
              resilient delivery workflows in one unified workspace.
            </p>
          </div>

          {/* Custom Ghost Paper Concept Artwork (Vector Flow Diagram) */}
          <div className="gp-section-pop rounded-2xl bg-[#F7FAF8] border border-slate-200 p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-slate-800">
                Ghost Paper Protection Architecture
              </span>
              <IconTooltip
                label="Architecture pipeline overview"
                description="Papers flow from topic pools through an approval lock and time gate before authorized centre retrieval."
                align="right"
              >
                <KeyRound className="w-3.5 h-3.5" />
              </IconTooltip>
            </div>

            <svg
              viewBox="0 0 560 156"
              role="img"
              aria-label="Ghost Paper architecture flow from question bank to protected approval lock to examination centre verification"
              className="w-full h-auto"
            >
              {/* Connecting Flow Tracks */}
              <path
                d="M148 78 L214 78"
                stroke="#1BE32C"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <path
                d="M346 78 L412 78"
                stroke="#1BE32C"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <polygon points="214,72 224,78 214,84" fill="#15803D" />
              <polygon points="412,72 422,78 412,84" fill="#15803D" />

              {/* Node 1: Question Bank */}
              <rect
                x="12"
                y="24"
                width="136"
                height="108"
                rx="14"
                fill="#FFFFFF"
                stroke="#CBD5E1"
                strokeWidth="1.5"
              />
              <rect x="28" y="40" width="44" height="8" rx="4" fill="#1BE32C" />
              <rect x="28" y="58" width="104" height="6" rx="3" fill="#E2E8F0" />
              <rect x="28" y="72" width="88" height="6" rx="3" fill="#E2E8F0" />
              <rect x="28" y="86" width="96" height="6" rx="3" fill="#E2E8F0" />
              <text
                x="28"
                y="116"
                fill="#0F172A"
                fontSize="11"
                fontWeight="600"
                fontFamily="Plus Jakarta Sans, sans-serif"
              >
                Question Pool
              </text>

              {/* Node 2: Cryptographic Release Shield */}
              <rect
                x="226"
                y="18"
                width="120"
                height="120"
                rx="18"
                fill="#FFFFFF"
                stroke="#1BE32C"
                strokeWidth="2"
              />
              <circle cx="286" cy="64" r="22" fill="#ECFCCB" stroke="#1BE32C" strokeWidth="1.5" />
              <path
                d="M278 64 V58 A8 8 0 0 1 294 58 V64 M275 64 H297 V78 H275 Z"
                fill="none"
                stroke="#15803D"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <text
                x="286"
                y="112"
                textAnchor="middle"
                fill="#0F172A"
                fontSize="11"
                fontWeight="600"
                fontFamily="Plus Jakarta Sans, sans-serif"
              >
                Approval Gate
              </text>

              {/* Node 3: Verified Centre */}
              <rect
                x="424"
                y="24"
                width="124"
                height="108"
                rx="14"
                fill="#FFFFFF"
                stroke="#CBD5E1"
                strokeWidth="1.5"
              />
              <circle cx="452" cy="54" r="10" fill="#1BE32C" />
              <path
                d="M447 54 L451 58 L458 50"
                fill="none"
                stroke="#0F172A"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <rect x="470" y="47" width="60" height="6" rx="3" fill="#CBD5E1" />
              <rect x="470" y="59" width="42" height="6" rx="3" fill="#E2E8F0" />
              <rect x="442" y="80" width="88" height="10" rx="5" fill="#F1F5F9" />
              <text
                x="442"
                y="116"
                fill="#0F172A"
                fontSize="11"
                fontWeight="600"
                fontFamily="Plus Jakarta Sans, sans-serif"
              >
                Verified Centre
              </text>
            </svg>
          </div>

          {/* 3 Interactive Pop-Highlight Workflow Pillars */}
          <div className="space-y-3">
            {CONCEPT_MODULES.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.id}
                  className="gp-section-pop rounded-xl bg-white border border-slate-200 px-4 py-3.5 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-lime-100 border border-[#1BE32C]/50 flex items-center justify-center text-[#15803D] shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900">{item.title}</div>
                      <div className="text-xs text-slate-600 truncate">{item.subtitle}</div>
                    </div>
                  </div>
                  <IconTooltip
                    label={`${item.title} details`}
                    description={item.tooltip}
                    align="right"
                  >
                    <Shield className="w-3.5 h-3.5" />
                  </IconTooltip>
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-500">
          Ghost Paper · Examination Security Workspace
        </div>
      </div>

      {/* Right Authentication Form */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-10 lg:p-14">
        <div className="w-full max-w-lg space-y-6">
          <div className="space-y-2">
            <h2 className="font-display text-2xl font-bold text-slate-950">
              {mode === 'register' ? 'Create Operations Account' : 'Sign In to Ghost Paper'}
            </h2>
            <p className="text-sm text-slate-600">
              {!hasRegisteredUsers
                ? 'Initial setup: register your first administrator, trustee, or centre account to begin.'
                : mode === 'register'
                  ? 'Provision a new account with role-based access to the examination workspace.'
                  : 'Authenticate with your registered account email and password.'}
            </p>
          </div>

          {/* Mode Tabs */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="grid grid-cols-2 gap-1.5 p-1.5 bg-white border border-slate-200 rounded-xl shadow-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => switchMode('login')}
              className={`h-10 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-[#1BE32C] text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Sign In</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => switchMode('register')}
              className={`h-10 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-[#1BE32C] text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Create Account</span>
            </button>
          </div>

          <form
            onSubmit={handleSubmit}
            className="gp-section-pop space-y-4 bg-white border border-slate-200 rounded-2xl p-6 shadow-xs"
          >
            {mode === 'register' && (
              <>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="auth-name"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Full Name
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                      <input
                        id="auth-name"
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Dr. Ananya Rao"
                        autoComplete="name"
                        className="w-full h-10 pl-9 pr-3 rounded-lg bg-slate-50 border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="auth-role"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Workspace Role
                    </label>
                    <select
                      id="auth-role"
                      value={role}
                      onChange={(e) => setRole(e.target.value as UserRole)}
                      className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-300 text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
                    >
                      <option value="admin">System Administrator</option>
                      <option value="trustee">Release Trustee</option>
                      <option value="centre">Examination Centre Controller</option>
                    </select>
                  </div>
                </div>

                {role === 'trustee' && (
                  <div>
                    <label
                      htmlFor="auth-trustee-title"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Trustee Designation (Optional)
                    </label>
                    <input
                      id="auth-trustee-title"
                      type="text"
                      value={trusteeTitle}
                      onChange={(e) => setTrusteeTitle(e.target.value)}
                      placeholder="e.g. Controller of Examinations"
                      className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
                    />
                  </div>
                )}

                {role === 'centre' && (
                  <div>
                    <label
                      htmlFor="auth-centre-id"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Assigned Centre ID (Optional)
                    </label>
                    <input
                      id="auth-centre-id"
                      type="text"
                      value={centreId}
                      onChange={(e) => setCentreId(e.target.value)}
                      placeholder="e.g. CTR-001"
                      className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
                    />
                  </div>
                )}
              </>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Account Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  id="auth-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@institution.edu"
                  autoComplete="email"
                  className="w-full h-10 pl-9 pr-3 rounded-lg bg-slate-50 border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  id="auth-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  className="w-full h-10 pl-9 pr-3 rounded-lg bg-slate-50 border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
                />
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || checkingStatus}
              className="w-full h-11 px-4 rounded-xl bg-[#1BE32C] hover:bg-[#17CC26] disabled:opacity-60 text-sm font-semibold text-slate-950 transition-colors flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] shadow-xs"
            >
              <span>
                {submitting
                  ? mode === 'register'
                    ? 'Creating Account...'
                    : 'Signing In...'
                  : mode === 'register'
                    ? 'Create Account & Enter Workspace'
                    : 'Sign In to Workspace'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
