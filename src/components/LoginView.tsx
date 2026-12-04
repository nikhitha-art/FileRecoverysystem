import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FolderCheck,
  HardDrive,
  Mail,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react';
import type { AuthUser, ThemeMode } from '../types.ts';
import { apiFetch, setSessionToken } from '../utils/api.ts';

interface LoginViewProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  notice?: string | null;
  onAuthenticated: (user: AuthUser) => void;
}

export function LoginView({
  theme,
  onToggleTheme,
  notice,
  onAuthenticated,
}: LoginViewProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (trimmedName.length < 1) {
      setError('Please enter your name.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: trimmedName, email: trimmedEmail }),
      });
      const raw = await res.text();
      let body: { user?: AuthUser; token?: string; error?: string } = {};
      try {
        body = raw ? JSON.parse(raw) : {};
      } catch {
        body = {};
      }

      if (!res.ok || !body.user) {
        setError(body.error || 'Unable to sign in right now.');
        return;
      }

      if (body.token) {
        setSessionToken(body.token);
      }
      onAuthenticated(body.user);
    } catch {
      setError('Network error while contacting the local SQLite session server.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen desktop-canvas text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Top Bar with Brand & Theme Toggle */}
      <header className="flex items-center justify-between px-6 lg:px-10 h-16 border-b border-slate-200/90 dark:border-slate-800/80 bg-white/75 dark:bg-[#080D1A]/75 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow-sm shadow-indigo-500/25 shrink-0">
            <ShieldCheck className="w-5 h-5 text-white" aria-hidden="true" />
          </div>
          <div>
            <div className="font-display font-bold text-sm text-slate-900 dark:text-slate-100">
              Recycle Rescue
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              File Recovery System
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/80 transition-colors"
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
        >
          {theme === 'dark' ? (
            <>
              <Sun className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
              <span>Light Mode</span>
            </>
          ) : (
            <>
              <Moon className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
              <span>Dark Mode</span>
            </>
          )}
        </button>
      </header>

      {/* Main Auth Container */}
      <main className="flex-1 flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-5 rounded-2xl overflow-hidden bg-white dark:bg-[#0E1528]/95 border border-slate-200 dark:border-slate-800/90 shadow-xl shadow-slate-200/60 dark:shadow-black/40">
          {/* Left Context Panel */}
          <div className="lg:col-span-2 p-7 lg:p-8 bg-slate-50/90 dark:bg-[#0B1121]/90 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800/90 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Desktop Recovery Vault
              </div>
              <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight leading-snug">
                Safe File Deletion, Quarantine & Instant Restore
              </h1>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Sign in with your name and email to access your local Recycle Bin vault, preview quarantined files, and restore documents to their original or custom folder.
              </p>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex items-start gap-2.5 text-slate-700 dark:text-slate-300">
                <FolderCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span>Application-level quarantine backed by local disk & SQLite</span>
              </div>
              <div className="flex items-start gap-2.5 text-slate-700 dark:text-slate-300">
                <RotateCcw className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span>Original path recovery with fallback folder selection</span>
              </div>
              <div className="flex items-start gap-2.5 text-slate-700 dark:text-slate-300">
                <HardDrive className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span>Live bin quota telemetry, previews & File Assistant</span>
              </div>
            </div>
          </div>

          {/* Right Form Panel */}
          <form onSubmit={handleSubmit} className="lg:col-span-3 p-7 lg:p-9 flex flex-col justify-center space-y-5">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                Sign in to Recycle Rescue
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Enter your name and email address to start your vault session.
              </p>
            </div>

            {notice && !error && (
              <div
                role="status"
                className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-500/35 text-xs text-emerald-800 dark:text-emerald-200"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>{notice}</span>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-500/40 text-xs text-rose-800 dark:text-rose-200"
              >
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Full Name
                </span>
                <div className="relative">
                  <User
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    required
                    autoFocus
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Alex Morgan"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-lg text-sm bg-slate-50 dark:bg-[#080D1A] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Email Address
                </span>
                <div className="relative">
                  <Mail
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="e.g. alex@example.com"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-lg text-sm bg-slate-50 dark:bg-[#080D1A] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-50 shadow-sm shadow-indigo-500/25 transition-all"
            >
              <span>{submitting ? 'Signing in...' : 'Continue to Vault'}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>

            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Your session is persisted locally via SQLite and an HttpOnly session cookie.
            </p>
          </form>
        </div>
      </main>
    </div>
  );
}
