import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  FileText,
  LogOut,
  Moon,
  Presentation,
  RefreshCw,
  Save,
  Sun,
  Terminal,
} from 'lucide-react';
import type { AppSettings, AuthUser, FolderItem, PythonProjectFile, ThemeMode } from '../types.ts';
import { apiFetch, withAuthToken } from '../utils/api.ts';

interface SettingsViewProps {
  settings: AppSettings | null;
  folders: FolderItem[];
  theme: ThemeMode;
  onToggleTheme: () => void;
  user: AuthUser;
  onLogout: () => void;
  onSaveSettings: (next: Partial<AppSettings>) => Promise<void>;
  onResetSampleFiles: () => Promise<void>;
}

export function SettingsView({
  settings,
  folders,
  theme,
  onToggleTheme,
  user,
  onLogout,
  onSaveSettings,
  onResetSampleFiles,
}: SettingsViewProps) {
  const [quotaMb, setQuotaMb] = useState(settings?.storage_quota_mb || '500');
  const [warnPct, setWarnPct] = useState(settings?.auto_warn_percent || '80');
  const [defaultFolder, setDefaultFolder] = useState(
    settings?.default_upload_folder || 'Documents',
  );
  const [retentionDays, setRetentionDays] = useState(settings?.retention_days || '30');
  const [saving, setSaving] = useState(false);

  const [pythonFiles, setPythonFiles] = useState<PythonProjectFile[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>('README.md');
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  useEffect(() => {
    if (settings) {
      setQuotaMb(settings.storage_quota_mb);
      setWarnPct(settings.auto_warn_percent);
      setDefaultFolder(settings.default_upload_folder);
      setRetentionDays(settings.retention_days);
    }
  }, [settings]);

  useEffect(() => {
    apiFetch('/api/python-project')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.files) && data.files.length > 0) {
          setPythonFiles(data.files);
          const readme = data.files.find((f: PythonProjectFile) => f.path === 'README.md');
          setSelectedPath(readme ? readme.path : data.files[0].path);
        }
      })
      .catch(() => {
        // ignore if unavailable
      });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveSettings({
        storage_quota_mb: quotaMb,
        auto_warn_percent: warnPct,
        default_upload_folder: defaultFolder,
        retention_days: retentionDays,
      });
    } finally {
      setSaving(false);
    }
  };

  const activeFile = pythonFiles.find((f) => f.path === selectedPath);

  const handleCopyCode = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPath(label);
      setTimeout(() => setCopiedPath(null), 1800);
    } catch {
      // clipboard blocked
    }
  };

  return (
    <div className="space-y-6">
      {/* Appearance & Account Session Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="p-6 rounded-xl bg-white/95 dark:bg-[#0E1528]/90 border border-slate-200 dark:border-slate-800/90 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Appearance & Theme
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Currently active: <span className="font-medium text-slate-800 dark:text-slate-200">{theme === 'dark' ? 'Dark Mode' : 'Light Mode'}</span>
            </p>
          </div>

          <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-[#080D1A] border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                if (theme !== 'light') onToggleTheme();
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                theme === 'light'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sun className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
              <span>Light Mode</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (theme !== 'dark') onToggleTheme();
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                theme === 'dark'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Moon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Dark Mode</span>
            </button>
          </div>
        </section>

        <section className="p-6 rounded-xl bg-white/95 dark:bg-[#0E1528]/90 border border-slate-200 dark:border-slate-800/90 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Signed-in Account
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
              <span className="font-semibold">{user.name}</span> ·{' '}
              <span className="font-mono text-slate-500 dark:text-slate-400">{user.email}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium text-rose-700 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-500/35 hover:bg-rose-100 dark:hover:bg-rose-900/60 transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </section>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* General & Storage Settings */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-2 p-6 rounded-xl bg-white/95 dark:bg-[#0E1528]/90 border border-slate-200 dark:border-slate-800/90 space-y-5"
        >
          <div className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800/80 pb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Storage & Recovery Preferences
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Persisted directly in the local SQLite database.
              </p>
            </div>
            <Database className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" aria-hidden="true" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Recycle Bin Quota (MB)
              </span>
              <input
                type="number"
                min={10}
                max={100000}
                value={quotaMb}
                onChange={(e) => setQuotaMb(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-sm font-mono bg-slate-50 dark:bg-[#080D1A] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Capacity Warning Threshold (%)
              </span>
              <input
                type="number"
                min={10}
                max={99}
                value={warnPct}
                onChange={(e) => setWarnPct(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-sm font-mono bg-slate-50 dark:bg-[#080D1A] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Default Upload Folder
              </span>
              <select
                value={defaultFolder}
                onChange={(e) => setDefaultFolder(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-[#080D1A] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
              >
                {folders.map((f) => (
                  <option key={f.id} value={f.name}>
                    /{f.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Retention Advisory Window (Days)
              </span>
              <input
                type="number"
                min={1}
                max={365}
                value={retentionDays}
                onChange={(e) => setRetentionDays(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-sm font-mono bg-slate-50 dark:bg-[#080D1A] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
              />
            </label>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={onResetSampleFiles}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Sample Recovery Files</span>
            </button>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 transition-colors"
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{saving ? 'Saving...' : 'Save Settings'}</span>
            </button>
          </div>
        </form>

        {/* Windows Local Python/Flask Quickstart Card */}
        <div className="p-6 rounded-xl bg-white/95 dark:bg-[#0E1528]/90 border border-slate-200 dark:border-slate-800/90 space-y-4">
          <div className="flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-800/80 pb-4">
            <Terminal className="w-4 h-4 text-violet-600 dark:text-violet-400" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Windows Python + Flask Build
            </h2>
          </div>

          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            This repository also includes the standalone Python + Flask + SQLite + HTML/CSS/JS desktop source inside{' '}
            <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-900 text-indigo-700 dark:text-indigo-300">
              /python_flask_app
            </code>{' '}
            for running locally on Windows.
          </p>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>Windows Command Prompt</span>
              <button
                type="button"
                onClick={() =>
                  handleCopyCode(
                    'cd python_flask_app\npip install -r requirements.txt\npython app.py',
                    'cmd',
                  )
                }
                className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-300 hover:text-indigo-700 dark:hover:text-indigo-200"
              >
                {copiedPath === 'cmd' ? (
                  <>
                    <Check className="w-3 h-3" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
            <pre className="p-3 rounded-lg bg-slate-900 dark:bg-[#080D1A] border border-slate-800 text-[11px] text-slate-100 dark:text-slate-200 overflow-x-auto leading-relaxed">
{`cd python_flask_app
pip install -r requirements.txt
python app.py`}
            </pre>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Or double-click <code className="text-slate-700 dark:text-slate-200">run_windows.bat</code> inside{' '}
            <code className="text-slate-700 dark:text-slate-200">python_flask_app</code>, then open{' '}
            <code className="text-indigo-600 dark:text-indigo-300">http://127.0.0.1:5000</code>.
          </p>
        </div>
      </div>

      {/* Presentation & Project Report Export */}
      <section className="p-6 rounded-xl bg-white/95 dark:bg-[#0E1528]/90 border border-slate-200 dark:border-slate-800/90 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Presentation (6 Slides) & Project Report (4 Pages)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Download the slide deck including Introduction and Conclusion, plus the formatted 4-page technical report.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href={withAuthToken('/api/export/presentation')}
            download="Recycle_Rescue_Presentation.pptx"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 transition-all"
          >
            <Presentation className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download PPT (6 Slides)</span>
          </a>
          <a
            href={withAuthToken('/api/export/report?format=pdf')}
            download="Recycle_Rescue_Project_Report.pdf"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 transition-colors"
          >
            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download Report (.pdf · 4 Pages)</span>
          </a>
          <a
            href={withAuthToken('/api/export/report?format=docx')}
            download="Recycle_Rescue_Project_Report.docx"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 transition-colors"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Word (.docx)</span>
          </a>
        </div>
      </section>

      {/* Standalone Python + Flask Source Explorer */}
      {pythonFiles.length > 0 && (
        <section className="rounded-xl bg-white/95 dark:bg-[#0E1528]/90 border border-slate-200 dark:border-slate-800/90 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800/80">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Python + Flask Source Explorer (/python_flask_app)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Inspect or copy any source file from the included Flask + SQLite package.
              </p>
            </div>
            {activeFile && (
              <button
                type="button"
                onClick={() => handleCopyCode(activeFile.content, activeFile.path)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 transition-colors"
              >
                {copiedPath === activeFile.path ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Copied {activeFile.path}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy File</span>
                  </>
                )}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4">
            <div className="border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800/80 p-2 bg-slate-50 dark:bg-[#0B1121]/70 space-y-1">
              {pythonFiles.map((f) => (
                <button
                  key={f.path}
                  type="button"
                  onClick={() => setSelectedPath(f.path)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-xs font-mono truncate transition-colors ${
                    selectedPath === f.path
                      ? 'bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-600/20 dark:text-indigo-200 dark:border-indigo-500/35'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/50 border border-transparent'
                  }`}
                >
                  {f.path}
                </button>
              ))}
            </div>
            <div className="md:col-span-3 bg-slate-950 dark:bg-[#080D1A] p-4 overflow-auto max-h-[420px]">
              <pre className="text-xs text-slate-100 dark:text-slate-200 leading-relaxed whitespace-pre">
                {activeFile?.content || ''}
              </pre>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
